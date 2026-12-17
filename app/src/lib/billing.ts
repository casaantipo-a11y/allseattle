import { sql } from '@payloadcms/db-postgres'

import type { Business, Customer, Package } from '@/payload-types'

import { CHECK, fail, isOwner, notifyTeam, payloadClient, relId, teamReplyTo, type CabinetResult } from './cabinet'
import { emailLayout, sendMail } from './email'
import { sendCapi } from './meta-capi'
import { absoluteUrl } from './site'
import { assertBusinessWithinPackage } from '../hooks/packageLimits'
import { syncAdSubscription } from './ad-billing'
import { automaticTaxParams, managedPaymentsParams, portalConfiguration, productTaxCode, receiptLines, stripe, stripeEnabled, StripeError, TAX_BEHAVIOR, type StripeEvent } from './stripe'

// Stage 3, step 4: package subscriptions through Stripe (ad places, step 5, are in
// lib/ad-billing.ts and share the webhook: their subscriptions carry kind=banner). The owner picks a
// package in the account and pays in Stripe Checkout (monthly, renews until
// cancelled); the webhook (/api/stripe/webhook) then sets the business's
// package and moves packageExpiresAt to the end of the paid month. Cancelling
// (Stripe's billing portal) stops renewal; the package runs out by itself on
// packageExpiresAt, the same rule as a package the team sets by hand.
// Prices come from the Packages collection (priceMonthly); 0 means "contact us".

/** Extra time after a paid period ends, so a renewal webhook that arrives late doesn't drop the package. */
export const GRACE_MS = 24 * 3600 * 1000
export const LIVE = ['active', 'canceling', 'past_due'] as const

export const NOT_SET_UP = 'Online payment is not available yet. Please contact us to get a package.'

export type Sub = {
  id: string
  status: string
  cancel_at_period_end?: boolean
  current_period_end?: number
  items?: { data?: { current_period_end?: number }[] }
  metadata?: Record<string, string>
  customer?: string
  latest_invoice?: string | { status?: string } | null
}

/**
 * The subscription as Stripe has it now, with its latest invoice. Events can arrive out
 * of order and Stripe moves a subscription to its next period (subscription.updated)
 * before it tries to charge for it, so the event's own copy is not trusted.
 */
export const freshSubscription = (id: string) => stripe<Sub>('GET', `/subscriptions/${id}`, { expand: ['latest_invoice'] })

/** The end of the period that is actually paid (+ grace), or null when the latest invoice
 *  isn't paid yet — a new period must not extend anything before its money arrives. */
export function paidUntilOf(sub: Sub): string | null {
  const paid = typeof sub.latest_invoice === 'object' && sub.latest_invoice?.status === 'paid'
  const periodEnd = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end
  return paid && periodEnd ? new Date(periodEnd * 1000 + GRACE_MS).toISOString() : null
}

export const hasLiveSubscription = (biz: Business) => Boolean(biz.subscriptionStatus && (LIVE as readonly string[]).includes(biz.subscriptionStatus))

export async function stripeCustomerFor(customer: Customer) {
  if (customer.stripeCustomerId) return customer.stripeCustomerId
  const c = await stripe<{ id: string }>(
    'POST',
    '/customers',
    // No phone here: Stripe texts a verification code to the phone on the customer (Link),
    // and the account's phone is the one the owner typed at sign-up, which may be someone else's.
    { email: customer.email, name: customer.name, preferred_locales: ['en'], metadata: { customerId: customer.id } },
    `customer-${customer.id}`,
  )
  const payload = await payloadClient()
  await payload.update({ collection: 'customers', id: customer.id, data: { stripeCustomerId: c.id }, overrideAccess: true })
  return c.id
}

/**
 * The Checkout Session of a package subscription — the same for an owner paying from the account
 * (`buyer` = their Stripe customer) and for a client paying from a payment link (`buyer` = just
 * an email: Stripe makes the customer, and `customer_update` is only allowed with an existing one).
 */
export function packageSessionParams(biz: Business, pkg: Package, buyer: { customer: string } | { customer_email: string }, meta: Record<string, string | number>, paths: { success: string; cancel: string }) {
  const tax = automaticTaxParams()
  if (!('customer' in buyer)) delete tax.customer_update
  return {
    mode: 'subscription',
    // English like the site (client, 22.10.2026: a Russian browser got Stripe's page in Russian).
    locale: 'en',
    ...managedPaymentsParams(),
    ...tax,
    ...buyer,
    client_reference_id: biz.id,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: (pkg.currency ?? 'USD').toLowerCase(),
          unit_amount: Math.round(pkg.priceMonthly * 100),
          recurring: { interval: 'month' },
          tax_behavior: TAX_BEHAVIOR,
          product_data: { name: `AllSeattle ${pkg.name} package`, tax_code: productTaxCode(), metadata: { packageId: pkg.id } },
        },
      },
    ],
    subscription_data: { description: `${pkg.name} package for ${biz.name}`, metadata: meta },
    metadata: meta,
    // No custom_text: Stripe's Managed Payments (on by default for new accounts) rejects it.
    // The monthly-charge consent is the checkbox on our page before this step.
    success_url: absoluteUrl(paths.success),
    cancel_url: absoluteUrl(paths.cancel),
  }
}

/** Stripe Checkout for a package of one of the account's businesses. */
export async function startPackageCheckout(customer: Customer, bizId: number, packageId: number, consent: boolean, px: Record<string, string> = {}): Promise<CabinetResult & { url?: string }> {
  if (!stripeEnabled()) return fail(503, NOT_SET_UP)
  const payload = await payloadClient()
  const biz = (await payload.findByID({ collection: 'businesses', id: bizId, depth: 0, overrideAccess: true, disableErrors: true })) as Business | null
  if (!biz || !isOwner(biz, customer)) return fail(404, 'Business not found.')
  if (biz.status === 'rejected') return fail(400, 'This business was not approved. Edit it and send it for review first.')
  if (hasLiveSubscription(biz)) return fail(400, 'This business already has a subscription. Use “Manage billing” to change or cancel it.')
  const pkg = (await payload.findByID({ collection: 'packages', id: packageId, depth: 0, disableErrors: true })) as Package | null
  if (!pkg) return fail(400, CHECK, { package: 'Choose a package' })
  if (!(pkg.priceMonthly > 0)) return fail(400, `The ${pkg.name} package is arranged with our team — please contact us.`)
  if (!consent) return fail(400, CHECK, { consent: 'Please confirm the monthly payment' })

  try {
    const params = packageSessionParams(biz, pkg, { customer: await stripeCustomerFor(customer) }, { businessId: biz.id, packageId: pkg.id, customerId: customer.id }, {
      // pkg, v and sid feed the Meta Pixel Purchase on the page Stripe returns to (once per sid)
      success: `/account/business/${biz.id}/package?paid=1&pkg=${encodeURIComponent(pkg.name)}&v=${pkg.priceMonthly}&sid={CHECKOUT_SESSION_ID}`,
      cancel: `/account/business/${biz.id}/package`,
    })
    // The visitor's pixel data for the webhook's server-side Purchase (only if they accepted cookies); on the
    // session only — the subscription's own metadata stays as it was.
    if (px.px) params.metadata = { ...params.metadata, ...px, px_name: pkg.name }
    const session = await stripe<{ url: string }>('POST', '/checkout/sessions', params)
    return { ok: true, id: biz.id, message: 'Redirecting to payment…', url: session.url }
  } catch (e) {
    console.error('[billing] checkout failed', e)
    return fail(502, e instanceof StripeError && e.status < 500 ? `Payment could not start: ${e.message}` : 'Payment could not start. Please try again in a minute.')
  }
}

/** Stripe's billing portal for the account: cancel, change the card, download receipts. */
export async function openBillingPortal(customer: Customer, returnPath: string): Promise<CabinetResult & { url?: string }> {
  if (!stripeEnabled()) return fail(503, NOT_SET_UP)
  if (!customer.stripeCustomerId) return fail(400, 'There is no online payment on this account yet.')
  try {
    const s = await stripe<{ url: string }>('POST', '/billing_portal/sessions', {
      customer: customer.stripeCustomerId,
      configuration: portalConfiguration(),
      locale: 'en',
      return_url: absoluteUrl(returnPath),
    })
    return { ok: true, id: customer.id, message: 'Opening billing…', url: s.url }
  } catch (e) {
    console.error('[billing] portal failed', e)
    return fail(502, 'Billing could not open. Please try again in a minute.')
  }
}

export const statusOf = (s: Sub): Business['subscriptionStatus'] | null => {
  if (s.status === 'active' || s.status === 'trialing') return s.cancel_at_period_end ? 'canceling' : 'active'
  if (s.status === 'past_due' || s.status === 'unpaid') return 'past_due'
  if (s.status === 'canceled' || s.status === 'incomplete_expired') return 'canceled'
  return null // incomplete: nothing paid yet
}

/**
 * Runs `work` for one subscription at a time. Stripe sends checkout.session.completed, invoice.paid and
 * subscription.updated for one payment within the same second, and they land on separate server
 * instances: without the lock each finds "no banner yet" and creates its own (QA 24.11.2026: three
 * banners and three "place booked" mails for one subscription). A Postgres advisory lock, held by
 * a transaction on its own connection, is shared by all instances; the work itself uses the usual ones.
 */
async function withSubscriptionLock<T>(subId: string, work: () => Promise<T>): Promise<T> {
  const payload = await payloadClient()
  const { drizzle } = payload.db as unknown as { drizzle: { transaction: <R>(run: (tx: { execute: (q: unknown) => Promise<unknown> }) => Promise<R>) => Promise<R> } }
  return drizzle.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${subId}))`)
    return work()
  })
}

/** Brings a business (or, for kind=banner, a banner) in line with its Stripe subscription. Safe to run any number of times. */
export const syncSubscription = (subOrId: Sub | string, opts: { welcome?: boolean; buyerEmail?: string } = {}) =>
  withSubscriptionLock(typeof subOrId === 'string' ? subOrId : subOrId.id, () => syncSubscriptionNow(subOrId, opts))

async function syncSubscriptionNow(subOrId: Sub | string, opts: { welcome?: boolean; buyerEmail?: string }) {
  const subId = typeof subOrId === 'string' ? subOrId : subOrId.id
  // A subscription Stripe doesn't know (deleted test data, another account's event) will never be found:
  // answering 500 would make Stripe resend the event for three days and mail about a failing endpoint.
  const sub = await freshSubscription(subId).catch((e) => {
    if (e instanceof StripeError && e.status === 404) return null
    throw e
  })
  if (!sub) return console.error('[billing] subscription not found in Stripe, event ignored', subId)
  if (sub.metadata?.kind === 'banner') return syncAdSubscription(sub, opts)
  const bizId = Number(sub.metadata?.businessId)
  const packageId = Number(sub.metadata?.packageId)
  const status = statusOf(sub)
  if (!bizId || !packageId || !status) return
  const payload = await payloadClient()
  const biz = (await payload.findByID({ collection: 'businesses', id: bizId, depth: 0, overrideAccess: true, disableErrors: true })) as Business | null
  if (!biz) return console.error('[billing] subscription for a missing business', sub.id, bizId)
  // A newer subscription replaced this one: don't let the old one's events overwrite it.
  if (biz.stripeSubscriptionId && biz.stripeSubscriptionId !== sub.id && hasLiveSubscription(biz) && status === 'canceled') return
  // Two checkouts paid for one business (two tabs): both subscriptions charge. Tell the team to refund one.
  if (opts.welcome && biz.stripeSubscriptionId && biz.stripeSubscriptionId !== sub.id && hasLiveSubscription(biz)) {
    const customerId = Number(sub.metadata?.customerId) // a payment-link subscription has none
    const owner = customerId ? await payload.findByID({ collection: 'customers', id: customerId, depth: 0, overrideAccess: true, disableErrors: true }) : null
    const from = owner ?? { name: biz.name, email: opts.buyerEmail ?? (await buyerEmailOf(sub)) ?? 'unknown' }
    await notifyTeam(payload, `Check Stripe: a second package subscription for ${biz.name} (${biz.stripeSubscriptionId} and ${sub.id})`, `/admin/collections/businesses/${biz.id}`, from)
  }

  const paidUntil = paidUntilOf(sub)
  const data: Partial<Business> = { stripeSubscriptionId: sub.id, subscriptionStatus: status }
  // Active (also when cancelled for the period's end): the package runs to the end of the
  // period that is paid. A period whose invoice isn't paid yet (or failed: past due) keeps
  // the date it had — Stripe retries, and invoice.paid moves it on.
  if (status === 'active' || status === 'canceling') Object.assign(data, { package: packageId, ...(paidUntil ? { packageExpiresAt: paidUntil } : {}) })
  // A payment link is used up once its subscription has ended: a new one has to be sent.
  if (status === 'canceled' && sub.metadata?.via === 'link' && biz.stripeSubscriptionId === sub.id) Object.assign(data, { paymentLinkToken: null })
  // The package is paid for, so the save must not be stopped by its limits (a business with more
  // categories than the new package allows). The team is told to fix the card instead.
  let overLimit: string | null = null
  if (opts.welcome && data.package) {
    try {
      await assertBusinessWithinPackage({ ...biz, package: packageId }, payload)
    } catch (e) {
      overLimit = (e as { data?: { errors?: { message?: string }[] } })?.data?.errors?.[0]?.message ?? 'over the limits'
    }
  }
  await payload.update({ collection: 'businesses', id: bizId, data, overrideAccess: true, context: { skipGeocode: true, skipPackageLimits: true } })
  if (overLimit) await notifyTeam(payload, `Check ${biz.name}: paid for a package its card does not fit (${overLimit})`, `/admin/collections/businesses/${biz.id}`, { name: biz.name, email: opts.buyerEmail ?? (await buyerEmailOf(sub)) ?? 'unknown' })

  // A repeated checkout.session.completed (Stripe retries, replays) must not mail the buyer twice.
  if (opts.welcome && status === 'active' && biz.welcomeSentFor !== sub.id) {
    const [owner, pkg] = await Promise.all([
      biz.owner ? payload.findByID({ collection: 'customers', id: relId(biz.owner)!, depth: 0, overrideAccess: true, disableErrors: true }) : null,
      payload.findByID({ collection: 'packages', id: packageId, depth: 0, disableErrors: true }),
    ])
    // No account behind the business (a payment link): the mail goes to whoever paid.
    const to = owner?.email ?? opts.buyerEmail ?? (await buyerEmailOf(sub))
    if (to && pkg) {
      const portal = process.env.STRIPE_PORTAL_LOGIN_URL?.trim()
      const mail = emailLayout({
        heading: `${pkg.name} package is on`,
        paragraphs: [
          `Thank you! “${biz.name}” now has the ${pkg.name} package. It renews every month until you cancel.`,
          ...receiptLines(sub.latest_invoice),
          owner ? 'You can cancel or change the card any time from your account.' : portal ? `Manage or cancel your subscription: ${portal}` : 'To cancel, just reply to this email.',
        ],
        button: owner ? { label: 'Open my business', href: absoluteUrl('/account/business') } : undefined,
      })
      await sendMail({ to, subject: `${pkg.name} package for ${biz.name}`, ...mail, replyTo: owner ? undefined : await teamReplyTo(payload) })
      await payload.update({ collection: 'businesses', id: bizId, data: { welcomeSentFor: sub.id }, overrideAccess: true, context: { skipGeocode: true, skipPackageLimits: true } })
      const title = sub.metadata?.via === 'link' ? `Package bought via payment link: ${pkg.name} for ${biz.name}` : `Package bought online: ${pkg.name} for ${biz.name}`
      await notifyTeam(payload, title, `/admin/collections/businesses/${biz.id}`, owner ?? { name: biz.name, email: to })
    }
  }
}

/** The email Stripe has for the buyer of a subscription (a checkout without an account has no other). */
async function buyerEmailOf(sub: Sub): Promise<string | null> {
  if (!sub.customer) return null
  try {
    return (await stripe<{ email?: string | null }>('GET', `/customers/${sub.customer}`)).email ?? null
  } catch (e) {
    console.error('[billing] could not read the buyer', sub.id, e)
    return null
  }
}

const subIdOf = (o: Record<string, unknown>): string | null => {
  const direct = o.subscription
  if (typeof direct === 'string') return direct
  const parent = o.parent as { subscription_details?: { subscription?: string } } | undefined
  return parent?.subscription_details?.subscription ?? null
}

/**
 * Meta's Purchase from the server (Conversions API), for a checkout whose visitor accepted cookies (the
 * session's metadata says so: lib/meta-capi.ts `pxMeta`). event_id is the session id — the same one the
 * browser's Purchase on the success page carries (`sid`), so Meta counts the payment once. value is the
 * price before tax, like the browser's. A payment-link checkout has no `px`: nobody consented there.
 */
async function reportPurchase(o: Record<string, unknown>, created?: number) {
  try {
    const m = (o.metadata ?? {}) as Record<string, string | undefined>
    const cents = Number(o.amount_subtotal ?? o.amount_total)
    if (m.px !== '1' || typeof o.id !== 'string' || !(cents > 0)) return
    const details = o.customer_details as { email?: string | null; phone?: string | null } | undefined
    let email = details?.email
    let phone = details?.phone
    const customerId = Number(m.customerId)
    if (customerId) {
      const owner = await (await payloadClient()).findByID({ collection: 'customers', id: customerId, depth: 0, overrideAccess: true, disableErrors: true })
      email = owner?.email ?? email
      phone = owner?.phone ?? phone
    }
    await sendCapi({
      name: 'Purchase',
      id: o.id,
      time: created,
      url: typeof o.success_url === 'string' ? o.success_url.replace('{CHECKOUT_SESSION_ID}', o.id) : undefined,
      user: { email, phone, fbp: m.px_fbp, fbc: m.px_fbc, ip: m.px_ip, ua: m.px_ua },
      custom: {
        content_name: m.px_name ?? 'Package',
        ...(m.px_cat ? { content_category: m.px_cat } : {}),
        value: cents / 100,
        currency: String(o.currency ?? 'usd').toUpperCase(),
      },
    })
  } catch (e) {
    console.error('[billing] Meta Purchase not sent', e instanceof Error ? e.message : e)
  }
}

/** The webhook's work, per event type. Unknown events are ignored. */
export async function handleStripeEvent(event: StripeEvent) {
  const o = event.data.object
  switch (event.type) {
    case 'checkout.session.completed': {
      if (o.mode !== 'subscription' || o.payment_status === 'unpaid') return
      const id = subIdOf(o)
      const email = (o.customer_details as { email?: string | null } | undefined)?.email ?? undefined
      if (id) await syncSubscription(id, { welcome: true, buyerEmail: email })
      await reportPurchase(o, event.created)
      return
    }
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const id = subIdOf(o)
      if (id) await syncSubscription(id)
      return
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(o as unknown as Sub)
      return
  }
}

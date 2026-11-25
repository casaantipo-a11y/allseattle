import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AccountShell } from '@/components/account/AccountShell'
import { ListingForm } from '@/components/account/ListingForm'
import { getCustomer } from '@/lib/account'
import { payloadClient } from '@/lib/cabinet'
import { ACTIVE_LIMIT, accountLimit, activeCount, dealerChoices } from '@/lib/listings'
import { getCarMakes, getJobCategories } from '@/lib/queries-phase3'

export const metadata: Metadata = { title: 'New listing' }

type Props = { searchParams: Promise<{ type?: string }> }

// "Place a listing" (Cars) and "Post a job" (Jobs) land here (stage 3, step 2).
export default async function NewListingPage({ searchParams }: Props) {
  const kind = (await searchParams).type === 'job' ? 'job' : 'car'
  const me = await getCustomer()
  if (!me) redirect(`/account/login?next=${encodeURIComponent(`/account/listings/new?type=${kind}`)}`)
  const payload = await payloadClient()
  const [active, max] = await Promise.all([activeCount(payload, me.id), accountLimit(payload, me.id)])
  const title = kind === 'car' ? 'Sell your car' : 'Post a job'
  const other = kind === 'car' ? { href: '/account/listings/new?type=job', label: 'post a job' } : { href: '/account/listings/new?type=car', label: 'sell a car' }
  if (active >= max) {
    return (
      <AccountShell eyebrow="My listings" title={title}>
        <div className="m-0">
          You already have {max} live or waiting listings — the most an account can have at once. Hide or delete one in{' '}
          <Link href="/account/listings" className="text-brand-navy underline">
            My listings
          </Link>{' '}
          to add another.
        </div>
      </AccountShell>
    )
  }
  const [makes, categories] = kind === 'car' ? [await getCarMakes(), []] : [[], await getJobCategories()]
  // An account that owns a business sells as that business by default (it can pick Private seller).
  const dealers = kind === 'car' ? await dealerChoices(payload, me.id) : []
  return (
    <AccountShell
      eyebrow="My listings"
      title={title}
      wide
      intro={
        <>
          {max > ACTIVE_LIMIT ? `Your package allows up to ${max} listings at a time.` : `Free: up to ${ACTIVE_LIMIT} listings at a time.`} Or{' '}
          <Link href={other.href} className="text-brand-navy underline">
            {other.label}
          </Link>
          .
        </>
      }
    >
      <ListingForm
        kind={kind}
        values={kind === 'car' ? { sellerName: dealers[0]?.name ?? me.name ?? '', sellerPhone: me.phone ?? '', dealer: dealers.length ? String(dealers[0].id) : 'private' } : {}}
        dealers={dealers.map((d) => ({ value: String(d.id), label: d.name }))}
        ownName={me.name ?? ''}
        makes={makes.map((m) => ({ id: m.id, name: m.name, models: m.models ?? [] }))}
        categories={categories.map((c) => ({ value: String(c.id), label: c.name }))}
      />
    </AccountShell>
  )
}

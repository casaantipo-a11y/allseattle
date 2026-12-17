import { createHash } from 'node:crypto'

import { META_PIXEL_ID } from './meta-pixel'

// Meta Conversions API (client's request, 17.12.2026): Purchase, Lead and CompleteRegistration also go
// from the server, with the same event_id as the browser's event, so Meta counts each once.
// The token lives only in META_CAPI_TOKEN (Vercel env) — never in code or git. Without it nothing is
// sent. META_TEST_EVENT_CODE (Events Manager → Test events) sends everything to the Test events tab
// instead of the live data; remove it when the check is done.
//
// Consent: a server event is sent only when the browser said the visitor accepted cookies (`px_id` in
// a form, `px` in a checkout request) — the server never sees the cookie banner's choice itself.
// Personal data in user_data: email and phone as SHA-256 of the normalised value; fbp, fbc, IP and
// user agent as they are (Meta's rule: those four are never hashed).

const GRAPH = 'https://graph.facebook.com/v27.0'

export type CapiUser = { email?: string | null; phone?: string | null; fbp?: string; fbc?: string; ip?: string; ua?: string }
export type CapiEvent = {
  name: string
  id: string
  /** Unix seconds; now by default. */
  time?: number
  url?: string
  user: CapiUser
  custom?: Record<string, string | number | boolean>
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** Trimmed, lower case, then SHA-256. */
export const hashEmail = (email: string) => sha256(email.trim().toLowerCase())

/** Digits only, no leading zeros, country code included (a bare 10-digit number is a US one), then SHA-256. */
export function hashPhone(phone: string): string | undefined {
  let digits = phone.replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length === 10) digits = `1${digits}`
  return digits.length >= 8 ? sha256(digits) : undefined
}

/** An event id sent by the browser: it is what makes the browser's and the server's event one. */
export const EVENT_ID = /^[A-Za-z0-9_-]{8,80}$/
export const eventIdFrom = (v: FormDataEntryValue | null | undefined) => (typeof v === 'string' && EVENT_ID.test(v) ? v : null)

function cookie(header: string | null, name: string): string | undefined {
  const m = header?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? decodeURIComponent(m[1]) : undefined
}

/** What the request itself tells about the visitor: the pixel's two cookies, IP and browser. */
export function requestUser(req: Request, ip: string): CapiUser {
  const cookies = req.headers.get('cookie')
  return {
    fbp: cookie(cookies, '_fbp')?.slice(0, 200),
    fbc: cookie(cookies, '_fbc')?.slice(0, 300),
    ip: ip === 'unknown' ? undefined : ip,
    ua: req.headers.get('user-agent')?.slice(0, 400) ?? undefined,
  }
}

/** The page the visitor was on (the request's Referer), if it is on this site. */
export const refererOf = (req: Request) => req.headers.get('referer')?.slice(0, 500) || undefined

export function buildPayload(ev: CapiEvent, testCode?: string) {
  const user_data: Record<string, string | string[]> = {}
  if (ev.user.email) user_data.em = [hashEmail(ev.user.email)]
  const ph = ev.user.phone ? hashPhone(ev.user.phone) : undefined
  if (ph) user_data.ph = [ph]
  if (ev.user.fbp) user_data.fbp = ev.user.fbp
  if (ev.user.fbc) user_data.fbc = ev.user.fbc
  if (ev.user.ip) user_data.client_ip_address = ev.user.ip
  if (ev.user.ua) user_data.client_user_agent = ev.user.ua
  return {
    data: [
      {
        event_name: ev.name,
        event_time: ev.time ?? Math.floor(Date.now() / 1000),
        event_id: ev.id,
        action_source: 'website',
        ...(ev.url ? { event_source_url: ev.url } : {}),
        user_data,
        ...(ev.custom ? { custom_data: ev.custom } : {}),
      },
    ],
    ...(testCode ? { test_event_code: testCode } : {}),
  }
}

/** Sends one event. Never throws: a failure is logged and the visitor's request goes on. */
export async function sendCapi(ev: CapiEvent): Promise<void> {
  const token = process.env.META_CAPI_TOKEN?.trim()
  if (!token) return
  try {
    const body = { ...buildPayload(ev, process.env.META_TEST_EVENT_CODE?.trim() || undefined), access_token: token }
    const res = await fetch(`${GRAPH}/${META_PIXEL_ID}/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) console.error(`[capi] ${ev.name} refused: ${res.status} ${(await res.text()).slice(0, 400)}`)
  } catch (e) {
    console.error(`[capi] ${ev.name} failed:`, e instanceof Error ? e.message : e)
  }
}

/**
 * What a checkout request leaves on the Stripe session, so the webhook (no browser there) can send the
 * Purchase later: the visitor's pixel cookies, IP and browser. The caller adds `px_name` (and `px_cat`),
 * what the browser's event is called. Empty when the visitor did not accept cookies.
 */
export function pxMeta(req: Request, ip: string, accepted: boolean): Record<string, string> {
  if (!accepted) return {}
  const u = requestUser(req, ip)
  const m: Record<string, string> = { px: '1' }
  if (u.fbp) m.px_fbp = u.fbp
  if (u.fbc) m.px_fbc = u.fbc
  if (u.ip) m.px_ip = u.ip
  if (u.ua) m.px_ua = u.ua
  return m
}

import { PixelEvent } from './PixelEvent'

/**
 * The Meta Pixel `Purchase` on a page Stripe sends the buyer back to. The success URL carries the
 * plan (`pkg`), the price paid before tax (`v`) and Stripe's session id (`sid`), so the event is sent
 * once per payment (a reload or Back does not repeat it) with the real amount. A page opened without
 * all three — an old link, someone typing ?paid=1 — sends nothing.
 */
export type PurchaseQuery = { pkg?: string | string[]; v?: string | string[]; sid?: string | string[] }
const one = (x: string | string[] | undefined) => (typeof x === 'string' ? x : '')

export function PixelPurchase({ query, category }: { query: PurchaseQuery; category?: string }) {
  const name = one(query.pkg).slice(0, 80)
  const value = Number(one(query.v))
  const sid = one(query.sid)
  if (!name || !(value > 0) || value > 100000 || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sid)) return null
  return <PixelEvent name="Purchase" params={{ content_name: name, ...(category ? { content_category: category } : {}), value, currency: 'USD' }} once={sid} eventId={sid} />
}

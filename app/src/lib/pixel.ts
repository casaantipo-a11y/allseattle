import { readConsent } from './consent'

// Meta Pixel events from the browser (client's spec, 15.12.2026). Nothing is sent without the
// visitor's cookie consent: `fbq` does not exist until MetaPixel loads the base code after
// "Accept", so every call here is a no-op for a visitor who declined or has not chosen.
// No names, emails or phone numbers go into the parameters (Meta's rule, and ours).

type Fbq = (...args: unknown[]) => void
type Params = Record<string, string | number | boolean>

// The base code is added by an afterInteractive script, so an event fired by the first render can
// come a moment before `fbq` exists. For a visitor who accepted, wait for it (up to 5 s).
function whenReady(run: (fbq: Fbq) => void) {
  if (typeof window === 'undefined') return
  const w = window as unknown as { fbq?: Fbq }
  if (w.fbq) return run(w.fbq)
  if (readConsent() !== 'granted') return
  let tries = 0
  const timer = window.setInterval(() => {
    if (w.fbq) {
      window.clearInterval(timer)
      run(w.fbq)
    } else if (++tries > 50) window.clearInterval(timer)
  }, 100)
}

/** A fresh id for an event the server will send too (Conversions API) — only for a visitor who accepted
 *  cookies, so its presence in a request is also the server's proof of consent. The browser and the server
 *  use the same id, which is how Meta counts the event once. */
export const newEventId = () => (readConsent() === 'granted' ? crypto.randomUUID() : null)

/** A standard Meta event: Lead, ViewContent, Contact, CompleteRegistration, InitiateCheckout, Purchase.
 *  `eventId` is the deduplication id shared with the server's copy of the event. */
export const pixelTrack = (event: string, params?: Params, eventId?: string | null) =>
  whenReady((fbq) => (eventId ? fbq('track', event, params ?? {}, { eventID: eventId }) : params ? fbq('track', event, params) : fbq('track', event)))

/** A custom event: ChoosePackage, ListingCreated, NewsletterSignup. */
export const pixelCustom = (event: string, params?: Params) => whenReady((fbq) => (params ? fbq('trackCustom', event, params) : fbq('trackCustom', event)))

/** Go to a payment page a moment after the event, so the browser does not cancel the request. */
export function pixelThenGo(url: string) {
  window.setTimeout(() => {
    window.location.href = url
  }, 200)
}

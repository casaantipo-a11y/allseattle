// The visitor's cookie choice (localStorage — their own preference, it never reaches the server),
// shared by the cookie banner, GA4 and the Meta Pixel.
export const CONSENT_KEY = 'allseattle-consent'
export const CONSENT_EVENT = 'allseattle-consent-change'
export type Choice = 'granted' | 'denied'

export function readConsent(): Choice | null {
  try {
    const v = window.localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

export function subscribeConsent(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener(CONSENT_EVENT, cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener(CONSENT_EVENT, cb)
  }
}

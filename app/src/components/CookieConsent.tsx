'use client'

import Link from 'next/link'
import Script from 'next/script'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { CONSENT_EVENT, CONSENT_KEY, readConsent, subscribeConsent, type Choice } from '@/lib/consent'

// Cookie banner + GA4 with Consent Mode v2 (spec §9; the Meta Pixel, MetaPixel.tsx, waits for the
// same choice). Nothing from Google
// loads until the visitor accepts: before that there is no gtag script on the
// page at all. On accept, consent defaults are declared as granted and GA4 is
// loaded; on decline the choice is remembered and GA4 never loads.
// The choice lives in localStorage — it is the visitor's own preference and
// never needs to reach the server.

export function CookieConsent({ gaId }: { gaId?: string | null }) {
  const choice = useSyncExternalStore<Choice | null | 'unknown'>(subscribeConsent, readConsent, () => 'unknown')

  // While the banner is up it covers the bottom of the page (on a phone ~166px — the
  // footer's links and copyright could not be scrolled into view; client, 19.10.2026).
  // A spacer of the banner's height after the footer gives that room back (+16: since
  // 20.10.2026 the banner is a floating card 16px above the bottom edge — the client
  // chose it over the full-width white bar).
  const banner = useRef<HTMLDivElement>(null)
  const [bannerH, setBannerH] = useState(0)
  useEffect(() => {
    const el = banner.current
    if (!el) return
    const ro = new ResizeObserver(() => setBannerH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [choice])

  const decide = (c: Choice) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, c)
    } catch {
      // private mode: the banner will simply ask again next time
    }
    window.dispatchEvent(new Event(CONSENT_EVENT))
  }

  return (
    <>
      {choice === 'granted' && gaId ? (
        <>
          <Script id="ga-consent" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});
gtag('js',new Date());gtag('config','${gaId}');`}
          </Script>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
        </>
      ) : null}

      {choice === null ? <div aria-hidden="true" style={{ height: bannerH ? bannerH + 16 : 0 }} /> : null}
      {choice === null ? (
        <div
          ref={banner}
          role="dialog"
          aria-live="polite"
          aria-label="Cookie consent"
          className="fixed bottom-4 left-1/2 z-50 w-[min(1000px,calc(100%_-_32px))] -translate-x-1/2 rounded-2xl border border-brand-line bg-white px-6 py-4 shadow-[0_8px_32px_rgba(13,27,42,0.18)]"
        >
          <div className="mx-auto flex max-w-[1376px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="cookie-text m-0 text-sm text-brand-slate">
              We use cookies for analytics and to measure our advertising. They load only if you accept.{' '}
              <Link href="/privacy" className="text-brand-navy underline">
                Privacy Policy
              </Link>
            </p>
            <div className="flex shrink-0 gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => decide('denied')}>
                Decline
              </button>
              <button type="button" className="btn btn-sm" onClick={() => decide('granted')}>
                Accept
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

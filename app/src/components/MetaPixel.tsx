'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { useEffect, useRef, useSyncExternalStore } from 'react'

import { readConsent, subscribeConsent, type Choice } from '@/lib/consent'

// Meta Pixel base code (client's instruction, 15.12.2026). Like GA4 it loads only after the visitor
// accepts cookies; before that there is no Meta script on the page at all, and the <noscript> image
// from Meta's snippet is left out for the same reason (it would load with no consent).
// The base code sends the first PageView; later PageViews are sent here when the route changes,
// because Next's client navigation never reloads the page.
export function MetaPixel({ id }: { id: string }) {
  const choice = useSyncExternalStore<Choice | null | 'unknown'>(subscribeConsent, readConsent, () => 'unknown')
  const pathname = usePathname()
  const first = useRef(true)

  useEffect(() => {
    if (choice !== 'granted') {
      first.current = true
      return
    }
    if (first.current) {
      first.current = false
      return
    }
    ;(window as unknown as { fbq?: (...a: unknown[]) => void }).fbq?.('track', 'PageView')
  }, [pathname, choice])

  if (choice !== 'granted') return null
  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${id}');fbq('track','PageView');`}
    </Script>
  )
}

'use client'

import type { AnchorHTMLAttributes } from 'react'

import { pixelTrack } from '@/lib/pixel'

import { trackClick } from './ViewBeacon'

/** A link whose click is counted for the business (owner's stats, never shown on a public page):
 *  "website" or "call". The link works as a plain link; counting is a beacon on the side. */
export function TrackedLink({ action, bizId, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { action: 'website' | 'call'; bizId: number }) {
  const count = () => {
    trackClick(action, bizId)
    pixelTrack('Contact', { content_name: action === 'call' ? 'Phone click' : 'Website click' })
  }
  return <a {...rest} onClick={count} onAuxClick={(e) => e.button === 1 && count()} />
}

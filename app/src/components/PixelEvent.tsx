'use client'

import { useEffect } from 'react'

import { pixelCustom, pixelTrack } from '@/lib/pixel'

// Sends one Meta Pixel event when a server-rendered page opens. `once` is for events that must fire
// once per thing (a payment): the key is kept in localStorage, so a reload or Back does not repeat it.
export function PixelEvent({
  name,
  custom,
  params,
  once,
  eventId,
}: {
  name: string
  custom?: boolean
  params?: Record<string, string | number | boolean>
  once?: string
  /** The id the server's copy of the event carries (Conversions API), so Meta counts it once. */
  eventId?: string
}) {
  const json = JSON.stringify(params ?? null)
  useEffect(() => {
    if (once) {
      try {
        const key = `pixel-once:${name}:${once}`
        if (window.localStorage.getItem(key)) return
        window.localStorage.setItem(key, '1')
      } catch {
        // storage blocked: send anyway
      }
    }
    const p = JSON.parse(json) as Record<string, string | number | boolean> | null
    if (custom) pixelCustom(name, p ?? undefined)
    else pixelTrack(name, p ?? undefined, eventId)
  }, [name, custom, json, once, eventId])
  return null
}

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
}: {
  name: string
  custom?: boolean
  params?: Record<string, string | number | boolean>
  once?: string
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
    ;(custom ? pixelCustom : pixelTrack)(name, p ?? undefined)
  }, [name, custom, json, once])
  return null
}

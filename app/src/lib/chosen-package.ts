// The package a visitor chose with "Choose …" on /advertise, kept in the browser until it is paid: the way
// to payment goes through login or sign-up (and a confirmation email), and the choice used to get lost on it
// (client, 17.12.2026). It is the visitor's own preference, not tracking: no consent needed, never sent anywhere.
import { useMemo, useSyncExternalStore } from 'react'

const KEY = 'allseattle-package'
const EVENT = 'allseattle-package-change'

export type ChosenPackage = { id: number; name: string }

export function rememberPackage(c: ChosenPackage) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    // private mode: the ?package= in the link still carries it for the next step
  }
  window.dispatchEvent(new Event(EVENT))
}

function parse(raw: string | null): ChosenPackage | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<ChosenPackage> | null
    return v && Number.isInteger(v.id) && typeof v.name === 'string' ? { id: v.id as number, name: v.name } : null
  } catch {
    return null
  }
}

const raw = () => {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(EVENT, cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener(EVENT, cb)
  }
}

/** The remembered package — null on the server and until the browser has read it, so nothing mismatches on hydration. */
export function useChosenPackage(): ChosenPackage | null {
  const value = useSyncExternalStore(subscribe, raw, () => null)
  return useMemo(() => parse(value), [value])
}

export function forgetChosenPackage() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // nothing to forget
  }
  window.dispatchEvent(new Event(EVENT))
}

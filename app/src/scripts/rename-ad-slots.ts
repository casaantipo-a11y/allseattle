/**
 * rename-ad-slots — renames the ad places in the admin to "HOME — A1 · sidebar 1 (300x250)"
 * (page, the client's letter from the price sheet, what and how big; client, 06.12.2026), the
 * names `pnpm seed` gives since then. Only `name` changes; the code, which ties a place to the
 * page, stays. A place whose code is not in the seed's list (one the team added by hand) is left
 * alone and printed. It looks first and changes nothing; with RENAME_SLOTS_YES=1 it saves.
 * Safe to run again.
 *
 * Run (no package.json script, on purpose — one-off):
 *   npx cross-env NODE_OPTIONS=--no-deprecation payload run src/scripts/rename-ad-slots.ts
 * Production: only on the owner's explicit say-so, with Neon's settings read the way
 * scripts/prod.mjs reads them.
 */
import { getPayload } from 'payload'

import { slotName } from '../lib/ad-placements'
import config from '../payload.config'
import { SLOTS } from './seed-phase4'

const log = (m: string) => console.log(`[rename-ad-slots] ${m}`)

async function run() {
  const apply = process.env.RENAME_SLOTS_YES === '1'
  const payload = await getPayload({ config })
  const slots = (await payload.find({ collection: 'ad-slots', limit: 500, depth: 0, pagination: false, sort: 'sortOrder' })).docs
  let changed = 0
  for (const slot of slots) {
    const seeded = SLOTS.find((s) => s.code === slot.code)
    if (!seeded) {
      log(`#${slot.id} ${slot.code} "${slot.name}": not one of the site's places — left alone`)
      continue
    }
    const name = slotName(slot.code, seeded.name, slot.desktopSize)
    if (slot.name === name) continue
    log(`#${slot.id} ${slot.code}: "${slot.name}" → "${name}"`)
    changed++
    if (apply) await payload.update({ collection: 'ad-slots', id: slot.id, data: { name }, depth: 0 })
  }
  log(`${slots.length} places, ${changed} ${apply ? 'renamed' : 'to rename (looking only — RENAME_SLOTS_YES=1 saves)'}`)
}

try {
  await run()
  process.exit(0)
} catch (err) {
  console.error(err)
  process.exit(1)
}

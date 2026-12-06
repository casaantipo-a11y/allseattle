/**
 * seo-category-texts — writes the intro texts of the busiest business categories
 * (src/scripts/data/seo-category-texts.json: slug, name, count, description; Directory SEO,
 * 01.12.2026) into the categories' `description` field, which the category page shows above the
 * list and uses as its Google description. It looks first and changes nothing; with
 * SEO_TEXTS_YES=1 it saves. Only `description` is touched, and a category that already has a
 * different text is left alone (the team's own wording wins) unless SEO_TEXTS_OVERWRITE=1 —
 * except the entry's own earlier version (`replaces`), which is updated.
 * Since 04.12.2026 the texts have paragraphs (blank lines): the first is the intro above the list
 * and the Google description, the rest is shown under the list (BusinessSection.tsx).
 * Safe to run again.
 * SEO_TEXTS_FILE picks another data file: src/scripts/data/seo-category-intros.json (04.12.2026) holds
 * a one-sentence intro for each of the 100 categories that had none — it fills empty ones only.
 *
 * Run (no package.json script, on purpose — one-off):
 *   npx cross-env NODE_OPTIONS=--no-deprecation payload run src/scripts/seo-category-texts.ts
 * Production: only on the owner's explicit say-so, with Neon's settings read the way
 * scripts/prod.mjs reads them.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { getPayload } from 'payload'

import config from '../payload.config'
import { revalidateSite } from './revalidate-site'

const log = (m: string) => console.log(`[seo-category-texts] ${m}`)

// `replaces`: the text this entry supersedes (the 01.12.2026 intro). A category still holding
// exactly that text is ours and gets the new one; any other text is the team's and is kept.
type Entry = { slug: string; name: string; count?: number; description: string; replaces?: string }

async function run() {
  const apply = process.env.SEO_TEXTS_YES === '1'
  const overwrite = process.env.SEO_TEXTS_OVERWRITE === '1'
  const entries: Entry[] = JSON.parse(readFileSync(path.resolve(process.env.SEO_TEXTS_FILE || 'src/scripts/data/seo-category-texts.json'), 'utf8'))
  const payload = await getPayload({ config })
  const cats = (await payload.find({ collection: 'business-categories', limit: 1000, depth: 0, pagination: false })).docs

  let saved = 0
  let same = 0
  let kept = 0
  let missing = 0
  for (const e of entries) {
    const cat = cats.find((c) => c.slug === e.slug)
    if (!cat) {
      log(`no category "${e.slug}" here — skipped`)
      missing++
      continue
    }
    if (cat.description === e.description) {
      same++
      continue
    }
    if (cat.description && cat.description !== e.replaces && !overwrite) {
      log(`#${cat.id} ${e.slug}: has its own text — kept (SEO_TEXTS_OVERWRITE=1 replaces it)`)
      kept++
      continue
    }
    log(`#${cat.id} ${e.slug} (${cat.name}): ${apply ? 'writing' : 'would write'} ${e.description.split(/\s+/).length} words`)
    if (!apply) continue
    // Only `description`; hooks still run, the site's cache is refreshed once at the end.
    await payload.update({ collection: 'business-categories', id: cat.id, data: { description: e.description }, depth: 0, context: { disableRevalidate: true } })
    saved++
  }

  log(`${entries.length} texts: ${apply ? `${saved} saved` : 'nothing saved (looking only)'}, ${same} already in place, ${kept} kept, ${missing} without a category`)
  if (!apply) log('Run again with SEO_TEXTS_YES=1 to save.')
  else if (saved) await revalidateSite(log)
}

try {
  await run()
} catch (e) {
  console.error('[seo-category-texts] failed:', e instanceof Error ? e.message : e)
  process.exit(1)
}
process.exit(0)

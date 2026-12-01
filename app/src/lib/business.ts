import type { Business, BusinessCategory, Media, Package } from '@/payload-types'

// Rules shared by the directory, the business page and the map.

export type BusinessFull = Omit<Business, 'package' | 'categories' | 'cover' | 'logo'> & {
  package?: Package | null
  categories: BusinessCategory[]
  cover?: Media | null
  logo?: Media | null
}

/**
 * The package that is in force today. A business whose `packageExpiresAt` has
 * passed drops to the basic view and loses its priority (spec §5) — without
 * anyone touching it in the admin.
 */
export function effectivePackage(biz: Pick<BusinessFull, 'package' | 'packageExpiresAt'>, now = new Date()): Package | null {
  const pkg = biz.package
  if (!pkg || typeof pkg !== 'object') return null
  if (biz.packageExpiresAt && new Date(biz.packageExpiresAt) < now) return null
  return pkg
}

export type View = 'standard' | 'luxury' | 'premium'

/** Which of the three business-page designs applies. */
export function viewFor(pkg: Package | null): View {
  if (!pkg) return 'standard'
  if (pkg.brandedPage) return 'premium'
  if (pkg.maxProducts > 0 || pkg.priorityPlacement) return 'luxury'
  return 'standard'
}

/** Badge text/class, from the package name so a renamed package still reads right. */
export function badgeFor(pkg: Package | null): { label: string; cls: string } | null {
  if (!pkg) return null
  const v = viewFor(pkg)
  return { label: pkg.name, cls: v === 'premium' ? 'badge-premium' : v === 'luxury' ? 'badge-lux' : 'badge-standard' }
}

/**
 * Directory order (spec §5): every package in force ranks above the free listings
 * (client, 23.11.2026: a Standard business sat among the free ones), packages with
 * priority placement above those without, the more expensive (higher `order`)
 * ahead within each; then the manual `priority`, higher first; then by name.
 */
export function compareBusinesses(a: BusinessFull, b: BusinessFull, now = new Date()): number {
  // Package `order` is 1, 2, 3…; no package (or an expired one) ranks 0.
  const rank = (x: BusinessFull) => {
    const p = effectivePackage(x, now)
    if (!p) return 0
    return (p.priorityPlacement ? 1000 : 0) + Math.max(1, p.order)
  }
  return rank(b) - rank(a) || (b.priority ?? 0) - (a.priority ?? 0) || a.name.localeCompare(b.name)
}

/** A category and everything under it. */
export function withDescendants(categories: BusinessCategory[], rootId: number): Set<number> {
  const ids = new Set([rootId])
  let grew = true
  while (grew) {
    grew = false
    for (const c of categories) {
      const parent = typeof c.parent === 'object' ? c.parent?.id : c.parent
      if (parent && ids.has(parent) && !ids.has(c.id)) {
        ids.add(c.id)
        grew = true
      }
    }
  }
  return ids
}

/**
 * How many businesses each category page lists, by category id: the businesses of the section
 * whose categories include the category or anything under it. The directory's list, its category
 * tree counts, the page's robots and the sitemap all read this one function, so they cannot disagree.
 */
export function countBusinessesByCategory(
  categories: BusinessCategory[],
  businesses: { categories: unknown[] }[],
): Record<number, number> {
  const catIds = (b: { categories: unknown[] }) =>
    (b.categories ?? []).map((c) => (typeof c === 'object' && c ? (c as { id: number }).id : (c as number)))
  const counts: Record<number, number> = {}
  for (const section of new Set(categories.map((c) => c.section))) {
    const inSectionCats = categories.filter((c) => c.section === section)
    const sectionIds = new Set(inSectionCats.map((c) => c.id))
    const inSection = businesses.filter((b) => catIds(b).some((id) => sectionIds.has(id)))
    for (const c of inSectionCats) {
      const ids = withDescendants(inSectionCats, c.id)
      counts[c.id] = inSection.filter((b) => catIds(b).some((id) => ids.has(id))).length
    }
  }
  return counts
}

export const bizPath = (slug: string | null | undefined) => `/biz/${slug ?? ''}`

/**
 * Where a business's page lives: its own subdomain while the package in force includes
 * one, otherwise /biz/{slug} (client, 25.10.2026: the paid subdomain is the address people
 * should see, so links, canonical and sitemap use it and /biz/{slug} redirects there).
 */
export function bizUrl(biz: Pick<BusinessFull, 'slug' | 'subdomain' | 'package' | 'packageExpiresAt'>): string {
  const root = process.env.ENABLE_SUBDOMAINS === 'true' ? process.env.ROOT_DOMAIN : ''
  if (root && biz.subdomain && effectivePackage(biz)?.subdomain) return `https://${biz.subdomain}.${root}/`
  return bizPath(biz.slug)
}

/**
 * A business website with the marks that let its owner see AllSeattle in their analytics:
 * utm_source=allseattle, utm_medium=referral, utm_campaign=<where the link stood>. What the address
 * already carries stays as it is, byte for byte (an existing utm_* key is not overridden; the
 * #fragment stays last).
 */
export function withUtm(url: string, campaign: 'business' | 'car'): string {
  const hashAt = url.indexOf('#')
  const hash = hashAt === -1 ? '' : url.slice(hashAt)
  const rest = hashAt === -1 ? url : url.slice(0, hashAt)
  const qAt = rest.indexOf('?')
  const path = qAt === -1 ? rest : rest.slice(0, qAt)
  const query = qAt === -1 ? '' : rest.slice(qAt + 1)
  const has = new Set(query.split('&').map((p) => p.split('=')[0].toLowerCase()))
  const add = Object.entries({ utm_source: 'allseattle', utm_medium: 'referral', utm_campaign: campaign })
    .filter(([k]) => !has.has(k))
    .map(([k, v]) => `${k}=${v}`)
  if (!add.length) return url
  return `${path}?${[query, ...add].filter(Boolean).join('&')}${hash}`
}

/**
 * A tel: link for a phone typed by a person. Only the first number counts: "206-555-0100 after 5" or
 * "(206) 555-0100 ext. 12" used to dial 20655501005 / 206555010012 (QA 25.11.2026).
 */
export const telHref = (phone: string) => `tel:${(/\+?[\d\s().-]{7,}/.exec(phone)?.[0] ?? phone).replace(/[^\d+]/g, '')}`

export const priceText = (amount: number, currency = 'USD') =>
  amount > 0
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)
    : 'Contact us'

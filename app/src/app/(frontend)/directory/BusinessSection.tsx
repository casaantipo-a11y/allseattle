import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'

import { AdSlot } from '@/components/AdSlot'
import { SeoText } from '@/components/SeoText'
import { ComingSoon } from '@/components/ComingSoon'
import { DropPanel } from '@/components/DropPanel'
import { BizRow, CategoryTree, buildTree } from '@/components/business'
import { Pagination } from '@/components/news'
import { StatsWidget } from '@/components/home'
import { Svg, UI_ICONS } from '@/components/icons'
import { LiveBizSearch } from '@/components/LiveBizSearch'
import type { Section } from '@/collections/BusinessCategories'
import { compareBusinesses, countBusinessesByCategory, withDescendants } from '@/lib/business'
import { categoryHeading } from '@/lib/category-seo'
import { getAllBusinesses, getBusinessCategories } from '@/lib/queries'
import { getViews30, publicViews } from '@/lib/stats'
import { getSiteStats } from '@/lib/queries-phase3'

// One storefront, three sections (spec §5): the Business Directory, Shopping
// and Leisure are the same list of businesses filtered to the categories of
// their section. Layout and CSS are the prototype's directory page
// (styles/directory.css): categories on the left, search and rows in the
// middle, ads on the right.

export const SECTION_META: Record<
  Section,
  { base: string; eyebrow: string; title: string; codePrefix: string }
> = {
  directory: {
    base: '/directory',
    eyebrow: 'Business Directory',
    title: 'Find a Seattle business',
    codePrefix: 'DIRECTORY',
  },
  shopping: {
    base: '/shopping',
    eyebrow: 'Shopping',
    title: 'Shop local in Seattle',
    codePrefix: 'SHOPPING',
  },
  leisure: {
    base: '/leisure',
    eyebrow: 'Things to do',
    title: 'Leisure in Seattle',
    codePrefix: 'LEISURE',
  },
}

// The "Coming soon" card per section, while it has no businesses yet.
const SOON: Record<Section, Omit<Parameters<typeof ComingSoon>[0], 'className'>> = {
  directory: {
    icon: 'store',
    title: 'Seattle businesses are on their way',
    text: 'Restaurants, services, shops and more — local businesses with photos, hours, maps and contacts.',
    lead: 'Own a business?',
    linkLabel: 'Add your business',
    href: '/add-business',
  },
  shopping: {
    icon: 'tag',
    title: 'Shopping deals are on their way',
    text: 'Discounts and offers from Seattle stores, markets and boutiques in one place.',
    lead: 'Run a store?',
    linkLabel: 'Add your business',
    href: '/add-business',
  },
  leisure: {
    icon: 'ticket',
    title: 'Places to go are on their way',
    text: 'Restaurants, bars, venues and things to do around Seattle — with photos, hours and maps.',
    lead: 'Own a venue?',
    linkLabel: 'Add your business',
    href: '/add-business',
  },
}

// The directory lists 10 businesses a page, the client found 20 too many
// (09.10.2026); Shopping and Leisure keep 20.
const PER_PAGE: Record<Section, number> = { directory: 10, shopping: 20, leisure: 20 }

export async function BusinessSection({
  section,
  categorySlug,
  q = '',
  page = 1,
}: {
  section: Section
  categorySlug?: string
  q?: string
  page?: number
}) {
  const meta = SECTION_META[section]
  const [allCategories, allBusinesses, views, stats] = await Promise.all([
    getBusinessCategories(),
    getAllBusinesses(),
    getViews30('business'),
    section === 'directory' ? getSiteStats() : null,
  ])
  const categories = allCategories.filter((c) => c.section === section)
  const sectionIds = new Set(categories.map((c) => c.id))
  const active = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined
  if (categorySlug && !active) notFound()

  const catIds = (b: { categories: unknown[] }) =>
    (b.categories ?? []).map((c) =>
      typeof c === 'object' && c ? (c as { id: number }).id : (c as number),
    )
  const inSection = allBusinesses.filter((b) => catIds(b).some((id) => sectionIds.has(id)))

  // Counts include businesses of child categories (the same function the page's robots and the
  // sitemap use, so a page's "indexable" can never disagree with what it shows).
  const countsById = countBusinessesByCategory(categories, allBusinesses)
  const counts = new Map<number, number>(categories.map((c) => [c.id, countsById[c.id] ?? 0]))

  const scope = active ? withDescendants(categories, active.id) : sectionIds
  const needle = q.trim().toLowerCase()
  // What a search matches: name, summary, address and category names.
  const searchText = (b: (typeof inSection)[number]) =>
    [
      b.name,
      b.summary,
      b.address,
      ...(b.categories ?? []).map((c) => (typeof c === 'object' ? c.name : '')),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  const scoped = inSection
    .filter((b) => catIds(b).some((id) => scope.has(id)))
    .sort((a, b) => compareBusinesses(a, b))
  const found = needle ? scoped.filter((b) => searchText(b).includes(needle)) : scoped

  const perPage = PER_PAGE[section]
  const totalPages = Math.max(1, Math.ceil(found.length / perPage))
  if (page > totalPages) notFound()
  const rows = found.slice((page - 1) * perPage, page * perPage)
  const base = active ? `${meta.base}/${active.slug}` : meta.base

  // The right column's banners inside the list below 1024px, after the first and the second
  // third of the page's rows (the Directory's full page of 10: after 2 and 5, its B2 after 8) —
  // so none lands next to another banner, including Shopping / Leisure's B2 under the list.
  const n = rows.length
  const [adA, adB] = section === 'directory' && n >= 8 ? [2, 5] : [Math.max(1, Math.round(n / 3)), Math.max(1, Math.round((2 * n) / 3))]
  const feedAds = [
    { code: `${meta.codePrefix}_SIDEBAR_1`, size: '300x250' as const, after: adA },
    { code: `${meta.codePrefix}_SIDEBAR_2`, size: '300x600' as const, after: adB },
  ]

  const [intro, ...more] = (active?.description ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  return (
    <main id="content" data-page="directory">
      {/* 16px from the last block (pagination, or Shopping / Leisure's B2 banner) to the
          footer, as on News and Cars (12.10.2026). */}
      <section className="section section--footer-tight">
        <div className="container">
          <AdSlot
            code={`${meta.codePrefix}_TOP`}
            size="728x90"
            mobileSize="320x100"
            className="ad-slot-top"
          />
          {/* Shopping and Leisure sit 8px closer to the banner (client, 09.10.2026). */}
          <div className={`section-head dir-head--${section}${section === 'directory' ? '' : ' section-head--snug'}`}>
            <div>
              <span className="eyebrow">{meta.eyebrow}</span>
              <h1>{active ? categoryHeading(active.slug, active.name) : meta.title}</h1>
            </div>
          </div>

          <div className="dir-layout">
            <aside className="dir-rail dir-rail--left">
              {/* Below 1024 the tree is the "Category" button above the list instead. */}
              <div className="from-1024">
                <CategoryTree
                  tree={buildTree(categories, counts)}
                  base={meta.base}
                  activeSlug={active?.slug ?? undefined}
                  total={inSection.length}
                />
              </div>
              {/* Desktop only (client, 19.10.2026: not on phones and tablets). */}
              <div className="widget dir-cta from-1024-block">
                <div className="widget-head">Add your business</div>
                <div className="widget-body">
                  <p className="muted">Get listed and reach people searching Seattle every day.</p>
                  <Link href="/add-business" className="btn btn-sm btn-block">
                    Add your business
                  </Link>
                </div>
              </div>
            </aside>

            <div className="dir-main">
              <LiveBizSearch
                action={base}
                initialQuery={q}
                label={`Search ${meta.eyebrow.toLowerCase()}`}
                icon={<Svg html={UI_ICONS.search} />}
                items={scoped.map((b) => ({
                  id: b.id,
                  text: searchText(b),
                  node: <BizRow key={b.id} biz={b} sectionCategoryIds={sectionIds} views={publicViews(views, b.id)} />,
                }))}
              >
                {/* Phones and tablets: the categories above the list (client, 19.10.2026) — the
                    left column drops under the whole list there. */}
                <DropPanel className="below-1024" label="Category" current={active?.name ?? 'All'}>
                  <CategoryTree bare tree={buildTree(categories, counts)} base={meta.base} activeSlug={active?.slug ?? undefined} total={inSection.length} />
                </DropPanel>
                {/* Only the first paragraph above the list; the rest of the category's text
                    goes under the page (category texts, 04.12.2026). */}
                {intro ? <p className="muted">{intro}</p> : null}

                {rows.length ? (
                  <div className="biz-list">
                    {rows.map((b, i) => (
                      <Fragment key={b.id}>
                        <BizRow biz={b} sectionCategoryIds={sectionIds} views={publicViews(views, b.id)} />
                        {/* Below 1024 the right column's banners stand inside the list — under it they
                            ended up back to back (client, 19.10.2026). Same places, other position.
                            ("At a glance" is not repeated in the list: the client didn't want it there.) */}
                        {feedAds.filter((a) => a.after === i + 1).map((a) => (
                          <div key={a.code} className="below-1024">
                            <AdSlot code={a.code} size={a.size} mobileSize="320x100" className="biz-infeed-ad" />
                          </div>
                        ))}
                        {/* Directory B2: the strip in the list after the 8th business (client's scheme, 12.10.2026). */}
                        {section === 'directory' && i === 7 && rows.length > 8 ? (
                          <AdSlot code="DIRECTORY_INFEED_1" size="728x90" mobileSize="320x100" className="biz-infeed-ad" />
                        ) : null}
                      </Fragment>
                    ))}
                  </div>
                ) : inSection.length ? (
                  <p className="muted">No businesses match that search yet.</p>
                ) : (
                  // Nothing in the section at all: the "Coming soon" card (client, 20.10.2026).
                  <ComingSoon {...SOON[section]} />
                )}
                {feedAds.filter((a) => a.after > rows.length).map((a) => (
                  <div key={a.code} className="below-1024">
                    <AdSlot code={a.code} size={a.size} mobileSize="320x100" className="biz-infeed-ad" />
                  </div>
                ))}
                {/* Directory B2 is after the 8th business; a shorter page gets it under the list
                    (client, 20.10.2026: it vanished with fewer than nine). */}
                {section === 'directory' && rows.length <= 8 ? (
                  <AdSlot code="DIRECTORY_INFEED_1" size="728x90" mobileSize="320x100" className="biz-infeed-ad" />
                ) : null}
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  base={base}
                  params={needle ? { q } : {}}
                />
                {/* Shopping / Leisure B2: under the list ("other sections" scheme). */}
                {section !== 'directory' ? (
                  <AdSlot code={`${meta.codePrefix}_INFEED_1`} size="728x90" mobileSize="320x100" className="biz-infeed-ad biz-infeed-ad--last" />
                ) : null}
              </LiveBizSearch>
            </div>

            <aside className="dir-rail dir-rail--right">
              <div className="from-1024">
                <AdSlot code={`${meta.codePrefix}_SIDEBAR_1`} size="300x250" mobileSize="320x100" />
              </div>
              {/* "AllSeattle at a glance" between C1 and C2, as in the prototype's directory
                  (client, 12.10.2026) — the same live counts as Home's widget. */}
              {stats ? (
                <div className="from-1024">
                  <StatsWidget stats={stats} />
                </div>
              ) : null}
              <div className="from-1024">
                <AdSlot code={`${meta.codePrefix}_SIDEBAR_2`} size="300x600" mobileSize="320x100" />
              </div>
            </aside>
          </div>
        </div>
      </section>
      {/* The client's SEO text on the section's first page only. */}
      {!active && page === 1 && !needle ? <SeoText section={section} /> : null}
      {/* A category's longer text (paragraphs after the first, split on blank lines) at the
          bottom, in the same quiet block as the section's SEO text — so the businesses stay
          at the top of the page (category texts, 04.12.2026). First page only. */}
      {/* A paragraph written as "## Heading" is a heading (the block's own, phrased the way people
          search; 04.12.2026) — the first one replaces the default "About …". The owners' line under
          the text is code, so its link is real. */}
      {active && more.length > 0 && page === 1 && !needle ? (
        <div className="container seo-text-wrap">
          <section className="seo-text">
            {more[0].startsWith('## ') ? null : <h2>About {categoryHeading(active.slug, active.name)}</h2>}
            {more.map((p, i) =>
              p.startsWith('## ') ? <h2 key={i}>{p.slice(3).trim()}</h2> : <p key={i}>{p}</p>,
            )}
            <p>
              Is your business missing from this list?{' '}
              <Link href="/add-business" className="underline">
                Add it to AllSeattle
              </Link>
              .
            </p>
          </section>
        </div>
      ) : null}
    </main>
  )
}

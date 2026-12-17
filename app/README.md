# AllSeattle — stage 2 (Next.js + Payload CMS)

The live city portal: Next.js 16 (App Router) with Payload CMS 3 embedded in the same app
(`/admin`, `/api`), PostgreSQL, media on Cloudflare R2. The stage 1 prototype (plain HTML,
mock data) lives one folder up and stays deployed on GitHub Pages as the sales demo; its CSS was
ported here unchanged (`src/app/(frontend)/styles/`).

**Status: phases 1–3 done.**

- **Phase 1** — users and roles, media, news (categories, articles, Top news), static pages, site
  settings / header / footer, the header with live Seattle weather and time, the home page and news
  on real data, SEO (metadata, OG images, sitemaps, Google News sitemap, robots, JSON-LD, redirects
  for renamed slugs, on-save revalidation), cookie banner with GA4 Consent Mode v2,
  `seed` / `purge-demo`.
- **Phase 2** — packages with limits (enforced on save with messages like "Standard package allows
  up to 2 categories"), a category tree for three storefronts (`/directory`, `/shopping`,
  `/leisure`, each with `/[category]` pages and search), businesses with automatic geocoding
  (Nominatim, 1 request/second; a failed lookup never blocks saving), promotions, products,
  documents (price lists, certificates), the business page `/biz/[slug]` in three designs
  (Standard / Luxury with tabs and a big gallery / Premium branded: header image, the business's
  colour, no other ads — an expired package falls back to Standard), `/map` (clustered, filtered
  by category), `/advertise` (packages from the database, price 0 = "Contact us", comparison
  table, inquiry form), `/add-business`, subdomains behind `ENABLE_SUBDOMAINS`, and the public
  forms pipeline (zod, honeypot, Turnstile, 5 per IP per hour, Submissions, Telegram + email).

- **Phase 3** — car makes (popular US makes, seeded) and car listings (`/cars` is the prototype's
  page on real data, per spec §13: Directory of enterprises — auto businesses, Luxury, Premium,
  then Standard — a banner, then Cars for sale with the search bar and the model catalog.
  `/cars/[slug]` with Vehicle JSON-LD), jobs with categories
  (`/jobs`: the prototype's work.ua-style board; `/jobs/[slug]` with Google Jobs JSON-LD),
  events with categories (`/events` filtered by today / weekend / month and category,
  `/events/[slug]` with Event JSON-LD, events on `/map`), contests (`/contests/[slug]`: entries
  by first name and age only, parental consent required, "Voting opens soon"), `/weather`
  (the prototype's dashboard on live Open-Meteo data, US AQI, nearby towns), `/share-news`
  (up to 5 photos into Media, the first one to Telegram), global search through
  `@payloadcms/plugin-search` (`/search`, grouped by type, plus suggestions in the banner after
  2 characters), the home page blocks (statistics, jobs, upcoming events, fresh cars, contest),
  the Jobs tab on Luxury/Premium business pages, and the shared listing limit (cars + jobs of a
  business ≤ its package's `maxListings`).

- **Phase 4** — banners. `AdSlots` (every `<AdSlot code>` on the pages, seeded with
  placeholder weekly prices), `Banners` (images checked against the slot sizes ±2px, also at 2x/3x for sharp screens, shown
  between `startAt` and `endAt`, random rotation when several run in one slot, the "Your ad
  here" placeholder otherwise) and `BannerStats` (daily rows, unique `(banner, date)`, atomic
  upsert). Impressions are counted in the browser (≥50% visible for 1s, batched every 10s and
  with `sendBeacon` on leave → `POST /api/banners/impressions`), clicks through
  `GET /api/banners/click/[id]` (302 to the advertiser); bots are not counted. Each banner has
  a "Report" tab in the admin with totals, per-day figures and `Export CSV`
  (`/api/banners/report/[id]`). `/advertise` lists the placements with price and
  Available/Booked. GA4 has been in since phase 1 (after cookie consent, Consent Mode v2).
  The owner's guide is [`ADMIN_GUIDE.md`](ADMIN_GUIDE.md) (Russian).

- **Stage 3, step 1 (14.10.2026)** — site accounts. `customers` is a second auth collection,
  separate from the team's `users`: sign-up at `/account/register` (`/api/account/register`:
  honeypot, Turnstile, 5 sign-ups per IP per hour), email confirmation (`verify`), log in,
  forgot / reset password, profile at `/account`; the header's account icon leads there.
  Customers never reach `/admin` (it lets only `users` in) and are not "logged in" for the
  admin's access rules: `isStaff` in `access/roles.ts` backs `isLoggedIn` and
  `publishedOrLoggedIn`, so a signed-in customer sees no drafts. Email goes through
  `lib/email.ts` — a Payload email adapter on Resend's REST API; without `RESEND_API_KEY` the
  message is printed to the server console (local testing). Payload accepts the auth cookie
  only from browsers (`Sec-Fetch-Site`), so test the cookie session with a browser or that
  header, not plain curl.

- **Stage 3, step 2 (14.10.2026)** — cars and jobs from site accounts, with moderation.
  "Place a listing" (`/cars`) and "Post a job" (Jobs) lead to `/account/listings/new`; the
  account has "My listings" (`/account/listings`: status, views, Edit / Hide / Show again /
  Renew 30 days / Delete) and an edit page per listing. Everything goes through
  `/api/account/listings*` and `lib/listings.ts` (local API, ownership checked in code) — the
  collections' REST write access stays team-only. A new or edited listing is saved as
  `source: user`, `status: pending` (new status, as is `rejected`), `owner`, `expiresAt` +30
  days, and the team gets a Telegram / email notice with the admin link (production: email
  only, to `NOTIFY_EMAIL` — Telegram is not wanted, the user's decision of 17.10.2026). Publishing or
  rejecting it in the admin (with `moderationNote` as the reason) emails the author
  (`hooks/moderation.ts`). Limits: 15 live-or-waiting listings per account (3 until 18.10.2026), 10 sends a day,
  10 photos per car. Photos are scaled to 1600px JPEG in the browser before upload, because
  Vercel caps a request at 4.5 MB (the older `/add-business` and Share-the-news forms send the
  originals and can hit that cap with large phone photos). `viewsCount` on cars and jobs is
  counted by `/api/views` (one per browser session, a plain SQL increment so a view never
  revalidates the page). An expired package (`packageExpiresAt`) now counts as no package in
  `packageOfBusiness`. Migration `stage3_listings_moderation`.

- **Stage 3, step 3 (14.10.2026)** — business accounts. Businesses have `owner` (a site
  account), `moderationNote` and the pending / rejected statuses. `/account/business` lists the
  account's businesses (status, package and its end date); `/account/business/new` registers
  one (up to 3 per account) as Pending review; `/account/business/[id]` edits name, categories,
  summary, description, contacts, socials, opening hours, logo, cover and gallery;
  `/account/business/[id]/offers` adds / edits / deletes promotions and products. Rules: a new
  or not-yet-live business waits for review; once live, the owner's edits go live at once and
  the team gets a notice (a paying business shouldn't vanish from the directory for a day over
  new hours); promotions and products are live at once. Package limits come from the existing
  collection hooks (categories, photos, promotions, product count) and come back as field
  errors; a new business gets the cheapest package's limits. An existing business is handed to
  its owner by the team (Owner field in the admin); an unchanged description keeps its rich-text
  formatting when the owner saves. `/add-business` stays a guest application form; a signed-in
  customer sees "Register a business" instead (checked in the browser, the page stays cached).
  Shared server code for the account's write routes is `lib/cabinet.ts` (auth, daily cap of 10
  saves across cars, jobs and businesses, team notices, photo upload/cleanup); photos uploaded
  from an account are marked `media.uploadedBy`, and only those are deleted when the owner
  removes them — team uploads can be used elsewhere. Migration `stage3_business_accounts`.

- **Stage 3, step 6 (14.10.2026)** — contest voting (done ahead of the Stripe steps, which wait
  for the client's keys). "Vote" on an entry opens a modal: email + Turnstile →
  `POST /api/contests/vote` (honeypot, 10 per IP per hour, one link per 2 minutes) → an email
  with `/contests/vote?token=…`. That page shows the entry and counts the vote only on the
  "Confirm my vote" button (`POST /api/contests/confirm`) — mail scanners open links, they
  don't press buttons. `contest-votes` (team-only read, unique contest + email, the token
  stored as a SHA-256 hash). Voting is open while the contest is Active and today (Seattle) is
  within startAt–endAt; `votingState` in `lib/contest-votes.ts` also gives the card label.
  Counts are one GROUP BY, cached under the `contest-votes` tag, expired on each confirmation.
  Deleting a contest deletes its votes. Migration `stage3_contest_votes`.

- **Stage 3, step 4 (14.10.2026)** — package subscriptions through Stripe, over its REST API
  (`lib/stripe.ts`, fetch, API version pinned; no SDK). `/account/business/[id]/package`: the
  current package, then either "Manage billing" (Stripe's billing portal: cancel, card,
  receipts) or a package choice + an explicit monthly-charge consent → Stripe Checkout
  (`mode: subscription`, the price sent inline from `Packages.priceMonthly`, so there is no
  price sync to run). Packages priced 0 stay "contact us". `/api/stripe/webhook` (signature
  checked on the raw body) handles `checkout.session.completed`, `invoice.paid`,
  `invoice.payment_failed`, `customer.subscription.updated|deleted` → `syncSubscription`
  sets the business's `package`, `packageExpiresAt` = paid period end + 1 day of grace,
  `subscriptionStatus` (active / canceling / past_due / canceled) and `stripeSubscriptionId`;
  cancelling just stops renewal and the package runs out on its date. Owner, moderation note
  and billing fields are hidden from the public REST (`staffOnlyField`). With
  `STRIPE_SECRET_KEY` empty everything says "contact us"; on `/advertise` "Choose …" leads to
  the account only for a priced package with Stripe on. Migration
  `stage3_package_subscriptions`. **To switch it on:** set `STRIPE_SECRET_KEY` and
  `STRIPE_WEBHOOK_SECRET` on Vercel; in Stripe add the webhook endpoint
  `https://<site>/api/stripe/webhook` with the five events above; save the billing portal's
  settings once (Settings → Billing → Customer portal: allow cancel, at period end; no plan
  switching); put real monthly prices on the packages in the admin.
  **Tested against a real Stripe sandbox (15.10.2026)**, events relayed to the local webhook:
  Checkout paid with 4242 → package on; billing portal opens; cancel at period end → canceling;
  a test clock renews (+1 month), a failing card → past_due with the date kept, a new card →
  paid and extended; deleting the subscription → canceled, the package runs to its date; a
  banner place paid → draft banner, the place refused to a second buyer. Found and fixed: the
  package was extended on `customer.subscription.updated` before the period was paid (now only
  a paid latest invoice extends it; the subscription is always re-read from Stripe), and new
  Stripe accounts have **Managed Payments** on by default, which refuses our Checkout (no
  custom text, needs a product tax code): `STRIPE_MANAGED_PAYMENTS=off` turns it off, or leave
  it on and set `STRIPE_TAX_CODE` — the client's choice (Stripe as merchant of record handling
  US sales tax for a fee, or not). Stripe's Adaptive Pricing shows prices in the buyer's
  currency (e.g. UAH from Ukraine); US buyers see USD.
  **Sales tax (17.10.2026):** the client chose Stripe Tax "Basic" (0.5% a transaction) and set it
  up in his account (head office and a Washington sales-tax registration). `STRIPE_AUTOMATIC_TAX=on`
  turns on `automatic_tax` in both Checkouts with a required billing address, prices are
  `tax_behavior: exclusive` (tax on top, as the note under the prices says) and the subscription
  keeps the tax on renewals. Tested in the sandbox (tax set up the same way there): $69 + $7.28
  (10.55%, Seattle) = $76.28. `STRIPE_PORTAL_CONFIGURATION` can name a portal configuration made
  through the API instead of the Dashboard default. The client's live key is a restricted
  `rk_live_` key; its permissions were checked to cover everything the site calls.

- **Stage 3, step 5 (14.10.2026)** — banner places bought online (`lib/ad-billing.ts`). A place
  is one AdSlot code with a price in `lib/ad-placements.ts`. On `/advertise` "Available" leads
  to `/account/ads/new?slot=…` when Stripe is on (else the inquiry form, as before); a row
  that covers several pages ("Other sections") is Available while any page is free and the
  buyer picks the page. Checkout (subscription, metadata `kind=banner`) is refused when the
  place is taken: a paid banner running there, or one bought online and still paid for. The
  shared webhook creates the banner as a draft on the first event (owner, slot, start now,
  `endAt` = paid period end + 1 day; welcome email + team notice), moves `endAt` on with every
  payment and records cancellation. `/account/ads`: the account's places with status ("Waiting
  for your picture", In review, Live until…, Not approved), lifetime views / clicks / CTR from
  `banner_stats`, "Manage billing"; `/account/ads/[id]`: picture(s) at the slot's exact size
  (sent as picked, not scaled — the collection's `checkSizes` reports a wrong size per field),
  name and link → Pending review; the team publishes. Banners: pending / rejected statuses,
  owner, moderation note, subscription fields; `imageDesktop` is required only to publish; the
  public REST shows published banners only. Migration `stage3_banner_places`.

- **Stage 3, launch prep (14.10.2026).** Security pass: customers can't change the account
  email themselves; "forgot password" at most every 5 minutes per account; one document saved
  at most every 30 s (each save notifies the team); `media.uploadedBy` hidden from the public
  REST; the team is told about a double package subscription or a banner place bought twice.
  The older public forms (Share the news, Add your business) now scale photos to 1600px before
  sending too. **Daily reminders** (`lib/reminders.ts`, `/api/cron/daily`, Vercel Cron at 16:00
  UTC in `vercel.json`): an owner is emailed 2–3 days before a car or job comes off the site,
  and before a package set by hand ends; needs `CRON_SECRET` on Vercel (off while empty).
  **Delete my account** (bottom of `/account`, `lib/account-delete.ts`): confirmed with the
  password; refused while a subscription still renews (cancel in "Manage billing" first).
  Deletes the cars and jobs (with photos) and businesses that never went live (with their
  promotions and products); published businesses and banners stay with the owner cleared,
  for the team to decide. Signs out, emails a confirmation, notifies the team.
- **SEO texts (20.10.2026).** Admin → Settings → SEO texts: a heading, a text (an empty line
  = a new paragraph) and an optional Google description per section (Home, News, Directory,
  Shopping, Leisure, Events, Jobs, Cars, Cars Services, Weather, City Map). The text shows at the
  bottom of the section's first page, above the footer (`SeoText`, `.seo-text`; not on category
  pages, page 2+, filters or searches); empty text = nothing shown. The page's Google description
  is the typed one, else the text's first sentence, else the old fixed line (`seoDescription`).
  Filled from the client's AllSeattle_SEO_Texts_English.txt for Home, News, Directory, Events,
  Jobs, Cars (headings ours; the About text was already the About page). Migration
  `20261020_162638_seo_texts` (the generator's R2-column drops removed by hand — see the trap in
  CLAUDE.md).
- **Directory SEO (01.12.2026)** — the owner's rule: no new pages, only the existing directory,
  news and events. Category pages of `/directory`, `/shopping`, `/leisure` (one shared code path,
  `directory/sectionPage.tsx`):
  - **Threshold.** `MIN_BUSINESSES_TO_INDEX = 3` in `lib/category-seo.ts`, the only place the
    number is written. A category lists fewer businesses → `robots: noindex, follow` and it is not in
    `sitemaps/businesses.xml`. The count is what the page lists (children included, free listings
    too): `countBusinessesByCategory` (`lib/business.ts`), cached as `getCategoryBusinessCounts`
    (`lib/queries.ts`, tags `businesses`/`packages`/`business-categories`, one hour). The category
    tree's counts, the robots and the sitemap read the same function. A third business moves a page
    into the index and the sitemap on its own within the hour. Search (`?q`) stays `noindex, follow`.
  - **Title and H1.** `CATEGORY_PHRASE` (`lib/category-seo.ts`, slug → the phrase an American
    searches: "Plumbers", "House Cleaning Services") gives the title "<phrase> in Seattle, WA" (+ the
    site's `| AllSeattle`) and the visible h1 "<phrase> in Seattle". Section pages keep their
    headings; a category without a phrase keeps its plain name (and the twin-name rule). Every
    category has one — **a new category needs its line in the map**, and phrases must stay unique (two
    pages must not share a title).
  - **Intro texts.** Stored in the category's own `description` field (no schema change); the page
    shows it above the list and uses it as the Google description — the first sentence only when the
    whole text is over 160 characters (`metaDescriptionOf`). The 32 texts of the categories that had
    3+ businesses on 01.12.2026 are in `src/scripts/data/seo-category-texts.json`, written by
    `src/scripts/seo-category-texts.ts` (looks only; `SEO_TEXTS_YES=1` saves; keeps a text the team
    wrote unless `SEO_TEXTS_OVERWRITE=1`; one-off, not in `package.json` or `scripts/prod.mjs`).
    Later texts: write them in the admin (Business categories → Description).
    **Longer texts (04.12.2026).** A description may have paragraphs separated by a blank line: the
    first is the intro above the list (and the Google description), the rest are shown under the
    page in the quiet `.seo-text` block with "About <h1 phrase>" (`BusinessSection.tsx`; first page
    and no search only), so the businesses stay at the top. The 32 texts in the JSON now have 2–4
    paragraphs, no prices and no company names (owner, 04.12.2026); each entry's `replaces` holds
    the 01.12 intro, and the script swaps a category still holding exactly that text and keeps any
    other wording. A paragraph starting with `## ` is shown as a heading (each of the 32 has one,
    e.g. "How to choose a cleaning service in Seattle"; none means "About …"), and the block ends
    with a line inviting owners to /add-business.
    **The other 100 (04.12.2026, owner: "the description isn't everywhere").** One sentence each for
    every category that had no description (all sections, Shopping and Leisure included), in
    `src/scripts/data/seo-category-intros.json`; same script with
    `SEO_TEXTS_FILE=src/scripts/data/seo-category-intros.json` — it fills empty descriptions only.
  Second batch (same day): an optional **SEO title** per section (`metaTitle` → the page title,
  `{ absolute }`, without the "| AllSeattle" template — the client's titles carry their own) and an
  **Advertising** tab (block at the bottom of /advertise). Filled for Advertising, Shopping,
  Leisure, Weather, City Map; the client's H1 is the block's heading, the pages' own headings stay.
  Migration `20261020_170551_seo_titles_advertise`.
- **Documents in R2 (20.10.2026).** Price lists and certificates (`documents`) are stored in R2
  under `documents/`, like Media. Before, the storage plugin covered Media only, so on Vercel
  every document upload failed (500: the file went to the read-only disk). Migration
  `20261020_120000_documents_r2` adds the plugin's `_objectkey` and `prefix` columns (written by
  hand with IF NOT EXISTS — locally the plugin is off, so `migrate:create` never sees them).
  Checked on production: JPG/PNG/PDF upload, the R2 link opens, delete.
- **Small audit fixes (7.11.2026).** `src/app/favicon.ico` (16/32/48 px, made from
  `public/brand/favicon.svg`; before, `/favicon.ico` was a 404 — Google and old browsers ask for
  that path). `next.config.ts` sends four headers on every response: `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()` (the map does not locate the
  visitor). No Content-Security-Policy on purpose: Stripe, Turnstile, Google Analytics, OSM tiles
  and R2 would need a long allow-list and a strict one breaks something quietly. `geocodeNote`
  (the internal "address not found" note on businesses and events) is readable by staff only
  (`staffOnlyField`), so `/api/businesses` and `/api/events` no longer show it; no migration.
  **The old address `allseattle.vercel.app`** answered with a full copy of the site (Google saw
  two identical sites). `src/proxy.ts` now sends its *pages* to `NEXT_PUBLIC_SITE_URL` with a 308,
  same path and query, only for that exact host (the `allseattle-xxxx-all-seattle.vercel.app`
  build addresses are left alone). `/api/*`, `/_next` and files with an extension stay outside the
  proxy's matcher on purpose: Vercel Cron calls `https://*.vercel.app/api/cron/…` and, like Stripe,
  does not follow a redirect, so a domain-wide redirect (Vercel → Domains → Redirect to) could
  silently stop the imports and the webhook. If the webhook is still registered on the old
  address it keeps working; moving it to allseattle.org is still worth doing.
- **Automatic import of events and news (29–30.10.2026, branch `feature/auto-import`).** Drafts
  only (one opt-in exception for events, see "Publish immediately" below): nothing imported is
  published or sent anywhere by itself, and no AI is involved (the
  owner dropped the "rewrite with Claude" plan on 29.10 — cost and risk). Collection
  `import-sources` (group "Import", admins write, staff read): name, type (`ticketmaster` /
  `ics` / `rss`), target (`events` / `news`), url, default category (an event or a news
  category, matching the target), enabled, `maxItemsPerRun`, and the read-only last run
  (`lastRunAt`, `lastResult`, `lastError`). Events and News got `origin` (manual / import,
  locked after creation), `importSource`, `externalId` and a unique `(importSource, externalId)`
  index — migration `20261029_171441_auto_import`, applied on Neon by the next deploy (the
  `vercel-build` script runs `pnpm migrate` first). Code in `src/lib/import/`: `http.ts` (every request goes through
  `fetchText`: https only, private hosts and DNS checked, redirects re-checked, 20 s timeout,
  5 MB cap), `text.ts` (all markup stripped to plain text, rich text built from it),
  `ticketmaster.ts`, `ics.ts` + `time.ts`, `events.ts`, `rss.ts` (RSS 2.0 and Atom, no XML
  library), `news.ts`, `run.ts`.
  - **Run.** Two Vercel Crons (the project is on the Pro plan; Hobby allows only daily ones).
    `/api/cron/daily` (16:00 UTC = 9:00 Seattle in summer, 8:00 in winter) sends the reminders,
    then `runDailyImport`: every enabled source, the ones that waited longest first, 50 s in all
    (`maxDuration` 60), the cleanup and the day's one report. One source failing never stops the
    others, and a failing half of the cron never stops the other half (the answer is then 500).
    **News through the day (31.10.2026, owner's request):** `/api/cron/import` (13, 19, 22, 1 and
    4 UTC — with the 16:00 run, every 3 hours from 6:00 to 21:00 Seattle) calls
    `runDailyImport(deadline, { digest: false })`: the news sources only, no cleanup, no report of
    new drafts; only a source starting to fail or recovering is mailed. The hours skip 16 on
    purpose so two imports never overlap (the unique `(importSource, externalId)` index would
    save the data anyway). The morning report counts what the importers made in the last 24
    hours, whichever run made it. Same `CRON_SECRET`. There is no "run now" button: a new or
    fixed source is picked up by the next run of its kind.
  - **Meaning of the limits.** `maxItemsPerRun` is how many items a run *reads* from the source
    (newest / soonest first), not how many it creates, so a second run right after the first
    creates nothing. News: only items from the last 3 days (`NEWS_WINDOW_DAYS`); events: up to 60
    days ahead (`WINDOW_DAYS`). Items outside the window are not counted as skipped.
  - **News drafts** carry the feed's own text, cleaned of HTML, an excerpt cut from it, the link
    to the original in `source`, author "AllSeattle", the source's default category, a cover only
    from a source with "Import pictures" on (below; article pages are never fetched) and `publishedAt` =
    the time the feed gives the story (capped at now; before 31.10.2026 it was the import time,
    which put every morning's drafts at 9:00 AM). It is only the label and the sort key on the
    site: the public queries filter on `status`, not on the date, so a future time does not hide
    a published story. The text belongs to its source: an editor rewrites it, and adds a cover
    where there is none, before publishing. A story whose original link is already on any news item is skipped
    (`duplicate link`) — news.seattle.gov repeats stories of the departments' blogs. A slug that
    is taken gets `-<6 hex of sha1(item id)>`, which keeps it stable between runs.
  - **Cleanup** (end of every run) deletes only imported drafts nobody has saved since
    (`updatedAt` within a second of `createdAt`): news after 14 days; events once their date has
    passed (an upcoming one would simply be imported again). Published and manual items and
    anything an editor saved are never touched.
  - **A deleted draft stays deleted** (30.10.2026, migration `20261030_153107_import_dismissed`,
    one nullable `jsonb` column). The importer only knows what is in the database, so a draft an
    editor deleted looked new again and came back every morning (events for the whole 60-day
    window). `import-sources.dismissed` (hidden in the admin, written by the hook only) now holds
    `{ externalId: time }`: the `afterDelete` hook on News and Events (`lib/import/dismissed.ts`)
    adds the id of a deleted imported item with **one SQL statement** (`jsonb ||`), because
    deleting twenty drafts in the admin runs the hooks side by side and read-then-save would drop
    some. The importers skip those ids (`deleted by an editor` in the skip reasons). The importer's
    own cleanup passes `context.importCleanup` and is not remembered; entries older than 70 days
    are pruned at the end of each run (nothing can come back after the 60/3-day windows).
  - **Overlapping calendars** (1.11.2026). The two Trumba calendars (parks, city-wide) carry the
    same event under the same UID, and "already imported" was kept per source, so each made its
    own draft (the editor saw every event twice). An ICS source now also counts what any other
    ICS source imported or had deleted (`importEvents`). Events from different kinds of source
    (Ticketmaster vs a calendar) are still not compared, unlike news, which is matched by link.
  - **Publish immediately** (7.11.2026, migration `20261107_000506_publish_immediately`: one
    `boolean DEFAULT false` column on `import_sources`). Per source, events only (the admin shows
    it when Target is Events; the news importer never reads it, so news stay drafts). A source
    with it on saves its new events as `published` (`origin` is still `import`). Items are saved
    with `disableRevalidate`; `runDailyImport` expires the `events` tag once at the end of a run
    that published anything (`hooks/revalidate.ts` `expire`, ignored outside Next), and the "Last
    run" text reads "3 new (3 published), 0 skipped". Everything else is unchanged: duplicates,
    the shared ICS "already imported" list and the unique index still apply; an editor deleting a
    published imported event is remembered in `dismissed` like a draft (the hook never looked at
    status); the cleanup deletes only drafts, so published imported events stay (they leave the
    public lists a day after they start). Off everywhere by default; which sources get it is the
    owner's decision (tick it in the admin, no script). Events still import without pictures.
    The morning email reports them as published (see **Email** below). Checked locally (production build, two fixture ICS calendars, the real
    `runDailyImport` inside the server): the "on" source made 3 published events, "off" made 2
    drafts; `/events` listed the 3 at once (cache primed before), the events sitemap went 14 → 17
    URLs with the published ones only, the event page answered 200 with `Event` JSON-LD, a draft's
    page 404; a deleted published event was not brought back (`0 new, 3 skipped`).
  - **Email** to the site-settings notify address (else `NOTIFY_EMAIL`), English, written in
    `run.ts` `mailTeam` (7.11.2026, plan item A3). **Morning run:** "New in the last 24 hours: 30 news
    and 23 events", then one line per type with the count per source ("News: SDOT Blog 2 (1 with a
    picture), …", "Events: Ticketmaster 9 (9 published), Seattle Parks 3"; the numbers are what the
    importers made in the last 24 hours, whichever run made them, read from the database, not from the
    run's own stats), the number of imported drafts waiting for review in all (new and older), the
    reminder to rewrite news text, and the line about old drafts removed. One button per list that
    needs a look: **Review news drafts**, **Review event drafts**, **See the published events** —
    each an admin list already filtered by `origin = import` and `status`, newest first
    (`/admin/collections/news?where[and][0][origin][equals]=import&where[and][1][status][equals]=draft&sort=-createdAt`,
    brackets percent-encoded in the mail; `emailLayout` got an optional `buttons` list, `button`
    is unchanged). What went wrong is one line at the very bottom: "Problems: <source> — <error> ·
    …". **No email when nothing came in and no source is failing or has just recovered.** A source
    is reported when it starts failing (once, again only if the text changes) or recovers ("Working
    again: …"); the news runs through the day (`digest: false`) mail only those two, as a short
    "Problems:" message. If Resend refuses, the error stays in the source's "Last run" block and is
    not repeated. Checked locally with the real `runDailyImport` and fixture feeds, no
    `RESEND_API_KEY` (the mail text is printed): five runs — arrivals with pictures, published and
    draft events and a broken source (all three kinds of line); the same again the next morning (the
    error not repeated); a recovery in a window with no arrivals ("Working again" only); nothing
    arrived and nothing failed (no email, `mailed: false`); a through-the-day run with a failing
    source. The three buttons' links were opened in a headless browser against a production build
    with an admin session: the draft link showed 24 news (the database's 24), the published link 1,
    the unfiltered list 53; events 9 / 1 / 30 — each row of a filtered list has the expected status.
  - **Env.** `CRON_SECRET` (existing), `NOTIFY_EMAIL` / `RESEND_*` (existing),
    `TICKETMASTER_API_KEY` (new, optional — without it the Ticketmaster source reports that).
  - **Sources on production** (the migration creates tables only): `pnpm import-setup:prod`
    (`src/scripts/setup-import.ts`, through `scripts/prod.mjs`) creates the news category
    "City Hall" (slug `IMPORT_NEWS_CATEGORY`, default `city-hall`) and the six sources: Ticketmaster
    Seattle (created **disabled** until `TICKETMASTER_API_KEY` is on the server), the ICS calendars
    `https://www.trumba.com/calendars/parks-recreation.ics` and
    `https://www.trumba.com/calendars/seattlegov-city-wide.ics`, and the news feeds
    `https://news.seattle.gov/feed/`, `https://sdotblog.seattle.gov/feed/`,
    `https://feeds.feedburner.com/wsdotblog`. It needs the event category `IMPORT_EVENT_CATEGORY`
    (default `community`) to exist and never creates one; sources are matched by type and
    address, so a second run changes nothing. `pnpm import-run:prod` is the daily import once, on
    demand, without the customer reminders (up to five minutes; the cron has 50 s and continues the
    rest the next day). `pnpm import-status:prod` is a read-only look: sources, last runs, drafts
    waiting. Ticketmaster's genre → category table (`ticketmaster.ts`) uses the production slugs
    (`concerts-live-music`, `sports-events`, …); `IMPORT_ENABLE_TICKETMASTER=1` with the setup
    script switches that source on once the key is on the server. SPD Blotter (crime news) is
    excluded by the owner.
  - **Parsers and untrusted text** (30.10.2026). A feed is not trusted, and its text runs through
    regexes in one synchronous stretch the run's time limit cannot interrupt, so `text.ts`,
    `rss.ts` and `ics.ts` avoid patterns that rescan the rest of the text from every unclosed
    opening (`[^>]*`, lazy `[\s\S]*?`): a tag never contains `<`, a missing close is looked for
    once, input is cut at 250 000 characters. 160 000 characters of `<br ` used to take 19 s,
    now milliseconds. A plain-date `DTSTART` (all-day event) no longer fails the whole calendar;
    impossible dates are refused instead of rolling over; a bare `<` in text is kept. A source is
    not started with less than 15 s of the budget left (`START_MARGIN_MS`).
  - **News filters and cleaning** (7.11.2026, after the owner deleted ~25 of ~28 drafts a day,
    mostly Fox 13 stories about other states). Checked against what production held: 117 of 163
    imported drafts were deleted, 73 of 100 Fox 13 ones. `region.ts`: a feed whose host is in
    `REGIONAL_ONLY_HOSTS` (now `fox13seattle.com`; no migration, no source ids in code) keeps a
    story only when its title, text or address words name the Seattle area (cities, counties,
    "WA", "Washington" but not "Washington, D.C."). City blogs have no filter. Any feed drops
    `/video/` and `/live-blog/` pages (no article). Both run before the `maxItemsPerRun` cut, so
    the newest N that pass are read. Counted as `filtered`, not `skipped`: the source's "Last
    run" reads "8 new, 0 skipped, 17 filtered". Known miss: a local story with no place word in
    it (e.g. "AG Brown…") is filtered. `text.ts`: `cleanFeedText` removes WordPress's "The post …
    appeared first on …" line and ends a cut text with one "…" (it was `[…]` / `...` on 29 of 30
    stories); `cleanLink` stores the story link without `utm_*`, `fbclid` etc. and `#fragment`.
    No HTTP check of the links: every one of the 186 on file answered 200, and 20 requests per
    source would eat the cron's 60 s. Duplicate stories across sources (about six pairs) are not
    caught.
  - **Import pictures** (7.11.2026, migration `20261107_002759_import_images`: one
    `boolean DEFAULT false` column on `import_sources`). Per news source (the admin shows it when
    Target is News; events never read it). Off everywhere, Fox 13 included: a commercial
    broadcaster's photos are not ours to copy; it is meant for city and agency feeds, and the
    owner ticks it source by source (no script, nothing is switched on by the deploy). The
    picture comes **from the feed only** (`rss.ts` `imagesOf`, best first: `media:content`,
    `enclosure`, the first three `<img>` in `content:encoded`/`description`, `media:thumbnail`;
    de-duplicated, at most 4; a tag whose own `width`/`height` says under 100 px — 300 for a
    thumbnail — is left out, which drops counters and icons, and the real size is checked after
    the download). A WordPress feed carries a
    `-150x150` cut; the original (suffix stripped) is tried first and the cut after it, and the
    cut is refused anyway as too small — a 150 px cover is worse than none. `images.ts`
    `storePicture` tries up to 4 candidates, `http.ts` `fetchImage` fetches each (https, public
    hosts, redirects re-checked, 4 MB, 8 s, JPEG/PNG/WebP by the declared type **and** by the
    file's own first bytes — an SVG or an HTML page sent as `image/jpeg` is refused), sharp
    decodes it (`limitInputPixels` 50 M against decompression bombs), refuses under 640×300,
    scales to at most 1600 px wide and saves a WebP into **Media** (so the card/thumb sizes and
    R2 work as for any upload), `alt` = the title, `credit` = "Photo: <source name>" (the article
    page already shows it as the caption). The draft's `cover` is that Media item. **A picture
    never blocks a story:** any failure is logged (host and reason, not the address) and the
    draft is made without a cover. Budgets: pictures are tried for at most 8 stories per source per
    run, and after 3 stories in a row that gave none (pictures too small, a host that is down)
    the source gets no more that run; an address that failed is not asked again in the run; 12 s
    per story; none started in the last 15 s of the run. One timer covers a request **and** all
    its redirects and the body (the first version restarted it on every hop, so four slow hops
    could outlast the cron's 60 s; `fetchText` had the same flaw). The pictures are fetched only
    for a story that is about to be created, so a second run fetches nothing. A picture is stored
    before its draft: a draft that fails to save deletes it again. "Last run" reads "12 new (3 with a
    picture), …". Checked locally: fixture feeds through a replaced `fetch` (12 stories on an
    "on" source: 3 covers from `media:content`, `enclosure` and a WordPress original, with the
    150 px cut never requested; a plain-http address, a redirect to `127.0.0.1`, an HTML page, an
    SVG sent as a JPEG, a 5 MB file, a 404, a 1 px pixel and a 400 px picture each rejected for
    their reason; the "off" source made no image request; a second run made none), and the real
    feeds: SDOT 2 of 2 stories got a cover (1600 px, ~340 KB), WSDOT 1 of 1 (640×480), news.seattle.gov
    1 of 12 (the rest have no picture in the feed). **Deleting a story takes its picture along**
    (`dropImportedCover`, afterDelete of News, so an editor's "Delete" and the 14-day cleanup
    alike): only the importer's own copy — file `import-…`, credit "Photo: …" — and only when no
    other news item has it as its cover. A Media item an editor reused elsewhere (a business
    image, say) is not looked for. `security-reviewer` also found that `isPrivateIp` let through
    IPv6 forms that carry a private IPv4 (NAT64 `64:ff9b::`, 6to4 `2002::/16`, `::7f00:1`,
    site-local) and `192.0.0.0/24`, `198.18.0.0/15`: IPv6 is now allowed only inside 2000::/3
    minus 6to4, Teredo and the documentation range. Checked with a throw-away script (sixteen
    refused forms, three public ones allowed; four slow redirect hops cut at 3.0 s by a 3 s
    limit; 6 stories with small pictures → 3 requests; one dead address in 5 stories → 1 request;
    a draft that failed to save left no picture; a deleted draft's picture went, one still used
    by another story stayed). Blogger (WSDOT) pictures are often under 640 px and are then
    skipped. Whether the sources' pictures may be used with a credit is the
    client's question to Andrey; until it is answered no source has the box ticked.
  - **Not built / limits.** No Eventbrite, Meetup or HTML scraping; no images for events and none
    from article pages; RSS 1.0 dates
    (`dc:date`) and non-UTF-8 feeds are not read; two runs at once are safe (the unique index and
    a slug retry), but not meant to happen. There is no test runner: it was checked with throw-away
    scripts against the local database (fixture feeds through a replaced `fetch`, mail off).

- **Payment link (16.11.2026, branch `feature/payment-link`).** A business without a site account
  can pay for a package. Admin → Businesses → the **Package** tab has a "Send payment link" block
  (`components/admin/PaymentLink.tsx`): a package (only those with a monthly price; the business's
  current one by default), the client's email (the business's own by default) and a button.
  `POST /api/admin/payment-link` (admin and sales only; 401 without a session, 403 for anyone else,
  site accounts included; JSON from this very host only — a browser's `Origin` or
  `Sec-Fetch-Site: same-origin` is required, so a script without them gets 403) runs `sendPaymentLink`
  in `lib/payment-link.ts`: the same checks as the account's checkout (Stripe on, business exists and
  not rejected, no live subscription, package priced), then **a new token** (24 random bytes,
  base64url — the link of the previous mail stops working), `paymentLinkPackage`, `paymentLinkPrice`
  (what the mail says), `paymentLinkSentTo`, `paymentLinkSentAt`, and mails the client from
  noreply@allseattle.org in the site's mail layout, with a "Pay securely" button to `/pay/<token>` and
  `Reply-To` = the team's address (Site Settings → notify email, else `NOTIFY_EMAIL`). Limits: one
  link per business per minute, 30 links an hour for all businesses together (429); control characters
  are stripped from the subject. If Resend answers with an error the fields go back to what they
  were; if it does not answer at all (a timeout can come after delivery) the link is kept and the admin
  is told to check with the client. These fields are staff-only on read and **write-protected for REST**
  (`create`/`update` access false; the server writes them with `overrideAccess`) — otherwise a stale
  admin form would send the old, empty token back on save.
  `GET /pay/<token>` (`app/(frontend)/pay/[token]/route.ts`) finds the business by token and opens
  a **new** Checkout Session on every visit (a Stripe session lives 24 h, the link in the mail must
  not expire): same session as the account's — `packageSessionParams` in `lib/billing.ts` is
  shared — but with `customer_email` instead of a customer (so no `customer_update`), metadata
  `{ businessId, packageId, via: 'link' }`, `success_url` `/pay/thanks`, cancel → home. Answers 303
  to Stripe; a business already subscribed → 303 to `/pay/thanks`; otherwise 404 "This payment link
  is no longer valid" for an unknown token, a link older than 30 days, a package whose price is no
  longer the one in the mail, or a link whose subscription has ended (the token is cleared when the
  webhook sees that subscription cancelled — send a new link to sell again). HEAD never opens a
  session (mail scanners); GET is limited to 20 per 10 minutes per address (429), counted in the
  memory of one server instance, so it only stops a loop — a Vercel Firewall rate-limit rule on
  `/pay/*` is the real limit and is the owner's to set. The webhook is unchanged in kind:
  `syncSubscription` now copes with no owner — the welcome email goes to the buyer's email from Stripe
  (`customer_details` of the session, else the Stripe customer), with "Manage or cancel your
  subscription: …" when `STRIPE_PORTAL_LOGIN_URL` is set (Stripe's no-code customer-portal login link)
  and otherwise "To cancel, just reply to this email"; the team is told "Package bought via payment
  link: …" (`notifyTeam` takes `{ name, email, phone? }` instead of a Customer), and a second
  subscription for the same business is reported the same way. Two changes to the shared webhook code
  (they apply to purchases from the account too): the package is saved with
  `context.skipPackageLimits` (`enforcePackage` in `Businesses.ts` steps aside), so a business with
  more categories than the paid package allows is still activated and the team gets "Check …: paid for
  a package its card does not fit" instead of Stripe seeing a 500 for a charged client; and
  `welcomeSentFor` (the subscription whose welcome mail went out) stops a repeated
  `checkout.session.completed` from mailing the buyer twice. A subscription bought through a link is
  not tied to a site account or to the Stripe customer saved on one, so the owner's "Manage billing"
  does not open it. Migrations `payment_link` (four columns, one FK, two indexes) and
  `payment_link_hardening` (`payment_link_price`, `welcome_sent_for`); nothing existing changes.
  **Tested (local DB, Stripe test key, mail captured):** 401/403/400/415/429 paths, Origin variants,
  the mail text, `$49.50` and `$99` price lines, the Session ($99.00, `customer_email`, metadata, urls)
  read back from Stripe, a paid subscription with the link's metadata through the signed
  `/api/stripe/webhook` and through `handleStripeEvent` (package, expiry, `active`; welcome mail with
  `Reply-To`; team notice), a repeated event (no second mail), cancel at period end → `canceling`, an
  ended subscription clears the link, an over-limit business paying Standard, a failed card (test
  clock) → `past_due` with the date kept, a renewal (+31 days), a purchase from the account, a banner
  subscription. Not done through Stripe's own Checkout page with a card (no Stripe CLI here; the page
  can be opened from a link and paid with 4242 4242 4242 4242 — see the owner's guide).
  **To switch it on:** optional `STRIPE_PORTAL_LOGIN_URL` on Vercel; a Firewall rate-limit rule on
  `/pay/*`; Stripe → Settings → Public details / Branding should say AllSeattle with its logo, since
  that is what the client sees on the payment page; the migrations run with the deploy.
- **Cars for dealers (22.11.2026).** Before the client's round of car dealers: the left "Car
  catalog" on `/cars` lists **makes** with counts (one column); a chosen make shows its models
  and "← All makes" (a bare "A5" did not say Audi). The Model select reads "Audi A5" while no
  make is chosen. Price from / to are **typed fields** with round suggestions (`PRICE_HINTS`,
  2,000…100,000) instead of 5,000 steps over the listings' own range. In the listing form the
  model is **typed, with the make's models as suggestions**: `canonicalModel`
  (`lib/car-models.ts`) spells a match as on the list ("a5 " → "A5") and keeps any other model as
  typed — in `lib/listings.ts` and in the admin hook of `CarListings` (both used to refuse a model
  that was not on the list; a 2018 Audi A5 could not be listed). Migration
  `20261122_120000_car_makes_and_slot_names` (data only, runs with the deploy): adds Land Rover,
  Porsche, Mini, Mitsubishi, Infiniti, Genesis, Lincoln, Jaguar and other makes plus missing
  models (Audi A5…), never removes; renames `CARS_SIDEBAR_3/4` to "Cars — auto services,
  sidebar 1/2" (they are the right column of `/cars/services`, and "sidebar 3/4" read as
  duplicates of the `/cars` ones in the banner picker). Cars has 8 places in all: 4 on `/cars`
  (B1, B2, C1, C2) and 4 on `/cars/services`.
- **Counters and stats (22.11.2026, branch `feature/stats`).** Our own counters for what the site
  can show an advertiser; GA4 is not used (it loads only after "Accept").
  - **What is counted and where.** `view-stats` (new collection, group Advertising, read-only):
    one row per `(kind, docId, date)` with `views`, unique index on the three; `kind` is plain text
    — `business`, `car`, `job`, or `site` (docId 0, every public page); `date` is Seattle time like
    `banner-stats`. Written only by `POST /api/views` through `lib/stats.ts`: `recordView` is **one
    SQL statement** (a data-modifying CTE) that bumps the lifetime `viewsCount` of a *published*
    business / car / job and upserts today's row, so the two never drift and nothing runs through
    `payload.update` (no hooks, no page rebuild). `recordSiteView` upserts the `site` row. Bots
    (`isBot`) are dropped. `ViewBeacon` (one per browser session) is on the car, job and **business**
    page — `BusinessView` renders both `/biz/[slug]` and the `{sub}.allseattle.org` page, so one
    beacon covers both, and `/api` passes the proxy on a subdomain. `SiteViewBeacon` (in the frontend
    layout) counts a page view per shown page, also after a client-side navigation; not `/admin`,
    `/account`, `/pay`, `/api`. No per-section split: one site series. Numbers are **page views**, not
    visitors; a visitor who disables JS or blocks `sendBeacon`/fetch is not counted; anyone can POST
    the endpoint (as before for cars and jobs), so a number can be inflated on purpose.
  - **Thresholds (one place, `lib/stats.ts`).** `VIEWS_SHOW_MIN = 10`, `REQUESTS_SHOW_MIN = 3`:
    below them the public pages show nothing. Public numbers come from `getViews30(kind)` /
    `getRequests30()` — `unstable_cache`, `revalidate: 3600`, tag `view-stats` (also expired by
    `/api/revalidate`) — so a card is up to an hour behind and a view never rebuilds a page.
    `publicViews` / `publicRequests` apply the threshold on the server; the client components just
    draw what they are given. Shown as "N views in 30 days" on: car rows (`CarsCatalog`), job cards
    (`JobsBoard`), directory rows (`BizRow`, also `/cars/services`) and the business page (the digit
    boxes). **This replaces the business "views this month"**, which printed the lifetime
    `viewsCount` — the seed gave the demo businesses made-up numbers (882, 1420…), so those fields
    are fake on any database that was seeded; the page no longer reads them.
  - **The owner sees exact numbers, no threshold:** `/account/listings` ("N views in 30 days · M in
    all") and `/account/business` ("page views in 30 days · in all · price requests in 30 days"),
    from `viewsByDoc(kind, ids)` / `requestsByBusiness(ids)` (uncached).
  - **"Request a price".** Button under the contacts table of a **paid** business page (a free
    listing has none; client's answers 22.11.2026), in the main column so a phone sees it near the
    top. `components/PriceRequest.tsx` opens the site's modal with `SubmissionForm`
    (`form="price-request"`, a hidden `businessId`; `SubmissionForm` now takes `type: 'hidden'`).
    `lib/forms.ts` → `FORMS['price-request']` goes through `handleForm` unchanged (honeypot → zod →
    Turnstile → 5 per IP per hour → save → notify): name, email **or** phone, message 5–1000
    characters; the business must exist, be published and have a package in force, else 400. Saved as
    a Submission of the new type `price_request` with `business` (relationship, indexed) and
    `businessName`. The team's notice is the usual one (Telegram / `NOTIFY_EMAIL`), with a line "Sent to
    the business: <email> or no email on file". The business gets `lib/price-request.ts`
    `sendPriceRequestMail` (Resend, `emailLayout` escapes every visitor string, subject cut to one
    line, `replyTo` = the visitor's email; phone-only requests say so). No email on the business →
    the team only. A mail failure is logged and never fails the form. Sales (and admin) see
    `price_request` in Inbox → Submissions; a **Rejected** one stops counting.
    Public: "N price requests in 30 days" from 3, never a name, phone, email or text.
  - **`/advertise/stats`** (linked from `/advertise`; the header menu is CMS data and was not touched):
    last 30 days and since counting began — site page views, business page views, price requests,
    banner impressions / clicks / click rate (`getAdvertiserStats`, sums of `view-stats`, `submissions`
    and `banner-stats`; **demo filler banners are included** — the spec said "the sum of BannerStats")
    — plus live businesses, cars and jobs (`getSiteStats`). "Counting since <first day in
    `view-stats`>". Aggregates only. `unstable_cache` and `revalidate` 3600. The look is the site's
    `.section-head`, `.widget` and `.stat-grid`, no new CSS.
  - **Migrations:** `view_stats` (table, indexes, the admin's locked-documents column) and
    `price_requests` (`ADD VALUE 'price_request'` to `enum_submissions_type`, `submissions.business_id`,
    FK set null, index). Both are additive; an enum value is added inside the migration's
    transaction like `newsletter_submission_type` did.
  - **Tested** on the local database (Turnstile test keys, a live Resend key sending to Resend's test
    inbox): two hits on one business the same day → one row with `views` 2 and `viewsCount` +2; a
    bot, an unknown id, a draft and a bad body change nothing; the cards show nothing at 2 and 9
    views and the number at 10; a view older than 30 days does not count; the form's 400 / honeypot /
    bad business / Turnstile with and without a token / 429 on the sixth from one IP; the owner's page
    shows the same numbers as the table; `/advertise/stats` equals the SQL sums. The modal itself was
    not opened in a browser (the form is the same `SubmissionForm` as `/advertise`, and the modal is
    the contest's); a Turnstile key limited to `allseattle.org` should also cover the subdomains, which
    was not checked.

- **Car form for dealers (23.11.2026, branch `feature/dealers`).** Six changes after dealers hit errors
  while presenting; the account's car form (`components/account/ListingForm.tsx`).
  - **Photos upload one by one.** A phone's ten photos made one request over Vercel's 4.5 MB, so the
    form now sends each photo to `POST /api/account/photos` as soon as it is picked (`usePhotos(…, { upload: true })`
    in `photos.tsx`; after `shrink()` to 1600 px, two requests at a time). Each thumbnail shows
    Uploading… / done / an error with **Retry** (not for "too large" or a wrong type — only Remove);
    the save button reads "Uploading photos…" and is off until the last one is done. The form's own
    request carries only the photo ids in `photosKeep`, in the order shown. The route needs a signed-in
    account, takes one JPEG/PNG/WebP up to 10 MB (as `takePhotos` always did) and stores it in Media
    (`uploadedBy` = the account, **`staged` = true**); 60 per 10 minutes and 400 per day per account (429),
    counted in Media (`overPhotoLimit`, `lib/cabinet.ts`) — checked before the photo is stored and
    again right after (by id), so a burst of parallel requests cannot all slip past the first check
    (security review 24.11.2026: 70 parallel uploads now keep exactly 60). A picture over 100 megapixels
    or one that can't be read is refused before it is stored (`photoTooLarge`, header only). Every stored
    file gets a random prefix in its name: two photos named alike uploaded together used to race for the
    same file name and one failed with a 500. `takePhotos(…, { staged: true })` (car form
    only; the business and ad forms are unchanged) accepts an id that is not on the listing already only
    if that Media row is the account's own **and still staged** — so another account's id, a photo of
    another listing or a made-up id is refused ("A photo is no longer available — please add it again"),
    and the 1–10 check stays on the server. After a good save `settlePhotos` clears `staged` (and sets
    the alt text from the title); after a failed save the photos stay staged, so the form can send the
    same ids again. **Cleanup:** `/api/cron/daily` runs `dropStalePhotos` (`lib/staged-photos.ts`) —
    deletes Media that is `staged`, has an `uploadedBy` and is older than 24 hours, 100 at a time until
    none are left (or 25 seconds are used); one that a car listing
    does hold (the release after a save failed) is released instead of deleted. Nothing else is ever
    deleted. Migration `20261123_205342_media_staged` (one `boolean DEFAULT false` column and an index;
    existing rows are `false`, so none is ever touched). Checked locally: ten 8 MB photos in a browser →
    ten requests of ~0.9 MB, saved with all ten in the chosen order; another account's ids, an unknown
    id, none, eleven and a photo already on a listing refused; the cleanup removed an old staged photo
    and kept a fresh one, an old plain upload and an old one held by a listing.
  - **Errors are shown, not just flagged (23.11.2026).** After a failed check (the browser's or the
    server's `fieldErrors`) the form jumps **instantly** (`behavior: 'auto'`) to the first field with an
    error and focuses it (`focusFirstError`, `components/account/fields.tsx`); `.field` has
    `scroll-margin-top: var(--header-height) + 16px` (`business.css`), so it stops under the sticky
    header (measured 16px under it at 375 and 1440). The photo block of an invalid field is framed red like
    the inputs (`.field.invalid button.photo-picker-box`). The message at the top names the fields:
    "Please fix: Photos, Price." (`fixMessage`, in the order of the form's own `CAR_LABELS` /
    `JOB_LABELS`); an error with no field (a limit, a lost connection) scrolls to the message instead.
    The scroll margin applies to every `.field` on the site (harmless where nothing scrolls to it), the
    red frame only to the account forms' button picker; only the car and job form call `focusFirstError`.
    Checked in a browser at 375 and 1440: an empty form (focus on Make), only photos missing (focus on
    the picker, red frame), a server-side error (a year of 1900 → focus on Year), a failed upload
    (error line, Retry, then ready).
  - **Seller / dealer (23.11.2026).** An account that is the **Owner** of a **published** business (client, 24.11.2026:
    not one waiting for review) gets a **Seller** field in the car form: *Private seller* or the business (default: the
    business; on edit the saved value). Choosing a business fills "Your name" with its name while that
    field is empty or still holds the account's name or a business name (a name typed by hand is left
    alone). No business → no field. Server (`lib/listings.ts` `parseDealer`, `dealerChoices`): `dealer`
    = `private` → null; an id → must be one of the account's businesses (or the dealer already on the
    listing, so a team-set dealer survives an edit); not sent → unchanged. The package limit
    (`withinListingLimit('dealer')`, car listings and jobs together) comes back as the Seller field's
    error with the package's text plus a line on what to do; the form asks first
    (`listingLimitMessage`, `hooks/listingLimit.ts`, the same count the hook uses), before any photo is
    stored, so a refused save costs no uploads. `withinListingLimit` now reads a `null`
    dealer as "no dealer" (it used to fall back to the old one, so moving a car **out** of a full
    business was checked against that business). The car page already shows "Sold by <business>" with a
    link for a published dealer (admin cars too) — unchanged; the catalog row shows no seller for any
    car — unchanged. Checked locally (account that owns a business, one that does not): create as the
    business, another account's business / a junk value / an unknown id refused, edit with the field
    absent / Private / business / a team-set dealer, a full business (5 of 5) → error on Seller, Private
    unaffected, a car leaving a full business; in the browser at 375 and 1440 the options, defaults, name
    follow-up and the error with focus on Seller.
  - **Daily limit (23.11.2026).** `overDailyLimit` (`lib/cabinet.ts`): documents (cars, jobs, businesses)
    an account has saved in 24 hours, **10**, or **50** when the account is the Owner of at least one
    **published** business (`DAILY_SENDS_BUSINESS`; a pending business does not count). The error text
    is the same. `ACTIVE_LIMIT` (15 live or waiting listings) is unchanged. Note the count is of
    documents changed, so the business itself and every edited listing count once. Checked locally with
    two accounts: 9 / 10 documents without a business (allowed / limited), 10, 48 + the business, 50 with a
    published business (allowed, allowed, limited), and a pending business (limited at 50).
  - **15 free listings (25.11.2026, client: "15 машин бесплатно" was promised to the dealers).**
    `FREE_LISTINGS = 15` (`hooks/listingLimit.ts`) is a floor under the business limit: a business
    without a package (counted as the cheapest, Standard, 5) or on Standard may link 15 cars + jobs;
    Luxury (50) and Premium (100) raise it. The account limit follows: `accountLimit` (`lib/listings.ts`)
    is `ACTIVE_LIMIT` (= 15) or the `maxListings` of a **paid** package of a published business the
    account owns, whichever is higher; the account pages show that number. The Standard column on
    `/advertise` still says 5 — the client keeps Standard for other kinds of business.
  - **One look for car titles (23.11.2026).** A title is always `year make model` and the model is put in one
    look, whoever saves it — `normalizeModel` (`lib/car-models.ts`) in the account's save and in the
    `normalizeTitle` beforeChange hook of `car-listings` (so the admin too; a title typed by hand there is
    replaced). A model on the make's list is spelled as on the list ("cr-v" → "CR-V"); any other: a word
    with a digit in capitals ("a5" → "A5", "2d" → "2D"), the abbreviations `AWD FWD RWD 4WD 4X4 2D 4D V6 V8
    SE LE XLE LX EX EX-L GT GTI GTS SRT RS AMG TRD SR SR5 SXT SL SLT LT LTZ XL XLT ST SS RT R/T SV HD LTD TDI EV
    PHEV` in capitals, the rest a capital first letter and small ("ROGUE" → "Rogue"); the parts of
    "f-150" and "r/t" one by one. "a5 sport" → "A5 Sport", "challenger r/t plus shaker coupe 2d" →
    "Challenger R/T Plus Shaker Coupe 2D", "f-150 xlt" → "F-150 XLT". The slug is not changed by this (slugs
    are lower case already); a slug that does change keeps its old one in `slugHistory` and the old URL
    answers 308 (checked: an admin slug change → `/cars/<old>` → 308 to the new one). The makes themselves are
    not touched: in the local database only BMW and GMC are in capitals; production is not checked (read-only:
    `SELECT name FROM car_makes WHERE name = upper(name)` in Neon's SQL editor).
    **`pnpm normalize-titles`** (`src/scripts/normalize-car-titles.ts`) fixes the listings that exist: it only
    looks and prints "was → will be" until `--apply` is added (`pnpm normalize-titles --apply`; production:
    `pnpm normalize-titles:prod`, `… --apply`; the package script ends with `--` so `payload run` hands the flag
    on, and `scripts/prod.mjs` passes the rest of the command line along). It writes with SQL — no hooks, no
    mail, `updatedAt` stays, so the owners' daily count is not touched — and then asks the site to drop its
    caches. Checked locally: dry run (11 of 32 to change, nothing saved), `--apply` (11 saved, `updatedAt`
    unchanged), a second run 0 to change.
  - **UTM marks and clicks (23.11.2026).** The business's website links on its page — the "Website" row and
    the "Visit website" button of `BusinessView` (so `/biz/<slug>` and `<sub>.allseattle.org` alike) — go to
    `<site>?…&utm_source=allseattle&utm_medium=referral&utm_campaign=business` (`withUtm`, `lib/business.ts`:
    the address's own query and `#fragment` stay as written, byte for byte; a `utm_*` key the address
    already has is not overridden). `tel:` and `mailto:` are untouched, so are the social links. The car page
    has no outside link for the dealer (its "Sold by" goes to the business page on this site), so there is
    nothing to mark there; `withUtm` already takes `'car'` as the campaign for when there is. **Clicks:**
    `TrackedLink` (`components/TrackedLink.tsx`, a plain `<a>` plus `trackClick`) on "Website" and "Call"
    (the phone row, the "Call" button, and the free listing's "Call"); `POST /api/views` takes
    `{kind: 'business-website' | 'business-call', id}` and `recordClick` (`lib/stats.ts`) upserts today's row
    of `view-stats` under that **kind** (the table's `kind` is plain text, so no migration; the clicks are in
    `views`). Same protection as the views: bots (`isBot`) are dropped, **one count per browser session** for
    each action and business (`sessionStorage`), only a **published** business takes a click (the INSERT
    selects from `businesses`), a bad body is a 400; anyone can still POST it on purpose. Never shown on a
    public page; the owner sees "N website clicks · M calls in 30 days" next to the page views in
    `/account/business` (`viewsByDoc('business-website' | 'business-call', ids)`). `/advertise/stats` is
    unchanged (it sums the kinds `site` and `business` only). Checked locally with a normal browser UA in a
    headless browser: the links' `href`, two clicks on Website and one on Call in one session → 1 and 1 on the
    owner's page (a second session → 2 and 2), nothing on the public page, curl with its own UA not counted,
    an unknown business id inserted nothing, `withUtm` on eight addresses (no scheme path, `?` alone,
    `%20`/`+`, `#a?b`, a `utm_*` of their own, different case).

## Local development

Requirements: Node.js 20.9+ and pnpm (`npm i -g pnpm`). No Postgres install needed.

```bash
cp .env.example .env          # set PAYLOAD_SECRET (any long random string)
                              # and SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
pnpm install
pnpm db                       # terminal 1: local PostgreSQL on 127.0.0.1:5433 (data in ./.pgdata)
pnpm seed                     # terminal 2: admin user + demo content from the prototype
pnpm dev                      # http://localhost:3000, admin at /admin
```

On Windows, `start-local.cmd` (double-click) opens the database and the production build
(`pnpm start`, needs a prior `pnpm build`) in two windows and then the browser; close both
windows to stop.

In development Payload updates the database schema automatically. When you change a collection,
also create a migration for production: `pnpm migrate:create <name>` (commit `src/migrations/`).

The local cluster is UTF-8 (`initdbFlags` in `scripts/db.mjs`), like Neon. Until 16.10.2026 it
took the Windows codepage (WIN1251 here) and refused text such as "café" with error 22P05; that
database was copied into a UTF-8 one built by `pnpm migrate`, and the old one is kept in the same
cluster as `allseattle_win1251`. A migrated database carries `media._objectkey` (R2 only); locally,
without R2, `pnpm dev` then asks to drop it ("Accept warnings and push schema?") — the column is
empty there, so it was dropped by hand. If `pnpm dev` routes `/api/...[id]` calls to Payload's
"Route not found", or `pnpm build` stops on `.next/dev/types/validator.ts`, the dev cache is
corrupt: move `.next/dev/types` aside and restart.

Checks before every commit: `pnpm typecheck`, `pnpm lint`, `pnpm build` (the build needs the
database running).

Useful scripts:

| Script | What it does |
|---|---|
| `pnpm db` | local PostgreSQL (embedded, no install) |
| `pnpm seed` | admin user, demo news with photos (`isDemo`), settings, header, footer, placeholder pages. Safe to re-run |
| `pnpm purge-demo` | deletes everything marked `isDemo` after typing `DELETE` (`PURGE_DEMO_YES=1` skips the question). **Not on production as it stands (03.11.2026):** 9 of 10 news categories, 127 of 132 business categories, all 9 job categories and 318 pictures there are marked `isDemo` too, and the live news and businesses use them |
| `pnpm hide-demo` | takes the demo filler off a live site without deleting it: `isDemo` banners that link to a `*.vercel.app` address (a 404) and `isDemo` car listings become Draft; `isDemo` banners that lead to a real website lose the mark. Looks first; `HIDE_DEMO_YES=1` saves. `:prod` variant |
| `pnpm clean-invisible` | removes invisible characters (U+2060, U+FFFC, U+200B, U+FEFF — what an AI chat adds after a link) from the news title, excerpt, source and text. Looks first; `CLEAN_INVISIBLE_YES=1` saves. `:prod` variant. The News collection strips them on every save anyway (`hooks/stripInvisible.ts`) |

`seed` and `purge-demo` run outside Next.js, so at the end they call `POST /api/revalidate` on
`NEXT_PUBLIC_SITE_URL` (guarded by `PAYLOAD_SECRET`) to drop the site's cached data; if the site
isn't running there is nothing to refresh.
| `pnpm generate:types` | regenerates `src/payload-types.ts` after changing collections |
| `pnpm migrate` / `pnpm migrate:create` | run / create database migrations |

## Meta Pixel (15.12.2026)

The client's ad pixel (`AllSeattle.org Pixel`, ID in `src/lib/meta-pixel.ts`, `META_PIXEL_ID` overrides it).
Andrey's instruction is a Google Doc "AllSeattle Meta Pixel"; the rules it sets: events only after the
server confirms, no names / emails / phones in parameters, load only after cookie consent.

- **Consent**: the choice lives in `src/lib/consent.ts` (shared by the banner, GA4 and the pixel). `MetaPixel.tsx`
  (in the layout) adds the base code only after "Accept" and sends a `PageView` on every route change;
  the snippet's `<noscript>` image is left out on purpose (it would load without consent).
- **Events**: `src/lib/pixel.ts` (`pixelTrack`, `pixelCustom`) — a no-op until `fbq` exists. Lead on
  `/add-business` (`business-registration`, with the package name) and "Place an ad" (`ad-inquiry`) and Contact
  on "Request a price" are in `SubmissionForm.tsx` (`trackSent`), after the server's OK. `ViewContent` on
  `/advertise` (`PixelEvent`), `ChoosePackage` (`ChoosePackageLink`), `CompleteRegistration` (`AccountForm`),
  `InitiateCheckout` (`PackagePicker`, `AdForms`, 200 ms before the redirect), Contact for phone / website
  clicks (`TrackedLink`), `ListingCreated` (`ListingForm`), `NewsletterSignup` (`NewsletterWidget`).
- **Purchase**: the Stripe success URLs carry `pkg`, `v` (price before tax) and `sid={CHECKOUT_SESSION_ID}`;
  `PixelPurchase` on `/account/business/[id]/package?paid=1`, `/account/ads?paid=1` and `/pay/thanks` sends it
  once per `sid` (localStorage). It is a browser event: a buyer who declined cookies, or closed the tab before
  the return, is not counted. A server-side Conversions API call from the webhook would count every payment but
  needs a token from the client's Events Manager — not done.
- **Beyond the doc**: a banner place bought online also sends `InitiateCheckout` / `Purchase` with
  `content_category: 'banner'`, and an owner adding a business in the account sends the same `Lead` as the form.
- **Conversions API** (17.12.2026, `src/lib/meta-capi.ts`): Purchase (Stripe webhook, `reportPurchase` in
  `lib/billing.ts`), Lead (`handleForm`: business-registration, ad-inquiry) and CompleteRegistration
  (`/api/account/register`) also go from the server. The token is only `META_CAPI_TOKEN` (Vercel env, never in
  code); `META_TEST_EVENT_CODE` sends everything to Events Manager → Test events instead of live data (remove it
  after the check). Both unset = nothing is sent. **Same `event_id`** on both sides: the browser makes a UUID
  (`newEventId`, only for a visitor who accepted cookies) and sends it as `px_id`; for Purchase it is the Stripe
  session id (`sid`). **Consent** is the presence of `px_id`, or of `px` in a checkout request (the session's
  metadata then carries `px_*`: fbp, fbc, IP, user agent, event name); a payment-link checkout has none, so no
  server Purchase there. user_data: email and phone as SHA-256 (normalised), fbp, fbc, IP, user agent as they are.
- **Chosen package** (17.12.2026): "Choose …" on /advertise goes to `/account/business?package=ID` and remembers it
  in localStorage (`lib/chosen-package.ts`); `ChosenPackageNotice` on My business leads on to payment (or to
  registering a business first), the package page preselects it (`?package=` or the memory), and BusinessForm's
  done panel links to payment. Cleared on the page after a payment.
- **Privacy Policy** (CMS content, edited on production 15.12.2026 with the client's OK): the Meta Pixel is named in
  what we collect, how we use it, who we share with (Meta Platforms), cookies and choices; "Last updated" moved to Dec 15.
  A fresh seed has only the placeholder, so repeat this text on any new database.

## Environment

All variables are listed in `.env.example` and validated at startup (`src/env.ts`) — a missing
required one stops the app with its name. Required: `DATABASE_URL`, `PAYLOAD_SECRET`,
`NEXT_PUBLIC_SITE_URL`. Everything else turns a feature on when set (R2, Telegram, Resend,
Turnstile). **No domain is hard-coded anywhere**: every absolute URL (canonical, sitemap, OG,
JSON-LD) is built from `NEXT_PUBLIC_SITE_URL`.

## Deploying: Vercel + Neon + Cloudflare R2

1. **Neon** — create a project (Postgres 17), copy the pooled connection string → `DATABASE_URL`.
2. **Cloudflare R2** — create a bucket, enable its public access (r2.dev or a custom domain), and
   an API token with read/write to that bucket. Set `S3_ENDPOINT`
   (`https://<account-id>.r2.cloudflarestorage.com`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
   `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` (the bucket's public base URL). Without these, uploads
   would go to the serverless filesystem and disappear — R2 is required on Vercel.
3. **Vercel** — import the GitHub repository and set:
   - Root Directory: `app`
   - Build Command: leave the default — Vercel runs the `vercel-build` script, which applies
     pending migrations and then runs `next build`
   - Environment variables: everything from `.env.example`; `NEXT_PUBLIC_SITE_URL` = the
     production URL (the `*.vercel.app` one until the domain is chosen), a new long
     `PAYLOAD_SECRET`.
4. Deploy, then seed once from your machine against Neon with `pnpm seed:prod`
   (`pnpm purge-demo:prod` removes the demo content again) — it reads
   `DATABASE_URL` from `.env.neon.local`, the `S3_*` from `.env.r2.local`, and
   `PAYLOAD_SECRET`/`SEED_ADMIN_*` from `.env.vercel.local` (all gitignored), and refuses to run
   unless the database is Neon. Don't `source` those files in a shell: the Neon URL contains
   `&`, which the shell treats as "run in background", so `DATABASE_URL` silently falls back to
   the local one.

**Current setup (01.10.2026).** The repository belongs to a friend's account, so Vercel can't
import it from GitHub. Deploys go from this machine instead: `npx vercel deploy --prod` in `app/`
(the project is `allseattle` under the `mijckela-4959` Vercel account, live at
https://allseattle.org — the first address, allseattle.vercel.app, now redirects its pages there —
region `pdx1` from `vercel.json`, next to the Neon database in
AWS us-west-2). `.vercelignore` keeps local env files, the local database and local uploads out
of the upload. Schema push (dev mode) only runs against a local database (`push` in
`payload.config.ts`), so Neon changes through migrations alone.
5. Open `/admin`, log in with the seeded admin, change the password, fill in **Site settings**
   (GA4 ID, Search Console verification, email, socials).
6. In Google Search Console add the site and submit `/sitemap.xml` and `/news-sitemap.xml`.

When the domain is chosen: add it in Vercel, change `NEXT_PUBLIC_SITE_URL`, redeploy.

## How it fits together

- `src/collections`, `src/globals` — the Payload schema. Access by role (`src/access/roles.ts`):
  **admin** everything, **editor** news/pages/header and news tips, **sales** businesses,
  categories, promotions, products, banners and business/ad inquiries. Only admins
  change package prices and limits.
  The admin UI is English with Russian available per user (account settings → Language); in Russian all warnings and error messages (the `validation` and `error` groups) stay English (client, 19.10.2026). The browser's language is ignored — `src/proxy.ts` drops `Accept-Language` on `/admin`, so the login page is English even in a Russian browser; the per-user choice (cookie `payload-lng`) still wins. Site settings → Contacts → socials has Instagram, Facebook and X (migration `20261019_152002_site_socials_x`).
- Public content has `slug`, `status` (draft/published), `isDemo`, an SEO tab, and a hidden
  `slugHistory`: renaming a slug keeps the old URL working as a permanent redirect.
- `src/lib/queries.ts` — every public read, wrapped in `unstable_cache` with a tag. Payload
  `afterChange` / `afterDelete` hooks (`src/hooks/revalidate.ts`) expire those tags, so a saved
  article appears on the site at once; pages are ISR otherwise.
- Rich text (one Lexical config for every `richText` field, `payload.config.ts`): a fixed toolbar
  over the text (the inline one alone made editors think links couldn't be added) and a
  **"Sponsored link"** checkbox in the link drawer, stored in the link node's `fields.sponsored`
  (JSON, no migration). `components/RichText.tsx` adds `rel="sponsored"` to such links next to
  Payload's own `noopener noreferrer`; `href` with its UTM parameters is untouched (paid articles,
  27.11.2026). A new toolbar or link feature needs its client entry in `admin/importMap.js` —
  added by hand here, since a local `generate:importmap` drops the R2 upload handler.
- `src/app/(frontend)` — the site. Prototype markup and CSS for everything that existed in stage 1;
  Tailwind (theme + utilities only, no reset, in cascade layers) for the new parts.
- `src/scripts` — `seed.ts` / `seed-businesses.ts` read the prototype's `js/mock-data/*.js` and
  `img/` directly. Demo businesses get coordinates from neighbourhood centres, not geocoding.
- Directory order (`src/lib/business.ts`): packages with priority placement first, higher package
  `order` ahead (Premium, then Luxury), then the other paid packages (Standard), then the free
  listings (client, 23.11.2026); within each, the manual `priority` (higher first), then name. The
  package in force is decided at render time, so an expired one drops without anyone touching it.
- Forms: `src/lib/forms.ts` + `POST /api/forms/{business-registration|ad-inquiry}`; the REST API
  itself refuses to create submissions. Notifications (`src/lib/notify.ts`) never block saving.
- Search: every document of news, businesses, cars, jobs and events gets a row in the `search`
  collection (`src/search.ts`) with its URL, a type and a short text; drafts stay indexed with
  `isPublished: false` and are filtered out, so un-publishing hides them at once.
- `MEDIA_DIR` (optional) moves local uploads to another folder — handy for a throwaway test
  database that must not touch the real `./media`.
- Leaflet only runs in the browser: `components/map/MapClient.tsx` loads it with `ssr: false`; pins
  are CSS divIcons (`styles/business.css`).

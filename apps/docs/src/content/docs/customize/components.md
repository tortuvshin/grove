---
title: Components
description: Grove's UI ships as a shadcn registry installed into your src/. You own the files. grove update reconciles upstream changes without overwriting local edits.
---

Grove pages are plain Astro pages in your project. The data engine (`prepareDirectory`, generated JSON, Zod schemas) is owned by `@grove-dev/core`. The UI ships from the **`@grove` registry** — a [shadcn registry](https://ui.shadcn.com/docs/registry) of feature-level items — that `grove init` installed into your `src/`. There is no `@grove-dev/astro/components/X.astro` import path in v1 — every component lives in your repo, and `grove update` keeps it in sync with upstream changes without overwriting what you edited.

This split is deliberate: data and presentation evolve at different speeds, and consumers should be able to fork the UI freely without touching engine packages.

## Where the components live

After `grove init`, your `src/` has the full structure the registry ships — `components/`, `layouts/`, `lib/`, `styles/`, **and** `pages/`. Pages are registry-shipped like everything else: `grove init` gives you a fully routable site (home, browse, record detail, taxonomy, collections, submit, about, contributors, 404) with one sample record in it, not just a component library you have to build pages around yourself.

`grove init` also writes a `components.json` at the project root that maps the `@grove` namespace to the hosted registry (`https://withgrove.dev/r/{name}.json`). That file is what lets the standard shadcn CLI add or restore individual items later; the files themselves are grouped into registry blocks, one per feature — see [Registry items](#registry-items) below.

```
src/
├── components/
│   ├── ui/         # primitives — button, badge, breadcrumb, empty-state, filter-drawer, page-header, search-field
│   ├── grove/      # domain UI + page-level compositions — project-card, hero, directory-browse, taxonomy-list, …
│   └── site/       # site chrome — theme-toggle, featured-badge
├── layouts/        # base-layout, header, footer, container, seo, section-header
├── pages/          # home, browse, record detail, taxonomy, collections, submit, about, contributors, 404 — same update rules as everything else here
├── lib/            # UI-local helpers (classnames, icon-kinds, icon-registry, live-filters)
└── styles/         # system.css
```

Pages import from local paths:

```astro
---
import ProjectCard from "../components/grove/project-card.astro";
import BaseLayout from "../layouts/base-layout.astro";
import Button from "../components/ui/button.astro";
---
```

If you change a file in `src/`, Grove does not touch it. The next `grove update` will tell you a new version is available but will not overwrite yours — see [grove update](/reference/cli/#grove-update).

## Registry items

The registry groups its files into 12 feature-level items plus `default`, which inlines all of them. Each item declares its files' targets under `src/` and depends on the other `@grove/*` items it imports from, so `npx shadcn@latest add @grove/<item>` pulls in everything the item needs.

| Item | What it ships |
|---|---|
| `@grove/ui` | UI primitives — `button`, `badge`, `breadcrumb`, `empty-state`, `filter-drawer`, `page-header`, `search-field` — plus `lib/classnames.ts`, the class builders that keep server-rendered and client-rebuilt controls byte-identical. |
| `@grove/shell` | The document shell every page renders inside: `base-layout`, `header`, `footer`, `container`, `section-header`, `seo`, `theme-toggle`, `powered-by`, and `styles/system.css` (design tokens, light/dark theme, Tailwind theme). |
| `@grove/project-card` | The canonical record card every listing surface renders through — `project-card`, `card-grid`, `card-icon`, the brand-mark `icon` component, and `lib/icon-kinds.ts` + `lib/icon-registry.ts`. |
| `@grove/taxonomy` | Browse-by-category, -stack, and -license: `categories/`, `stacks/`, and `licenses/` routes (the `/licenses/` index groups licenses into permissive, copyleft and network copyleft), the `next-steps` row, the shared `taxonomy-list` body (the browse engine scoped to the term, so it depends on `@grove/browse`), and the `stack-grid` / `category-grid` the home page also renders. |
| `@grove/collections` | Collections: the `collections/` index and detail routes, `collection-directory` (the index page), `collection-page`, `collection-tile` (the card on the index and under "Related"), the entry parts `entry-avatar` / `entry-chips` / `entry-metrics`, and `collection-teaser` + `collection-index` + `collection-card` for the home-page teaser. `collection-row` still ships but no page uses it. |
| `@grove/home` | The landing route (`pages/index.astro`) with `hero`, `hero-proof` (press mention, contributors and stars), `why-this-exists`, `pipeline-strip`, `record-section` (trending / new / established), `contributors-grid`, `original-collection`, and `final-cta`. |
| `@grove/browse` | The list/discovery page and its paginated routes (`[slug]/index`, `[slug]/page/[page]`, `[slug]/page/cards`, `[slug]/page/records.json.ts`) with `directory-browse`, `directory-browse-view`, `directory-index-client`, `refine-panel`, `filter-group-menu`, `filter-options`, `smart-lens-tabs`, `index-row`, and `pagination`, plus `lib/live-filters.ts` (the tested URL, history-session, and label logic behind live filtering). |
| `@grove/record` | The per-record route (`[slug]/[recordSlug]`) with `record-layout`, `record-header`, `record-sidebar`, `editorial-summary`, `record-relations`, `related-records`, `table-of-contents`, `markdown-body`, `language-breakdown`, and `site/featured-badge`. |
| `@grove/submit` | `pages/submit.astro` and `submission-client` — a three-step form: fetch a repository, fill in the details (with the submitter's GitHub username), check a live preview and checklist, open one pull request. |
| `@grove/about` | `pages/about.astro` — the narrative about route, overridable from `content/pages/about.md`. |
| `@grove/contributors` | `pages/contributors.astro` — "Added by the community" (records per `submittedBy`) and the full contributor grid. |
| `@grove/not-found` | `pages/404.astro` — the on-brand fallback with a search form pointing at the browse page. |
| `@grove/default` | Every file above, inlined, so the whole site installs in one step. This is what `grove init` installs and what `grove update` diffs against. |

The per-component tables below describe the same files, grouped by directory.

## Components (`packages/registry/default/components/grove/`)

Domain UI components rendered by Grove's pages. Each accepts a view-model-shaped prop and renders pure presentation — no taxonomy, ranking, or normalization logic lives in the component.

| Component | Purpose |
|---|---|
| `project-card.astro` | The canonical record card — logo (or an initials tile), name, owner/repo, description, the optional `card.signals` row (license, platforms, reviewed, "Replaces X"), stack/star/updated footer. With `card.updated: "stale"` the date only shows as a warning once it is old. Every listing surface renders through it; see [`card`](/reference/config/#card). |
| `card-grid.astro` | The responsive three-column grid host for card children. |
| `index-row.astro` | Thin `project-card` adapter for the browse page. (`collection-row.astro`, the old collection-page adapter, is unused.) |
| `card-icon.astro` | Small metadata glyphs (star, clock, curated check, arrow) shared by card components. |
| `icon.astro` | Stack/platform/brand mark: resolves `/icons/{stacks\|platforms\|brands}/<name>.svg`, renders `color` as `<img>` and `mono` as a CSS mask. Props `name`, `category`, `kind`, `size`. |
| `record-layout.astro` | The record detail page body: header, relations, article with its right rail (Install and facts, then the table of contents), related records and metadata panels. Slots: `header`, `afterHeader`, `rail`, `afterBody`, `related`, default. Props: `verdictInHeader`, `factsInRail`, `related`. See [Record page](#record-page). |
| `record-header.astro` | Identity header at the top of a record detail page: logo (the record's own, else the owner avatar unless `card.ownerAvatar: false`, else initials), name, one pill row (activity, review state, the category by its taxonomy name, curation labels, "Submitted by @login" linking to the configured contributors page), description, the main verified install and the other install options, source and homepage links (the homepage carries `ref`), a fact strip and the verdict. Slots: `badges`, `actions`, `verdict`, `media`, `facts`. |
| `record-sidebar.astro` | Repository, freshness, ecosystem and source panels on the record detail page, ending with the Featured-on badge card. |
| `record-relations.astro` / `related-records.astro` | "Alternative to Notion, Miro" with a "Sources" disclosure (evidence type, quote, link, date checked), and the related-records row on a record page. Similar records rank by shared tags, then stack and platforms, then category; weak matches are left out, and with no collection, sibling or close match the block renders nothing. `related-records` takes optional `heading` (an h2 over the block), `moreLink` (`{ href, label }`, e.g. "More Notes apps" to the category page) and `featuredLimit` (cap on "Featured in" chips). |
| `record-section.astro` | Generic lens-style section wrapper used on the home page. |
| `hero.astro` | Home banner with stats, search, quick filters, and CTAs; `eyebrow`, `after-search` (under the search box, replaces the quick filters) and `proof` slots. |
| `hero-proof.astro` | `variant="pill"`: the newest `site.press` mention for the hero eyebrow. `variant="row"`: contributor faces, repository stars and the mention under the CTA. |
| `stack-grid.astro` | Browse-by-stack grid for the home page and `/stacks/`. Optional `heading` and `lede` replace "Browse by stack" and the line under it. |
| `category-grid.astro` | Browse-by-category grid for the home page and `/categories/`. Optional `heading` and `lede` replace "Browse by category" and the line under it. |
| `contributors-grid.astro` | Avatar grid with optional contribution counts. |
| `original-collection.astro` | Legacy lineage card with stars/forks/contributors. |
| `collection-directory.astro` | The `/collections/` page: a legend of the two kinds, the featured editor's-picks collection, then a grid of `collection-tile`s. |
| `collection-page.astro` | One collection: header band, picks or ranked grid, sticky outline rail, body, "How we picked", FAQ, related cards. Stacks, tags and licenses show by their taxonomy names. Pass `refreshedAt` (an ISO date) and a live view's header says "Refreshed &lt;date&gt;" instead of the review date. |
| `collection-tile.astro` | A collection as a card — kind pill, title, takeaway, entry faces, review date. Takes a tile from `getCollectionTiles`. |
| `entry-avatar.astro` / `entry-chips.astro` / `entry-metrics.astro` | An entry's icon, tag chips, and stars / last push / license row (GitHub's license placeholders are hidden). |
| `collection-card.astro` / `collection-index.astro` / `collection-teaser.astro` | The home page's collections teaser. |
| `final-cta.astro` | End-of-page "Know an X that belongs here?" CTA. |
| `markdown-body.astro` | Renders pre-sanitized record body HTML. |
| `language-breakdown.astro` | Code-composition bar + legend for the record detail sidebar. |
| `editorial-summary.astro` | The notes block on the record detail page ("Why it's listed", "Best for", "Watch out for"): what the header verdict did not show. Titled "Editorial summary", or "Listing notes" on an unreviewed record. |
| `table-of-contents.astro` | Collapsible TOC in `<nav aria-label>` with scroll-spy (`aria-current="location"`) and smooth scroll. |
| `directory-index-client.astro` | Client controller for the browse page (filter, sort, paginate, chips). Filters apply live. With a `scope`, the record index is narrowed to it before anything else, and the scope never becomes a chip, a facet, or a URL parameter. Changes made while a popover or the drawer is open share one history entry, and the result count is announced through a debounced polite live region. |
| `submission-client.astro` | Submit-form client — GitHub fetch, repository card, live preview, checklist and step states, record draft. |
| `refine-panel.astro` | Facet dropdowns used by the browse page. Every change applies at once and the popover stays open. There is no Apply button. |
| `filter-group-menu.astro` / `filter-options.astro` | Single facet dropdown + checkbox list. |
| `pagination.astro` | Previous/Next + windowed page list. |
| `powered-by.astro` | "Powered by Grove" inline SVG attribution. |
| `smart-lens-tabs.astro` | Horizontal curated lens tabs (server-rendered). With `lensIds`, a sort chosen in the sort select keeps "All" current and survives a tab switch; tab filtering lenses, not orderings. |
| `why-this-exists.astro` | Three-point "why" section with icons. |
| `directory-browse.astro` | Browse page shared by the unfiltered and paginated routes: the page header, lens tabs and submit call to action around `directory-browse-view`. |
| `directory-browse-view.astro` | The browse engine's body — search/sort, facets, active-filter chips, results grid, pagination, and the client controller. Takes an optional immutable `scope` (e.g. `{ stacks: ['flutter'] }`) and the `pathPrefix` its URLs live on, which is how taxonomy pages get filters in their own query string. A scoped list is one page long. |
| `taxonomy-list.astro` | Shared body for the three taxonomy pages (`stacks/[name]`, `categories/[name]`, `licenses/[name]`) — the visible breadcrumb (`breadcrumbs` from `getTaxonomyPageModel`, matching its JSON-LD), heading, an `intro` slot above the list, the scoped `directory-browse-view` (or an empty state for a term with no records), and the `next-steps` row. |
| `next-steps.astro` | "Keep exploring" row at the foot of index and term pages: browse all, collections (when the site has any), submit. Pass `items` to replace them. |
| `pipeline-strip.astro` | Optional "how this site works" home-page section — source file → build → published outputs. Sample record is illustrative, not live data. |

## Primitives (`packages/registry/default/components/ui/`)

Stateless, presentation-only primitives. Use them in any consumer page or in your own components.

| Component | Purpose |
|---|---|
| `badge.astro` | Span-based status pill with six semantic variants. |
| `breadcrumb.astro` | Visible trail (`<nav aria-label="Breadcrumb">`); the last item is the current page. Pass the same items as the page's BreadcrumbList JSON-LD. |
| `button.astro` | `<a>` or `<button>` with class via `buttonClass()`. |
| `empty-state.astro` | "Nothing here" block with optional recovery link. |
| `filter-drawer.astro` | Mobile filter surface built on `<dialog>`, with a sticky "Show N results" button that closes the sheet and moves focus to the results. |
| `page-header.astro` | Eyebrow + h1/h2 + description block. |
| `search-field.astro` | Search input with magnifier icon, clear button, `/` shortcut. |

## Site chrome (`packages/registry/default/components/site/`)

| Component | Purpose |
|---|---|
| `theme-toggle.astro` | Three-mode (light/dark/system) switcher button. |
| `featured-badge.astro` | "Maintainer? Add the badge" card with Markdown and HTML snippets — see [Attribution and credit](/customize/attribution/). |

## Layouts (`packages/registry/default/layouts/`)

| Layout | Purpose |
|---|---|
| `base-layout.astro` | Document shell — `<head>`, theme-init, Header/Footer, GA4 (page views and `data-event` clicks). |
| `container.astro` | Width-constrained wrapper using `--grove-container`. |
| `header.astro` | Sticky brand, nav with menu panels (`children`, or `menu: "collections"` filled from the collection files) and the current section marked, primary Submit, repo button, theme toggle. The inline nav shows from `lg`. Below `lg`, a Menu button opens a panel with the nav, Submit, a "&lt;repo&gt; on GitHub" link and the theme toggle, and the inline repo button and theme toggle are hidden. Header search: add `src/components/site/header-search.astro` (it receives `directoryPath`, the browse page) and the header renders it at the start of its right-hand group on every page — a quick-find button with its own `<script>`, for example. No file, no change. A `search` slot replaces the header-search component. |
| `footer.astro` | Four-column grid + copyright bar. |
| `section-header.astro` | Eyebrow + heading + description block. |
| `seo.astro` | `<title>`, OG, Twitter, JSON-LD emission. A noindex page (and the 404 page) emits no canonical link; `canonical` overrides that. |

## Record page

The record route only loads the models and renders `record-layout`.
Change the page by filling slots instead of forking the components, so
`grove update` keeps reaching them:

```astro
<RecordLayout detail={detail} context={context}>
  {/* Your own header, with its slots filled. */}
  <RecordHeader slot="header" detail={detail} factsHiddenFrom="lg">
    <span slot="badges">Beta</span>
    <a slot="actions" href="#compare">Compare</a>
    <MyScreenshots slot="media" shots={detail.screenshots} />
  </RecordHeader>
  <MyNotice slot="afterHeader" />
  <MyRailCard slot="rail" />
  <MyComparison slot="afterBody" />
</RecordLayout>
```

| Slot | Where |
|---|---|
| `RecordLayout` `header` | Replaces the default `RecordHeader`. If your header leaves out the verdict, pass `verdictInHeader={false}` so the notes block lists every note. |
| `RecordLayout` `afterHeader` | After the header and relations, before the article. |
| `RecordLayout` `rail` | In the right rail, after Install and the facts, before the table of contents. |
| `RecordLayout` `afterBody` | After the article, before related records. |
| `RecordLayout` `related` | Replaces the related-records block. To keep it and only change its copy, use the `related` prop instead. |
| `RecordHeader` `badges` / `actions` | Appended to the pill row / the action row. |
| `RecordHeader` `verdict` / `media` / `facts` | Replace the verdict, the screenshots, the fact strip. |

| `RecordLayout` prop | What it does |
|---|---|
| `verdictInHeader` | Default `true`. Set `false` when your header leaves out the verdict, so the notes block lists every note. |
| `factsInRail` | Default `true`. Set `false` when your header shows the fact strip on every screen size (no `factsHiddenFrom`), so the facts appear once and the rail starts with Install. |
| `related` | `{ heading?, moreLink?, featuredLimit? }` for the related-records block, e.g. `{ heading: "Explore similar apps", moreLink: { href: "/categories/notes/", label: "More Notes apps" }, featuredLimit: 3 }`. The block still renders nothing when the record has no collection, sibling or close match. |

```astro
<RecordLayout
  detail={detail}
  context={context}
  factsInRail={false}
  related={{ heading: "Explore similar apps", moreLink: categoryLink, featuredLimit: 3 }}
>
  <RecordHeader slot="header" detail={detail} />
</RecordLayout>
```

What the page shows comes from `getRecordDetailModel`:

- **Status.** The activity pill pulses only while the repository is
  active; an archived one gets a static warning pill. Curation labels
  read as visitor copy ("Trending", "Established" — set them with
  [`recordPage.curationLabels`](/reference/config/#recordpage)), and
  "Trending" never shows on an archived or quiet repository.
- **Review state.** A record whose `curation.reviewed` is not `true`
  shows "Listed, not yet reviewed" and its notes are titled "Listing
  notes" (`recordPage.unreviewed`).
- **Verdict.** The header shows the first best-for lines, why it's
  listed and the first caveat, with "and N more" linking to the rest in
  the notes block. No line appears twice.
- **Facts.** Stars, last commit, latest release, license (with an
  "open core" or "+N more" qualifier from `licenseModel` and
  `licenses`) and first commit. On large screens they sit in the rail
  with the install links; below that, in the header.
- **Install.** Only channels marked `verified: true`; never the
  repository. A channel with `primary: true` leads; otherwise stores and
  package managers, downloads, self-hosting, then a hosted web app
  (`recordPage.install.preferLocal`).
- **Table of contents.** Below `lg` it comes before the article as a
  closed dropdown; on `lg` it sits in the rail after Install and facts.

## Overriding a component

Three patterns, in increasing order of how much you take on:

### 1. Edit the file directly (most common)

Open `src/components/grove/project-card.astro`, change whatever you want, save. The next `grove update` will report `! locally modified — preserved` and never overwrite.

### 2. Subclass it (preserve the upstream version)

If you want both your version and the upstream version side-by-side, copy the file to a new path (e.g. `src/components/grove/my-card.astro`), edit it, and update the page import.

### 3. Add a new component without touching the registry

Drop a new `.astro` file under `src/components/grove/` (or any other directory), then `import` it from a page. The registry has no opinion about what you add; `grove update` only reconciles the files it shipped.

## What if I want to go back to the upstream version?

Two tools, for two different jobs.

To reset one item to upstream — say, throw away your card edits — use the shadcn CLI with `--overwrite`. It rewrites every file that item ships (and its `@grove/*` dependencies), no questions asked:

```bash
npx shadcn@latest add @grove/project-card --overwrite
```

To bring the whole site up to date while keeping your edits, use `grove update`:

```bash
grove update --check --diff   # preview what changed upstream, write nothing
grove update          # apply upstream, but only to files you haven't edited
```

Files you have edited are flagged `locally modified` and never overwritten. Either way, run `grove update` afterwards so the lockfile reflects what's on disk.

## What if I add a component the registry doesn't ship?

Nothing. The registry tracks only what it ships. New files under `src/` are yours and stay yours forever.

## What if I only want part of the registry?

Every item is installable on its own. In a bare Astro project with a `components.json` like the one `grove init` writes and a tsconfig `@/*` path alias, `npx shadcn@latest add @grove/browse` installs the browse page and the `shell`, `project-card`, and `ui` items it depends on — no React, no `shadcn init`. `npx shadcn@latest view @grove/home` previews an item's files before installing.

## See also

- [Registry and consumer-owned source](/concepts/registry/) — mental model and `grove update` algorithm.
- [Theme](/customize/theme/) — overriding design tokens and the dark variant.
- [Pages](/customize/pages/) — how pages compose components and consume server view-models.

---
title: grove.config.ts
description: Every field in the space's grove.config.ts, with type, default, and a worked example.
---

`grove.config.ts` is the single source of truth for a Grove space.
It is loaded by the CLI (via `jiti` so you can use TypeScript
without a build step) and consumed by the renderer to know which
blueprint to use, which integrations to enable, and where to find
data files.

This page documents every field, every default, and shows both a
**minimal** and a **full** config.

## Minimal config

The smallest viable config. `grove init` writes a fuller one (tagline,
description, URL, a nav, theme and four browse facets).

```ts
// grove.config.ts
import { defineConfig } from "@grove-dev/core";

export default defineConfig({
  blueprint: "project-directory",

  site: {
    name: "My Space",
  },

  integrations: { github: false },

  browse: { facets: ["category", "tags"] },
});
```

That is enough to run `grove check`. The default theme and paths
are used.

## Full config

A fuller config showing the common optional fields; see the field
reference below for the rest.

```ts
// grove.config.ts
import { defineConfig } from "@grove-dev/core";

export default defineConfig({
  // The blueprint: which record kind this space accepts.
  // V1: "project-directory" | "resource-hub" | "ecosystem-map"
  blueprint: "project-directory",

  site: {
    name: "Open Apps",
    tagline: "Production-ready open-source applications.",
    description:
      "A curated, health-aware directory of open-source apps.",
    url: "https://openapps.example.com",
    repoUrl: "https://github.com/example/open-apps",
  },

  analytics: {
    googleAnalyticsId: "G-XXXXXXXXXX",
  },

  // Index only pages someone wrote or reviewed (default: "all").
  seo: {
    recordIndexPolicy: "editorial-and-reviewed",
    collectionIndexPolicy: "editorial",
    taxonomyIndexPolicy: "editorial",
  },

  nav: [
    { label: "Home", href: "/" },
    { label: "Browse", href: "/projects/" },
    { label: "About", href: "/about/" },
    { label: "Submit", href: "/submit/" },
  ],

  footer: {
    columns: [
      {
        heading: "Discover",
        items: [
          { label: "Browse", href: "/projects/" },
          { label: "About", href: "/about/" },
        ],
      },
      {
        heading: "Project",
        items: [
          { label: "Source", href: "https://github.com/example/open-apps", external: true },
        ],
      },
    ],
    copyright: "Open Apps contributors",
    license: "Content under CC BY-SA 4.0.",
  },

  submission: {
    eyebrow: "Project submission",
    title: "Suggest an open-source project",
    description: "Generate a record, review it, and open a pull request.",
    good: ["Public source and a clear license"],
    avoid: ["Duplicates and marketing-only pages"],
  },

  routes: {
    directory: "projects",
    item: "project",
  },

  labels: {
    singular: "project",
    plural: "projects",
  },

  browse: {
    facets: ["category", "stack", "platform", "tags"],
    defaultSort: "recently-updated", // or "best-overall", ...
  },

  // Listing cards: an optional signal row and when to show the date.
  card: {
    signals: [],       // "license" | "platforms" | "reviewed" | "replaces"
    updated: "always", // or "stale" | "never"
  },

  integrations: {
    // Either a boolean (enable/disable GitHub integration)
    // or a partial object (enable specific sub-features).
    github: {
      metadata: true,    // gates `grove sync github`
      contributors: false, // gates `grove sync contributors`
      health: true,      // derive health into the sync cache during `sync github`
    },
  },

  sync: {
    // A cache entry with no successful API sync in this many days (or a
    // failure newer than its last success) resolves as status "unknown".
    github: { maxAgeDays: 14 },
  },

  theme: {
    radius: "soft",          // "none" | "soft" | "round"
    density: "comfortable",  // "compact" | "comfortable" | "spacious"
    containerWidth: "72rem",
  },

  contributors: {
    showContributionCount: true,
  },

  audit: {
    baseUrl: "http://127.0.0.1:4321",
    pages: [
      { path: "/", type: "home", label: "Home" },
      { path: "/projects/", type: "directory", label: "Projects" },
    ],
  },

  readme: {
    title: "Open Apps",
    showBadge: true,
    showToc: true,
    showBrowseLink: true,
    entryLinkTarget: "homepage",
  },

  paths: {
    dataDir: "data",
    contentDir: "content",
    recordsDir: "data/records",
    pagesDir: "content/pages",
    bodiesDir: "content/records",
    publicDir: "public",
    taxonomyDir: "data/taxonomy",
    generatedDir: "data/generated",
    health: "data/health.yml",
    githubCache: "data/cache/github",
    decisions: "data/decisions.yml",
    overrides: "data/overrides.yml",
  },
});
```

## Field reference

### `blueprint`

**Type:** `"project-directory" | "resource-hub" | "ecosystem-map"`
**Default:** `"project-directory"`

The schema accepts all three values, but only `"project-directory"`
is supported today. Determines the record kind (`project` /
`resource` / `entity`) and the schema. See
[Record schema](/reference/record-schema/).

### `site`

**Type:** `object` (required; `name` is required, others optional)

| Field | Type | Default | Description |
|---|---|---|---|
| `name` | `string` | required | The site's display name. Shown in titles, headers, OG tags. |
| `tagline` | `string` | `"A growing community knowledge site."` | One-sentence tagline. Shown in the hero. |
| `description` | `string` | `undefined` | Longer description. Used for `<meta name="description">` and `llms.txt`. |
| `url` | `string` (URL) | `undefined` | The canonical site URL. Used in `sitemap.xml` and OG tags. |
| `repoUrl` | `string` (URL) | `undefined` | The space's GitHub repo URL. Used in the "view source" link and PR templates. |
| `logo` | `string` | `undefined` | Header and footer logo, a path under `public/`. Also the structured-data Organization logo when `organization.logo` is unset — unless it is an SVG, which is never emitted there. |
| `favicon` | `string` | `undefined` | Favicon, a path under `public/` (e.g. `/favicon.svg`). When unset, a generated square filled with `theme.primaryColor` (near-black `#18181b` without one) is used. |
| `organization` | `{ logo?, sameAs?, alternateName? }` | `undefined` | The Organization node every page's JSON-LD carries. `logo` is a raster image (PNG or JPEG, at least 112×112 px) under `public/` or an absolute URL; `sameAs` lists the site's profiles elsewhere; `alternateName` is another name it goes by. `grove check` warns about an SVG or a too-small logo. See [SEO → JSON-LD](/outputs/seo/#json-ld). |
| `locale` | `string` (BCP-47) | `"en"` | Site language. Drives `<html lang>`, `og:locale` (written `language_TERRITORY`, e.g. `en_US`), and JSON-LD `inLanguage`. |
| `twitter` | `string` | `undefined` | Twitter/X handle (e.g. `@myproject`). Emitted as `twitter:site` on every page. |
| `press` | `Array<{ outlet, title, url, date, label?, logo? }>` | `[]` | Places that featured the site, newest first. `date` is `YYYY-MM`; `logo` is a path under `public/`. The home hero links the first one (and shows it in the proof row under the call to action); `/about` lists them all. Only list a mention you can link to. |

### `analytics`

**Type:** `object` (optional)
**Default:** `{}`

| Field | Type | Default | Description |
|---|---|---|---|
| `googleAnalyticsId` | `string`, must match `/^G-[A-Z0-9]+$/` | `undefined` | GA4 measurement ID (e.g. `G-XXXXXX`). Wired into `BaseLayout` as `site.analytics.googleAnalyticsId`; a per-page `gaId` prop can override it. Omit both to ship without Google Analytics. |

### `seo`

**Type:** `object` (optional)
**Default:** every policy `"all"`

Which generated pages are offered to search engines. A page a policy
excludes still renders, with `noindex,follow`, and is left out of the
sitemap. See [SEO & social → Index policy](/outputs/seo/#index-policy).

| Field | Type | Default | Description |
|---|---|---|---|
| `recordIndexPolicy` | `"all" \| "editorial" \| "editorial-and-reviewed"` | `"all"` | Record detail pages. `editorial`: a non-empty Markdown body. `editorial-and-reviewed`: a body and `curation.reviewed: true`. |
| `collectionIndexPolicy` | `"all" \| "editorial"` | `"all"` | Collection pages. `editorial`: an `editorial.introduction` or a Markdown `content` body. |
| `taxonomyIndexPolicy` | `"all" \| "editorial"` | `"all"` | Category, stack and license pages. `editorial`: the term has a `description` in `data/taxonomy/*.yml`. A license page also renders an optional guide from `content/pages/licenses/<id>.md` above its list. |
| `taxonomyMinCount` | `number` | `1` | Fewest visible records a category, stack or license page needs to be indexed. A thinner term still renders, with `noindex,follow`, and stays out of the sitemap. |
| `staticPaths` | `string[]` | `["about/", "contributors/"]` | Site-relative static pages listed in `sitemap.xml` besides records, collections and taxonomy pages. Set it when you rename or add a static page, e.g. `["about/", "community/"]`. Never list noindex routes such as `submit/`. |
| `retiredBrands` | `string[]` | `[]` | Former names of the site. `grove seo` fails when one still appears in a title, `og:site_name` or page text. |
| `robots.disallow` | `string[]` | `[]` | Site-relative paths written as `Disallow:` lines in the generated `robots.txt`, e.g. `["/admin/"]`. Do not list noindex pages such as `/submit/`: a crawler that may not fetch a page never sees its `noindex`. |

### `nav`

**Type:** `Array<{ label: string; href: string; description?: string; children?: NavLink[]; menu?: "collections"; featured?: string[] }>`
**Default:** `[]`

Top-navigation items, in order. Each item has a `label` (visible
text) and an `href` (link target; can be a relative path or a full
URL). An item with `children` opens a menu panel in the header;
`menu: "collections"` fills the panel from `data/collections/`: the
slugs in `featured`, in order, or the first ten collections by title,
with a footer link to "All N collections". Alternatives hubs (collections
with a `subject`) are listed by the product name and grouped apart from
the other lists; the menu shows titles only. `description` is the line
under a menu link. The item whose `href` (or a child's) prefixes the
current path is marked `aria-current="page"`.

```ts
nav: [
  { label: "Browse", href: "/apps/", children: [
    { label: "Categories", href: "/categories/", description: "By what the app does" },
    { label: "Stacks", href: "/stacks/" },
  ] },
  { label: "Collections", href: "/collections/", menu: "collections",
    featured: ["open-source-notion-alternatives", "trending-open-source-apps"] },
  { label: "About", href: "/about/" },
],
```

### `outbound`

**Type:** `object` (optional)
**Default:** `{ skipHosts: [] }` — `ref` resolves to the host of `site.url`

Attribution on links that leave the site. Links from a record page to
the record's own site (homepage, collection "Website" buttons) carry
`ref=<value>`, so its maintainers see this directory in Plausible, GA,
Umami and the like. Forges, app stores and package registries are never
tagged (see `DEFAULT_REF_SKIP_HOSTS`), and an existing `ref` or
`utm_source` is kept. Every outbound link uses `rel="noopener"` — not
`noreferrer` — so GitHub's Traffic → Referring sites lists the site too.

| Field | Type | Default | Description |
|---|---|---|---|
| `ref` | `string \| false` | host of `site.url` | The `ref` value. `false` turns tagging off. |
| `skipHosts` | `string[]` | `[]` | Extra hosts (and their subdomains) to leave untouched. |

See [Attribution and credit](/customize/attribution/) for the badge, submitter credit and `site.press` that go with it.

### `browse.facets`

**Type:** `Array<string>`
**Default:** `["category", "tags"]`

Which browse dimensions the site exposes, and in what order. The array order
is the filter-group render order on the browse page. Supported ids are exactly
`category`, `stack`, `platform`, `tags`, and `license` — canonical spellings
only. Unknown ids, plural spellings, and duplicates fail config validation
instead of being silently dropped.

Option values, display names, and option order come from
`data/taxonomy/*.yml` (see [Taxonomy files](/content/taxonomy-files/)). Tags
come from each record and stay a separate many-to-many facet; add
`data/taxonomy/topics.yml` to curate which tags the Tag filter offers.

> **Migration:** the former top-level `facets` key was replaced by
> `browse.facets` in a clean break. A leftover top-level `facets` key fails
> validation with a pointed error.

### `browse.defaultSort`

**Type:** `"recently-updated" | "most-starred" | "recently-added" | "best-overall" | "alphabetical"`
**Default:** `"recently-updated"`

The order the browse list and every category, stack and license page use
when the URL names none. The prerendered `/<route>/page/<n>/` pages, their
ItemList JSON-LD and the taxonomy pages' JSON-LD all follow it, so the
structured data lists records in the order the cards show them. URLs leave
the default out: `?sort=best-overall` on a site whose default is
`best-overall` is the plain page. `best-overall` puts reviewed records first,
then kept ones, then the most-starred; ties break by name in every order, so
pages do not reshuffle between builds.

```ts
browse: { facets: ["category", "platform", "license"], defaultSort: "best-overall" },
```

### `browse.title` / `browse.description`

**Type:** `string` (optional)
**Default:** "Browse &lt;Items&gt; by &lt;first two facets&gt;" and a generated sentence

The browse list's `<title>` (before the site suffix) and its first page's
meta description. Pages 2 and on add ", page N" to the title and keep their
own description ("Page 2 of the full list of apps on …"). The CollectionPage
JSON-LD uses the same name and description. Leave record counts out: they
change with every record, and the defaults never include one.

```ts
browse: {
  title: "Open Source Apps by Category & Stack",
  description: "Real open-source apps in one list. Filter by category, stack, platform and license.",
},
```

### `card`

**Type:** `object` (optional)
**Default:** the card as it renders without this block

How listing cards render: the browse list, taxonomy pages, home sections and
any other card built with `buildProjectCardModel`. Every one of them reads
the same config, so a record looks the same wherever a visitor finds it.

| Field | Type | Default | Description |
|---|---|---|---|
| `signals` | `Array<"license" \| "platforms" \| "reviewed" \| "replaces">` | `[]` | One compact row under the description, always in this order. `license`: every license the record lists, e.g. "MIT + AGPL-3.0" (curated `licenses` first, then GitHub's detection; GitHub's `NOASSERTION` is never shown). A license with a `name` in `data/taxonomy/licenses.yml` reads by that name ("MIT License"); one without reads by its SPDX spelling ("AAL", "BSD-3-Clause"). `platforms`: platform icons. `reviewed`: a tick for `curation.reviewed`. `replaces`: "Replaces X" from `alternative-to` relations, named from `subjects.yml`. A signal with nothing to say is left out. |
| `updated` | `"always" \| "stale" \| "never"` | `"always"` | When a card shows "Updated N ago". `stale` shows it only once the last update is older than `staleAfterDays`, as a warning. |
| `staleAfterDays` | `number` | `180` | Days without a push before a card's date counts as stale. |
| `maxPlatforms` | `number` | `5` | Platform icons shown before "+N". |
| `ownerAvatar` | `boolean` | `true` | Fall back to the GitHub owner's avatar when a record has no `logoUrl`. Set `false` when owner avatars are mostly personal photos or GitHub's generated placeholders: cards, collection pages (entries from `recordsToCollectionEntries`) and the record page header then show the record's own logo or its initials. |

```ts
card: {
  signals: ["license", "platforms", "reviewed", "replaces"],
  updated: "stale",
  ownerAvatar: false,
},
```

### `footer`

Configures up to three footer link columns plus the copyright and license copy.
Each item has `label`, `href`, and optional `external: true`. When `columns` is
empty, Grove derives useful repository links.

`poweredBy` (default `true`) renders a "Powered by Grove" link under the footer
brand block. Set it to `false` to drop the attribution. The same mark is
available as the registry component `src/components/grove/powered-by.astro` for
placing it anywhere else on the page, including `Hero`'s `eyebrow` slot.

### `submission`

Customizes the default submit page without forking it. `eyebrow`, `title`, and
`description` control the introduction; `good` and `avoid` control the review
criteria. The form renders only taxonomy fields enabled by `browse.facets`.

### `routes`

**Type:** `object` (optional)
**Default:** `{}`

| Field | Type | Default | Description |
|---|---|---|---|
| `directory` | `string` | derived from `blueprint` (`project-directory` → `"projects"`) | URL slug for the listing route, e.g. `/projects/`. Overriding it doesn't change behavior for other blueprints today since only `project-directory` is supported. |
| `item` | `string` | derived from the record kind (`"project"` for `project-directory`) | Slug fragment used for single-record routes/labels (e.g. "Submit a project"). |

Both fields fall back to the blueprint's built-in slug when unset,
and to `"items"` / `"item"` if the blueprint isn't recognized.

### `labels`

**Type:** `object` (optional)
**Default:** `{}`

| Field | Type | Default | Description |
|---|---|---|---|
| `singular` | `string` | derived from `blueprint` (`"project"` for `project-directory`) | Singular display noun, used in copy like "Submit a project". |
| `plural` | `string` | derived from `blueprint` (`"projects"` for `project-directory`) | Plural display noun, used in copy like "Browse projects", the OG image caption, and `llms.txt`. |

Set either field to rename the noun the templates use throughout the
site (e.g. `singular: "guide"`, `plural: "guides"`) without forking
any component.

### `integrations.github`

**Type:** `boolean | { metadata?: boolean; contributors?: boolean; health?: boolean; candidates?: boolean }`
**Default:** `false`

Enables the GitHub integration. Three modes:

- `false` — disabled. No GitHub API calls.
- `true` — enable all sub-features (equivalent to
  `{ metadata: true, contributors: true, health: true }`).
- `{ metadata, contributors, health, candidates }` — pick which
  sub-features to enable.

`candidates` is opt-in only: a blanket `true` leaves it off. When set,
`grove sync github` also collects channel and media candidates into the
cache. Nothing is rendered or written into records. See
[Channel and media candidates](/automation/sync-github/#channel-and-media-candidates).

`metadata` and `contributors` are real gates: with either set to `false`,
the matching `grove sync` target prints `disabled by
integrations.github.<flag> — skipping` and exits without making a request.

`health` gates whether `grove sync github` also derives a health block per
record — via `classifyHealth` — and writes it into that record's entry in
the GitHub sync cache (`paths.githubCache`). Leave it off and health stays
yours to author. See
[Maintain health signals](/content/health-classification/).

### `sync`

**Type:** `{ github?: { maxAgeDays?: number } }`
**Default:** `{ github: { maxAgeDays: 14 } }`

How readers treat the GitHub sync cache. A cache entry is stale when its
newest `partialFailures[].at` is later than `lastSuccessAt`, or when
`lastSuccessAt` is missing or more than `sync.github.maxAgeDays` days old
(a positive integer). The build, `grove check`, `grove cleanup` and
`grove readme` then resolve that record's health as `status: unknown`
with `staleReason: sync_stale` rather than presenting the old status as
current; `tier` and `visibility` are kept. Set it above your sync
schedule plus the time a sync PR usually waits for review — the default
suits a weekly sync. See
[Maintain health signals](/content/health-classification/#stale-sync-reads-as-unknown).

### `theme`

**Type:** `object`

| Field | Type | Default | Description |
|---|---|---|---|
| `primaryColor` | `string` (hex color) | *unset* | Optional brand color for buttons and accents. When unset, primary actions use the neutral ink treatment (near-black on light, near-white on dark). Text on the brand color is computed for WCAG AA automatically. |
| `radius` | `"none" \| "soft" \| "round"` | `"soft"` | Border-radius scale. `none` = sharp, `soft` = subtle, `round` = pill. |
| `density` | `"compact" \| "comfortable" \| "spacious"` | `"comfortable"` | Vertical spacing density. |
| `containerWidth` | `string` (CSS length) | `"72rem"` | Max width of the content container. |
| `fonts` | `{ sans?, display?, mono? }` (CSS `font-family` lists) | *unset* | Replaces the default font stacks. `display` sets headings and falls back to `sans`. Grove does not load font files. See [Theme](/customize/theme/#fonts). |

### `contributors`

**Type:** `object` (optional)
**Default:** `{ showContributionCount: true }`

| Field | Type | Default | Description |
|---|---|---|---|
| `showContributionCount` | `boolean` | `true` | Whether each contributor tile on the contributors page shows its per-user commit/PR count (e.g. "12 contributions"). Set `false` for a quieter card on sites that don't want to surface contributor activity. |
| `path` | `string` | `"contributors/"` | Site-relative route of the contributors page (e.g. `"community/"`). Its JSON-LD `@id`, URL and breadcrumb use it, and so does every link to it: the record header's "Submitted by", the home page's proof row and contributors grid, and the footer (`contributorsHref(site)` from `@grove-dev/astro/server`). Also list it in `seo.staticPaths`. |

This only affects display; it doesn't gate the sync itself — that's
`integrations.github.contributors`, which controls whether
`grove sync contributors` runs at all. See
[Sync contributors](/automation/sync-contributors/).

### `recordPage`

**Type:** `object` (optional)
**Default:** every field below at its default

Copy and behavior of the record (detail) page. See
[Components → Record page](/customize/components/#record-page) for the
slots that go with it.

| Field | Type | Default | Description |
|---|---|---|---|
| `curationLabels` | `Record<string, string \| false>` | `{ new: "New", hot: "Trending", mature: "Established", featured: "Featured" }` | Visitor-facing copy for `curation.labels` ids, merged over the defaults. `false` hides a label. "Trending" (`hot`) is never shown on an archived repository or one with low activity. |
| `unreviewed.label` | `string` | `"Listed, not yet reviewed"` | Note in the header of a record whose `curation.reviewed` is not `true`. |
| `unreviewed.href` | `string` | *unset* | Optional link on that note, e.g. `"/about/#reviews"`. |
| `unreviewed.notesTitle` | `string` | `"Listing notes"` | Heading of the notes block (best for, why listed, caveats) on an unreviewed record. |
| `reviewedNotesTitle` | `string` | `"Editorial summary"` | The same heading on a reviewed record. |
| `headerCaveats` | `number` | `1` | Caveats shown in the header verdict before an "and N more" link to the rest below. `0` keeps caveats out of the header. |
| `install.preferLocal` | `boolean` | `true` | Rank install channels that run on the visitor's own device (stores, package managers, downloads, self-hosting) above a hosted web app. A channel marked `primary: true` always comes first. |
| `softwareApplication` | `boolean` | `false` | Add the app the code builds to the record's JSON-LD as a nested `SoftwareApplication` (`targetProduct`, with `operatingSystem` from `platforms` and `applicationCategory` from the category). Off by default: the node has no price or rating, which some validators report as incomplete. |

```ts
recordPage: {
  curationLabels: { mature: "Long-running" },
  unreviewed: { href: "/about/#reviews" },
  softwareApplication: true,
},
```

Dates on the record page use `site.locale` and are read in UTC, so the
build machine's time zone never moves a date.

### `audit`

**Type:** `object` (optional — omit it and `grove audit` has nothing to run)

| Field | Type | Default | Description |
|---|---|---|---|
| `baseUrl` | `string` (URL) | `undefined` | Base URL the audit runs against. Overridable per-run with `grove audit --base-url <url>`; falls back to `http://127.0.0.1:4321` if neither is set. |
| `pages` | `Array<PageManifestEntry>`, at least 1 entry required if `audit` is set | — | The manifest of pages `grove audit` scores. |

Each entry in `pages[]`:

| Field | Type | Default | Description |
|---|---|---|---|
| `path` | `string`, non-empty | required | The page path to audit, e.g. `/projects/`. |
| `type` | `"home" \| "directory" \| "collection" \| "record" \| "content" \| "empty" \| "404"` | required | The page kind, used to pick budget/reporting behavior (404 pages are scored but excluded from the pass/fail budget). |
| `label` | `string`, non-empty | required | Human-readable label shown in audit output. |

```ts
audit: {
  baseUrl: "http://127.0.0.1:4321",
  pages: [
    { path: "/", type: "home", label: "Home" },
    { path: "/projects/", type: "directory", label: "Projects" },
    { path: "/404", type: "404", label: "Not found" },
  ],
},
```

See [Reference: audit automation](/automation/audit/) for how the
budget itself (scores, LCP, CLS, TBT thresholds) is evaluated — the
default budget lives in `packages/core/src/audit.ts`, not in this
schema.

### `readme`

**Type:** `object` (optional)

Overrides the awesome-list preamble `grove readme generate` renders.
Every field is optional; an unset field falls back to the matching
`site.*` field, or to a schema default.

| Field | Type | Default | Description |
|---|---|---|---|
| `title` | `string`, non-empty | falls back to `site.name` | README H1. |
| `tagline` | `string` | falls back to `site.tagline` | Line under the title. |
| `description` | `string` | falls back to `site.description` | Longer preamble text. |
| `url` | `string` (URL) | falls back to `site.url` | Canonical link rendered in the preamble. |
| `browseLabel` | `string`, non-empty | `undefined` | Label for the "browse the catalog" link. |
| `intro` | `string` | `undefined` | Raw markdown rendered between the H1 and the `## Contents` TOC — sub-headings, paragraphs, lists all work. |
| `showBadge` | `boolean` | `true` | Show the sindresorhus-style "awesome" badge. |
| `showToc` | `boolean` | `true` | Show the `## Contents` section. |
| `showBrowseLink` | `boolean` | `true` | Show the "browse the catalog" link. |
| `entryLinkTarget` | `"homepage" \| "repository" \| "detail"` | `"homepage"` | Where each entry links. `detail` links to the record's page on the site (requires `site.url`) and adds a `([Source](…))` link to the repository. |

```ts
readme: {
  title: "Awesome Open-Source AI Tools",
  tagline: "Hand-picked tools worth running, studying, and extending.",
  intro: "## Why this list\n\nEach entry is curated by the maintainers.",
  showBadge: true,
  showToc: true,
  showBrowseLink: true,
},
```

See [README generation](/automation/readme/) for the full rendered
output and the sentinel-block mechanics.

### `records`

**Type:** `object` · **Default:** `{ deprecateContentPointer: false }`

Record source formats. Grove reads YAML records from `paths.recordsDir`
(optionally with a `content:` pointer to a Markdown body) and Markdown
records with frontmatter from `paths.bodiesDir`. All of them are supported
permanently; see [Record formats](/reference/record-schema/#record-formats).

| Field | Type | Default | Description |
|---|---|---|---|
| `deprecateContentPointer` | `boolean` | `false` | When `true`, `grove check` warns (`record_format_deprecated`) for every YAML record with a `content:` pointer, naming the Markdown file to move it to. Off by default so an existing site's CI does not start warning once per record; turn it on while migrating, and `--strict` makes it a gate. |

```ts
records: {
  deprecateContentPointer: true,
},
```

### `paths`

**Type:** `object`

Filesystem layout. Every field has a default; override only what
you need.

| Field | Default | Description |
|---|---|---|
| `dataDir` | `"data"` | Root for all data files |
| `contentDir` | `"content"` | Root for Markdown content |
| `recordsDir` | `"data/records"` | YAML records (`<slug>.yml`). Optional when every record is Markdown in `bodiesDir` |
| `pagesDir` | `"content/pages"` | The scaffold ships `about.astro`, `contributors.astro`, `submit.astro`, and `404.astro` as Astro components under `src/pages/`. The `content/pages/` directory is reserved for consumer-authored Markdown content pages. |
| `bodiesDir` | `"content/records"` | Markdown records (`<slug>.md`, frontmatter plus body) — the default record format — and bodies that legacy YAML records point at with `content:` |
| `publicDir` | `"public"` | Static assets served as-is |
| `taxonomyDir` | `"data/taxonomy"` | Controlled category, stack, platform, and distribution-channel values |
| `generatedDir` | `"data/generated"` | Auto-generated JSON; add it to your `.gitignore` (the reference app ignores `data/generated/*`) |
| `health` | `"data/health.yml"` | Legacy health file |
| `githubCache` | `"data/cache/github"` | GitHub sync cache: one `<slug>.json` per record, written only by `grove sync github`. **Commit it** — see below |
| `decisions` | `"data/decisions.yml"` | Human curation decisions |
| `overrides` | `"data/overrides.yml"` | Manual patches for imported records |

The `githubCache` directory is the sync bot's layer: GitHub metadata,
the derived health block, `lastSuccessAt` and `partialFailures` for each
record (format in [Sync GitHub metadata](/automation/sync-github/#the-cache-file)).
Records and `decisions.yml` stay human-owned; sync never writes to them.
Unlike `generatedDir`, the cache is committed — it records what GitHub
said at sync time, which a build cannot recreate offline. The default
path sits outside `data/generated/`, so the usual `data/generated/*`
ignore rule does not catch it; if you move it inside an ignored
directory, add a negation (for example `!data/generated/github/`).

Every reader (build, `grove check`, `grove cleanup`, `grove readme
generate`) goes through the record normalizer, which resolves a record's
`github` and `health` with precedence cache > inline block on the record
(Grove 0.12 and earlier) > the `health` file, then applies `overrides`
and `decisions`. The `health.yml` file is still read for backward
compatibility but is not written by any V1 command. Move legacy
inline blocks with `grove migrate github-cache`.

## Type-safe config

Use `defineConfig` from `@grove-dev/core`. It provides TypeScript
types and Zod validation. Wrong types fail at config-load time. A
misspelled key is flagged by TypeScript in the editor and by
`astro check`, but Zod drops unknown keys silently at load — except
the removed top-level `facets`, which is rejected.

```ts
import { defineConfig } from "@grove-dev/core";

export default defineConfig({
  // TypeScript autocompletes fields and flags unknown ones.
});
```

If you write the config as a plain object literal without
`defineConfig`, the renderer will still load it, but you lose
type safety.

## Related docs

- **[CLI reference](/reference/cli/)** — every command reads from
  and writes to the paths declared here.
- **[Record schema](/reference/record-schema/)** — what the
  records in `recordsDir` look like.

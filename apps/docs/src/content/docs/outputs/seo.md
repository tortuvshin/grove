---
title: SEO & social
description: The exact tags, JSON-LD nodes, sitemap entries, and social cards a Grove build emits — and the config that has to be right for them to resolve.
---

Every page rendered through Grove's `Seo` layout emits the same set of tags.
Nothing needs wiring per page; what varies is what you pass in.

:::caution[`site` must be set in `astro.config.mjs`]
Canonical URLs, Open Graph URLs, the OG image URL, and every JSON-LD `@id`
are built with `new URL(path, Astro.site)`. If `site` is unset the layout
throws rather than emitting relative URLs, because a relative `og:image` is
silently ignored by every social platform. Set
`site: 'https://your-domain'`.
:::

## Tags emitted on every page

| Tag | Value |
|---|---|
| `<title>` | the page title you pass |
| `<meta name="description">` | the page description you pass |
| `<link rel="canonical">` | `Astro.site` + the current pathname; not emitted on the 404 page or on any page whose robots value is `noindex` (opted out, excluded by the index policy, submit, empty) — pass `canonical` to `BaseLayout` to override |
| `<meta name="robots">` | `index,follow,max-image-preview:large`; `noindex,follow` when the page opts out (`noindex`), when the [index policy](#index-policy) excludes it, or when the URL has a query string. Pass `robots` for any other exact value |
| `og:type` | `website` by default; pass `article` for post-like pages |
| `og:url` | the canonical URL |
| `og:title`, `og:description` | title, and description truncated to 200 characters |
| `og:image` | absolute URL of the page's card |
| `og:image:width` / `:height` | always `1200` / `630` |
| `og:image:alt` | your alt text, else `"<site name> social preview"`; record pages pass `"<Name>: <short description>"` |
| `og:site_name` | `site.name` |
| `og:locale` | `site.locale` as `language_TERRITORY` (`ogLocale`): `en` → `en_US`, `pt-BR` → `pt_BR`, `de` → `de_DE` |
| `twitter:card` | always `summary_large_image` |
| `twitter:site` | `site.twitter`, emitted only when set |
| `twitter:title`, `twitter:description`, `twitter:image` | mirror the OG values |

The layout truncates the description for the social tags only — the
`<meta name="description">` keeps the text you pass. The page models
that build that text (`getRecordDetailModel` and the collection,
taxonomy and listing models) keep it within 160 characters: longer
copy ends on its last full sentence that fits, and only falls back to
a word cut with an ellipsis when no sentence ends late enough. `grove
seo` warns about a description clipped that way — shorten the source
copy, usually a record's `seo.description`.

A record's `<title>` is its `seo.title` when set, otherwise its name
and the first clause of its summary or description, otherwise its
category. The site name is appended when the whole title stays within
65 characters.

## JSON-LD

Two graphs are emitted. The site graph is on every page; the page graph
depends on what that page is.

**Site graph** — two nodes built by `siteSchema`:

| Node | `@id` | Carries |
|---|---|---|
| `WebSite` | `<origin>/#website` | `url` (`<origin>/`), `name`, `description`, `inLanguage`, `publisher` → `<origin>/#org` |
| `Organization` | `<origin>/#org` | `name`, `url`, `alternateName`, `logo` as an `ImageObject`, `sameAs` (`site.repoUrl` plus `site.organization.sameAs`) |

Page nodes refer to these by `@id` (`isPartOf`, `publisher`) rather than
repeating them. The logo is `site.organization.logo`, else `site.logo` —
but never an SVG: Google reads only raster organization logos of at least
112×112 px, so an SVG logo is left out. Set a PNG or JPEG:

```ts
site: {
  logo: "/logo.svg",              // header mark — can stay an SVG
  organization: {
    logo: "/logo-512.png",        // raster, at least 112×112 px
    sameAs: ["https://github.com/your-org", "https://x.com/your-org"],
    alternateName: "Your Site",
  },
},
```

`grove check` warns when `site.organization.logo` is an SVG, a missing
file, or a PNG/JPEG under 112 px on a side (read from the file header;
remote URLs are not checked). There is no `SearchAction`: Google retired
the sitelinks search box in November 2024, so the markup has no effect.

**Page graph** — built by `buildJsonLd`, which is overloaded on input shape:

| Builder | Emits |
|---|---|
| `itemPageSchema` | An `ItemPage` (`<url>#page`) — `isPartOf` the WebSite, `mainEntity` the record, `breadcrumb`, `publisher`, and the page's dates. Called directly, like the two below. |
| `softwareSourceCodeSchema` | A `SoftwareSourceCode` node (`<url>#record`) for a project record — see [Record detail pages](#record-detail-pages) |
| `recordSchema` | *Deprecated for `kind: "application"`*, which still emits the old `["SoftwareApplication", "SoftwareSourceCode"]` node (`softwareApplicationSchema`, also deprecated); `["CreativeWork", "WebPage"]` for `kind: "article"` |
| `collectionSchema` | `["CollectionPage", "WebPage"]` (`<url>#page`, `isPartOf` the WebSite, `mainEntity` the list, `breadcrumb`), an `ItemList` (`<url>#list`) of exactly the entries the page renders, and breadcrumbs (`<url>#breadcrumb`). `numberOfItems` is the size of the whole listing; `startPosition` numbers a later page on from the one before. |
| `contentSchema` | `["Article", "WebPage"]` with `author` and optional `datePublished`, plus breadcrumbs |
| `faqSchema` | A single `FAQPage` node with one `Question` / `acceptedAnswer` per item. Not part of the `buildJsonLd` overload — call it directly. A collection with a `faq` block gets it automatically. |

`recordSchema`, `collectionSchema` and `contentSchema` return a
`BreadcrumbList` alongside the main node, so breadcrumb structured data is
emitted by default, not opt-in. `itemPageSchema`, `softwareSourceCodeSchema`
and `faqSchema` return a single node, to combine into a page's graph.
`breadcrumbSchema` is also exported on its own for pages that need nothing
else.

### Listing pages

The directory (`/apps/`), every browse page (`/apps/page/N/`), taxonomy
pages, collection pages and the contributors page each emit a
`CollectionPage` whose `ItemList` holds the cards that page renders — 20
on a browse page, every member on a taxonomy or collection page — in the
order they render. `numberOfItems` is the total in the listing, so page 2
of a 45-app directory lists 20 items, positions 21–40, of 45. The
contributors page uses its own route: `contributors.path` in the config,
or the path the page passes to `getContributorsPageModel(site, { path })`.

### One name per page

A page's `CollectionPage` (or `AboutPage`) `name` is its `<title>` without
the ` | {site}` suffix, and its `description` is the meta description, so
the title, the JSON-LD and the H1 carry one name rather than three. Page
2 onwards of the browse list adds ", page N" to the name and the title,
so no two pages of the list share a title.

Each page model takes optional title and description overrides; the
JSON-LD follows whatever wins. `title` is the full `<title>`, used
verbatim (no site suffix is added, so leave it off for a title that should
not carry the brand); `description` is normalized like any meta
description. Omit both and nothing changes.

| Page | Call |
|---|---|
| Browse list | `getDirectoryIndexModel(params, site, { page, title, description })` — the description applies to page 1 only |
| Taxonomy term | `getTaxonomyPageModel(kind, id, name, site, { title, description })` |
| `/categories/`, `/stacks/` | `getTaxonomyIndexSeo(kind, site, { title, description })` |
| `/collections/` | `getCollectionIndexModel(collections, entries, site, { title, description })` |
| Collection page | the collection's own `seo.title` and `seo.description` |
| About | `getAboutPageSeo(site, { title, description })` |
| Contributors | `getContributorsPageModel(site, { path, title, description })` — `name` is the H1 |
| Submit | `getSubmissionPageModel(site, { title, description })` |

The submit, 404 and empty pages are `noindex,follow` and use the PNG share
card (`/og/default.png`) when the build produced one.

### Record detail pages

A project record's page emits three nodes: the page, the code it is
about, and where it sits.

| Node | `@id` | Carries |
|---|---|---|
| `ItemPage` | `<url>#page` | `name`, `description`, `isPartOf` → `/#website`, `mainEntity` → `#record`, `breadcrumb` → `#breadcrumb`, `publisher` → `/#org`, and the page's own dates: `datePublished` and `dateModified` from `pageDates(record)` — `addedAt`, and the latest of `updatedAt`, `curation.reviewedAt` and `addedAt`. The sitemap `lastmod` is the same `dateModified`. |
| `SoftwareSourceCode` | `<url>#record` | the fields below |
| `BreadcrumbList` | `<url>#breadcrumb` | Home → directory → record |

The `SoftwareSourceCode` node carries only fields with a verified
source, listed in `SOFTWARE_SOURCE_CODE_FIELDS`:

| Field | Source |
|---|---|
| `name`, `description`, `url`, `@id` | the record and its canonical URL |
| `codeRepository`, `sameAs` | `repoUrl`; `links.website` is added to `sameAs` |
| `license` | the SPDX id GitHub detected, as its spdx.org URL; left out for `NOASSERTION` / `OTHER` |
| `programmingLanguage` | the repository's primary language from GitHub |
| `dateCreated` | the repository's creation date, when the sync recorded it |
| `dateModified` | the repository's last push — when the code last changed |
| `author` | the repository owner, typed `Person` or `Organization` from what GitHub reports; left out when the type is unknown |
| `keywords` | the record's tags |

Not emitted: `offers`, `aggregateRating`, `review`, `downloadUrl`,
`operatingSystem`, `applicationCategory`. Those belong to a
`SoftwareApplication`, and Google gives that type a rich result only with
a price or a rating — which a directory cannot vouch for. Record pages
therefore describe the source code instead of an application.
`softwareApplicationSchema` and `SOFTWARE_APPLICATION_FIELDS` are still
exported for existing callers, marked deprecated.

:::note[`validateJsonLd` is a dev-time warning, not a gate]
The layout runs `validateJsonLd` only under `import.meta.env.DEV` and prints
`[grove seo] <path>: <message>` to the terminal. It never fails a build and
never runs in production. `grove check` does not validate JSON-LD.

One structural rule *is* enforced at runtime: `collectionSchema` throws if
you pass fewer than two breadcrumbs.
:::

## `sitemap.xml`

Written to `public/sitemap.xml` by `buildSitemap` in
`packages/core/src/sitemap.ts`. A single file — no `sitemap-index.xml`, no
shards.

`lastmod` is written only where the files hold a real date, because search
engines trust it only on sites where it is consistently accurate:

| Entry | `lastmod` |
|---|---|
| Record | the latest of `updatedAt`, `curation.reviewedAt` and `addedAt` (the page's `dateModified`) |
| Home, directory, browse pages 2..n | the newest record date in the directory |
| Collection | `editorial.lastReviewedAt` |
| Taxonomy, static pages, `/collections/` | none |

Never the build time, and never the upstream repository's last commit —
neither is a change to the page. `changefreq` and `priority` are not
written: Google ignores both.

The sitemap lists only path URLs, never query-string views — those show
content that is already indexed at its own URL.

## Index policy

Every generated page is indexable by default. A directory built from
imported metadata can publish hundreds of pages that are template text
over synced data, so `seo` in `grove.config.ts` can restrict indexing
to pages a person wrote or reviewed:

```ts
seo: {
  recordIndexPolicy: "editorial-and-reviewed", // "all" | "editorial" | "editorial-and-reviewed"
  collectionIndexPolicy: "editorial",          // "all" | "editorial"
  taxonomyIndexPolicy: "editorial",            // "all" | "editorial"
},
```

| Page | `editorial` means | Also |
|---|---|---|
| Record detail | a non-empty Markdown body (`content:` or `content/records/<slug>.md`) | `editorial-and-reviewed` also needs `curation.reviewed: true`; a record's own `seo.index: false`, or a `hide` / `remove` visibility, keeps it out under every policy |
| Collection | `editorial.introduction`, or a Markdown `content` body | `seo.index: false` (rendered `noindex,follow`) and empty collections stay noindex either way; `seo.index: true` does not override the policy, and `grove check` warns `collection_policy_noindex` naming the missing field |
| Category, stack, license | the term's `description` in `data/taxonomy/*.yml` | the term's `heading` and `seoTitle` override the H1 and `<title>` |

A page the policy excludes still renders and still links onwards: the
page model returns `seo.noindex: true` and `seo.robots: "noindex,follow"`,
and the registry pages pass both to `BaseLayout`. The sitemap applies the
same functions (`recordIndexable`, `collectionIndexable`,
`taxonomyTermIndexable` from `@grove-dev/core`), so the page and the
sitemap cannot disagree.

### Parameter URLs

Filtered and sorted views (`/apps/?q=…`, `?sort=`, facet parameters)
are the static base page served with a query string: the server HTML,
canonical included, is the base page's. The `Seo` layout adds a small
inline script that switches the robots meta to `noindex,follow` when
`location.search` is non-empty. The canonical keeps pointing at the
base path.

Google renders JavaScript and honours a robots meta the page changes at
runtime — adding `noindex` that way works; the reverse (removing a
server-sent `noindex`) does not, because Google stops at a server
`noindex` without rendering. Crawlers that do not render JavaScript see
only the canonical.

In practice the script alone is not enough: a directory's filter URLs
were indexed with stale counts because the HTML a crawler first
receives is indexable. **Where the host can set headers per request, send
`X-Robots-Tag: noindex, follow` on HTML responses that carry a query
string.** On Cloudflare either:

- add a Response Header Transform Rule matching
  `http.request.uri.query ne ""` (no Worker), or
- on Workers-with-Assets, run a few lines of Worker first on the browse
  and taxonomy routes only — every other request is still answered by
  the assets binding:

```js title="worker/index.js"
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (!new URL(request.url).search) return response;
    if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, follow");
    return new Response(response.body, { status: response.status, headers });
  },
};
```

```jsonc title="wrangler.jsonc"
{
  "main": "worker/index.js",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "run_worker_first": ["/", "/apps", "/apps/*", "/categories/*", "/stacks/*", "/licenses/*", "/collections", "/collections/*"]
  }
}
```

Replace `/apps` with your directory route. Static `_headers` files cannot
match on the query string, so they do not help here. Do not add
`Disallow: /*?` to `robots.txt` instead: a crawler that may not fetch the
URL never sees its `noindex`.

### Trailing slashes

Pages build as `/apps/index.html`, so `/apps/` is the page and `/apps` is
only a redirect to it. Every internal link Grove renders — filter, sort,
tag and facet links included — uses the slash path (`/apps/?tag=rust`,
built by `hrefForFilters` / `directoryHref` from `@grove-dev/core`), and
`grove seo` fails a build with an internal link or form that lands on a
redirect: a slashless page path, a meta-refresh redirect page, or a
`_redirects` source. Links in your own `nav`, footer and pages should follow
the same rule.

External links and typed URLs still arrive slashless. Make the host answer
them with a **permanent** redirect: Cloudflare's asset handling answers with
a `307`, which leaves the slashless URL in search results next to the real
one. See [Cloudflare → Redirects](/deployment/cloudflare/#redirects).

## `robots.txt`

Written to `public/robots.txt`. The generated file is short:

```text
# grove-generated: edit this file to take ownership
User-agent: *
Allow: /
Sitemap: https://example.com/sitemap.xml
```

Nothing is disallowed by default. The pages a Grove site keeps out of the
index — `/submit/`, the 404 page, policy-excluded pages — say so with a
robots `noindex` meta, and a crawler can only read that meta on a page it
is allowed to fetch. A `Disallow` on such a page hides the `noindex`, and
the bare URL can still be listed from links. To keep crawlers off paths
of your own, list them in `seo.robots.disallow`:

```ts
seo: {
  robots: { disallow: ["/admin/", "/drafts/"] },
},
```

Each entry becomes a `Disallow:` line. The `Sitemap:` line always points at
`<site.url>/sitemap.xml`, which is where the sitemap writer actually puts
the file.

Edit the file and delete the marker line to take ownership; Grove then stops
regenerating it. See [Outputs overview](/outputs/overview/#ownership-how-robotstxt-og-imagesvg-and-the-badges-stop-regenerating).

## Social cards

Cards are rendered at build time with satori plus `@resvg/resvg-js`
(`packages/core/src/og-image.ts`) — never on demand, never SSR. They land
under `public/og/`:

- `og/home.png` — the home page
- `og/default.png` — the fallback for any page without its own card
- `og/records/<slug>.png`
- `og/collections/<slug>.png`
- `og/categories/<id>.png`, `og/stacks/<id>.png`, `og/licenses/<id>.png`

Rendering is non-fatal. A failure logs
`[grove] OG image generation failed (…); pages will fall back to
/og-image.svg` and the build continues.

What each card shows:

| Card | Headline | Sub-line | Footer |
|---|---|---|---|
| Record | name | the record's short `description`, else the first sentence of its `summary`, cut on a word boundary (`ogRecordSubline`) | license and up to three platforms; stars on the right, only from 1,000 and compacted (`81K`, `ogStarsLabel`) |
| Collection | title | `{count} {noun}` — `{count} curated {noun}` only for a hand-picked list (`entries` and no `query`) | host |
| Category, stack, license | term | `{count} open-source {noun}` | host |
| Home, default | site name | tagline | host; home adds the record count (and the repository's stars from 1,000) |

The accent glow and the square mark are drawn only when
`theme.primaryColor` is set; without a brand color the card stays plain
rather than showing grey placeholder shapes.

`data/generated/og-manifest.json` maps each card path to a content hash so
unchanged cards are skipped on the next build — it is not a lookup table,
since the path is derivable from the slug. The hash covers what the card
draws, so a star count moving from 81,234 to 81,301 (both `81K`) rewrites
nothing. A card the previous manifest listed and this build no longer
produces — a removed or hidden record, a renamed collection — is deleted
from `public/og/`. Files the manifest never recorded are left alone.

## A note on FAQ markup

`FAQPage` is emitted for collections that declare `faq`. Google restricts the
expandable FAQ rich result to a small set of authoritative government and
health sites, so do not expect it on a directory. The markup is still worth
having: it labels question and answer text for crawlers and LLM pipelines.
Only mark up questions the page visibly answers.

## Not emitted

- **`hreflang` alternates** — Grove is single-locale; `site.locale` sets one
  language for the whole site.
- **AMP, `news:sitemap`, `xhtml:link`** — out of scope.
- **Web manifest** — see [Site metadata](/outputs/site-meta/).

## Related

- [Outputs overview](/outputs/overview/) — every artifact Grove writes.
- [Site metadata](/outputs/site-meta/) — what is emitted versus yours to add.
- [grove.config.ts](/reference/config/) — `site.url`, `site.locale`,
  `site.twitter`, `site.logo`, `site.organization`, `site.repoUrl`.

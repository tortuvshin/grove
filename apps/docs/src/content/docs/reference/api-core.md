---
title: Programmatic API
description: Programmatic access to @grove-dev/core — config loading, generation, sitemap, llms, JSON-LD, and Zod schemas.
---

`@grove-dev/core` is the framework-free engine. Every public function is exported for programmatic use — that's the surface the CLI and the Astro integration depend on, and the surface you can depend on from your own scripts.

This page covers the shape of that API and the most common recipes. The public surface is exactly what `packages/core/src/index.ts` re-exports; `scripts/check-docs-contract.mjs` (part of `pnpm docs:check`, run in CI) fails when an export is not documented on some page.

## Subpath layout

The package exports `@grove-dev/core` (named exports) and `@grove-dev/core/directory` (the framework-independent presentation modules). The presentation modules are safe to import from browser code.

```ts
import { defineConfig, loadConfig } from "@grove-dev/core";
import { filterRecords, LENSES, lensById } from "@grove-dev/core/directory";
```

The Astro integration imports these same modules to render record index, taxonomy tables, and collection pages.

## Config

```ts
import { defineConfig, loadConfig } from "@grove-dev/core";

export default defineConfig({
  blueprint: "project-directory",
  site: {
    name: "My Directory",
    url: "https://example.com",
  },
});
```

`blueprint` is a flat enum: `"project-directory"` (default), `"resource-hub"`, or `"ecosystem-map"`. The site has `site.name` (required), `site.tagline` (default "A growing community knowledge site."), `site.url`, `site.repoUrl`, `site.logo`, `site.favicon`, `site.locale`, `site.twitter`.

`loadConfig` reads `grove.config.ts` from disk using `jiti`:

```ts
const config = await loadConfig("/path/to/space");
```

`loadConfig(cwd = process.cwd(), configPath = "grove.config.ts")` is async (`packages/core/src/config.ts`). It throws when the file is missing or invalid; the CLI wraps the throw in a pointed error.

## Generation

```ts
import { generate } from "@grove-dev/core";

// Read records from content/records/*.md and data/records/*.yml,
// write data/generated/*.json
const result = await generate("/path/to/space");
```

`generate(cwd = process.cwd(), config?)` writes `records.full.json`, `records.index.json`, `records.json`, and `site-config.json` under `data/generated/` (`packages/core/src/build-data.ts`). The `result` object is the `GenerateResult` type: `totalRecords`, `visibleRecords`, the three output paths (`fullPath`, `indexPath`, `aliasPath`) and `errors`.

## Records

```ts
import { loadNormalizedRecords, recordVisibility, applyDecisionVisibility } from "@grove-dev/core";

const { records, entries, issues, githubCache } = await loadNormalizedRecords(config, "/path/to/space");
for (const { slug, record, visibility, provenance } of records) {
  // record: the fully merged Resource; visibility: effective visibility
  // provenance: { github, health, decision, override } — where each layer came from
}
```

`loadNormalizedRecords(config, cwd = process.cwd())` is the one reader of the record layers, in both [record formats](/reference/record-schema/#record-formats) (YAML under `paths.recordsDir`, optionally with a `content:` pointer, and Markdown with frontmatter under `paths.bodiesDir`). `generate()`, `grove check`, `grove cleanup` and `grove readme generate` all take their records from it, so the site, the README and the checks cannot disagree about a record. Per record, lowest to highest precedence:

1. the record file: `paths.recordsDir/<slug>.yml`, or a Markdown record's frontmatter;
2. the GitHub sync cache for `github` / `health`, over a legacy inline copy (`resolveRecordGithub` with `githubSyncFreshnessOptions(config)`, so health from a stale sync resolves as `status: unknown`);
3. the `paths.overrides` patch (shallow, top-level fields);
4. schema parse with `recordsFileSchema`; the slug is always the file name;
5. the `paths.health` entry, for a project record nothing above gave a health block;
6. the `paths.decisions` visibility (`applyDecisionVisibility`: a project with no health block gets a fabricated `unknown` one to carry it).

Each `NormalizedRecord` carries `format` (`RecordFormat`: `yaml`, `yaml+content` or `markdown`), `body` (a Markdown record's body, or the file a pointer resolves to, frontmatter stripped; absent when a Markdown record's body is blank), `record` (every layer applied; a Markdown record with a body has `content` pointing at its own file), `base` (before `paths.health` and decisions), `visibility` (`recordVisibility(record)`: decision, then `health.visibility`, then the record's own `visibility`), `declaredSlug` (the `slug` written in the file) and `provenance`. `RecordHealthSource` is `cache | inline | override | file | decision | none`.

The loader never throws for a bad record. A file that fails to parse or fails the schema is reported in `issues` (`schema_error`, or one `zod_error` per Zod issue). So are a slug that exists in both formats (`duplicate_slug_format`, on both files) and a Markdown record with its own `content:` (`markdown_content_pointer`). A disagreeing inline copy is a `github_cache_mismatch` warning, and with `records.deprecateContentPointer` every YAML + pointer record gets a `record_format_deprecated` warning. `entries` lists every file in discovery order with its own issues and `syncStale` (its cached health came from a stale sync), and `record` is set only when the file normalized. Missing or invalid side files count as empty; `grove check` reports them.

`readRecordSources(config, cwd?)` is the discovery step on its own. It returns `{ sources }`: every record file in both formats, sorted by file name, with its parsed YAML or frontmatter (`data`), a Markdown record's `body`, and read issues, and no layer merged. `grove sync github` iterates over it.

Types: `NormalizedRecord`, `NormalizedRecords`, `RecordEntry`, `RecordIssue`, `RecordHealthSource`, `RecordFormat`, `RecordSource`, `RecordSources`.

### YAML to Markdown codemod

```ts
import { yamlRecordToMarkdown, MARKDOWN_RECORD_FIELD_ORDER } from "@grove-dev/core";

const result = yamlRecordToMarkdown("immich", yamlText, { kind: "project", labelKey: "name", body });
if (result.ok) await writeFile("content/records/immich.md", result.text);
else console.warn(result.reason);
```

`yamlRecordToMarkdown(slug, yamlText, options?)` is the pure step behind [`grove migrate markdown-records`](/reference/cli/#grove-migrate-markdown-records). It returns `{ ok: true, text, dropped }`: `---`, the frontmatter, `---`, then `options.body` byte-for-byte. `dropped` lists the fields left out because the normalizer derives them: `content`, `slug` when it equals `slug`, and `kind` when it equals `options.kind`. Top-level fields are sorted by `MARKDOWN_RECORD_FIELD_ORDER` (`contributor` fields, then fields it does not list in their original order, then `reviewer` fields). Each field keeps its own text and the comment lines directly above it. It returns `{ ok: false, reason }`, rather than a file, for a record that is not a mapping, still has inline `github`/`health`, has no `options.labelKey` (default `name`), or would not read back through `splitFrontmatter` as the same fields and body.

Types: `YamlRecordToMarkdownOptions`, `YamlRecordToMarkdownResult`.

## Pipeline

```ts
import { prepareDirectory } from "@grove-dev/core";

// Full pipeline: loadConfig → generate → buildSitemap → buildLlmsFiles → buildSiteArtifacts → buildOgImages
await prepareDirectory("/path/to/space");
```

`prepareDirectory(cwd = process.cwd())` is the single entry point used by both the CLI (`grove check`) and the Astro integration (`packages/core/src/prepare.ts`). It runs every emit step in the right order.

## Sitemap

```ts
import { buildSitemap, buildSitemapXml } from "@grove-dev/core";

// buildSitemap builds the entries AND writes public/sitemap.xml for you
const { path, urlCount } = await buildSitemap(
  { generatedAt: new Date().toISOString(), items, collections },
  "/path/to/space",
);

// buildSitemapXml is the pure string-builder buildSitemap calls internally,
// exported for callers that already have a SitemapEntry[] and want the XML only
const xml = buildSitemapXml(entries);
```

`buildSitemap(input: SitemapInput, cwd?, config?)` (`packages/core/src/sitemap.ts`) is async and writes the file; `buildSitemapXml(entries: SitemapEntry[])` is synchronous and does not write anything. A single `sitemap.xml` is emitted. There is no separate sitemap index.

## Built-site SEO check

```ts
import { checkBuiltSite, type BuiltSiteCheckOptions, type BuiltSiteCheckResult } from "@grove-dev/core";

const result: BuiltSiteCheckResult = await checkBuiltSite({
  distDir: "dist",
  retiredBrands: ["Old Name"],
} satisfies BuiltSiteCheckOptions);
if (result.errors.length) process.exitCode = 1;
```

`checkBuiltSite(options?)` (`packages/core/src/seo-check.ts`) reads the built HTML, `data/generated/site-config.json`, `records.full.json` and the collection files, and returns `{ errors, warnings, indexable, noindex, policyNoindex, checked }`. It is what [`grove seo`](/reference/cli/#grove-seo) runs; see there for the list of checks.

## Index policy

```ts
import {
  recordIndexable,
  recordIndexInput,
  collectionIndexable,
  taxonomyTermIndexable,
  hasEditorialBody,
  NOINDEX_FOLLOW,
  RECORD_INDEX_POLICIES,
  LISTING_INDEX_POLICIES,
} from "@grove-dev/core";

recordIndexable({ hasBody, reviewed, visibility, seoIndex }, config.seo.recordIndexPolicy);
// The same input, read from a record (visibility, curation.reviewed, seo.index):
recordIndexable(recordIndexInput(record, hasBody), config.seo.recordIndexPolicy);
collectionIndexable({ introduction, hasBody, seoIndex, entryCount }, config.seo.collectionIndexPolicy);
taxonomyTermIndexable({ description, count }, config.seo.taxonomyIndexPolicy);
hasEditorialBody(record.content); // non-empty Markdown body besides an opening `# Title`
```

The rules behind `seo.*IndexPolicy` (`packages/core/src/index-policy.ts`), shared by the page models and the sitemap. Types: `RecordIndexPolicy`, `ListingIndexPolicy`, `IndexPolicyConfig`, `RecordIndexInput`, `RecordIndexSource`, `CollectionIndexInput`, `TaxonomyTermIndexInput`. `NOINDEX_FOLLOW` is the robots value an excluded page carries. See [SEO & social → Index policy](/outputs/seo/#index-policy).

## Page dates

```ts
import { pageDates, latestDate } from "@grove-dev/core";

pageDates(record); // { published?: addedAt, modified?: latest of updatedAt, curation.reviewedAt, addedAt }
latestDate("2026-01-10", undefined, "2026-03-01T00:00:00Z"); // "2026-03-01T00:00:00Z"
```

`pageDates` (`packages/core/src/page-dates.ts`) is the one source of a record page's dates: the sitemap `lastmod`, the record JSON-LD `datePublished` / `dateModified` and the "Updated" line on the page all read it. Invalid dates are skipped; the repository's push date is never used. `latestDate(...values)` returns the latest valid date as written. Types: `PageDateSource`, `PageDates`.

## llms.txt

```ts
import { buildLlmsTxt, buildLlmsFullTxt, buildLlmsFiles } from "@grove-dev/core";

const short = buildLlmsTxt(input, config);      // description, collections, categories, about links
const full = buildLlmsFullTxt(input, config);   // one index line + one detail section per record
const both = await buildLlmsFiles(input, cwd, config); // writes both files, returns { txtPath, fullPath, indexed }
```

The two-file `llms.txt` family is the framework's machine-readable surface. See [LLM-oriented outputs](/outputs/llm/) for the format.

## Site artifacts

```ts
import { buildRobotsTxt, buildOgImageSvg, buildSiteArtifacts } from "@grove-dev/core";

const robots = buildRobotsTxt({ siteUrl: siteConfig.site.url ?? "" });
const ogSvg = buildOgImageSvg(siteConfig);
const { robotsPath, ogImagePath, robotsWritten, ogImageWritten } = await buildSiteArtifacts(
  "/path/to/space",
  siteConfig,
);
```

`buildSiteArtifacts(cwd, config, stats?)` writes `robots.txt` and `og-image.svg` under `config.paths.publicDir` (`packages/core/src/site-artifacts.ts`). Both are sentinel-owned: the first emission prepends a `# grove-generated: edit this file to take ownership` marker to `robots.txt` and a `<!-- grove-generated: edit this file to take ownership -->` marker to `og-image.svg`; subsequent runs honor user edits.

`buildSiteArtifacts` also writes `public/badges/featured.svg` and `featured-dark.svg` — the "Featured on <site>" README badge record pages offer to maintainers — from `buildFeaturedBadgeSvg(siteName, variant)`, with the same ownership marker.

## Outbound attribution

```ts
import { withRef, resolveOutboundRef, DEFAULT_REF_SKIP_HOSTS } from "@grove-dev/core";

const ref = resolveOutboundRef(config.outbound.ref, config.site.url); // "example.dev" | false
withRef("https://anarlog.so/download", { ref }); // → "https://anarlog.so/download?ref=example.dev"
withRef("https://github.com/o/r", { ref });       // unchanged: forge
```

`withRef(url, { ref, skipHosts })` (options type `OutboundOptions`) adds `ref` unless attribution is off, the host (or a parent domain) is in `DEFAULT_REF_SKIP_HOSTS` or `skipHosts`, or the URL already has `ref` / `utm_source`. `site-config.json` carries the resolved `outbound` block for components.

## Record page helpers

```ts
import { curationLabelDisplay, installChannels, licenseSummary } from "@grove-dev/core";

curationLabelDisplay(["hot", "mature"], { archived: true }); // → ["Established"]
installChannels(record.distribution.channels, { repoUrl, preferLocal: true });
licenseSummary({ names: ["MIT"], model: "open-core" }); // → { label: "MIT", qualifier: "open core", all: ["MIT"] }
```

Pure rules behind the record page (`packages/core/src/record-page.ts`), reusable by a site that renders its own page:

- `curationLabelDisplay(ids, { names?, archived?, stale? })` maps `curation.labels` ids to visitor copy (`DEFAULT_CURATION_LABELS`: `hot` → "Trending", `mature` → "Established"), with `names` overrides (`false` hides one), and drops "Trending" on an archived or stale repository.
- `installChannels(channels, { repoUrl?, preferLocal?, labelFor? })` returns verified channels only, never one pointing at the repository, as `{ type, url, label, action, platform?, host, primary }`: a `primary: true` channel first, then stores and package managers, downloads, self-hosting, a hosted web app (with `preferLocal: false` the web app ranks with the stores). `normalizeChannelType` maps aliases (`snap` → `snapcraft`, `docker` → `self-host`).
- `licenseSummary({ names, model? })` returns the first license with a qualifier ("open core", "+N more", "multiple licenses"), or `null`.

## License placeholders

`isDetectedLicense(spdxId)` is `false` for GitHub's placeholders (`NOASSERTION`, `OTHER`, `NONE`, `UNLICENSED`) and empty ids — use it before showing a license as a fact. `licenseDisplay` shows `OTHER` as "Other" and the other placeholders (and empty ids) as "License not detected".

## OG cards (PNG)

```ts
import { buildOgImages, renderOgPng } from "@grove-dev/core";

const result = await buildOgImages("/path/to/space", siteConfig, {
  records,
  collections,
  taxonomies,
});
// result: { written, skipped, removed, failed } — also writes data/generated/og-manifest.json
```

Renders per-page PNGs via satori + resvg. Non-fatal — a render failure on one page doesn't break the build. `removed` counts stale cards deleted: ones the previous manifest recorded that this build no longer produces.

The card text helpers are exported for pages that describe the card:

| Export | What it does |
|---|---|
| `ogRecordSubline({ description, summary })` | A record card's sub-line: the short description, else the summary's first sentence, cut on a word boundary at `OG_SUBLINE_MAX` (110) characters |
| `ogStarsLabel(stars)` | `"81K"`-style label, `undefined` under `OG_STARS_MIN` (1,000) |
| `ogLocale(locale)` | `og:locale` as `language_TERRITORY` (`en` → `en_US`) |

## README

```ts
import {
  buildAwesomeReadme,
  injectAwesomeReadmeBlock,
  parseAwesomeReadmeSections,
  AWESOME_README_START,
  AWESOME_README_END,
} from "@grove-dev/core";

const markdown = buildAwesomeReadme({
  site: { name, tagline, description, url, repoUrl },
  records,
  categories,
  generatedAt: new Date().toISOString(),
  readme: config.readme,
});
const readmeWithBlock = injectAwesomeReadmeBlock(existingReadme, markdown);

// Extract an existing sentinel block from a README for inspection.
const { start, end } = parseAwesomeReadmeSections(existingReadme);
```

The command `grove readme generate` is `loadNormalizedRecords` + `toAwesomeReadmeRecord` + `buildAwesomeReadme` + `injectAwesomeReadmeBlock`. `toAwesomeReadmeRecord(record)` projects a normalized record onto the README entry shape, including its effective visibility. `parseAwesomeReadmeSections` is exported for tools that want to inspect or validate the sentinel block without rendering.

With `readme.entryLinkTarget: 'detail'`, also pass `directoryRoute` so entries can link to record pages:

```ts
import { assertReadmeLinkConfig, directoryRoute, recordDetailUrl } from "@grove-dev/core";

// Route segment of record pages: routes.directory, or the blueprint default.
const route = directoryRoute(config); // "apps"

// Throws when 'detail' links cannot be built (no site.url or route).
assertReadmeLinkConfig({ readme: config.readme, site: config.site, directoryRoute: route });

recordDetailUrl("https://example.org", route, "immich"); // "https://example.org/apps/immich/"
```

`buildAwesomeReadme` calls `assertReadmeLinkConfig` itself; call it directly to fail early in your own tooling.

## JSON-LD

```ts
import {
  breadcrumbSchema,
  definePageDocument,
  faqSchema,
  itemPageSchema,
  softwareSourceCodeSchema,
  validateJsonLd,
} from "@grove-dev/core";

// A record page: the page itself, the project it is about, and where it sits
const url = "https://example.com/projects/ollama/";
const structuredData = [
  itemPageSchema({ url, name: "Ollama", description: "Run LLMs locally.", siteUrl: "https://example.com" }),
  softwareSourceCodeSchema({
    url,
    name: "Ollama",
    description: "Run LLMs locally.",
    repoUrl: "https://github.com/ollama/ollama",
  }),
  breadcrumbSchema(
    [
      { url: "https://example.com/", name: "Home" },
      { url: "https://example.com/projects/", name: "Projects" },
      { url, name: "Ollama" },
    ],
    { id: `${url}#breadcrumb` },
  ),
];

const doc = definePageDocument({
  identity: { type: "record", canonical: new URL("https://example.com/projects/ollama/"), language: "en" },
  metadata: { title: "Ollama", description: "Run LLMs locally.", robots: "index,follow", openGraph, twitter },
  structuredData,
  discovery: { includeInSitemap: true, includeInLlms: true, relatedLinks: [] },
});

const issues = validateJsonLd(doc.structuredData);
```

`definePageDocument(input: PageDocument): PageDocument` (`packages/core/src/page-document.ts`) validates and returns the full page contract — `identity`, `metadata`, `structuredData`, `discovery`. `PageIdentity.type` is `home | directory | collection | record | content | empty | 404`. `itemPageSchema`, `softwareSourceCodeSchema` and `breadcrumbSchema` are the record-page builders the Astro page models use: the `ItemPage` points at `<url>#record` and `<url>#breadcrumb` by default. `buildJsonLd` is a separate, overloaded builder for the `structuredData` array itself — it takes a `SiteInput | CollectionInput | RecordInput | ContentInput`, not a `PageDocument`. Its record branch (`RecordInput`, via `recordSchema`) is deprecated for `kind: "application"`: it emits a `SoftwareApplication` node, which `grove seo` reports as an error. `faqSchema({ url, items })` takes a `FaqInput` (`items: { question, answer }[]`) and returns one `FAQPage` node to append to a page graph; it is not part of the `buildJsonLd` overload. `validateJsonLd(nodes)` returns a `JsonLdValidationIssue[]` directly — an empty array means the graph is valid.

`siteSchema` returns the WebSite (`<origin>/#website`) and Organization (`<origin>/#org`) nodes; `websiteId(siteUrl)` and `organizationId(siteUrl)` build those ids for page nodes that point at them. `isSvgLogo(logo)` is the test `siteSchema` uses to drop an SVG Organization logo. `organizationLogoIssues(logo, root?)` returns the `grove check` warnings for `site.organization.logo` — an SVG, a missing file, or a PNG/JPEG under `ORGANIZATION_LOGO_MIN_PX` (112) on a side, read from the file header; remote URLs are skipped.

## Schemas

```ts
import {
  defineConfig,
  blueprintSchema,
  projectRecordSchema,
  resourceRecordSchema,
  entityRecordSchema,
  healthBlockSchema,
  decisionSchema,
  auditSchema,
  readmeConfigSchema,
  subjectSchema,
  relationSchema,
  relationTypeSchema,
  relationEvidenceSchema,
} from "@grove-dev/core";

const parsed = projectRecordSchema.parse(rawYml);
const config = defineConfig(rawConfig); // the config schema itself is not exported
```

Schemas are built with Zod 4 and are the source of truth for the YAML format. Use them to:

- Validate a record before writing it.
- Build a custom importer that produces valid records.
- Generate TypeScript types via `z.infer<typeof XxxSchema>`.

Every record, decision, health, collection and audit/readme/record-page schema is exported. The config schema is not: validate a config with `defineConfig` or `loadConfig`. The complete list:

| Export | Source |
|---|---|
| `blueprintSchema`, `Blueprint`, `blueprintKind` | `packages/core/src/schema.ts` |
| `resourceKindSchema` | `packages/core/src/schema.ts` |
| `projectTypeSchema`, `resourceTypeSchema`, `entityTypeSchema`, `appLabelSchema` | `packages/core/src/schema.ts` |
| `scoreSchema`, `linksSchema` | `packages/core/src/schema.ts` |
| `githubRepositorySchema`, `githubMetadataSchema`, `githubLicenseSchema` | `packages/core/src/schema.ts` |
| `healthBlockSchema`, `healthEntrySchema`, `healthFileSchema`, `healthStatusSchema`, `healthTierSchema` | `packages/core/src/schema.ts` |
| `decisionSchema`, `decisionsFileSchema`, `overrideSchema`, `overridesFileSchema` | `packages/core/src/schema.ts` |
| `projectRecordSchema`, `resourceRecordSchema`, `entityRecordSchema` | `packages/core/src/schema.ts` |
| `resourceSchema`, `recordsFileSchema` | `packages/core/src/schema.ts` |
| `auditSchema`, `readmeConfigSchema`, `recordPageSchema` (`RecordPageConfig`) | `packages/core/src/schema.ts` |
| `normalizeGithubIntegration` | `packages/core/src/schema.ts` |
| `siteSchema`, `websiteId`, `organizationId`, `itemPageSchema`, `softwareSourceCodeSchema`, `SOFTWARE_SOURCE_CODE_FIELDS`, `collectionSchema`, `contentSchema`, `recordSchema`, `softwareApplicationSchema`, `SOFTWARE_APPLICATION_FIELDS` (the last three deprecated for applications) | `packages/core/src/page-document.ts` |

`defineConfig`, `loadConfig` and `validateProject` (types `ValidationIssue`, `ValidationResult`, `ValidationSeverity`) are in `packages/core/src/{config,validate}.ts`. To load merged records, use [`loadNormalizedRecords`](#records).

## GitHub sync

```ts
import {
  parseGithubRepoUrl,
  fetchGithubMetadata,
  enrichFromGithubHtml,
  buildGithubSyncPatch,
  pruneLegacyGithubFields,
} from "@grove-dev/core";

const ref = parseGithubRepoUrl("https://github.com/ollama/ollama"); // { owner, repo } | undefined
if (!ref) throw new Error("not a GitHub URL");
const metadata = await fetchGithubMetadata(ref, process.env.GITHUB_TOKEN); // undefined when the repo is unreachable
const enriched = await enrichFromGithubHtml("https://github.com/ollama/ollama");
if (metadata) {
  const patch = buildGithubSyncPatch(metadata, existingRecord.github);
}
const cleanedGithub = pruneLegacyGithubFields(existingRecord.github);
```

The token-free HTML fallback (`enrichFromGithubHtml`) fetches the public GitHub page, parses it, and returns `homepage`, `license`, `language`, `topics` — only fields the REST API didn't reach.

`pruneLegacyGithubFields` drops fields an older `sync github` wrote but nothing reads today (`latestRelease`, `files`, `labels` — see [Sync GitHub metadata](/automation/sync-github/)); `sync github` calls it on the existing `github` block before merging `buildGithubSyncPatch`'s output on top, so a record self-heals on its next sync.

`rateLimitWaitMs` and `sleep` are exported for backoff scheduling in long-running sync loops.

### GitHub sync cache

`grove sync github` writes one JSON entry per record to `paths.githubCache`; the record normalizer (`loadNormalizedRecords`, see [Records](#records)) resolves a record's `github` and `health` through this helper (cache > inline > `paths.health`).

```ts
import {
  loadGithubCache,          // (config, cwd?) → { dir, entries: Map<slug, entry>, errors }
  resolveRecordGithub,      // (rawRecord, entry?, freshness?) → { record, github, health, conflicts, syncStale? }
  githubSyncFreshness,      // (entry, { maxAgeDays?, now? }?) → { stale: false } | { stale: true, cause, detail }
  githubSyncFreshnessOptions, // (config) → { maxAgeDays } from sync.github.maxAgeDays
  githubCacheConflicts,     // (rawRecord, entry?) → string[] of inline-vs-cache field differences
  githubCacheDir,           // (config, cwd?) → absolute cache directory
  nextGithubCacheEntry,     // (previous, attempt) → next entry (lastSuccessAt / partialFailures rules)
  seedGithubCacheEntry,     // (slug, rawRecord) → entry built from legacy inline blocks
  serializeGithubCacheEntry,// (entry) → deterministic JSON text with trailing newline
  writeGithubCacheEntry,    // (dir, entry) → false when the file already held these bytes
  migrateRecordGithub,      // (slug, yamlText, existing?) → { text, entry, moved, conflicts }
  removeTopLevelYamlKeys,   // (yamlText, keys) → text with only those top-level blocks removed
  githubCacheEntrySchema,   // Zod schema for one cache file
  GITHUB_CACHE_SCHEMA_VERSION,
  GITHUB_CACHE_MAX_FAILURES,
  GITHUB_SYNC_MAX_AGE_DAYS, // 14, the default for sync.github.maxAgeDays
  SYNC_STALE_REASON,        // "sync_stale"
} from "@grove-dev/core";

const cache = await loadGithubCache(config);
const { record, conflicts, syncStale } = resolveRecordGithub(
  raw,
  cache.entries.get(slug),
  githubSyncFreshnessOptions(config),
);
```

Pass the freshness options, as every Grove reader does: a stale entry's health then resolves as `status: unknown` with `staleReason: sync_stale`, and `syncStale` says why. Without them the cached block is returned as-is.

Types: `GithubCache`, `GithubCacheEntry`, `GithubCacheFailure`, `GithubCacheSource`, `GithubCacheMigration`, `GithubFieldSource`, `GithubSyncAttempt`, `GithubSyncFreshness`, `GithubSyncFreshnessOptions`, `ResolvedRecordGithub`.

## Helpers and IO

A small set of pure utilities round out the surface.

```ts
import {
  hostOf,            // shared OG host resolution (used by site-artifacts and og-image)
  slugify,           // kebab-case slug helper
  uniqueSlug,        // heading-anchor collision counter (markdown renderer)
  stringifyRecordYaml, // YAML serializer that preserves comments / structure
  readYamlFile, writeYamlFile, writeTextFile, // IO helpers used by importers
} from "@grove-dev/core";
```

`slugify`/`uniqueSlug` are exported because `@grove-dev/astro`'s markdown renderer uses them to keep heading anchors stable across re-renders.

## Content body helpers

```ts
import {
  extractToc, headingSlug, readContentFile,
  readingMetrics, resolveContentPath, shiftHeadings,
  splitFrontmatter, stripFrontmatter, stripLeadingH1,
} from "@grove-dev/core";

const toc = extractToc(markdownBody);
const content = readContentFile(contentPath, candidatePaths);
const embedded = shiftHeadings(stripLeadingH1(content.body), 3);
```

These read and shape the `content/records/<slug>.md` body that accompanies a record. Pure helpers; safe to import from server-only contexts.

`splitFrontmatter(text)` returns `{ frontmatter, body, hasFrontmatter }`. It is the one frontmatter rule: `readContentFile` uses it for bodies and the record normalizer uses it for Markdown records. The closing `---` is only looked for in the first 200 lines, so a horizontal rule further down is never mistaken for it.

`stripLeadingH1` drops a body's opening `# Title` line — the detail page already renders the record name as its `<h1>`, so a second one never reaches the page. `shiftHeadings` pushes every heading deeper (capped at `######`); `llms-full.txt` uses both so a record's body sits below its `### <name>` section instead of outranking it. Headings inside fenced code blocks are left alone.

## Importer helpers

`grove import` uses these under the hood; they're exported for custom importers.

```ts
import {
  detectGithubRepo, parseAwesomeMarkdown, parseEntry, parseSections,
  importAwesomeList, writeImportedRecords,
} from "@grove-dev/core";
```

`parseAwesomeMarkdown` understands the `sindresorhus/awesome` README format. `parseEntry` and `parseSections` are the lower-level primitives for custom parsers.

## Contributors

```ts
import { syncContributors } from "@grove-dev/core";

const result = await syncContributors({
  cwd: process.cwd(),
  generatedDir: "data/generated",
  repoUrl: "https://github.com/me/my-space",
});
console.log(result.contributors, result.repositories);
```

Writes `data/generated/contributors.json` and `data/generated/repo-stats.json`. Gated by `integrations.github.contributors`.

## Health

```ts
import { classifyHealth } from "@grove-dev/core";

const entry = classifyHealth(record.slug, githubSignal); // { id, health }
```

`classifyHealth` is the function `grove sync github` runs per record. Exposed for custom importer flows that need to compute the `health` block without doing a full sync.

```ts
import { PUSH_AGE_BANDS, pushAgeBand } from "@grove-dev/core";

pushAgeBand(400); // { id: "stale", maxDays: 548, staleReason: "no_push_6_months", reason: "No push in the last 6 months" }
```

`PUSH_AGE_BANDS` is the one push-age table behind `classifyHealth` and `classifyRepositoryHealth`: ≤ 183 days `active`, ≤ 548 `stale`, ≤ 730 `needs_review`, beyond that `inactive`. Types: `PushAgeBand`, `PushAgeBandId`.

## README health check

```ts
import { runReadmeHealthCheck } from "@grove-dev/core";

const report = await runReadmeHealthCheck(markdown, {
  file: "README.md",
  token: process.env.GITHUB_TOKEN, // optional; raises the rate limit
  concurrency: 4,
});
console.log(report.summary.healthyPercent, report.summary.archived);
```

`runReadmeHealthCheck` is what `grove health [readme]` runs. It checks every repository linked from a Markdown list — an awesome list, a README — and needs no Grove project, so it works on a list that has not been imported yet. `report.entries` keeps one result per list item; `report.summary` counts entries detected, repositories resolved, archived, unavailable, moved, duplicates, likely stale, and unresolved.

It is three steps, each exported for callers that need only part of the pipeline:

```ts
import {
  extractCandidates,
  inspectRepositories,
  inspectRepository,
  classifyRepositoryHealth,
  createMemoryCache,
  canonicalRepoKey,
} from "@grove-dev/core";

const candidates = extractCandidates(markdown, { file: "README.md" });
const evidence = await inspectRepository("https://github.com/immich-app/immich", { token });
const verdict = classifyRepositoryHealth(evidence); // { status, confidence, evidence, counterEvidence }
```

- `extractCandidates(markdown, options?)` turns every list item into a `CandidateEntry`. Unlike `parseAwesomeMarkdown` it drops nothing: an item with no link still becomes a candidate, with a low confidence and a warning.
- `inspectRepository(url, options?)` fetches the evidence for one GitHub repository — API first, HTML as a fallback when the API is unavailable (flagged `partial-evidence-html-fallback`). `inspectRepositories(urls, { concurrency, cache })` does the same for a batch, fetching each repository once however many times it is linked.
- `createMemoryCache()` is the default in-process `RepositoryEvidenceCache`; pass your own `{ get, set }` to persist evidence between runs. `canonicalRepoKey(owner, repo)` is the lowercase `owner/repo` key the cache and duplicate detection share.
- `classifyRepositoryHealth(evidence)` returns an explainable verdict — `active`, `maintained`, `stable`, `likely-stale`, `archived`, `broken`, or `unknown` — with a confidence and the evidence for and against it. It reads the same `PUSH_AGE_BANDS` table as `classifyHealth`, so the cutoffs are identical in a README check and in a synced record.

## Collections

```ts
import {
  filterEntries,
  rankEntries,
  runCollection,
  findRelated,
  loadCollections,
  parseCollectionFile,
  collectionDefinitionSchema,
  CollectionFileError,
  toCollectionEntries,
  LENSES,
  lensById,
  scoreTier,
} from "@grove-dev/core";

const filtered = filterEntries(records, { stacks: ["flutter"], excludeStatuses: ["archived"] });
const ranked = rankEntries(filtered, { preset: "quality" });
const result = runCollection(loadedCollection, records);
const related = findRelated(loadedCollection, allCollections, 3);
const collections = await loadCollections(cwd);
const entries = toCollectionEntries(fullRecords, { routeSlug: "apps" });
const lens = lensById("hot");
const tier = scoreTier(record.curationScore ?? 0);
```

`filterEntries`/`rankEntries` take a `CollectionQuery`/`CollectionRanking` (`packages/core/src/collections.ts`). `runCollection(collection, entries)` filters and ranks in one call (`packages/core/src/collector.ts`). `findRelated(target, all, limit)` finds other collections with overlapping query facets — it operates on collections, not records (`packages/core/src/related.ts`). `LENSES` is a plain array of lens definitions; `lensById(id)` looks one up by id (`packages/core/src/directory-lenses.ts`) — there is no `LENSES.<id>()` call form. `scoreTier(n)` buckets a 0-100 score into a 0-4 tier (`packages/core/src/directory-scores.ts`). These are the building blocks of every curated page — the collection runner pre-resolves entries and ranking so the page render is a pure read.

`loadCollections` parses every `data/collections/*.yml` with `collectionDefinitionSchema` — defaults applied (`kind: curated`, `query: {}`, `ranking.preset: curated`, `seo.index: true`), unknown top-level keys kept. A file that is not a YAML mapping or fails the schema throws a `CollectionFileError` carrying the `file` and a `problems[]` list, one `path: message` string per failing field. `parseCollectionFile(file, text)` is the single-file form; `grove check` uses it to report the same problems as `collection_invalid` issues instead of a thrown build.

`runCollection` resolves hand-picked `entries` as well as the `query`: membership is the union of both, an empty query only takes part when there are no picks, `pinned` picks lead in file order, and a pick's `note` lands on the returned entry (`CollectionEntry.note`, `CollectionEntry.pinned`). `CollectionPick` and `CollectionFaqItem` are the element types of `Collection['entries']` and `Collection['faq']`.

`filterEntries` also understands `query.relatedTo: { type?, subjects }`, matching `CollectionEntry.relations`; `findRelated` counts a shared subject (a collection's `subject` or its `relatedTo.subjects`) as overlap, so a hub relates to other collections covering the same subject. `findRelated(target, all, limit, { entries, members?, isEligible? })` also relates collections whose members share at least half their categories, puts comparison hubs first and breaks ties on shared member tags, then the slug; a collection's `related: [slugs]` replaces the computed list.

Three predicates describe a collection: `isComparisonHub(c)` — it has a `subject` or `query.relatedTo`; `isHandPicked(c)` — its members are only its `entries` (no query criteria), the only kind of list share cards call "curated"; `queryHasCriteria(query)` — the query narrows the stream at all.

`toCollectionEntries(records, { routeSlug, now? })` is the one record → `CollectionEntry` projection, shared by the collection page model and the OG-image pipeline so both count a collection the same way. It drops records hidden or removed by either `visibility` or `health.visibility`, reads `status` from `health.status` (the value `excludeStatuses` matches — the record's own `visibility` only ever says `keep`), and fills the ranking inputs: a curated `scores.activity` / `scores.curation` wins; otherwise activity is the mean of release freshness (180 days), push freshness (90 days) and the share of synced commits from the last three months, and curation is GitHub stars on a log scale (`log10(stars + 1) / 5`, capped at 1). `now` is injectable for tests.

## Audit budget

```ts
import { evaluateBudget, DEFAULT_BUDGET } from "@grove-dev/core";

const violations = evaluateBudget(auditResult, pageManifestEntry, DEFAULT_BUDGET);
if (violations.length > 0) {
  console.error(violations);
}
```

`evaluateBudget(result: AuditResult, page: PageManifestEntry, budget?)` returns a `BudgetViolation[]` directly — an empty array means the page passed (`packages/core/src/audit.ts`). `DEFAULT_BUDGET` is the framework's quality threshold (Lighthouse "good" ranges for performance, accessibility, best-practices, SEO, LCP, CLS, TBT). `evaluateBudget` is what `grove audit` uses to set `process.exitCode`.

## Cleanup candidates

```ts
import { cleanupStale, pickCleanupCandidates } from "@grove-dev/core";

const { report, path } = await cleanupStale(process.cwd());
// writes data/generated/cleanup-report.json and returns { report, path }
```

These never delete records. The output is a triage list; curators act.

## Icons

```ts
import { syncIconAssets } from "@grove-dev/core";

const result = await syncIconAssets(sourceDir, targetDir, {
  force: false,
  prune: false,
  dryRun: false,
});
// result.written, result.skipped, result.pruned
```

`--force` makes the operation match the source exactly (including prunes). `--check` (dry-run mode) reports drift without writing; the Astro integration runs the same sync on every build, so most sites never need this command.

## Reference schema exports

Every Zod schema the records and config are validated with is exported (`projectRecordSchema`, `resourceSchema`, `collectionDefinitionSchema`, …), except the config schema: validate a config with `defineConfig` or `loadConfig`. New exports can land in a minor version; existing ones are covered by the [stability policy](/project/roadmap/#stability).

## Directory filter keys (single source of truth)

A small set of pure-data constants that the browse-page controller, refine panel, and server view-models all share, so chip labels and URL params never drift apart. See the [Registry and consumer-owned source](/concepts/registry/) concept doc for how this fits the v1 architecture.

- `DIRECTORY_FILTER_KEYS` — facet group key → URL param key (`stacks → stack`, `platforms → platform`, …).
- `DIRECTORY_TAXONOMY_KINDS` — facet group key → taxonomy kind (`stacks → stacks`, `tags → topics`, …).
- `DIRECTORY_FILTER_LABELS` — facet group key → singular display label (`Stack`, `Platform`, …).
- `FACET_DIMENSION_FOR_KEY` — reverse map (URL param key → facet group key).
- `isDirectoryFilterGroupKey(value)` — type guard.

## Channel and media candidates

Used by `grove sync github` with `integrations.github.candidates` and by `grove candidates`.

- `createCandidateCollector(options)` — returns `{ collect({ owner, repo, previous }) }`. It collects channel, logo and screenshot candidates for one repository within `CANDIDATE_REQUESTS_PER_RECORD`, spacing Repology requests by `REPOLOGY_MIN_INTERVAL_MS`. It never throws: failures come back as strings.
- Discovery helpers (pure):
  - `findFastlane`, `findGradleAppFiles`, `parseGradleApplicationIds`
  - `findMetainfoFiles`, `parseAppstream`
  - `findWebManifests`, `pickManifestIcon`
  - `findAssetLogos`, `isExcludedPath`
  - `installableAssets`, `repologyChannels`, `sameVersion`
- `probeImageBytes(bytes)`, `imageFormatFromPath(path)`, `IMAGE_PROBE_BYTES` — read the format and pixel size from the leading bytes of an image.
- `mergeRecordCandidates(previous, next, failedSources)`, `sortRecordCandidates` — deterministic order, `fetchedAt` carry-over, and candidates kept from a failed source.
- `candidateRows(slug, candidates, reviews, record)`, `listRecordCandidates(config, cwd, { slug, all })`, `loadCandidateReviews`, `normalizeCandidateUrl` — review status: `pending`, `approved`, `rejected` or `in-record`.
- Schemas:
  - `candidateOriginSchema`, `candidateKindSchema`, `candidateProvenanceSchema`
  - `channelCandidateSchema`, `mediaCandidateSchema`, `recordCandidatesSchema`
  - `candidateReviewSchema` (the `candidates:` list in `decisionsFileSchema`)
- Types:
  - `CandidateCollector`, `CandidateCollectorOptions`, `CandidateCollectInput`, `CandidateCollection`
  - `TreeFile`, `FastlaneFiles`, `AppstreamFacts`, `RepologyPackage`, `RepologyChannel`
  - `CandidateOrigin`, `CandidateKind`, `CandidateProvenance`, `CandidateReview`
  - `ChannelCandidate`, `MediaCandidate`, `RecordCandidates`
  - `CandidateRow`, `CandidateStatus`, `CandidateListing`, `ListCandidatesOptions`
  - `ImageFacts`, `ImageFormat`, `GithubCacheFailureSource`

## YAML string helpers (submit form, future CLI emit)

Pure, dependency-free helpers for emitting a record draft. The registry's `submission-client.astro` runs in the browser through `define:vars`, which only carries JSON, so it writes the same rules out inline; these exports are the tested reference for them and for your own scripts.

- `recordSlugify(value)` — coerce any input to a URL-safe hyphen slug.
- `parseGithubRepo(value)` — parse a GitHub URL into `{ owner, repo }` or return null.
- `yamlQuote(value)` — quote a scalar for safe inclusion in a YAML double-quoted string.
- `yamlLines(values, indent?)` — render a YAML block sequence with a given indent.

## Taxonomy inference

- `inferStackFromTopics({ language, topics })` — suggest a stack id (e.g. `flutter`, `ios`, `android`) from a repository's GitHub metadata. The submit form applies the same rules inline to pre-fill the primary-stack field.

## `@grove-dev/astro/server` view models

Page code builds its props from these; each takes `siteConfig` and reads the generated data. Beyond the page models (`getHomePageModel`, `getRecordDetailModel`, `getCollectionPageModel`, `getContributorsPageModel`, …), two helpers back the 1.0 UI:

```ts
import { getCollectionTiles, getSubmissionsBySubmitter } from "@grove-dev/astro/server";

// One card per collection: title, takeaway, editorial (curator notes?), count and
// countLabel, faces (entry avatars), examples (first entries with note / stars),
// reviewedAt, isEmpty.
const tiles = getCollectionTiles(collections, entries, siteConfig);

// Records grouped by `submittedBy`, most first:
// [{ id: "octocat", login: "octocat", items: [{ slug, name, url }] }]
const people = getSubmissionsBySubmitter(siteConfig);
```

`entries` come from `recordsToCollectionEntries(records, siteConfig)`; each entry carries `avatarUrl` (the record's `logoUrl`, else the GitHub owner's avatar) and `tags`.

## See also

- [Configuration reference](/reference/config/) — every `grove.config.ts` field.
- [Record schema](/reference/record-schema/) — every record kind and field.
- [CLI reference](/reference/cli/) — the command-line surface that wraps this API.
- [Plugin author guide](/reference/plugin-author-guide/) — for `@grove-dev/starlight`-class extensions.

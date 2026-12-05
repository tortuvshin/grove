---
title: Roadmap
description: What Grove ships today, what is being worked on, what may happen later, and what will never be built.
---

This page is the shipping state, not a schedule. It is grouped by status:
what exists today, what is actively in flight, what is directional, and
what is an explicit non-goal.

For per-version detail, read
[`CHANGELOG.md`](https://github.com/tortuvshin/grove/blob/main/CHANGELOG.md)
at the repo root.

<!-- x-release-please-start-version -->
## Shipped — `1.11.1`
<!-- x-release-please-end -->

Four packages, released in lockstep at the same version.

| Package | Role |
|---|---|
| `@grove-dev/core` | Schema, config, importers, validation, taxonomy, sync, the build pipeline, the awesome-list README generator, and the audit budget |
| `@grove-dev/cli` | The `grove` command |
| `@grove-dev/astro` | The Astro integration and the server-side view models. It ships no `.astro` components or layouts — those moved to the registry in 0.8.0 |
| `@grove-dev/starlight` | The Starlight theme plugin this documentation site runs on |

A fifth workspace package, `@grove-dev/registry`, is the canonical UI
source. It is `private: true`, is never published to npm, and is versioned
on its own line — see [The registry](#the-registry) below.

`@grove-dev/ui`, `@grove-dev/svelte`, and `@grove-dev/nextjs` do not exist
in the workspace and have never been published.

### Renderer

Astro is the only renderer. `pnpm dev` and `pnpm build` are `astro dev` and
`astro build`; the `@grove-dev/astro` integration hooks
`astro:config:setup` and runs the whole data pipeline from there, so a
build needs no prebuild script of its own.

### The registry

The UI a space renders is not imported from a package — it is installed
into the space's own `src/` and owned there, shadcn-style.
`@grove-dev/registry` builds the items, the docs site serves them at
`https://withgrove.dev/r/<item>.json`, and `@grove-dev/cli` bakes a
snapshot of the same items into its own tarball so `grove init` works
without a network round-trip to the docs site.

`grove init` installs `@grove/default`, which inlines every item.
Individual items (`@grove/browse`, `@grove/record`, …) install through
`shadcn add @grove/<item>` with their dependency chain resolved.

`grove update` reconciles an installed scaffold against upstream: it diffs
the registry against what is in the space, and **never overwrites a file
the space has modified**. `.grove/registry.lock.json` is the install-time
snapshot it diffs against, and it is a committed artifact — like a package
lock. `--adopt` re-opens the update channel for a space whose lockfile
went missing.

`apps/example` mirrors the generated `default` scaffold byte-for-byte,
enforced in CI, so the reference consumer and the registry cannot drift.

### CLI surface

Fifteen top-level commands:

```
grove init [directory] [--no-install] [--no-git]
grove check [--strict]
grove update [--adopt] [--check] [--diff] [--force] [--json] [--from PATH|URL]
grove sync github [--limit N] [--max-age DAYS] [--strict]
grove sync contributors
grove cleanup [--strict]
grove audit [--base-url URL] [--mobile|--desktop] [--runs N]
            [--page PATH]… [--json FILE] [--junit FILE]
grove import <source>
grove collection promote --from PATH --slug SLUG [--title T] [--description D]
grove icons sync [--force] [--check]
grove readme generate [--stdout] [--path PATH] [--check]
grove candidates [--slug SLUG] [--all] [--json] [--markdown]
grove health [readme] [--json]
grove migrate github-cache|markdown-records [--check]
grove seo [--dist DIR] [--quiet]
grove touch <slug...> [--date YYYY-MM-DD]
```

The [CLI reference](/reference/cli/) has the full options, the files each
command reads and writes, and its exit codes.

### Outputs

Rewritten on every build (`grove check`, `astro dev`, `astro build`):

- `data/generated/records.full.json`, `records.index.json`, `records.json`,
  `site-config.json`, `og-manifest.json`
- `public/sitemap.xml`, `public/llms.txt`, `public/llms-full.txt`
- `public/og/**` — per-page PNG social cards
- `public/robots.txt`, `public/og-image.svg`, `public/badges/featured.svg`
  and `featured-dark.svg` — only while Grove still owns them; editing away
  the marker line takes ownership permanently

Written only by their own command: `cleanup-report.json` (`grove cleanup`),
`contributors.json` and `repo-stats.json` (`grove sync contributors`), and
the `README.md` sentinel block (`grove readme generate`).

[Outputs overview](/outputs/overview/) covers every one of these in detail.

### Schema constraints

- One file is one record: `content/records/<slug>.md` with the fields as
  frontmatter and the notes as the body, or `data/records/<slug>.yml`. The filename is the canonical slug; a `slug:` field that
  disagrees is a warning and the filename wins.
- Every record is `kind: project`. `resourceRecordSchema` and
  `entityRecordSchema` exist in the schema file but have no scaffold, no
  routes, and no authoring path — treat them as schema-only.
- The public surface of `@grove-dev/core` is exactly what
  `packages/core/src/index.ts` re-exports. Anything else is internal and
  may change without notice.

## Stability

From 1.0.0 the four npm packages follow [semantic versioning](https://semver.org/).
A breaking change to anything below ships only in a major version; a
minor version adds, a patch fixes.

**Covered by semver**

- The exports of `@grove-dev/core`, `@grove-dev/astro`,
  `@grove-dev/astro/server` and `@grove-dev/starlight` — what each
  package's entry file re-exports, with the types and view-model shapes it
  returns.
- `grove.config.ts` as documented in the [config reference](/reference/config/),
  the [record schema](/reference/record-schema/) and the collection file
  format. A config or record that validates on 1.x keeps validating on 1.x.
- The `grove` commands, flags and exit codes in the
  [CLI reference](/reference/cli/).
- The documented fields of the generated files: `records*.json`,
  `site-config.json`, `llms.txt`, `llms-full.txt`, `sitemap.xml`.

**Not covered**

- Registry components and pages. They are copied into your project and
  are yours; a new registry release never changes them behind your back.
  `grove update` offers upstream changes and keeps every file you edited.
  The registry has its own version line (`@grove-dev/registry`,
  1.5.0 at Grove 1.0).
- Anything not re-exported from a package entry file, undocumented fields
  in generated JSON, and the exact markup and class names of the default
  scaffold.

**Deprecation.** A feature to be removed is marked deprecated in a minor
release — in the docs, in its type, and with a `grove check` warning where
config is involved — and removed no earlier than the next major.

**Runtime.** Node.js 22.12 or newer; Astro 6 or 7.

## Later — directional

None of these are committed. Each happens only if a real Grove-powered
space needs it.

- **A read-only spaces dashboard.** A static page listing known Grove
  spaces, each self-reporting via a JSON file in its own repo. No central
  database, no scraping, no auth.
- **AI-assisted curation, gated.** An optional CLI pass suggesting topics,
  tags, and descriptions for uncurated records. Always a suggestion, never
  a write — the CLI would not modify a record file without a human
  approving.
- **Federation.** One space importing records from another, read-only, with
  no central write authority.
- **Multi-record YAML files.** A single file carrying a `records: [...]`
  array, behind `recordsBundleSchema`.
- **SvelteKit and Next.js renderers.** No demand today, so no scaffolding
  and no templates are committed.
- **Making `resource` and `entity` real.** Turning those schema shapes into
  usable spaces means a scaffold, routes, and templates. Deferred until a
  consumer site needs one.

## Out of scope

Not roadmap items. If a contributor proposes one, the answer is no, and the
"no" is the design decision.

- **A hosted Grove SaaS.** The framework repo is not a marketing funnel.
- **A database, CMS, or admin dashboard.** Data lives in files.
- **A plugin marketplace.** The engine is small enough to fork.
- **Real-time collaboration.** Pull requests are the collaboration layer.
- **Auth, paywalls, private spaces.** Every space is public.
- **Replacing `awesome-*` repos.** Grove runs alongside them.
- **Tying the data model to GitHub.** GitHub is one optional signal, not
  the spine.

## Influencing this list

File an issue describing a real gap you hit while running Grove —
findings from real spaces are what actually move this page. Focused pull
requests land faster than broad ones. See
[CONTRIBUTING.md](https://github.com/tortuvshin/grove/blob/main/CONTRIBUTING.md).

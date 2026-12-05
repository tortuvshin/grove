---
title: CLI
description: Every grove command, every option, every output file. The V1 command surface.
---

The Grove CLI is the `@grove-dev/cli` package. You can run it with
`pnpm dlx` (no install required) or install it as a project
dependency.

```bash
pnpm dlx @grove-dev/cli@latest <command> [options]
```

This page documents every command, every option, and the files each
command reads and writes. Commands are organized by lifecycle: set
up a space, work with records, ship the site.

## `grove init`

Scaffold a new Grove space by installing the `@grove/default` item
from Grove's [shadcn registry](/concepts/registry/).

**Syntax:** `grove init [<directory>] [options]`

**Arguments:**

| Argument | Description | Default |
|---|---|---|
| `<directory>` | Project directory name. Omit to scaffold in the current directory (must be empty). | `.` |

**Options:**

| Option | Description | Default |
|---|---|---|
| `--no-install` | Skip the final `<pm> install` after scaffolding (the package manager you ran `init` with is detected). The shadcn step still installs the scaffold's dependencies. | install runs |
| `--no-git` | Skip `git init` after scaffolding | git init runs |

**Reads:** the copy of `@grove/default` bundled with the CLI itself
(`dist/r/default.json`, copied in at build time) — no registry
request, so `init` works offline.

**Writes:**

- `<directory>/package.json` (scripts `dev`, `build`, `check`;
  `@grove-dev/{core,astro,cli}` at `^<CLI version>` — the registry
  is not a dependency, its files are copied into `src/`)
- `<directory>/tsconfig.json` (Astro base config with the `@/*` path alias)
- `<directory>/components.json`
  (`"registries": { "@grove": "https://withgrove.dev/r/{name}.json" }`)
- `<directory>/grove.config.ts`
- `<directory>/astro.config.mjs`
- `<directory>/content/records/grove.md` — one sample record
- `<directory>/pnpm-workspace.yaml` — pnpm projects only; approves the
  dependency build scripts pnpm would otherwise refuse
- `<directory>/src/**` — every file of `@grove/default`: components,
  layouts, `lib/`, `styles/system.css`, and all page routes (home,
  browse, record detail, taxonomy, collections, submit, about,
  contributors, 404)
- `<directory>/.grove/registry.lock.json` (scaffold `@grove/default`,
  version, and a sha256 per installed file — what `grove update`
  diffs against)

**Behavior:**

1. Writes the config files above.
2. Runs `<pm> dlx shadcn@4.21.0 add <bundled default.json> --yes` with
   the detected package manager, which lands the scaffold in `src/` and
   installs its npm dependencies (astro, tailwindcss,
   `@tailwindcss/vite`, `@astrojs/check`). If shadcn fails, the bundled
   item is written in-process instead, so the result never depends on
   the third-party CLI.
3. Adds the `@grove-dev/*` packages and writes the lock.
4. Runs `<pm> install` and `git init` unless disabled.

Steps 1–3 are transactional: if any of them fails, every file `init`
wrote is removed again, so the retry is simply `grove init`.

`init` writes no `.gitignore`. Add one before your first commit that
covers `node_modules/`, `dist/`, `.astro/`, `data/generated/*` and the
generated public files (`llms*.txt`, `sitemap.xml`, `robots.txt`,
`og-image.svg`, `og/`); `apps/example/.gitignore` is a working copy.

It does **not** scaffold `public/`, `data/` (taxonomy, collections),
`.github/`, or anything under `content/` besides the one sample
record — see the
[deployment](/deployment/overview/) and
[automation](/automation/scheduled/) guides for what to add by hand.
The scaffolder does not prompt at runtime — the blueprint and
integrations are chosen by editing `grove.config.ts` after scaffold.

**Example:**

```bash
pnpm dlx @grove-dev/cli@latest init my-space
cd my-space
pnpm dev
```

**Common errors:**

- `<path> is not empty. Choose a new directory.` — the target must be
  empty, whether it is a named directory or `.`.
- `<pm> exited with <code>` from the final install — the scaffold
  itself completed; run `<pm> install` inside `<directory>/` to retry.

## `grove update`

Reconcile the installed scaffold against the registry upstream
without overwriting files you have edited. Implementation in
`packages/cli/src/update.ts`.

**Syntax:** `grove update [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--adopt` | Write `.grove/registry.lock.json` from what is on disk when the project has none | off |
| `--check` | Print the plan only; exit non-zero if anything needs applying | off |
| `--diff` | Include a unified diff for every `upstream_changed` file | off |
| `--force` | Apply changes even when conflicts exist (locally modified files are still preserved) | off |
| `--json` | Emit a machine-readable JSON summary | off |
| `--from <path-or-url>` | Read `@grove/default` from a local file or URL instead of the registry in `components.json` | registry URL |

**Reads:**

- `.grove/registry.lock.json` — required unless `--adopt` is passed;
  written by `grove init`. **Commit it** — it is the install-time
  snapshot every later update diffs against, like a package lock. A
  `.gitignore` entry of `.grove/` (unanchored) will swallow it.
- `components.json` — the `@grove` registry URL.
- `@grove/default` from that URL (or `--from`); falls back to the
  copy bundled with the CLI.
- Every file the lock lists, under `src/`.

**Writes:** the files classified `new` or `upstream_changed`, and a
refreshed `.grove/registry.lock.json`. Nothing is written with
`--check`.

**Behavior:** each file is compared across three states — installed,
lock, registry — and classified as `unchanged`, `upstream_changed`,
`new`, `locally_modified`, `conflict`, or `removed`. `new` and
`upstream_changed` files are applied; `locally_modified` files are
never overwritten; `conflict` files are preserved and reported (or
applied with `--force`); `removed` files are reported, never deleted.
See [the registry model](/concepts/registry/) for the full table.

**Adopting a project that has no lockfile.** A space scaffolded before
the lockfile existed — or one whose `.gitignore` swallowed `.grove/` —
cannot run `grove update` at all: it exits 1, and `grove init` is the
wrong tool because it installs a scaffold over a live project.
`grove update --adopt` writes the lockfile from the files already
there, then proceeds as a normal update.

Adoption locks every upstream file that exists on disk at *upstream's*
hash. That is deliberate: a file matching upstream classifies as
`unchanged`, a file you have edited classifies as `locally_modified`
and is preserved forever, and a file you never had classifies as `new`
and gets installed. Nothing you wrote is overwritten. Running `--adopt`
on a project that already has a lockfile does nothing special.

To reset one item to upstream regardless of local edits, use the
shadcn CLI instead: `npx shadcn@latest add @grove/<item> --overwrite`.

**Example:**

```bash
grove update --adopt     # first run in a project with no lockfile
grove update --check     # CI gate: is the scaffold current?
grove update --diff      # review every upstream change
grove update             # apply safe changes, keep local edits
```

## `grove import`

Turn an awesome-list README (or any Markdown file full of links)
into `data/records/*.yml`.

**Syntax:** `grove import <source>`

**Arguments:**

| Argument | Description |
|---|---|
| `<source>` | GitHub awesome-list URL (e.g. `https://github.com/avelino/awesome-go`), raw README URL, or path to a local `README.md` |

**Options:** none.

**Reads:**

- `<source>` (URL or file)
- `grove.config.ts` (for the configured blueprint and paths)

**Writes:**

- One `<slug>.yml` per detected record in `<cwd>/data/records/`.
  `paths.recordsDir` is not consulted — move the files if your records
  live elsewhere.
- Records are written with `source: { type: "import" }` so you can
  filter imported vs. hand-authored records later.

**Example:**

```bash
grove import https://github.com/avelino/awesome-go
grove import ./inbox/README.md
```

**Behavior:**

- Each record gets `name`, `description`, `category` and `links` from
  the source, and an empty `tags: []`. `stack`, `stacks`, `platforms`, and
  `projectType` are left empty for curators to fill in.

**Common errors:**

- `Could not load config` — run from a directory with a
  `grove.config.ts`.
- Network errors fetching the URL — `import` does not retry; re-run
  once the network is up.

## `grove check`

Validate data, generate artifacts, and run Astro checks. This is the
V1 single-command entry point — it covers validation, generation,
sitemap, `llms.txt`, `robots.txt`, and `og-image.svg`.

**Syntax:** `grove check [--strict]`

**Options:**

| Option | Description |
|---|---|
| `--strict` | Treat Grove warnings as errors |

**Reads:**

- `grove.config.ts`
- `content/records/*.md` and `data/records/*.yml` (every record file)
- `data/decisions.yml`
- `data/overrides.yml`

**Writes:**

- `data/generated/records.full.json` — every record, every field.
- `data/generated/records.index.json` — slim projection for list pages.
- `data/generated/records.json` — alias for `records.full.json`.
- `data/generated/site-config.json` — site name, tagline, nav, theme.
- `public/sitemap.xml` — sitemap of every visible record.
- `public/llms.txt` — site description and directory link, then collections, categories and about pages; no per-record content.
- `public/llms-full.txt` — one index line plus one detail section per visible record.
- `public/robots.txt` — robots policy with filter-URL guard.
- `public/og-image.svg` — brand-colored OG card.
- `public/og/**.png` — per-page OG cards (home, default, records,
  collections, categories, stacks, licenses), with
  `data/generated/og-manifest.json`.
- `public/badges/featured.svg`, `featured-dark.svg` — the README badge.

**Output:**

```
[grove] <N> records prepared; sitemap and llms files updated.
```

**Example:**

```bash
grove check
grove check --strict
```

**Use this in CI.** `grove init` doesn't generate workflows, but the
reference app's `.github/workflows/ci.yml` (in the Grove repository's
`apps/example/`) shows the pattern: run `grove check` on every PR.

## `grove sync github`

Enrich records with live GitHub metadata (stars, forks, last
commit, license, language, topics).

**Syntax:** `grove sync github [--limit <n>] [--max-age <days>] [--strict]`

**Options:**

| Option | Description |
|---|---|
| `--limit <n>` | Sync only `n` records: the first `n` by filename, or with `--max-age` the `n` stalest. Useful as a rate-limit guard. |
| `--max-age <days>` | Skip records whose last successful sync is newer than `<days>` days and sync the rest stalest first (never-synced records lead). With `--limit`, repeated runs page through a directory too large for one run's API budget. |
| `--strict` | Fail the run (exit 1) if any record could not be synced (API + HTML fallback both failed). An HTML fallback is not a failure. |

**Reads:**

- `content/records/*.md` and `data/records/*.yml` (one at a time; never written)
- `data/cache/github/*.json` (`paths.githubCache`) — the previous
  entry each merge starts from; a record's inline `github`/`health`
  seeds it when there is no entry yet

**Writes:**

- `data/cache/github/<slug>.json` for every record with a GitHub
  repository: a `github.repository` block (API success) or a partial
  `github.html` block (HTML fallback), a `github.sync` block with
  `syncedAt` and `source: "api" | "html"`, the derived `health` block
  (with `integrations.github.health`), `lastSuccessAt`, and the last
  five `partialFailures`. A failed record keeps its previous data;
  only `partialFailures` grows. See
  [the cache file](/automation/sync-github/#the-cache-file).
- Records with no `repoUrl` or unparseable URLs are skipped
  (printed to stdout).

**Output:**

```
[sync github] astro.yml: api
[sync github] ollama.yml: html
[sync github] dead-repo.yml: unavailable
[sync github] 2 updated (1 HTML fallback), 1 failed
  slug       outcome        reason
  dead-repo  failed         API: repository not found; HTML: not found
  ollama     html fallback  API: GitHub API 502 Bad Gateway for /repos/ollama/ollama
```

The table after the totals line lists only HTML-fallback and failed
records, sorted by slug; a clean run prints just the totals line.
When `GITHUB_STEP_SUMMARY` is set, the same summary is appended to it
as a Markdown table.

**Behavior:**

- `repoUrl` is the canonical field. It wins over `links.github`; a
  disagreement is not reported.
- API hits `https://api.github.com/repos/<owner>/<repo>`. On rate
  limit or transient failure, falls back to scraping the repo page
  HTML for license, language, topics, and homepage.
- Records with `repoUrl` pointing at a non-GitHub host are
  unparseable and skipped.

## `grove candidates`

List the channel and media candidates in the GitHub sync cache that no
reviewer has approved or rejected yet (`integrations.github.candidates`).
Read-only: approving stays a human edit to `paths.decisions` or the
record.

```bash
grove candidates                 # pending candidates, grouped by record
grove candidates --slug immich   # one record
grove candidates --markdown      # tables + decision entries for a review issue
grove candidates --json          # machine-readable
grove candidates --all           # include approved, rejected and in-record ones
```

A candidate is **approved** or **rejected** when `paths.decisions` has a
`candidates:` entry with the same record `id`, `kind` and `url`. It is
**in-record** when the record already carries that URL
(`distribution.channels[].url`, `logoUrl`, `screenshots[].src` or
`screenshots[].source`). Everything else is **pending**. An unreadable
decisions file is reported, and the command exits 1.

## `grove migrate github-cache`

Move the `github` and `health` blocks that Grove 0.12 and earlier
wrote inline on each record into the GitHub sync cache, and strip
them from the record.

**Syntax:** `grove migrate github-cache [--check]`

| Option | Description |
|---|---|
| `--check` | Write nothing; exit 1 when any record still carries an inline block. |

The cache entry is written before the record, and only the two
top-level keys are removed from each YAML file — comments, quoting
and key order of everything else stay byte-for-byte. An existing
cache entry wins over the inline copy (disagreements are printed).
Re-running is a no-op.

```
[migrate github-cache] moved 102 record(s) into data/cache/github/ (0 kept an existing cache entry)
```

## `grove migrate markdown-records`

Turn each YAML record into one [Markdown record](/reference/record-schema/#record-formats):
`paths.bodiesDir/<slug>.md` with the record's fields as YAML frontmatter
and its review body underneath.

**Syntax:** `grove migrate markdown-records [--check]`

| Option | Description |
|---|---|
| `--check` | Write nothing; list what would change and exit 1 while YAML records remain. |

For each `paths.recordsDir/<slug>.yml`:

- **Body**: the file its `content:` points at, byte-for-byte after the
  frontmatter. A record with no pointer gets frontmatter and an empty body.
- **Frontmatter**: every field, in a fixed order (what the record is, then
  links, distribution, tags and review fields, then `source`, `curation`,
  `scores` and `visibility`). Each field keeps its own text, including
  comments directly above it. Three fields are dropped because the
  normalizer derives them identically: `content`, `slug` (when it equals
  the file name) and `kind` (when it equals the blueprint's kind).
  Everything else stays, including `links.github` and `visibility`, which
  nothing derives.
- **Files**: the `.md` is written, then the `.yml` is deleted.
  `paths.decisions`, `paths.overrides` and the GitHub cache are not
  touched.

A record is left as YAML, with the reason printed, when:

- its target `.md` exists but is not its own body (a notes file no record
  points at stays untouched, and the loader keeps ignoring it);
- its body lives under another name, or has frontmatter of its own;
- it still carries inline `github` / `health` (run `grove migrate github-cache`
  first);
- the Markdown file would not read back as the same fields and body (for
  example frontmatter over 198 lines).

The command exits 1 when any record is left as YAML. Re-running converts
nothing new.

```
[migrate markdown-records] data/records/immich.yml → content/records/immich.md (dropped content, slug, kind)
[migrate markdown-records] kept data/records/utm.yml: content/records/utm.md already exists and is not this record's body
[migrate markdown-records] moved 98 record(s) to Markdown; 4 left as YAML.
```

## `grove health`

Check the health of every repository linked from a README — an awesome
list or any Markdown list — without a Grove project.

**Syntax:** `grove health [readme] [--json]`

| Argument / option | Description | Default |
|---|---|---|
| `[readme]` | README path | auto-detects `README.md` in the current directory |
| `--json` | Machine-readable report on stdout | human summary |

**Reads:** the README, then the GitHub API for each linked repository
(`GH_TOKEN` / `GITHUB_TOKEN` raise the rate limit).

**Writes:** nothing.

**Output:** per entry, whether the repository resolved, is archived,
moved, unavailable, duplicated or likely stale, and a summary with the
healthy share. It runs
[`runReadmeHealthCheck`](/reference/api-core/#readme-health-check) from
`@grove-dev/core`. Use it on a list before `grove import`.

**Example:**

```bash
grove health ./awesome-go/README.md
grove health --json > health.json
```

## `grove sync contributors`

Refresh the local contributors aggregation from GitHub.

**Syntax:** `grove sync contributors`

**Reads:**

- `grove.config.ts` (for `site.repoUrl`)
- GitHub API (uses `GH_TOKEN` env or `secrets.GITHUB_TOKEN` in Actions)

**Writes:**

- `data/generated/contributors.json` — list of contributor handles + counts.
- `data/generated/repo-stats.json` — repo aggregate stats.

**Output:**

```
[sync contributors] N contributors from 1 repository → data/generated/contributors.json
```

**Behavior:**

- Typically run from a scheduled workflow. `grove init` doesn't write
  one; the reference app's `.github/workflows/sync-contributors.yml`
  (in the Grove repository's `apps/example/`) runs this on a weekly
  cron (Sun 04:00 UTC) and on manual `workflow_dispatch`, and
  auto-commits the generated files back to the repo — copy it as a
  starting point.

## `grove cleanup`

Write a report of records that need human review.

**Syntax:** `grove cleanup [--strict]`

**Options:**

| Option | Description |
|---|---|
| `--strict` | Fail the run (exit 1) when review candidates exist |

**Reads:**

- `content/records/*.md` and `data/records/*.yml`, merged through the
  shared record normalizer with `paths.githubCache`, `paths.overrides`,
  `paths.health` and `paths.decisions`

**Writes:**

- `data/generated/cleanup-report.json` — machine-readable list of
  candidates.

**Output:**

```
[cleanup] 5 candidate(s) → data/generated/cleanup-report.json
  - old-tool (inactive, 12★)
  - abandoned-app (archived, 304★)
  - ...
```

**Behavior:** The reference app's `cleanup.yml` workflow runs this on
the 1st of each month and writes the output to the job summary; it
opens no PR. The CLI does not delete or
hide records — that is a curator's call, made via `decisions.yml`.

## `grove audit`

Run Lighthouse against every page declared in `grove.config.ts`'s
`audit.pages[]` manifest and enforce the default quality budget.
Implemented in `packages/cli/src/audit-cli.ts`; the runtime in
`packages/cli/src/audit.ts`.

**Syntax:** `grove audit [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--base-url <url>` | Override `audit.baseUrl` from `grove.config.ts` | from config; falls back to `http://127.0.0.1:4321` |
| `--mobile` | Run only the mobile profile | both mobile and desktop |
| `--desktop` | Run only the desktop profile | both mobile and desktop |
| `--runs <count>` | Runs per page (default 3, max 5) | `3` |
| `--page <path>` | Audit only this page path (repeatable) | all pages in `audit.pages[]` |
| `--json <path>` | Write a JSON report | unset |
| `--junit <path>` | Write a JUnit XML report | unset |

**Profile selection:** `--mobile` only → mobile; `--desktop` only →
desktop; both or neither → both.

**Reads:** `grove.config.ts` (parsed via the TypeScript AST — both
bare `defineConfig({...})` and `export default defineConfig({...})`
are accepted; requires `audit.pages[]`).

**Default budget** (`packages/core/src/audit.ts::DEFAULT_BUDGET`):

| Category | Metric / score | Threshold |
|---|---|---|
| scores | performance, accessibility, bestPractices, seo | `≥ 0.9` each |
| metrics | LCP | `≤ 2500 ms` |
| metrics | CLS | `≤ 0.25` |
| metrics | TBT | `≤ 200 ms` |

404 pages are scored but skipped from the budget — Lighthouse cannot
meaningfully measure a 404 (all scores come back as 0, all metrics as
Infinity). `empty` pages skip the SEO score (they are noindex on
purpose).

**Writes:** `--json <path>` writes `{ results, violations }`.
`--junit <path>` writes an XML test suite `grove-audit` with one
`<testcase>` per result; `<failure>` elements annotate each violation
with category, name, expected, and actual values. XML special
characters (`<`, `>`, `&`, `'`, `"`) are escaped.

**Environment variables:** `CHROME_PATH` overrides the Chrome binary
path. On Linux, `--no-sandbox` is added automatically. `--headless=new
--disable-gpu --disable-dev-shm-usage` are always set.

**Output (per page):**

```
✓ mobile  /
✓ mobile  /projects/
✓ desktop /
✗ 1 budget violation(s)
  [mobile] /projects/coolify/ score.performance: expected 0.9, got 0.84
```

**Final line:** `✓ N page/profile combinations passed the budget
(scores ≥ 0.9, lcp ≤ 2500ms, cls ≤ 0.25, tbt ≤ 200ms)` or
`✗ N budget violation(s)` with a list of each violation. Exit code is
1 when any violation is found, otherwise 0.

**Example:**

```bash
grove audit                       # full audit, mobile + desktop
grove audit --desktop --runs 5    # desktop only, 5 runs per page
grove audit --page /projects/     # one specific page
grove audit --json out.json --junit out.xml
```

## `grove seo`

Crawl the built site for SEO mistakes that only show up across pages.
Run it after the build — `pnpm build && grove seo` — locally or in CI.
Implementation in `packages/cli/src/seo-cli.ts`; the checks in
`packages/core/src/seo-check.ts` (`checkBuiltSite`).

**Syntax:** `grove seo [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--dist <dir>` | Built site directory | `dist` |
| `--quiet` | Print errors only | off |

**Errors** (exit code 1):

- a missing `<title>` or meta description on an indexable page;
- two indexable pages with the same `<title>` or description;
- a canonical that is missing, duplicated, or not the page's own URL;
- a `noindex` page listed in the sitemap, or an indexable page missing
  from it;
- a record, collection, category, stack or license page whose robots meta
  disagrees with `seo.*IndexPolicy` (policy-excluded pages must say
  `noindex,follow`);
- a page without the parameter-URL robots script;
- an indexable record page without its `ItemPage` and `SoftwareSourceCode`
  nodes, a record node typed `SoftwareApplication`, or record JSON-LD
  outside the `SOFTWARE_SOURCE_CODE_FIELDS` allowlist;
- a name from `seo.retiredBrands` in a title, `og:site_name` or page text;
- an internal link or form that lands on a redirect: a slashless page
  path (`/apps`, `/apps?tag=x` for the built `/apps/`), a meta-refresh
  redirect page, or a `_redirects` source. One error per target, with the
  link count and a few pages that link to it;
- a link from an indexable page to a path that leads nowhere: no built
  page, no file in `dist/` and no `_redirects` rule (exact, splat or
  placeholder) covers it. One error per target, with up to three source
  pages.

**Warnings:** titles over 65 characters, descriptions over 160, a
description clipped with an ellipsis, an `<h1>` that is a
repository slug (`my-cool_app` — the record has no `name`), and a link
from an indexable page to a record whose visibility is `hide` or
`remove` (one line per record, up to three source pages). A hidden
record's page is still built for old links and renders
`noindex,follow`. Links to other `noindex,follow` pages — taxonomy terms
or collections the index policy excludes — are not reported.

**Reads:** `dist/`, `data/generated/site-config.json`,
`data/generated/records.full.json`, `data/collections/`.

## `grove touch`

Record that a page's content changed — its text, notes, facts or outgoing
links. Sets [`updatedAt`](/reference/record-schema/#updatedat) on each
record, which becomes the page's modified date in the sitemap, the JSON-LD
and the "Updated" line on the page. Do not run it for tag or automation
changes. Implementation in `packages/cli/src/touch-cli.ts`.

**Syntax:** `grove touch <slug...> [--date YYYY-MM-DD]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--date <YYYY-MM-DD>` | Date to write | today (local time) |

It edits one line and leaves every other byte of the file as it was: an
existing top-level `updatedAt` is rewritten in place (quote style and
trailing comment kept); otherwise the line goes right after `addedAt`, or
at the end of the YAML. YAML records (`paths.recordsDir/<slug>.yml`) get
it in the file, Markdown records (`paths.bodiesDir/<slug>.md`) in the
frontmatter. When any slug is not a record, nothing is written and the
command exits 1.

```bash
pnpm exec grove touch immich jellyfin
pnpm exec grove touch immich --date 2026-12-01
```

**Writes:** the named record files.

## `grove collection promote`

Promote a filter URL into a curated `data/collections/<slug>.yml`
file. Implementation in `packages/cli/src/collection-cli.ts`.

**Syntax:** `grove collection promote [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--from <path>` **(required)** | Source filter path — your directory URL with its query, e.g. `/projects/?stack=flutter&category=finance`; only the query string is read | — |
| `--slug <slug>` **(required)** | Slug for the new collection file | — |
| `--title <title>` | Collection title | humanized slug (e.g. `My Slug`) |
| `--description <description>` | Collection description | `Curated collection built from <from>.` |

**Query parsing** uses `URLSearchParams` on the substring after the
first `?`. Recognized keys:

| URL key | Maps to |
|---|---|
| `stack` | `query.stacks: [<stack>]` |
| `category` | `query.categories: [<category>]` |
| `platform` | `query.platforms: [<platform>]` |

Unknown keys are ignored. Values containing `&`, `=`, `+`, or percent-
encoded characters round-trip correctly.

**Writes** `data/collections/<slug>.yml` (the directory is created
with `mkdir { recursive: true }` if it doesn't exist). The emitted
shape:

```yaml
slug: <slug>
kind: curated
title: <title>
description: <description>
query:
  stacks: [<stack>]            # only if --from had stack=…
  categories: [<category>]     # only if --from had category=…
  platforms: [<platform>]      # only if --from had platform=…
  excludeStatuses: [archived]
ranking:
  preset: quality
seo:
  index: true
```

**Output:**

```
Wrote /<abs>/data/collections/<slug>.yml
```

Exit code is always 0 on success. A slug or value `grove check` would
reject (for example a slug with capitals or underscores) is refused:
the problems are printed as `path: message`, nothing is written, and
the command exits 1. The CLI does not run a follow-up
`grove check`; do that yourself to make sure the new collection
loads.

**Example:**

```bash
grove collection promote \
  --from "/projects/?stack=flutter&category=finance" \
  --slug top-finance-flutter \
  --title "Top Flutter finance apps" \
  --description "Flutter apps for personal finance, payments, and budgeting."
```

## `grove readme generate`

Render an awesome-list-formatted README between the
`<!-- grove-readme:start -->` and `<!-- grove-readme:end -->` sentinels
and write it to `README.md` (or `--path`). Implementation in
`packages/cli/src/readme-cli.ts`; the renderer in
`packages/core/src/awesome-readme.ts`.

**Syntax:** `grove readme generate [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--stdout` | Print to stdout instead of writing to `README.md` (for CI dry-runs) | off |
| `--path <path>` | README path relative to cwd | `README.md` |
| `--check` | Exit with code 1 when the rendered block differs from the existing README; for CI gating | off |

**Reads:**

- `grove.config.ts` — `site.name`, `site.tagline?`, `site.description?`,
  `site.url?`, `site.repoUrl?`, and the `readme` block (title, tagline,
  intro, etc.).
- `content/records/*.md` and `data/records/*.yml` — every record file,
  merged through the shared record normalizer with `paths.githubCache`,
  `paths.overrides`, `paths.health` and `paths.decisions`. For each,
  the CLI reads `slug`, `name`, `description`, `category`, `repoUrl`
  (falls back to `links.github`), `homepageUrl` (falls back to
  `links.website`), `visibility`, and `stars` and `license` from the
  merged `github` block.
- `<paths.taxonomyDir>/categories.yml` — parsed array of `{ id, name }`.
  Required: the command fails if the file is missing.

Records with `visibility: hide` or `visibility: remove` are dropped.

**Writes** the README at `--path` with the awesome-list block
replaced between the sentinels. Hand-written content outside the
sentinels (intro, contributing notes, license) is preserved. If the
file does not exist yet, it is created with the rendered block
appended.

**Output (default mode):**

```
[grove readme] wrote README.md (6 records, 5 categories)
```

**`--check` mode** — exits 1 when the rendered block differs from the
existing README, otherwise:

```
[grove readme] README.md is up to date.
```

**`--stdout` mode** — prints the full rendered markdown to stdout
and exits 0. No file changes.

**Sentinel format:**

```markdown
<!-- grove-readme:start -->
... rendered block ...
<!-- grove-readme:end -->
```

`AWESOME_README_START` and `AWESOME_README_END` are exported from
`@grove-dev/core` for downstream tooling that needs to detect the
same sentinels.

**Example:**

```bash
grove readme generate            # write README.md
grove readme generate --check    # CI gate
grove readme generate --stdout   # preview in the terminal
grove readme generate --path docs/README.md
```

## `grove icons sync`

Copy the packaged icon set into `public/icons/`. Implementation in
`packages/cli/src/icons-cli.ts`; the copy logic in
`packages/core/src/sync-icons.ts`.

`@grove-dev/astro` already runs this same sync into `public/icons/`
on every build, so most sites never need to invoke it directly. The
command exists as an explicit escape hatch for two cases the
automatic build-time sync deliberately does not handle: restoring an
icon you hand-edited (`--force`), and failing CI when the packaged
set has drifted from what's on disk (`--check`).

**Syntax:** `grove icons sync [options]`

**Options:**

| Option | Description | Default |
|---|---|---|
| `--force` | Overwrite locally modified icons and drop extras (files no longer in the packaged set) | off |
| `--check` | Report drift without writing; exit 1 if anything is stale | off |

**Reads:**

- The icon set shipped in the project's installed `@grove-dev/astro`
  (`assets/icons/`). The command fails if `@grove-dev/astro` is not
  installed. It always writes to `./public/icons/` (not
  `paths.publicDir`).
- `public/icons/.grove-icons.json` in the current directory — the
  sha256 manifest of files Grove previously wrote, used to tell a
  consumer-edited file from an untouched one.

**Writes** (default mode, no flags):

- `public/icons/<name>.svg` — one file per icon that is missing or
  unchanged since the last sync; overwritten to match the packaged
  version.
- `public/icons/.grove-icons.json` — manifest of every file Grove
  owns and its hash.
- Icons you have hand-edited are **left alone** — Grove detects the
  edit via the hash mismatch and skips the file.

**With `--force`:** every packaged icon is written regardless of
local edits, and files under `icons/{stacks,platforms}` that are not
in the packaged set are deleted (`prune` is implied by `--force`).

**With `--check`:** nothing is written; the command only reports.

**Output (default mode):**

```
[icons] 3 written, 0 removed, 1 kept
  kept (locally modified): stacks/flutter.svg
Run `grove icons sync --force` to restore the packaged versions.
```

**Output (`--check` mode):**

```
[icons] up to date
```

or, when drift exists:

```
  stale:    stacks/flutter.svg
  extra:    stacks/old-icon.svg
  modified: platforms/ios.svg
[icons] out of date — run `grove icons sync`
```

`--check` exits 1 whenever any file is stale, extra, or
locally modified; 0 when everything matches.

**Example:**

```bash
grove icons sync             # default: match packaged set, preserve edits
grove icons sync --force     # overwrite everything; prune icons not in packaged set
grove icons sync --check     # CI gate: exit 1 when drift is detected
```

---

## Related docs

- **[grove.config.ts reference](/reference/config/)** — every
  config field, every default.
- **[Record schema](/reference/record-schema/)** — the schema
  `grove check` validates against.
- **[Scheduled sync](/automation/scheduled/)** — the GitHub Actions
  workflows that run the sync commands on a schedule.

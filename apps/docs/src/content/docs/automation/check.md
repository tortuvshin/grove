---
title: grove check
description: Validate records, regenerate every derived artifact, and run astro check — the single CI gate for every change.
---

`grove check` is the single-command entry point for validation. It runs in CI on every pull request and catches schema errors, cross-reference errors, and unknown taxonomy values before they merge.

## What it does, in order

1. Loads `grove.config.ts` (`loadConfig()`). If the config file itself fails to parse against the Zod schema, the command exits before any records are read.
2. Runs `validateProject()` (`packages/core/src/validate.ts`) against every record file — `.md` in `paths.bodiesDir` (default `content/records`) and `.yml` in `paths.recordsDir` (default `data/records`) — and prints one line per issue. Records come from the same normalizer the build uses (`loadNormalizedRecords`), so a record is checked with its GitHub sync cache, `data/overrides.yml` patch and `data/decisions.yml` visibility applied, exactly as the site renders it.
3. If validation failed — or `--strict` was passed and any warnings were reported — the command stops here with exit code `1`. Nothing is regenerated.
4. Otherwise it calls `prepareDirectory()` (`packages/core/src/prepare.ts`), which regenerates every derived artifact, and prints a one-line summary.
5. Finally it runs the project's own `node_modules/.bin/astro check` (no package manager involved). If astro is not installed, it stops with ``astro is not installed in … — run `<pm> install` first.``

Source: the `check` command in `packages/cli/src/index.ts`.

## Run it

```bash
grove check            # validate, regenerate artifacts, run astro check
grove check --strict   # also fail when there are warnings
```

## What gets validated

`validateProject()` reads every record, whether a `*.yml` file in `paths.recordsDir` or a Markdown record in `paths.bodiesDir` (see [Record formats](/reference/record-schema/#record-formats)), parses it, and accumulates issues across **all** files before returning — it does not stop at the first failure. Each issue carries a `code` and a `severity` of `error` or `warning`:

| Code | Severity | What it means |
|---|---|---|
| `readme_detail_link_requires_site_url` | error | `readme.entryLinkTarget` is `'detail'` but `site.url` is not set, so README entries cannot link to record pages. |
| `organization_logo_svg` / `organization_logo_small` / `organization_logo_missing` | warning | `site.organization.logo` is an SVG, smaller than 112×112 px, or missing under `public/`. |
| `missing_records_dir` | error | `paths.recordsDir` doesn't exist and there are no Markdown records under `paths.bodiesDir` either. |
| `schema_error` | error | The record's YAML has a syntax error, parsed to something that isn't a mapping (empty file, a list, etc.), or a non-Zod exception was thrown while parsing it. |
| `duplicate_slug_format` | error | One slug exists both as `paths.recordsDir/<slug>.yml` and as a Markdown record `paths.bodiesDir/<slug>.md`. Reported on both files; neither is built. |
| `markdown_content_pointer` | error | A Markdown record sets `content:` in its frontmatter. The file is its own body; remove the key. |
| `record_format_deprecated` | warning | Only with `records.deprecateContentPointer: true`: a YAML record points at its body with `content:`. The message names the Markdown file to move it to. |
| `zod_error` | error | One line per failed Zod check against `recordsFileSchema` — missing required field, wrong type, invalid enum value, and so on. If a record has no `kind`, it's defaulted to the blueprint's kind before the Zod parse runs. The record is checked with its `data/overrides.yml` patch applied, so a patch that breaks the schema fails here. |
| `slug_mismatch` | warning | The record's own `slug` field doesn't match its filename. |
| `missing_added_at` | warning | The record has no `addedAt`, so the recently-added sort falls back to the review or repo date. |
| `unknown_taxonomy_value` | warning | The record's `category`, `stack`, or (for `platforms[]`) a `platform` value isn't defined in `data/taxonomy/{categories,stacks,platforms}.yml`. Also raised for a collection's `query.categories`, `query.stacks` and `query.platforms`. Only checked when the matching taxonomy file has entries. |
| `content_pointer_missing` | error | The record's `content` path does not resolve to a file, so its detail page would render without a body. Resolved the same way the build resolves it. |
| `content_body_skeleton` | warning | The record's `content` file has no prose after its frontmatter — only headings, blank lines, HTML comments and lines starting with `TODO` or `TBD`. |
| `missing_health` | error | The record has a `repoUrl` or `links.github`, no health in the GitHub sync cache or inline, and `data/health.yml` has no entry for its slug. |
| `missing_health_file` | warning | `data/health.yml` doesn't exist, but at least one record links to GitHub and would need an entry. |
| `health_file_invalid` | error | `data/health.yml` exists but fails to parse against its schema. |
| `health_source_mismatch` | warning | A record's health (from the GitHub sync cache, else inline) and its `data/health.yml` entry disagree on `status`, `tier`, `visibility` or `lastCommitAt` (the file side is the entry's `github.pushedAt`). The message says `(cache)` or `(inline)`. The build uses the cache/inline block, so the file entry is stale. |
| `health_source_missing_entry` | warning | `data/health.yml` exists, but a record with cache or inline `health` has no entry in it. |
| `health_file_orphan_entry` | warning | A `data/health.yml` entry's `id` matches no record. |
| `github_cache_invalid` | error | A file in `paths.githubCache` is not valid JSON, fails the cache-entry schema, or its `slug` differs from its file name. The build skips it and falls back to the record's inline blocks. |
| `github_cache_mismatch` | warning | A record still carries inline `github`/`health` and its cache entry disagrees on stars, forks, `pushed_at`, `archived`, license, or health `status`/`tier`/`visibility`. The cache wins; `grove migrate github-cache` removes the inline copy. |
| `github_cache_orphan` | warning | A cache file in `paths.githubCache` matches no record (for example, the record was deleted). |
| `github_sync_stale` | warning | One warning for all records whose cache entry is stale: the newest `partialFailures[].at` is later than `lastSuccessAt`, or `lastSuccessAt` is missing or older than `sync.github.maxAgeDays`. Their health resolves as `status: unknown` (`staleReason: sync_stale`). Run `grove sync github`. |
| `decisions_file_invalid` | error | `data/decisions.yml` exists but fails to parse against its schema. |
| `unknown_decision_record` | error | An entry in `data/decisions.yml` references a slug that has no matching record. |
| `unknown_candidate_review_record` | error | A `candidates:` verdict in `data/decisions.yml` references a slug that has no matching record. |
| `collection_invalid` | error | A `data/collections/*.yml` file is not a YAML mapping or fails the collection schema — a missing `title`, an unknown `ranking.preset`, a string `minStars`. One issue per failing field. |
| `duplicate_collection_slug` | error | Two collection files declare the same `slug`. |
| `collection_slug_mismatch` | warning | A collection's `slug` differs from its file name. |
| `collection_unknown_entry` | error | A collection's `entries` lists a slug that is not a record. |
| `collection_body_missing` | error | A collection's `content` path does not exist. |
| `collection_hidden_entry` | warning | A collection's `entries` lists a record that is hidden or removed, so it will not render. |
| `collection_unknown_related` | warning | A collection's `related` lists itself or a slug that is not a collection. |
| `subject_invalid` | error | `data/taxonomy/subjects.yml` is not a YAML list, or an item fails the subject schema. |
| `duplicate_subject` | error | Two subjects share an `id`. |
| `unknown_subject` | error | A record's `relations[].to` is not a subject id. |
| `collection_unknown_subject` | error | A collection's `subject` or `query.relatedTo.subjects` names an unknown subject. |
| `duplicate_subject_hub` | error | Two collections declare the same `subject`. |
| `subject_without_collection` | warning | Three or more records relate to a subject and no collection declares it. |
| `subject_editorial_only` | warning | Every relation to a subject is `editorial` or has no evidence — no record says it in its own words or topics. |
| `collection_entry_unrelated` | warning | A hub (a collection with `subject`) picks a record that has no relation to that subject, so the record page shows no link back to the hub. |
| `collection_empty` | warning | No record matches the collection's query, so the page would render an empty list. |
| `collection_policy_noindex` | warning | The collection does not set `seo.index: false`, but `seo.collectionIndexPolicy` still renders it `noindex` because a field is missing (under `editorial`: `editorial.introduction` or a Markdown `content` body). Add the field, or set `seo.index: false` if that is intended. |

Source: `packages/core/src/validate.ts`; `schema_error`, `zod_error`, `duplicate_slug_format`, `markdown_content_pointer`, `record_format_deprecated` and `github_cache_mismatch` come from the record normalizer in `packages/core/src/normalize-records.ts`.

A **YAML syntax error** (bad indentation, an unterminated string, and so on) in a record is reported as a `schema_error` with the parser's message; the other records are still checked.

Three checks that a previous draft of this page claimed do not exist in the source: there is no check that `related[]` or `parent` slug references resolve to real records, no check that a `data/overrides.yml` id matches a record, and no taxonomy check for `license`. None of those fields or files are touched anywhere in `validate.ts`.

## Severity and exit codes

- **Exit 0** — no errors (and, with `--strict`, no warnings either).
- **Exit 1** — at least one error, or (`--strict`) at least one warning.

By default only `errors.length === 0` decides the outcome; warnings are printed but don't fail the run. `--strict` changes the pass condition to `errors.length === 0 && warnings.length === 0` (`finalize()` in `packages/core/src/validate.ts`).

## Reading the output

Each issue prints as `[severity] code: message`, one line per issue, via:

```ts
const output = issue.severity === "error" ? console.error : console.warn;
output(`[${issue.severity}] ${issue.code}: ${issue.message}`);
```

Both `console.error` and `console.warn` write to **stderr** in Node — so every `[error]`/`[warning]` line goes to stderr, not stdout. Errors print before warnings, regardless of file order, because `issues` is `[...errors, ...warnings]`.

A run with warnings but no errors looks like this (the message text comes straight from `validate.ts`'s templates):

```
[warning] unknown_taxonomy_value: coolify: category "devtools" is not defined in data/taxonomy/categories.yml
[warning] slug_mismatch: cal-com: record slug "cal-com-v2" does not match filename
[grove] 247 records prepared; sitemap and llms files updated.
```

The `[grove] ...` line is the only line printed via `console.log` (stdout), and only prints once validation passes without a blocking failure:

```ts
console.log(
  `[grove] ${prepared.generated.totalRecords} records prepared; sitemap and llms files updated.`,
);
```

Source: the `check` command in `packages/cli/src/index.ts`.

A blocked run looks like this, and stops — nothing after it runs, and there is no summary line:

```
[error] duplicate_slug_format: old: record is defined twice (data/records/old.yml and content/records/old.md); keep one format and delete the other
[error] zod_error: cool-tool: projectType Invalid enum value
```

## What `prepareDirectory()` reads and writes

Once validation passes, step 4 above regenerates every derived artifact by calling the functions in `packages/core/src/prepare.ts`:

- **`generate()`** (`packages/core/src/build-data.ts`) reads every record (YAML and Markdown) through the record normalizer, with the GitHub sync cache, `data/overrides.yml`, `data/health.yml` and `data/decisions.yml` merged, and writes `data/generated/records.full.json`, `data/generated/records.index.json`, `data/generated/records.json` (an alias of the full file), and `data/generated/site-config.json`.
- **`buildSitemap()`** writes `public/sitemap.xml` from the generated records and `data/collections/*.yml`.
- **`buildLlmsFiles()`** writes `public/llms.txt` and `public/llms-full.txt`.
- **`buildSiteArtifacts()`** writes `public/robots.txt` and a default `public/og-image.svg` — but only while those files still contain a `grove-generated` marker comment. Editing either file by hand removes the marker, and `check` stops touching it.
- **`buildOgImages()`** writes a per-record/per-collection/per-taxonomy OG image under `public/`.

None of this is checked by `validateProject()` — `check` regenerates all of it unconditionally after validation passes, then runs `astro check`.

## What it does NOT check

- **Record accuracy.** A description that overstates a project passes validation; that's reviewer judgement.
- **Cross-record semantics.** Whether a `related[]` reference or a written claim about another project is actually true — not checked (and, as noted above, `related[]`/`parent` slugs aren't even checked for *existing*).
- **Editorial consistency.** Slug style, tag vocabulary, category assignment — humans enforce these.

## Continuous integration

`grove init` writes no workflows; the reference app's `apps/example/.github/workflows/ci.yml` is the one to copy. As shipped there, the job runs `grove check` **without** `--strict`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "24"
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec grove check
      - run: pnpm build
```

If you want CI to fail on warnings too, change that step to `pnpm exec grove check --strict`.

## Related

- [CLI reference — `grove check`](/reference/cli/#grove-check) — full flag reference
- [Record schema](/reference/record-schema/) — the schema `zod_error` issues are checked against
- [Author a record](/content/author-a-record/) — how to write a record that passes

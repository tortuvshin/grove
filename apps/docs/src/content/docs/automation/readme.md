---
title: Generate README
description: Render an awesome-list formatted README block bounded by sentinels.
---

`grove readme generate` renders a `sindresorhus/awesome`-style README from your records and `data/taxonomy/categories.yml`. It loads records through the same normalized pipeline as the site and `llms.txt` (`loadNormalizedRecords`), so YAML and Markdown records, the sync cache and decisions all apply. The command writes the result between `<!-- grove-readme:start -->` and `<!-- grove-readme:end -->` sentinels in `README.md`. Content outside the sentinel block survives untouched.

## Sentinel block

The generated block is not just a list of entries — it is a full markdown document: an H1, an optional badge, a tagline, an optional "browse the directory" link, an optional hand-written intro, a Contents TOC, and one `##` section per category. All of that is regenerated as a unit and lives *inside* the sentinels.

A README using this looks like:

```markdown
<!-- grove-readme:start -->
# Awesome Open-Source AI Tools

[![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

Hand-picked tools worth running, studying, and extending.

Browse the full directory → https://example.com

## Contents

- [Category A](#category-a)
- [Category B](#category-b)

## Category A

- [Record 1](https://github.com/me/record1) - short description.
- [Record 2](https://github.com/me/record2) - short description.

## Category B

...
<!-- grove-readme:end -->

## Contributing

Contributions welcome — open a PR that adds a file to `content/records/`.
```

Everything from `## Contributing` down in that example — license text, a Contributing section, custom badges, whatever you write — sits after `<!-- grove-readme:end -->` and is written once, never touched by `grove readme generate` again.

Because the generated block already carries its own H1, don't also hand-write a title above `<!-- grove-readme:start -->` — you'd end up with two headings. If you want a curated lead paragraph, use the `readme.intro` config field (below) instead; it's rendered inside the block.

## Usage

```bash
pnpm exec grove readme generate            # write README.md in place
pnpm exec grove readme generate --stdout   # print to stdout (CI dry-run)
pnpm exec grove readme generate --check    # exit 1 if README drifted from generated
pnpm exec grove readme generate --path CONTRIBUTING.md   # write to a different path
```

A normal run prints:

```text
[grove readme] wrote README.md (12 records, 4 categories)
```

The counts are the records loaded and the categories declared in `categories.yml`, not the entries and sections written to the README.

`--check` prints one of two lines and sets the exit code on drift:

```text
[grove readme] README.md is up to date.
[grove readme] README.md is out of date. Run 'grove readme generate' to update.
```

If `README.md` doesn't exist yet, the command does **not** throw — a missing file is treated as empty, and `generate` creates it with the sentinel block appended.

## How an entry is rendered

Each visible record becomes one line:

```
- [Label](url) - Description.
```

- **Label** is the record's `name` field, falling back to its `slug` if `name` is unset.
- **url** is the record's `links.website` if it has one, otherwise `repoUrl` (or `links.github`). If neither is set, the entry renders as plain text with no link.
- **Description** is the record's `description`, whitespace-collapsed, with any trailing punctuation stripped and a single period appended. If there's no description, the entry is just `- [Label](url)` with no trailing dash.

Stars, license, and other GitHub metadata are not rendered on the entry line — the generator only reads `slug`, `name`, `description`, `category`, `repoUrl`/`links.github`, `links.website`, and effective visibility from each record.

Records come from the same normalizer the site build uses (`loadNormalizedRecords`): GitHub sync cache, `data/overrides.yml`, `data/health.yml` and `data/decisions.yml` are merged exactly as they are for the site, and the slug is the file name. A record that fails the schema is left out, and the command prints `[grove readme] skipped N record(s) that fail the schema (…)` to stderr; `grove check` names the problem.

A record is skipped entirely (not printed anywhere) when its effective visibility is `"hide"` or `"remove"`.

:::note[Same visibility as the site]
Effective visibility is resolved once, for every output: a `data/decisions.yml` entry wins, then the record's `health.visibility` (from the GitHub sync cache, else the block inline on the record, else `data/health.yml`), then the record's own top-level `visibility`. A project hidden site-wide is therefore hidden in the README too.
:::

## Categories

The command uses `data/taxonomy/categories.yml` to group records by `category`, and orders sections the same way categories are declared in that file. A category's display heading comes from the matching `name:` field in `categories.yml`. The file (under `paths.taxonomyDir`) must exist: if it is missing, the command fails with `ENOENT`, while a missing `README.md` is treated as empty.

- Records with **no `category` field at all** are dropped from the README — they don't get an "Other" section.
- Records whose `category` value doesn't match any id in `categories.yml` are **not** dropped — they still get their own section, titled by title-casing the category id (e.g. `dev-tools` → "Dev Tools").

## Configuration

`readme.*` in `grove.config.ts` lets a curator override the generated preamble without touching generated content:

```ts
readme: {
  title: "Awesome Open-Source AI Tools",
  tagline: "Hand-picked tools worth running, studying, and extending.",
  description: "Each tool below is actively maintained, well documented, and useful in production.",
  url: "https://example.com",
  browseLabel: "Browse the full directory →",
  intro: "## Why this list\n\nEach entry is curated by the maintainers.",
  showBadge: true,
  showToc: true,
  showBrowseLink: true,
  entryLinkTarget: "homepage",
}
```

Every field is optional. Fallback behavior:

- `title` falls back to `site.name`.
- **Only one of `tagline` or `description` is ever rendered**, as a single line, in this priority order: `readme.tagline` → `readme.description` → `site.tagline` → `site.description`. Setting both `readme.tagline` and `readme.description` does not produce two lines — `readme.tagline` wins and `readme.description` is ignored.
- `url` falls back to `site.url`. If no URL resolves (from either field), the browse line is omitted even when `showBrowseLink` is true.
- `browseLabel` has no `site.*` fallback — it defaults to the literal string `"Browse the full directory →"`.
- `intro` has no fallback; when unset, no intro section is rendered.
- `showBadge`, `showToc`, and `showBrowseLink` each default to `true`.
- `entryLinkTarget` decides where each entry's main link points:
  - `homepage` (default): the homepage, falling back to the repository.
  - `repository`: the repository, falling back to the homepage.
  - `detail`: the record's page on your site, built from `site.url`, the directory route (`routes.directory`, or the blueprint default) and the URI-encoded slug, with a trailing slash. The repository becomes a secondary link: `- [Name](https://example.org/apps/name/) - Description. ([Source](https://github.com/owner/name))`. `detail` requires `site.url`: `grove check` reports `readme_detail_link_requires_site_url` and `grove readme generate` exits 1 rather than falling back to repository links.

## What survives a re-run

Only content strictly **before** `<!-- grove-readme:start -->` or strictly **after** `<!-- grove-readme:end -->` is left alone — everything between the two markers, including the H1 the generator writes, is fully replaced on every run.

If the sentinel pair goes missing or gets edited so the pattern no longer matches (e.g. only one marker survives), `grove readme generate` doesn't fail — it silently appends a fresh sentinel block to the end of the file, which can leave two copies of the generated content in `README.md`. Running with `--check` first is the way to catch that before it happens, since `--check` treats any file that doesn't already contain byte-identical sentinel content as out of date and exits 1.

## When to use `--check`

`--check` is a CI gate you wire in yourself — it is not part of any workflow Grove ships by default. A pattern that matches the shipped `ci.yml` steps:

```yaml
- uses: actions/checkout@v4
- uses: pnpm/action-setup@v4
- uses: actions/setup-node@v4
  with:
    node-version: "24"
    cache: pnpm
- run: pnpm install --frozen-lockfile
- run: pnpm exec grove readme generate --check
```

If the README is behind the latest record files, this step fails. The maintainer runs `grove readme generate` locally (or via the shipped `readme.yml` workflow — see [Scheduled maintenance](/automation/scheduled/)) and commits the result.

## What this page does not promise

- **Edit protection for content inside the sentinels** — everything between the markers, including the heading, is fully rewritten on every run.
- **A separate shape for `CONTRIBUTING.md`** — `--path` writes to a different file, but the generated block is exactly the same shape as for `README.md`.
- **Multi-file output** — one sentinel pair per file. Generating more than one derived file means running the command against more than one `--path`.

## See also

- [Scheduled maintenance](/automation/scheduled/) — how `readme.yml` runs this on a schedule and opens a PR.
- [Outputs overview](/outputs/overview/) — the README block is a derived output.
- [Reference: programmatic API](/reference/api-core/) — `buildAwesomeReadme` and `injectAwesomeReadmeBlock` from `@grove-dev/core`.
- [`packages/core/src/awesome-readme.ts`](https://github.com/tortuvshin/grove/blob/main/packages/core/src/awesome-readme.ts) — implementation.

---
title: Record schema
description: Every field a record file may carry, its type, its default, and which ones a human writes versus which ones a command fills in.
---

A record is one file: a Markdown file with YAML frontmatter under
`content/records/`, or a YAML file under `data/records/` (see
[Record formats](#record-formats)). `grove check` parses it with the Zod
schema in `packages/core/src/schema.ts` and rejects the build if it does not
validate. Both formats go through the same schema.

The schema is a discriminated union on `kind` with three members —
`project`, `resource`, and `entity`. **Only `kind: project` is usable
today.** `grove init` scaffolds a space whose `blueprint` is
`project-directory`. Nothing rejects a mismatched `kind`, but every page,
model and the Markdown loader assume `project` in a `project-directory`
space, so do not author `resource` or `entity` records. Everything below
documents `kind: project`.

**One file per record.** The filename without its extension is the slug. If a
record's `slug:` field disagrees with its filename, `grove check` reports
`record slug "…" does not match filename` as a **warning** — the build
continues and the filename wins, because the loader overwrites `slug` with the
filename. Run `grove check --strict` if you want that to fail.

## Record formats

Grove reads three layouts, all permanently supported and mixable within one
site. The record normalizer (`loadNormalizedRecords`) discovers them, and
every output (site, README, `grove check`, `grove cleanup`, `grove sync github`)
reads them the same way.

| Format | Files | Use it for |
|---|---|---|
| Markdown (default) | `paths.bodiesDir/<slug>.md`: frontmatter plus body | One file per record: fields in the frontmatter, the review underneath. `grove init` writes its sample record this way. |
| YAML only | `paths.recordsDir/<slug>.yml` | Data-only records with no review body. |
| YAML + pointer | `paths.recordsDir/<slug>.yml` with `content: ./content/records/<slug>.md` | Existing sites; convert with `grove migrate markdown-records`. The body file has no frontmatter. |

A Markdown record looks like this:

```markdown
---
name: Immich
description: Self-hosted photo and video backup.
category: media
repoUrl: https://github.com/immich-app/immich
addedAt: 2026-08-11
---

## Why it's listed

The review body, rendered on the detail page.
```

Rules:

- **Slug**: the file name without `.md`. `slug:` in the frontmatter is
  optional; if it is set and differs, `grove check` warns (`slug_mismatch`)
  and the file name wins.
- **What counts as a record**: a `.md` file in `paths.bodiesDir` whose
  frontmatter has `name` (`title` on a resource hub). A file that a YAML
  record's `content:` points at is that record's body, never a record. A
  file with no frontmatter is ignored.
- **Body**: everything after the frontmatter. The normalized record's
  `content` points at the file itself, so the detail page and
  `llms-full.txt` render it exactly as they render a pointed-at body. A
  blank body (nothing but whitespace) is no body: `content` stays unset,
  exactly as for a YAML record with no pointer. A Markdown record must not
  set `content:` itself (`markdown_content_pointer` error).
- **One slug, one format**: the same slug as both `<slug>.yml` and
  `<slug>.md` is a `duplicate_slug_format` error on both files. Neither
  wins.
- **Converting**: [`grove migrate markdown-records`](/reference/cli/#grove-migrate-markdown-records)
  turns every YAML record, with or without a pointer, into one Markdown
  record whose normalized form is identical. By hand: move the YAML (minus
  `content:`) into the body file's frontmatter and delete the `.yml`. Set
  [`records.deprecateContentPointer`](/reference/config/#records) to have
  `grove check` list the YAML + pointer records still to convert.

## Shared base fields

These fields come from `resourceBaseSchema` and apply to every record.

### `slug`

**Type:** `string`, min length 1 · **Required in YAML; optional in Markdown**

The unique identifier. It is the URL segment for the detail page, the key
used by `data/decisions.yml` and `data/overrides.yml`, and the id carried
into every generated output. The filename is always the canonical slug: a
Markdown record takes it from the filename when `slug` is left out, and a
YAML record whose `slug` differs from its filename gets a `slug_mismatch`
warning, not an error.

### `submittedBy`

The GitHub login of the person who submitted the record (a leading `@`
is stripped). The record page shows "Submitted by @login" and the
contributors page groups records by it (`getSubmissionsBySubmitter`).
The submit form writes it when the contributor fills in their username. See [Attribution and credit](/customize/attribution/#credit-for-submitters).

```yaml
submittedBy: octocat
```

### `addedAt`

**Type:** `string` (ISO date or date-time) · **Optional**

When this record joined the directory. `grove init`'s submission form stamps
it with the current date; `grove import` carries over whatever the source
knows. Write it by hand for a record you add manually.

This is what `sort=recently-added` (and the `new` lens) orders on, what
llms.txt reports as `added:`, the page's `datePublished`, and — with
`updatedAt` and `curation.reviewedAt`, whichever is latest — a record URL's
sitemap `lastmod`. A record with none of them gets no `lastmod`: the sitemap
never uses the build time or the upstream repository's last commit.

**Not the same as [`curation.reviewedAt`](#curation).** `addedAt`
is when the record appeared; `reviewedAt` is when a human last looked at it.
A record added today and never reviewed has an `addedAt` and no
`reviewedAt`. When `addedAt` is absent the sort falls back to `reviewedAt`,
then to the repository's own creation date, so older records still order
sensibly — but only `addedAt` is actually correct.

### `updatedAt`

**Type:** `string` (`YYYY-MM-DD` or an ISO date-time) · **Optional**

The last change to the page's text, notes, facts or outgoing links. Not tag
or automation changes: a GitHub sync, a health update or a retag does not
move it. Set it with [`grove touch <slug>`](/reference/cli/#grove-touch),
which edits only that line.

The page's dates come from one function, `pageDates(record)` in
`@grove-dev/core`:

| Date | Value | Used for |
|---|---|---|
| `published` | `addedAt` | JSON-LD `datePublished` |
| `modified` | the latest of `updatedAt`, `curation.reviewedAt` and `addedAt` | JSON-LD `dateModified`, sitemap `lastmod` |

A value that does not parse as a date is ignored. When `updatedAt` is later
than both the review and the addition, the record page shows
"Updated &lt;date&gt;" next to the review date, in a `<time datetime>`
element. The detail page model exposes `pageDates`, `updatedAt` and
`updatedAtLabel` for a custom template.

### `name`

**Type:** `string`, min length 1 · **Required**

The human-readable name shown in cards, headings, and the browse index.
(Defined on `projectRecordSchema`, not the base — but every project record
needs one.)

### `description`

**Type:** `string` · **Default:** `""`

A short summary. This is the field `grove sync github` treats as
GitHub-sourced prose; see `summary` below for the curator-written
alternative.

### `summary`

**Type:** `string` · **Optional**

A curator-written lead paragraph. When present, the detail page renders
`summary` first and `description` below it as the secondary "from the
project's README" block. Write here when you want your own words without
overwriting what GitHub says the project is.

### `sourceDescription`

**Type:** `string` · **Optional**

The original GitHub-sourced description, preserved separately so a curated
`summary` does not destroy it.

### `category`

**Type:** `string`, min length 1 · **Default:** `"uncategorized"`

A single category string. It is not validated against a fixed list — the
schema only requires a non-empty string. Keep the set consistent by
convention, and mirror it in `data/taxonomy/` if you want category pages.

### `tags`

**Type:** `string[]` · **Default:** `[]`

Free-form labels. Also unvalidated against a list; normalize casing and
hyphenation yourself so filtering behaves.

### `links`

**Type:** object of URL strings · **Default:** `{}`

`github`, `website`, `docs`, and `source` are named keys. Any other key is
allowed through the catchall — but **every value must parse as a URL**,
including the extra ones. A non-URL value fails validation.

### `content`

**Type:** `string` · **Optional**

Path to a Markdown body for this YAML record, relative to the project root
(conventionally `./content/records/<slug>.md`, under `paths.bodiesDir`). The
detail page renders the body beneath the record header. Leave it out of a
Markdown record: the file is the body, and the normalizer sets `content` to
the file's own path.

### `source`

**Type:** object · **Default:** `{ type: "manual" }`

Provenance, mostly written by `grove import`.

| Field | Type | Default |
|---|---|---|
| `type` | `"manual"` \| `"github-topic"` \| `"awesome-list"` \| `"submit"` \| `"import"` | `"manual"` |
| `file` | `string` | — |
| `url` | `string` | — |
| `provider` | `string` | — |
| `owner` | `string` | — |
| `repo` | `string` | — |

Note that `source.url` here is a plain string, not a validated URL.

### `curation`

**Type:** object · **Default:** `{ reviewed: false, labels: [], lenses: [] }`

Curator metadata, written by hand.

| Field | Type | Default |
|---|---|---|
| `reviewed` | `boolean` | `false` |
| `reviewedBy` | `string` | — |
| `reviewedAt` | `string` | — |
| `notes` | `string` | — |
| `labels` | array of `"new"` \| `"hot"` \| `"mature"` \| `"featured"` | `[]` |
| `lenses` | `string[]` | `[]` |

`labels` is a closed enum — exactly those four values. `lenses` is an open
string array.

### `scores`

**Type:** object · **Default:** `{}`

Every key is optional and constrained to `0`–`100`: `activity`, `maturity`,
`learning`, `contribution`, `docs`, `overall`. Nothing in the build computes
these; they are yours to fill in and yours to use.

### `visibility`

**Type:** `"highlight"` \| `"keep"` \| `"needs_review"` \| `"hide"` \|
`"remove"` \| `"historical"` · **Default:** `"keep"`

For project records the signal that actually drives the index is
`health.visibility`, not this field. This top-level `visibility` exists on
the base schema for the kinds that have no `health` block.

A hidden or removed record's detail page is still built, so old links do
not 404, but it renders `noindex,follow` and is left out of the sitemap,
the llms files and every listing.

### `seo`

**Type:** object · **Optional**

| Field | Type | Effect |
|---|---|---|
| `title` | `string` | Replaces the computed part of the detail page's `<title>`; the site name is still appended when it fits. |
| `description` | `string` | Replaces the meta description. |
| `index` | `boolean` | `false` keeps this one record out of the index everywhere: the page renders `noindex,follow`, and the record leaves the sitemap and the llms files. It still lists in the directory and in collections. `true` or unset leaves the decision to `seo.recordIndexPolicy` — it never overrides the policy. |

```yaml
seo:
  index: false   # e.g. a record kept for reference whose page should not be indexed
```

Every output that decides whether a record page is indexable — the page
model, the sitemap, the llms files and `grove seo` — reads the same
`recordIndexable(recordIndexInput(record, hasBody), policy)` from
`@grove-dev/core`.

### `relations`

Optional, defaults to `[]`. How the record relates to a *subject* — something people search for that is not itself a record, defined in `data/taxonomy/subjects.yml`.

```yaml
relations:
  - type: alternative-to        # the only relation type today
    to: notion                  # subject id
    note: Closest to Notion's block editor.
    evidence:
      type: self-described      # self-described | repo-topic | editorial
      url: https://github.com/AppFlowy-IO/AppFlowy
      quote: The open source Notion alternative
      checkedAt: "2026-09-01"
```

`relationSchema`, `relationTypeSchema`, `relationEvidenceSchema` and `subjectSchema` are exported from `@grove-dev/core`, with the `Relation`, `RelationType` and `Subject` types. The index projection keeps only `{ type, to }` per relation; `note` and `evidence` stay on the full record. A relation to an id that is not in `subjects.yml` is an `unknown_subject` error. See [Subjects and relations](/concepts/relations/).

## Project fields

```yaml
kind: project
slug: cal-com
name: Cal.com
description: Open-source scheduling infrastructure for teams and platforms.
category: productivity
tags: [scheduling, calendar, saas]
links:
  github: https://github.com/calcom/cal.com
  website: https://cal.com
repoUrl: https://github.com/calcom/cal.com
stack: Next.js
stacks: [Next.js, TypeScript, Prisma, tRPC]
platforms: [Web, Self-hosted]
licenses: [mit]
projectType: production
difficulty: intermediate
codebaseSize: large
bestFor:
  - Adding scheduling to SaaS products
whyListed:
  - Active, well-maintained open-source project
caveats:
  - Requires Postgres for self-hosted setups
distribution:
  channels:
    - type: docker
      label: Docker image
      url: https://hub.docker.com/r/calcom/cal.com
```

| Field | Type | Default | Notes |
|---|---|---|---|
| `kind` | literal `"project"` | — | Required discriminator |
| `name` | `string` min 1 | — | Required |
| `projectType` | `real-app` \| `production` \| `reference` \| `library` \| `tool` \| `demo` \| `template` \| `historical` | — | Optional |
| `stack` | `string` | — | The single primary technology |
| `stacks` | `string[]` | `[]` | Full stack list |
| `platforms` | `string[]` | `[]` | Free-form |
| `licenses` | `string[]` | `[]` | SPDX identifiers, e.g. `[mit]`, `[apache-2.0]` |
| `licenseModel` | `open-core` \| `multi-license` | — | Optional. How the licenses apply when one id does not tell the whole story; the record page shows it beside the license ("MIT · open core") |
| `difficulty` | `beginner` \| `intermediate` \| `advanced` | — | Optional |
| `codebaseSize` | `small` \| `medium` \| `large` \| `huge` | — | Optional |
| `repoUrl` | URL | — | Canonical repo. `grove sync github` reads `repoUrl` first and falls back to `links.github` |
| `logoUrl` | URL | — | Falls back to the GitHub owner avatar, then to initials |
| `screenshots` | array | `[]` | Each entry needs `src` (URL) and `alt` (min 1); `source`, `width`, `height` optional |
| `bestFor` | `string[]` | `[]` | Curator bullets |
| `whyListed` | `string[]` | `[]` | Curator bullets |
| `caveats` | `string[]` | `[]` | Curator bullets |
| `distribution.channels` | array | `[]` | Each channel **requires** `type` and a valid `url`; `platform`, `label`, `verified`, `primary`, `notes` optional. The record page shows only `verified: true` channels, never one that points at the repository; `primary: true` makes a channel the main install button |
| `github` | object | — | Read from the sync cache — do not author inline |
| `health` | object | — | See below |

:::caution[`distribution.channels[].url` is required]
A channel entry without a valid `url` fails validation. `{ type: docker,
platform: linux }` alone will not parse.
:::

## The `github` block

The `github` block lives in the sync cache
(`paths.githubCache/<slug>.json`), written by `grove sync github`. An
inline `github` block on a record is legacy (Grove 0.12 and earlier),
loses to the cache, and is removed by `grove migrate github-cache`.

- `github.repository` — the raw GitHub REST repository object
  (`full_name`, `stargazers_count`, `pushed_at`, `license`, `topics`, and
  the rest). Passthrough, so unknown keys are kept.
- `github.languages`, `github.activity` — optional records written by
  sync.
- `github.sync` — `{ syncedAt, source }`, where `source` is `"api"` or
  `"html"`.
- `github.html` and `github.homepage` — written only when the API path
  failed and the token-free HTML fallback succeeded.

## The `health` block

`health` describes how fresh and relevant a record is. It is optional, and
its shape is:

| Field | Type | Default |
|---|---|---|
| `status` | `active` \| `mature` \| `stale` \| `inactive` \| `archived` \| `unknown` \| `historical` \| `needs_review` \| `quiet` \| `unavailable` | `"unknown"` |
| `maturity` | `experimental` \| `useful` \| `mature` \| `unknown` | `"unknown"` |
| `tier` | `curated` \| `listed` \| `experimental` \| `hidden` | `"experimental"` |
| `visibility` | same enum as top-level `visibility` | `"keep"` |
| `cleanupCandidate` | `boolean` | `false` |
| `staleReason` | `string \| null` | — |
| `confidence` | `low` \| `medium` \| `high` | `"medium"` |
| `reasons` | `string[]` | `[]` |

:::note[Sync writes `github` and `health` to the cache, not the record]
`grove sync github` writes `github` and (when
`integrations.github.health` is enabled) `health` into the record's
GitHub sync cache entry, `data/cache/github/<slug>.json` — never into
the record file. Readers take each block from the cache first, then
from an inline block on the record (what Grove 0.12 and earlier
wrote; move them with `grove migrate github-cache`), then — for
health — from `data/health.yml`. See
[Sync GitHub metadata](/automation/sync-github/#precedence-and-conflicts).

`classifyHealth` in `packages/core/src/health.ts` is the derivation, and
it is exported from `@grove-dev/core` if you would rather drive it from
your own script.
:::

### How `classifyHealth` derives each field

With no GitHub metadata at all it returns `status: unknown`,
`tier: experimental`, `confidence: low`. Otherwise, from `pushedAt` —
push activity, not commit activity — through the shared `PUSH_AGE_BANDS`
table (upper bounds inclusive):

| Days since last push | `status` | `staleReason` |
|---|---|---|
| repo is archived on GitHub | `archived` | `github_archived` |
| ≤ 183 (6 months) | `active` | `null` |
| 184 – 548 (6–18 months) | `stale` | `no_push_6_months` |
| 549 – 730 (18–24 months) | `needs_review` | `no_push_18_months` |
| > 730 (24+ months), or no push date | `inactive` | `no_push_24_months` |

Then, with `popular` meaning ≥ 500 stars and `maintainedSignals` meaning
pushed within 183 days **and** (a release within 365 days **or** a license
that is not `NOASSERTION`):

- `maturity` is `unknown` when archived or inactive; `mature` when
  `popular && maintainedSignals`; `useful` at ≥ 50 stars or with
  maintained signals; `experimental` otherwise.
- An `active` record that reaches `mature` maturity has its `status`
  promoted to `mature` as well.
- `tier` is `hidden` when archived or inactive, else `curated` at ≥ 500
  stars, `listed` at ≥ 50, `experimental` below that.
- `visibility` is `hide` when `tier` is `hidden`, otherwise `keep`.
- `cleanupCandidate` is `true` for `stale`, `needs_review`, `archived`,
  and `inactive`.
- `staleReason` is the band's reason from the table above, and the first
  entry of `reasons` says the same thing in words (`No push in the last
  6 months`, …). Grove 0.13 and earlier wrote `no_commits_365_days` and
  `no_commits_24_months`.
- A cached block whose sync is stale resolves as `status: unknown` with
  `staleReason: sync_stale` when read — see
  [Maintain health signals](/content/health-classification/#stale-sync-reads-as-unknown).
- `confidence` is `high` when `github.fullName` is present, `medium` when
  it is not, and `low` only in the no-metadata case above.

`quiet`, `unavailable`, and `historical` are valid `status` values in the
schema but the classifier never produces them — set them by hand.

Health is a review signal, not a ranking. `grove cleanup` reads
`health.cleanupCandidate` to surface records for a human to look at; the
curator decides what happens next in `data/decisions.yml`.

## `kind: resource` and `kind: entity`

`resourceRecordSchema` and `entityRecordSchema` exist in the schema file and
add their own fields (`title`/`type`/`topic`/`related` and
`name`/`type`/`founded`/`parent` respectively). Neither is reachable:
`grove init` does not scaffold a space that uses them, and the pages and
models only handle `project` records. Validation does not check `kind`
against the blueprint, so treat them as schema-only and do not author them.

## Related

- [Author a record](/content/author-a-record/) — the editorial workflow.
- [grove.config.ts](/reference/config/) — `paths.recordsDir`,
  `paths.bodiesDir`, and the rest of the site config.
- [CLI](/reference/cli/) — `grove check` validates against this schema.

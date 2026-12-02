import { access, readdir, readFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { type CollectionSourceRecord, toCollectionEntries } from './collection-entries.js';
import { CollectionFileError, parseCollectionFile } from './collections-io.js';
import { runCollection } from './collector.js';
import { readContentFile } from './content-body.js';
import { githubSyncFreshnessOptions } from './github-cache.js';
import { collectionIndexable, hasEditorialBody } from './index-policy.js';
import { readYamlFile } from './io.js';
import { loadNormalizedRecords } from './normalize-records.js';
import { organizationLogoIssues } from './organization-logo.js';
import {
  decisionsFileSchema,
  type GroveConfig,
  type HealthEntry,
  healthFileSchema,
  type Resource,
  subjectSchema,
  unwrapCandidateReviews,
  unwrapDecisions,
  unwrapHealth,
} from './schema.js';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  message: string;
  severity: ValidationSeverity;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  /** Flattened list of all issues (errors first, then warnings). */
  issues: ValidationIssue[];
}

/** Related records a subject needs before a missing hub is worth a warning. */
const SUBJECT_HUB_MIN_RECORDS = 3;

/**
 * True when a Markdown body (frontmatter already stripped) has at
 * least one line of prose. Deliberately narrow — only these count as
 * "not prose":
 *
 *   - blank lines
 *   - ATX headings (`#` through `######` followed by a space)
 *   - HTML comments, including ones spanning several lines
 *   - placeholder lines that start with an upper-case `TODO` or `TBD`,
 *     optionally behind a list marker, `>` or emphasis (`- TODO: …`,
 *     `**TBD**`)
 *
 * Anything else — a sentence, a list item, a code fence, a table row —
 * is prose, so a real body is never flagged as a skeleton.
 */
function hasProse(body: string): boolean {
  return body
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .split(/\r?\n/)
    .some((line) => {
      const trimmed = line.trim();
      if (trimmed === '') return false;
      if (/^#{1,6}(?:\s|$)/.test(trimmed)) return false;
      if (/^(?:[-*+]\s+|>\s*)?[*_]*(?:TODO|TBD)\b/.test(trimmed)) return false;
      return true;
    });
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

interface HealthParityValues {
  /** Where the record's effective health came from. */
  source: 'inline' | 'cache';
  status: string;
  tier: string;
  visibility: string;
  lastCommitAt: string | null;
}

const HEALTH_PARITY_FIELDS = ['status', 'tier', 'visibility', 'lastCommitAt'] as const;

function sameInstant(a: string | null, b: string | null): boolean {
  // Only compare when both sides know a date — a missing one is not drift.
  if (a === null || b === null) return true;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  return Number.isNaN(ta) || Number.isNaN(tb) ? a === b : ta === tb;
}

/**
 * Compare each record's effective health (cache or inline) against
 * `paths.health` entries: differing values, records the file lacks,
 * and file entries with no record at all.
 */
function healthParityIssues(
  healthPath: string,
  entries: HealthEntry[],
  inline: Map<string, HealthParityValues>,
  recordSlugs: Set<string>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const [slug, values] of inline) {
    const entry = byId.get(slug);
    if (!entry) {
      issues.push({
        code: 'health_source_missing_entry',
        message: `${slug}: has ${values.source} health but no entry in ${healthPath}`,
        severity: 'warning',
      });
      continue;
    }
    const fileValues: Omit<HealthParityValues, 'source'> = {
      status: entry.health.status,
      tier: entry.health.tier,
      visibility: entry.health.visibility,
      lastCommitAt: entry.github?.pushedAt ?? null,
    };
    const differing = HEALTH_PARITY_FIELDS.filter((field) =>
      field === 'lastCommitAt'
        ? !sameInstant(values.lastCommitAt, fileValues.lastCommitAt)
        : values[field] !== fileValues[field],
    );
    if (differing.length === 0) continue;
    const detail = differing
      .map((field) => `${field} ${values[field]} (${values.source}) vs ${fileValues[field]} (file)`)
      .join(', ');
    issues.push({
      code: 'health_source_mismatch',
      message: `${slug}: ${values.source} health disagrees with ${healthPath} — ${detail}`,
      severity: 'warning',
    });
  }
  for (const entry of entries) {
    if (recordSlugs.has(entry.id)) continue;
    issues.push({
      code: 'health_file_orphan_entry',
      message: `${healthPath}: entry "${entry.id}" has no matching record`,
      severity: 'warning',
    });
  }
  return issues;
}

async function taxonomyIds(path: string): Promise<Set<string>> {
  try {
    const raw = parseYaml(await readFile(path, 'utf8'), { schema: 'core' });
    if (!Array.isArray(raw)) return new Set();
    return new Set(
      raw
        .map((entry) =>
          entry && typeof entry === 'object' ? (entry as { id?: unknown }).id : undefined,
        )
        .filter((id): id is string => typeof id === 'string'),
    );
  } catch {
    return new Set();
  }
}

/**
 * Validate a Grove project: read every record through the shared
 * normalizer (`loadNormalizedRecords`) and surface any schema, slug,
 * link, health, or decision reference issues.
 *
 * Records are the exact ones the build publishes, so a record that
 * passes here renders the same way on the site, in the README and in
 * `grove cleanup`. Validation catches both schema
 * problems (missing fields, wrong types) and reference problems
 * (duplicate slugs, missing health entries, dangling decision ids).
 */
export async function validateProject(
  config: GroveConfig,
  opts: { strict?: boolean } = {},
): Promise<ValidationResult> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const recordsDir = resolve(process.cwd(), config.paths.recordsDir);

  if (config.readme?.entryLinkTarget === 'detail' && !config.site.url) {
    errors.push({
      code: 'readme_detail_link_requires_site_url',
      message:
        "readme.entryLinkTarget is 'detail' but site.url is not set, so README entries cannot link to record pages",
      severity: 'error',
    });
  }

  for (const issue of organizationLogoIssues(config.site.organization?.logo, process.cwd())) {
    warnings.push({ ...issue, severity: 'warning' });
  }

  // Records come from the shared normalizer: the same records, with the
  // same cache / overrides / health.yml / decisions merge, that the
  // build publishes. The checks below only add reporting on top.
  const normalized = await loadNormalizedRecords(config, process.cwd());

  // A site may keep every record as Markdown under `paths.bodiesDir`,
  // so only a site with no records anywhere is missing its records dir.
  if (!(await exists(recordsDir)) && normalized.entries.length === 0) {
    errors.push({
      code: 'missing_records_dir',
      message: `${config.paths.recordsDir} does not exist`,
      severity: 'error',
    });
    return finalize(errors, warnings);
  }
  const githubCache = normalized.githubCache;
  const cachePath = relative(process.cwd(), githubCache.dir) || '.';
  for (const { file, message } of githubCache.errors) {
    errors.push({
      code: 'github_cache_invalid',
      message: `${cachePath}/${file}: ${message}`,
      severity: 'error',
    });
  }
  const freshness = githubSyncFreshnessOptions(config);
  /** Slugs whose cached health resolves as `unknown` because the sync is stale. */
  const syncStale: string[] = [];
  const slugs = new Set<string>();
  /** Slugs that have a github link and therefore need a health entry. */
  const slugsNeedingHealth = new Set<string>();
  /** Effective (cache or inline) health per slug, compared against health.yml once it is read. */
  const inlineHealth = new Map<string, HealthParityValues>();
  const taxonomyDir = config.paths.taxonomyDir ?? 'data/taxonomy';
  const taxonomy = {
    categories: await taxonomyIds(resolve(process.cwd(), taxonomyDir, 'categories.yml')),
    stacks: await taxonomyIds(resolve(process.cwd(), taxonomyDir, 'stacks.yml')),
    platforms: await taxonomyIds(resolve(process.cwd(), taxonomyDir, 'platforms.yml')),
  };
  // ── Subjects ───────────────────────────────────────────────────────
  // `data/taxonomy/subjects.yml` is optional. When a site has none, a
  // record relation or a collection `subject` has nothing to resolve
  // against, which is an error rather than something to skip quietly.
  const subjectsFile = `${taxonomyDir}/subjects.yml`;
  const subjectIds = new Set<string>();
  if (await exists(resolve(process.cwd(), subjectsFile))) {
    let rawSubjects: unknown;
    try {
      rawSubjects = parseYaml(await readFile(resolve(process.cwd(), subjectsFile), 'utf8'), {
        schema: 'core',
      });
    } catch (err) {
      errors.push({
        code: 'subject_invalid',
        message: `${subjectsFile}: ${(err as Error).message}`,
        severity: 'error',
      });
    }
    if (rawSubjects !== undefined && rawSubjects !== null && !Array.isArray(rawSubjects)) {
      errors.push({
        code: 'subject_invalid',
        message: `${subjectsFile}: expected a YAML list of subjects`,
        severity: 'error',
      });
    }
    for (const [index, item] of (Array.isArray(rawSubjects) ? rawSubjects : []).entries()) {
      const parsedSubject = subjectSchema.safeParse(item);
      if (!parsedSubject.success) {
        for (const issue of parsedSubject.error.issues) {
          errors.push({
            code: 'subject_invalid',
            message: `${subjectsFile}[${index}]: ${issue.path.join('.') || '(root)'} ${issue.message}`,
            severity: 'error',
          });
        }
        continue;
      }
      if (subjectIds.has(parsedSubject.data.id)) {
        errors.push({
          code: 'duplicate_subject',
          message: `${subjectsFile}: subject "${parsedSubject.data.id}" is defined twice`,
          severity: 'error',
        });
      }
      subjectIds.add(parsedSubject.data.id);
    }
  }
  /** Subject id → slugs of the records related to it. */
  const relatedRecords = new Map<string, Set<string>>();
  /** Subjects with at least one relation backed by the project's own words or a topic. */
  const evidencedSubjects = new Set<string>();
  /** Record slug → subjects it relates to. */
  const recordSubjects = new Map<string, Set<string>>();

  /** Every record that parsed — the stream collections are checked against. */
  const parsedRecords: Resource[] = [];

  const warnUnknownTaxonomy = (
    fileSlug: string,
    field: string,
    value: string,
    ids: Set<string>,
    filename: string,
  ) => {
    if (ids.size === 0 || ids.has(value)) return;
    warnings.push({
      code: 'unknown_taxonomy_value',
      message: `${fileSlug}: ${field} "${value}" is not defined in ${taxonomyDir}/${filename}`,
      severity: 'warning',
    });
  };

  for (const entry of normalized.entries) {
    const fileSlug = entry.slug;
    if (entry.syncStale) syncStale.push(fileSlug);
    slugs.add(fileSlug);
    // From the normalizer: parse and schema failures (`schema_error`,
    // `zod_error`, one per Zod issue), a slug defined in both formats
    // (`duplicate_slug_format`), a Markdown record with a `content:`
    // pointer, the opt-in `record_format_deprecated` warning, and cache
    // disagreements (`github_cache_mismatch`).
    for (const issue of entry.issues) {
      (issue.severity === 'error' ? errors : warnings).push({
        code: issue.code,
        message: issue.message,
        severity: issue.severity,
      });
    }
    if (!entry.record) continue;
    // `base` is the record before health.yml and decisions: the health
    // checks below compare exactly that against health.yml. Collections
    // see the fully merged record, as the build renders it.
    const parsed = entry.record.base;
    parsedRecords.push(entry.record.record);
    for (const relation of parsed.relations) {
      if (!subjectIds.has(relation.to)) {
        errors.push({
          code: 'unknown_subject',
          message: `${fileSlug}: relations → "${relation.to}" is not defined in ${subjectsFile}`,
          severity: 'error',
        });
        continue;
      }
      const related = relatedRecords.get(relation.to) ?? new Set<string>();
      related.add(fileSlug);
      relatedRecords.set(relation.to, related);
      const subjects = recordSubjects.get(fileSlug) ?? new Set<string>();
      subjects.add(relation.to);
      recordSubjects.set(fileSlug, subjects);
      const evidence = relation.evidence?.type;
      if (evidence === 'self-described' || evidence === 'repo-topic') {
        evidencedSubjects.add(relation.to);
      }
    }
    // The file name is the slug; a different `slug` in the file is
    // ignored, and worth a warning.
    if (entry.record.declaredSlug !== undefined && entry.record.declaredSlug !== fileSlug) {
      warnings.push({
        code: 'slug_mismatch',
        message: `${fileSlug}: record slug "${String(entry.record.declaredSlug)}" does not match filename`,
        severity: 'warning',
      });
    }
    // A record with no `addedAt` still builds — `recordAddedAt` falls
    // back — but it can never sort correctly in `recently-added`, and
    // nothing else in the pipeline will ever fill the field in. Say so
    // once, at the point the record is read.
    if (!parsed.addedAt) {
      warnings.push({
        code: 'missing_added_at',
        message: `${fileSlug}: no addedAt — the recently-added sort will fall back to the review or repo date`,
        severity: 'warning',
      });
    }
    // A `content` pointer the build can't resolve is dropped from the
    // detail page without a word, so resolve it here with the same
    // helper the build uses. A body that resolves but holds only
    // headings and TODOs renders as an empty-looking page — a warning,
    // which `--strict` turns into a failure.
    if (parsed.content) {
      const body = readContentFile(parsed.content);
      if (!body) {
        errors.push({
          code: 'content_pointer_missing',
          message: `${fileSlug}: content "${parsed.content}" does not resolve to a file`,
          severity: 'error',
        });
      } else if (!hasProse(body.body)) {
        warnings.push({
          code: 'content_body_skeleton',
          message: `${fileSlug}: content "${parsed.content}" has only headings, comments or TODO placeholders`,
          severity: 'warning',
        });
      }
    }
    warnUnknownTaxonomy(
      fileSlug,
      'category',
      parsed.category,
      taxonomy.categories,
      'categories.yml',
    );
    if (parsed.kind === 'project') {
      // `stack` is the canonical browse taxonomy. `stacks` contains
      // supporting technologies and is intentionally open-ended.
      if (parsed.stack) {
        warnUnknownTaxonomy(fileSlug, 'stack', parsed.stack, taxonomy.stacks, 'stacks.yml');
      }
      for (const platform of parsed.platforms) {
        warnUnknownTaxonomy(fileSlug, 'platform', platform, taxonomy.platforms, 'platforms.yml');
      }
    }
    // Records that link to a GitHub repo need a health entry — in the
    // sync cache (what `sync github` writes), inline on the record
    // (older syncs) or in health.yml — so list/detail UIs can render
    // staleness signals.
    const repoUrl = (parsed as { repoUrl?: string }).repoUrl;
    const linksGithub = (parsed.links as { github?: string } | undefined)?.github;
    const hasRecordHealth = parsed.kind === 'project' && Boolean(parsed.health);
    if ((repoUrl || linksGithub) && !hasRecordHealth) {
      slugsNeedingHealth.add(fileSlug);
    }
    if (parsed.kind === 'project' && parsed.health) {
      const github = parsed.github as
        | { pushedAt?: string | null; repository?: { pushed_at?: string | null } }
        | undefined;
      inlineHealth.set(fileSlug, {
        source: entry.record.provenance.health === 'cache' ? 'cache' : 'inline',
        status: parsed.health.status,
        tier: parsed.health.tier,
        visibility: parsed.health.visibility,
        // Same fallback chain the sitemap/index use for lastCommitAt.
        lastCommitAt:
          (parsed as { lastCommitAt?: string | null }).lastCommitAt ??
          github?.pushedAt ??
          github?.repository?.pushed_at ??
          null,
      });
    }
  }

  // One warning for the whole run: a broken sync goes stale for every
  // record at once, and per-record lines would bury everything else.
  if (syncStale.length > 0) {
    const shown = syncStale.slice(0, 5).join(', ');
    const more = syncStale.length > 5 ? ` and ${syncStale.length - 5} more` : '';
    warnings.push({
      code: 'github_sync_stale',
      message: `${syncStale.length} record(s) have a stale GitHub sync (a failure newer than lastSuccessAt, or no success within ${freshness.maxAgeDays} days); their health resolves as status "unknown": ${shown}${more}. Run \`grove sync github\`.`,
      severity: 'warning',
    });
  }

  for (const slug of githubCache.entries.keys()) {
    if (slugs.has(slug)) continue;
    warnings.push({
      code: 'github_cache_orphan',
      message: `${cachePath}/${slug}.json has no matching record`,
      severity: 'warning',
    });
  }

  if (await exists(resolve(process.cwd(), config.paths.health))) {
    let health: ReturnType<typeof unwrapHealth> = [];
    let healthParsed = false;
    try {
      health = unwrapHealth(healthFileSchema.parse(await readYamlFile(config.paths.health)));
      healthParsed = true;
    } catch (err) {
      errors.push({
        code: 'health_file_invalid',
        message: `${config.paths.health}: ${(err as Error).message}`,
        severity: 'error',
      });
    }
    // The build prefers cache/inline health and only falls back to health.yml,
    // so a file that drifts from the records is a second source of truth
    // nobody reads. Flag the drift; skip it when the file didn't parse.
    if (healthParsed)
      warnings.push(...healthParityIssues(config.paths.health, health, inlineHealth, slugs));
    const healthIds = new Set(health.map((entry) => entry.id));
    for (const slug of slugsNeedingHealth) {
      if (healthIds.has(slug)) continue;
      errors.push({
        code: 'missing_health',
        message: `${slug} has a GitHub link but no health entry`,
        severity: 'error',
      });
    }
  } else if (slugsNeedingHealth.size > 0) {
    // Health file is optional, but if any record points at a GitHub
    // repo we expect a health file to exist (or `sync github` to
    // produce one). Flag it as a warning so the operator knows.
    warnings.push({
      code: 'missing_health_file',
      message: `${config.paths.health} is missing but ${slugsNeedingHealth.size} record(s) link to GitHub repos`,
      severity: 'warning',
    });
  }

  if (await exists(resolve(process.cwd(), config.paths.decisions))) {
    let decisions: ReturnType<typeof unwrapDecisions> = [];
    let candidateReviews: ReturnType<typeof unwrapCandidateReviews> = [];
    try {
      const file = decisionsFileSchema.parse(await readYamlFile(config.paths.decisions));
      decisions = unwrapDecisions(file);
      candidateReviews = unwrapCandidateReviews(file);
    } catch (err) {
      errors.push({
        code: 'decisions_file_invalid',
        message: `${config.paths.decisions}: ${(err as Error).message}`,
        severity: 'error',
      });
    }
    for (const decision of decisions) {
      if (!slugs.has(decision.id)) {
        errors.push({
          code: 'unknown_decision_record',
          message: `Decision references unknown record: ${decision.id}`,
          severity: 'error',
        });
      }
    }
    for (const review of candidateReviews) {
      if (!slugs.has(review.id)) {
        errors.push({
          code: 'unknown_candidate_review_record',
          message: `Candidate review references unknown record: ${review.id}`,
          severity: 'error',
        });
      }
    }
  }

  // ── Collections ────────────────────────────────────────────────────
  // Parsed with the same function the build uses, so a file that would
  // throw during `astro build` fails here first, with every problem
  // listed instead of only the first.
  const collectionsDir = resolve(process.cwd(), 'data/collections');
  const collectionFiles = (await readdir(collectionsDir).catch(() => [] as string[]))
    .filter((f) => f.endsWith('.yml'))
    .sort();
  const collectionSlugs = new Map<string, string>();
  const collectionEntries = toCollectionEntries(parsedRecords as CollectionSourceRecord[], {
    routeSlug: config.routes?.directory ?? 'projects',
  });
  const inStream = new Set(collectionEntries.map((entry) => entry.slug));
  /** Subject id → the collection file that is its hub. */
  const hubs = new Map<string, string>();
  /** `related:` overrides, checked once every collection slug is known. */
  const relatedRefs: Array<{ where: string; slug: string; related: string[] }> = [];
  for (const file of collectionFiles) {
    const where = `collections/${file}`;
    let collection: ReturnType<typeof parseCollectionFile>;
    try {
      collection = parseCollectionFile(file, await readFile(join(collectionsDir, file), 'utf8'));
    } catch (err) {
      const problems = err instanceof CollectionFileError ? err.problems : [(err as Error).message];
      for (const problem of problems) {
        errors.push({
          code: 'collection_invalid',
          message: `${where}: ${problem}`,
          severity: 'error',
        });
      }
      continue;
    }
    const firstFile = collectionSlugs.get(collection.slug);
    if (firstFile) {
      errors.push({
        code: 'duplicate_collection_slug',
        message: `${where}: slug "${collection.slug}" is already used by collections/${firstFile}`,
        severity: 'error',
      });
      continue;
    }
    collectionSlugs.set(collection.slug, file);
    if (collection.slug !== basename(file, '.yml')) {
      warnings.push({
        code: 'collection_slug_mismatch',
        message: `${where}: slug "${collection.slug}" does not match the file name`,
        severity: 'warning',
      });
    }
    const referenced = [
      ...(collection.subject ? [collection.subject] : []),
      ...(collection.query.relatedTo?.subjects ?? []),
    ];
    for (const id of new Set(referenced)) {
      if (!subjectIds.has(id)) {
        errors.push({
          code: 'collection_unknown_subject',
          message: `${where}: subject "${id}" is not defined in ${subjectsFile}`,
          severity: 'error',
        });
      }
    }
    if (collection.subject) {
      const otherHub = hubs.get(collection.subject);
      if (otherHub) {
        errors.push({
          code: 'duplicate_subject_hub',
          message: `${where}: subject "${collection.subject}" already has a hub, collections/${otherHub}`,
          severity: 'error',
        });
      } else {
        hubs.set(collection.subject, file);
      }
    }
    if (collection.related?.length) {
      relatedRefs.push({ where, slug: collection.slug, related: collection.related });
    }
    for (const id of collection.query.categories ?? []) {
      warnUnknownTaxonomy(where, 'query.categories', id, taxonomy.categories, 'categories.yml');
    }
    for (const id of collection.query.stacks ?? []) {
      warnUnknownTaxonomy(where, 'query.stacks', id, taxonomy.stacks, 'stacks.yml');
    }
    for (const id of collection.query.platforms ?? []) {
      warnUnknownTaxonomy(where, 'query.platforms', id, taxonomy.platforms, 'platforms.yml');
    }
    for (const pick of collection.entries ?? []) {
      if (!slugs.has(pick.slug)) {
        errors.push({
          code: 'collection_unknown_entry',
          message: `${where}: entries lists "${pick.slug}", which is not a record`,
          severity: 'error',
        });
      } else if (!inStream.has(pick.slug)) {
        warnings.push({
          code: 'collection_hidden_entry',
          message: `${where}: entries lists "${pick.slug}", which is hidden or removed and will not render`,
          severity: 'warning',
        });
      } else if (collection.subject && !recordSubjects.get(pick.slug)?.has(collection.subject)) {
        // A hub's picks should be the records that say they are an
        // alternative to its subject; otherwise the record page shows
        // no "Alternative to" link back to the hub.
        warnings.push({
          code: 'collection_entry_unrelated',
          message: `${where}: entries lists "${pick.slug}", which has no relation to subject "${collection.subject}"`,
          severity: 'warning',
        });
      }
    }
    if (collection.content && !(await exists(resolve(process.cwd(), collection.content)))) {
      errors.push({
        code: 'collection_body_missing',
        message: `${where}: content "${collection.content}" does not exist`,
        severity: 'error',
      });
    }
    const run = runCollection(collection, collectionEntries);
    if (run.isEmpty) {
      warnings.push({
        code: 'collection_empty',
        message: `${where}: no record matches this collection's query`,
        severity: 'warning',
      });
    } else if (collection.seo.index !== false) {
      // `seo.index` is true by default and never overrides the site's
      // policy, so a collection can look indexable in its file and still
      // render noindex. Say which field the policy is waiting for.
      const policy = config.seo?.collectionIndexPolicy ?? 'all';
      const indexable = collectionIndexable(
        {
          introduction: collection.editorial?.introduction,
          hasBody: hasEditorialBody(collection.content),
          seoIndex: collection.seo.index,
          entryCount: run.entries.length,
        },
        policy,
      );
      if (!indexable) {
        warnings.push({
          code: 'collection_policy_noindex',
          message: `${where}: collectionIndexPolicy "${policy}" keeps this collection out of the index because it has no editorial.introduction (or Markdown content body) — add one, or set seo.index: false if that is intended`,
          severity: 'warning',
        });
      }
    }
  }

  for (const { where, slug, related } of relatedRefs) {
    for (const target of related) {
      if (target === slug || !collectionSlugs.has(target)) {
        warnings.push({
          code: 'collection_unknown_related',
          message: `${where}: related lists "${target}", which is ${target === slug ? 'this collection itself' : 'not a collection'}`,
          severity: 'warning',
        });
      }
    }
  }

  // A subject several records relate to, with no page that gathers
  // them: the records each say "alternative to X" and nothing answers
  // "what are the alternatives to X".
  for (const [subject, related] of relatedRecords) {
    if (related.size >= SUBJECT_HUB_MIN_RECORDS && !hubs.has(subject)) {
      warnings.push({
        code: 'subject_without_collection',
        message: `subject "${subject}" has ${related.size} related records and no collection declares \`subject: ${subject}\``,
        severity: 'warning',
      });
    }
  }

  // A subject only the curator vouches for: no related record says so
  // itself or carries the topic. Relations can be editorial, but a
  // subject — and the hub built on it — should rest on at least one
  // project's own claim.
  for (const subject of relatedRecords.keys()) {
    if (!evidencedSubjects.has(subject)) {
      warnings.push({
        code: 'subject_editorial_only',
        message: `subject "${subject}" is supported only by editorial or unevidenced relations — add a self-described or repo-topic relation, or drop the subject`,
        severity: 'warning',
      });
    }
  }

  return finalize(errors, warnings, opts.strict);
}

function finalize(
  errors: ValidationIssue[],
  warnings: ValidationIssue[],
  strict = false,
): ValidationResult {
  // In strict mode, warnings also fail validation.
  const ok = errors.length === 0 && (!strict || warnings.length === 0);
  return {
    ok,
    errors,
    warnings,
    issues: [...errors, ...warnings],
  };
}

/**
 * Load every record through the shared normalizer and return the fully
 * merged records (GitHub cache, overrides, health.yml and decisions
 * applied) — the same records `generate()` publishes.
 *
 * @param config Grove config (provides `paths` and `blueprint`)
 * @param opts.onError 'skip' (default) drops records that fail the
 *   schema; 'throw' raises on the first failure with the file slug and
 *   the Zod issue path in the error message.
 * @param opts.cwd Working directory to resolve `paths` against.
 *   Defaults to `process.cwd()`.
 *
 * `validateProject` is the recommended surface for reporting failures;
 * `loadNormalizedRecords` returns the records with their provenance.
 */
export async function loadRecords(
  config: GroveConfig,
  opts: { onError?: 'skip' | 'throw'; cwd?: string } = {},
): Promise<Resource[]> {
  const onError = opts.onError ?? 'skip';
  const normalized = await loadNormalizedRecords(config, opts.cwd ?? process.cwd());
  if (onError === 'throw') {
    const first = normalized.issues.find((issue) => issue.severity === 'error');
    if (first) throw new Error(first.message);
  }
  return normalized.records.map((entry) => entry.record);
}

/**
 * Strict variant of `loadRecords` — throws on the first schema failure
 * with the file slug and the Zod issue path in the error message.
 * Recommended for build pipelines; `loadRecords` is the lenient
 * helper for previews and dev-time inspection.
 */
export function loadRecordsOrThrow(
  config: GroveConfig,
  opts: { cwd?: string } = {},
): Promise<Resource[]> {
  return loadRecords(config, { ...opts, onError: 'throw' });
}

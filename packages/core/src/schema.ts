import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { type CandidateReview, candidateReviewSchema } from './candidate-schema.js';
import {
  CARD_SIGNALS,
  CARD_UPDATED_MODES,
  DEFAULT_CARD_MAX_PLATFORMS,
  DEFAULT_CARD_STALE_AFTER_DAYS,
} from './card-signals.js';
import { DEFAULT_FACETS, FACET_IDS } from './directory-facets.js';
import { INDEX_SORT_IDS } from './directory-search.js';

// ──────────────────────────────────────────────────────────────────────
// Blueprints and kinds
// ──────────────────────────────────────────────────────────────────────

/**
 * A blueprint defines the shape and behavior of a Grove site.
 *
 * V1 ships three fixed blueprints. They are not extensible — no custom
 * blueprint API in V1.
 */
export const blueprintSchema = z.enum(['project-directory', 'resource-hub', 'ecosystem-map']);

export type Blueprint = z.infer<typeof blueprintSchema>;

/**
 * Each blueprint is bound to a single resource kind. Records are
 * discriminated by `kind`, which must match the blueprint of the site
 * that owns them.
 */
export const resourceKindSchema = z.enum(['project', 'resource', 'entity']);

export type ResourceKind = z.infer<typeof resourceKindSchema>;

export const blueprintKind: Record<Blueprint, ResourceKind> = {
  'project-directory': 'project',
  'resource-hub': 'resource',
  'ecosystem-map': 'entity',
};

// ──────────────────────────────────────────────────────────────────────
// Health & decision labels
// ──────────────────────────────────────────────────────────────────────

export const healthStatusSchema = z.enum([
  'active',
  'mature',
  'stale',
  'inactive',
  'archived',
  'unknown',
  'historical',
  'needs_review',
  'quiet',
  'unavailable',
]);

export const decisionVisibilitySchema = z.enum([
  'highlight',
  'keep',
  'needs_review',
  'hide',
  'remove',
  'historical',
]);

export type DecisionVisibility = z.infer<typeof decisionVisibilitySchema>;

export const healthTierSchema = z.enum(['curated', 'listed', 'experimental', 'hidden']);

// ──────────────────────────────────────────────────────────────────────
// Curation enums (shared)
// ──────────────────────────────────────────────────────────────────────

export const projectTypeSchema = z.enum([
  'real-app',
  'production',
  'reference',
  'library',
  'tool',
  'demo',
  'template',
  'historical',
]);

export const resourceTypeSchema = z.enum([
  'guide',
  'comparison',
  'link',
  'explainer',
  'tool',
  'video',
  'article',
  'course',
  'book',
  'podcast',
  'other',
]);

export const entityTypeSchema = z.enum([
  'company',
  'organization',
  'community',
  'school',
  'university',
  'research-lab',
  'agency',
  'service',
  'product',
  'person',
  'other',
]);

export const appLabelSchema = z.enum(['new', 'hot', 'mature', 'featured']);

export const scoreSchema = z.object({
  activity: z.number().min(0).max(100).optional(),
  maturity: z.number().min(0).max(100).optional(),
  learning: z.number().min(0).max(100).optional(),
  contribution: z.number().min(0).max(100).optional(),
  docs: z.number().min(0).max(100).optional(),
  overall: z.number().min(0).max(100).optional(),
});

// ──────────────────────────────────────────────────────────────────────
// Links
// ──────────────────────────────────────────────────────────────────────

export const linksSchema = z
  .object({
    github: z.string().url().optional(),
    website: z.string().url().optional(),
    docs: z.string().url().optional(),
    source: z.string().url().optional(),
  })
  .catchall(z.string().url())
  .default({});

// ──────────────────────────────────────────────────────────────────────
// Health metadata
// ──────────────────────────────────────────────────────────────────────

export const githubLicenseSchema = z
  .object({
    key: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    spdx_id: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
  })
  .passthrough()
  .nullable()
  .optional();

export const githubRepositorySchema = z
  .object({
    id: z.number().optional(),
    node_id: z.string().optional(),
    name: z.string().optional(),
    full_name: z.string().optional(),
    /** Repository owner as the API reports it (`login`, `type`, `html_url`). */
    owner: z
      .object({
        login: z.string(),
        type: z.string().optional(),
        html_url: z.string().optional(),
      })
      .passthrough()
      .optional(),
    html_url: z.string().url().optional(),
    clone_url: z.string().optional(),
    ssh_url: z.string().optional(),
    homepage: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    fork: z.boolean().optional(),
    archived: z.boolean().optional(),
    disabled: z.boolean().optional(),
    private: z.boolean().optional(),
    is_template: z.boolean().optional(),
    visibility: z.string().optional(),
    default_branch: z.string().optional(),
    language: z.string().nullable().optional(),
    topics: z.array(z.string()).optional(),
    license: githubLicenseSchema,
    stargazers_count: z.number().optional(),
    watchers_count: z.number().optional(),
    forks_count: z.number().optional(),
    open_issues_count: z.number().optional(),
    subscribers_count: z.number().optional(),
    size: z.number().optional(),
    created_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
    pushed_at: z.string().nullable().optional(),
  })
  .passthrough();

export const githubMetadataSchema = z.object({
  fullName: z.string().optional(),
  /** Repository owner from the API: `login`, `User` / `Organization`, profile URL. */
  owner: z
    .object({
      login: z.string().min(1),
      type: z.string().optional(),
      htmlUrl: z.string().url().optional(),
    })
    .optional(),
  stars: z.number().int().nonnegative().default(0),
  forks: z.number().int().nonnegative().default(0),
  openIssues: z.number().int().nonnegative().optional(),
  watchers: z.number().int().nonnegative().optional(),
  archived: z.boolean().default(false),
  disabled: z.boolean().optional(),
  private: z.boolean().optional(),
  fork: z.boolean().optional(),
  visibility: z.string().optional(),
  pushedAt: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  latestReleaseAt: z.string().nullable().optional(),
  license: z.string().nullable().optional(),
  topics: z.array(z.string()).default([]),
  language: z.string().nullable().optional(),
  defaultBranch: z.string().optional(),
  languages: z.record(z.string(), z.number()).optional(),
  contributorsKnown: z.number().int().nonnegative().optional(),
  totalCommitsKnown: z.number().int().nonnegative().optional(),
  openPullRequests: z.number().int().nonnegative().optional(),
  description: z.string().nullable().optional(),
  homepage: z.string().nullable().optional(),
  htmlUrl: z.string().url().optional(),
  size: z.number().int().nonnegative().optional(),
  files: z.record(z.string(), z.boolean()).optional(),
  monthlyCommits: z
    .array(z.union([z.number(), z.object({ month: z.string(), commits: z.number() })]))
    .optional(),
});

export const healthBlockSchema = z.object({
  status: healthStatusSchema.default('unknown'),
  maturity: z.enum(['experimental', 'useful', 'mature', 'unknown']).default('unknown'),
  tier: healthTierSchema.default('experimental'),
  visibility: decisionVisibilitySchema.default('keep'),
  cleanupCandidate: z.boolean().default(false),
  staleReason: z.string().nullable().optional(),
  confidence: z.enum(['low', 'medium', 'high']).default('medium'),
  reasons: z.array(z.string()).default([]),
});

export const healthEntrySchema = z.object({
  id: z.string().min(1),
  github: githubMetadataSchema.optional(),
  health: healthBlockSchema,
});

export const healthFileSchema = z.union([
  z.array(healthEntrySchema),
  z.object({ health: z.array(healthEntrySchema) }),
]);

// ──────────────────────────────────────────────────────────────────────
// Decisions (human curation layer)
// ──────────────────────────────────────────────────────────────────────

export const decisionSchema = z.object({
  id: z.string().min(1),
  decision: z.object({
    visibility: decisionVisibilitySchema,
    reason: z.string().min(1),
    reviewedBy: z.string().optional(),
    reviewedAt: z.string().optional(),
  }),
});

/**
 * `paths.decisions`: a list of decisions, or an object with
 * `decisions:` and, since candidates exist, `candidates:` — the
 * reviewer's verdicts on channel and media candidates.
 */
export const decisionsFileSchema = z.union([
  z.array(decisionSchema),
  z.object({
    decisions: z.array(decisionSchema).default([]),
    candidates: z.array(candidateReviewSchema).default([]),
  }),
]);

// ──────────────────────────────────────────────────────────────────────
// Overrides (manual corrections to imported records)
// ──────────────────────────────────────────────────────────────────────

export const overrideSchema = z.object({
  id: z.string().min(1),
  patch: z.record(z.string(), z.unknown()),
});

export const overridesFileSchema = z.union([
  z.array(overrideSchema),
  z.object({ overrides: z.array(overrideSchema) }),
]);

// ──────────────────────────────────────────────────────────────────────
// Curation: shared block
// ──────────────────────────────────────────────────────────────────────

/** A GitHub login: letters, digits and single dashes, up to 39 characters. */
export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

const curationBlockSchema = z
  .object({
    reviewed: z.boolean().default(false),
    reviewedBy: z.string().optional(),
    reviewedAt: z.string().optional(),
    notes: z.string().optional(),
    labels: z.array(appLabelSchema).default([]),
    lenses: z.array(z.string()).default([]),
  })
  .default({ reviewed: false, labels: [], lenses: [] });

// ──────────────────────────────────────────────────────────────────────
// Resource base (shared by all blueprints)
// ──────────────────────────────────────────────────────────────────────

const resourceBaseSchema = z.object({
  slug: z.string().min(1),
  /**
   * When this record joined the directory — an ISO date or date-time.
   *
   * Distinct from `curation.reviewedAt`, which records when a human
   * last reviewed the record. A record can be added today and reviewed
   * never, or added last year and reviewed this morning; the
   * `recently-added` sort and llms.txt's `added:` line want the former.
   * Optional so records written before this field existed still
   * validate — `recordAddedAt` falls back for them.
   */
  addedAt: z.string().optional(),
  /**
   * The last change to the page's text, notes, facts or outgoing links —
   * a `YYYY-MM-DD` date or an ISO date-time. Not tag or automation
   * changes: a GitHub sync or a retag does not move it. With
   * `curation.reviewedAt` and `addedAt` it decides the page's modified
   * date (`pageDates`). `grove touch <slug>` sets it.
   */
  updatedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/, {
      message: 'Expected YYYY-MM-DD or an ISO date-time',
    })
    .refine((value) => !Number.isNaN(Date.parse(value)), { message: 'Not a valid date' })
    .optional(),
  /**
   * GitHub login of the person who submitted the record. Record pages
   * show "Submitted by @login" and the contributors page lists what
   * each person added. A leading `@` is accepted and stripped.
   */
  submittedBy: z
    .string()
    .transform((value) => value.trim().replace(/^@/, ''))
    .pipe(z.string().regex(GITHUB_LOGIN, 'Expected a GitHub login such as octocat'))
    .optional(),
  description: z.string().default(''),
  /**
   * Open Apps-written summary, surfaced as the lead paragraph on the
   * detail page above the original (GitHub-sourced) description.
   * Optional so existing records that only carry `description` keep
   * rendering. When present, the detail page renders `summary` first
   * and `description` as the secondary "From the project's README"
   * block.
   */
  summary: z.string().optional(),
  /**
   * The original (GitHub-sourced) project description, preserved
   * separately so curators can write their own `summary` without
   * overwriting what GitHub says the project is.
   */
  sourceDescription: z.string().optional(),
  category: z.string().min(1).default('uncategorized'),
  tags: z.array(z.string()).default([]),
  links: linksSchema,
  content: z.string().optional(), // path to markdown body under content/records/
  source: z
    .object({
      type: z
        .enum(['manual', 'github-topic', 'awesome-list', 'submit', 'import'])
        .default('manual'),
      file: z.string().optional(),
      url: z.string().optional(),
      provider: z.string().optional(),
      owner: z.string().optional(),
      repo: z.string().optional(),
    })
    .default({ type: 'manual' }),
  curation: curationBlockSchema,
  scores: scoreSchema.default({}),
  /**
   * Effective visibility after any decisions.yml override. For project
   * records the canonical signal lives in `health.visibility`; for
   * resource-hub / ecosystem-map records (which have no `health`
   * block) the top-level `visibility` is the source of truth.
   * Defaults to "keep" so existing YAML files without the field
   * continue to validate.
   */
  visibility: decisionVisibilitySchema.default('keep'),
  /**
   * Curator override for the detail page's `<title>`/meta description.
   * Mirrors `CollectionSeo` (`collections.ts`) — when set, it wins
   * verbatim over the computed title/descriptor so a curator can hand-
   * write a sharper title than the generic "Open-source {category}
   * {noun}" fallback for a specific record.
   *
   * `index: false` keeps this one record out of the index everywhere:
   * the page renders `noindex,follow` and the record leaves the sitemap
   * and the llms files. It still lists in the directory and in
   * collections. `true` (or unset) leaves the decision to
   * `seo.recordIndexPolicy`; it never overrides the policy.
   */
  seo: z
    .object({
      title: z.string().optional(),
      description: z.string().optional(),
      index: z.boolean().optional(),
    })
    .optional(),
  /**
   * How this record relates to a *subject* — a thing people search for
   * that is not itself a record (see `subjectSchema`). Defaults to `[]`
   * so every record, old or new, carries the field.
   */
  relations: z.array(z.lazy(() => relationSchema)).default([]),
});

// ──────────────────────────────────────────────────────────────────────
// Subjects and relations
// ──────────────────────────────────────────────────────────────────────

/**
 * A subject is something a record can be *about* without being a record:
 * a proprietary product, a company, a standard. Subjects live in
 * `data/taxonomy/subjects.yml` — a vocabulary file, like categories —
 * so they get no detail page, sitemap entry or browse card of their own.
 * Extra keys are kept for the consumer's own use.
 */
export const subjectSchema = z.looseObject({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'subject id must be lowercase kebab-case'),
  name: z.string().min(1),
  kind: z.enum(['product', 'company', 'standard', 'other']).default('product'),
  /** The subject's own canonical page, e.g. the vendor's product page. */
  url: z.string().url().optional(),
  description: z.string().optional(),
  /** Other names people use for it. */
  aliases: z.array(z.string()).default([]),
});
export type Subject = z.infer<typeof subjectSchema>;

/**
 * Only `alternative-to` ships today. The enum can widen later without
 * breaking a file that already validates.
 */
export const relationTypeSchema = z.enum(['alternative-to']);
export type RelationType = z.infer<typeof relationTypeSchema>;

/**
 * Where a relation claim comes from. `self-described` is the project's
 * own words (quote them); `repo-topic` is a repository topic such as
 * `notion-alternative`; `editorial` is the curator's judgement.
 */
export const relationEvidenceSchema = z.object({
  type: z.enum(['self-described', 'repo-topic', 'editorial']),
  url: z.string().url().optional(),
  quote: z.string().optional(),
  checkedAt: z.string().optional(),
});

export const relationSchema = z.object({
  type: relationTypeSchema,
  /** Subject id from `data/taxonomy/subjects.yml`. */
  to: z.string().min(1),
  note: z.string().optional(),
  evidence: relationEvidenceSchema.optional(),
});
export type Relation = z.infer<typeof relationSchema>;

// ──────────────────────────────────────────────────────────────────────
// Blueprint: project-directory — kind: project
// ──────────────────────────────────────────────────────────────────────

export const projectRecordSchema = resourceBaseSchema.extend({
  kind: z.literal('project'),
  name: z.string().min(1),
  projectType: projectTypeSchema.optional(),
  stack: z.string().optional(),
  stacks: z.array(z.string()).default([]),
  platforms: z.array(z.string()).default([]),
  // SPDX license identifiers (e.g. ["mit"], ["apache-2.0"]). Hand-
  // authored when a record is curated; otherwise derived from the
  // GitHub sync's `license.spdx_id` field at build time.
  licenses: z.array(z.string()).default([]),
  /**
   * How the licenses apply, when one license id does not tell the whole
   * story: `open-core` (an open core with closed or paid parts) or
   * `multi-license` (different parts under different licenses). The
   * record page shows it beside the license.
   */
  licenseModel: z.enum(['open-core', 'multi-license']).optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  codebaseSize: z.enum(['small', 'medium', 'large', 'huge']).optional(),
  // Canonical repo URL. Distinct from `links.github`, which is the
  // human-facing link on the page; `repoUrl` is the single source
  // for owner/repo extraction, avatar fallback, and "view repo" CTAs.
  repoUrl: z.string().url().optional(),
  // Optional project logo/avatar URL. Falls back to the GitHub
  // owner avatar (when `repoUrl` is a github.com URL) or to the
  // first-2-letters initials placeholder.
  logoUrl: z.string().url().optional(),
  /**
   * Curated screenshots for the record detail page. Each entry is
   * an image URL plus an alt text and optional source attribution.
   * When the array is non-empty, RecordHeader renders a screenshot
   * gallery strip below the page lead. Schema-only addition in this
   * commit; populated by curators in follow-ups.
   */
  screenshots: z
    .array(
      z.object({
        src: z.string().url(),
        alt: z.string().min(1),
        source: z.string().url().optional(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
      }),
    )
    .default([]),
  bestFor: z.array(z.string()).default([]),
  whyListed: z.array(z.string()).default([]),
  caveats: z.array(z.string()).default([]),
  distribution: z
    .object({
      channels: z
        .array(
          z
            .object({
              type: z.string().min(1),
              platform: z.string().optional(),
              label: z.string().optional(),
              url: z.string().url(),
              verified: z.boolean().optional(),
              /**
               * The main install button. Without one, the record page
               * ranks verified channels by type (see `installChannels`).
               */
              primary: z.boolean().optional(),
              notes: z.string().optional(),
            })
            .passthrough(),
        )
        .default([]),
    })
    .default({ channels: [] }),
  github: z
    .object({
      repository: githubRepositorySchema.optional(),
      languages: z.record(z.string(), z.number()).optional(),
      activity: z.record(z.string(), z.unknown()).optional(),
      sync: z.record(z.string(), z.unknown()).optional(),
    })
    .passthrough()
    .optional(),
  health: healthBlockSchema.optional(),
});

export type ProjectRecord = z.infer<typeof projectRecordSchema>;

// ──────────────────────────────────────────────────────────────────────
// Blueprint: resource-hub — kind: resource
// ──────────────────────────────────────────────────────────────────────

export const resourceRecordSchema = resourceBaseSchema.extend({
  kind: z.literal('resource'),
  title: z.string().min(1),
  type: resourceTypeSchema,
  topic: z.string().min(1),
  related: z.array(z.string()).default([]), // slugs of related resources
  publishedAt: z.string().optional(),
  author: z.string().optional(),
});

export type ResourceRecord = z.infer<typeof resourceRecordSchema>;

// ──────────────────────────────────────────────────────────────────────
// Blueprint: ecosystem-map — kind: entity
// ──────────────────────────────────────────────────────────────────────

export const entityRecordSchema = resourceBaseSchema.extend({
  kind: z.literal('entity'),
  name: z.string().min(1),
  type: entityTypeSchema,
  founded: z.string().optional(),
  location: z.string().optional(),
  members: z.number().int().nonnegative().optional(),
  parent: z.string().optional(), // slug of parent entity
});

export type EntityRecord = z.infer<typeof entityRecordSchema>;

// ──────────────────────────────────────────────────────────────────────
// Discriminated union: Resource
// ──────────────────────────────────────────────────────────────────────

export const resourceSchema = z.discriminatedUnion('kind', [
  projectRecordSchema,
  resourceRecordSchema,
  entityRecordSchema,
]);

export type Resource = z.infer<typeof resourceSchema>;

// ──────────────────────────────────────────────────────────────────────
// Records file (V1: one resource per file)
// ──────────────────────────────────────────────────────────────────────
//
// V1 is intentionally narrow: one YAML file = one resource. The
// filename (minus `.yml`) is the canonical slug. This keeps PR
// review clean, removes an entire class of "which slug wins" bugs,
// and matches what every contributor actually wants to read.
//
// The previous "array or { records: [...] }" shape leaked into the
// parser and forced every consumer to call `unwrapRecords`. The
// `resourceSchema.parse(raw)` call below is now a direct mapping
// parse; multi-record files are a V2 feature and will live behind
// a separate `recordsBundleSchema`.

export const recordsFileSchema = resourceSchema;

export type RecordsFile = z.infer<typeof recordsFileSchema>;

// ──────────────────────────────────────────────────────────────────────
// Grove config
// ──────────────────────────────────────────────────────────────────────

const navLinkSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  /** One line under the label inside a header menu. */
  description: z.string().optional(),
});

/**
 * A header nav item. With `children` it opens a menu; `menu:
 * "collections"` fills the menu from the collection files instead, so
 * a new collection appears without editing the config. `href` stays the
 * section's own page (the menu's footer link and the mobile heading).
 */
export const navItemSchema = navLinkSchema.extend({
  children: z.array(navLinkSchema).optional(),
  menu: z.enum(['collections']).optional(),
  /**
   * With `menu: "collections"`: the collection slugs the menu shows, in
   * order. Without it the menu shows the first ten collections by title.
   * Either way the footer links to the full index, so the header stays
   * the same size however many collections a site grows.
   */
  featured: z.array(z.string().min(1)).optional(),
});

export const footerNavItemSchema = navLinkSchema.extend({
  external: z.boolean().optional(),
});

export const footerColumnSchema = z.object({
  heading: z.string().min(1),
  items: z.array(footerNavItemSchema).default([]),
});

export const footerSchema = z
  .object({
    columns: z.array(footerColumnSchema).max(3).default([]),
    copyright: z.string().optional(),
    license: z.string().optional(),
    /**
     * "Powered by Grove" under the footer brand block. On by default —
     * a Grove site says so, the same way a static-site theme carries
     * its generator. Set `false` to drop it.
     */
    poweredBy: z.boolean().default(true),
  })
  .default({ columns: [], poweredBy: true });

export const submissionSchema = z
  .object({
    eyebrow: z.string().optional(),
    title: z.string().optional(),
    description: z.string().optional(),
    good: z.array(z.string()).default([]),
    avoid: z.array(z.string()).default([]),
  })
  .default({ good: [], avoid: [] });

export const githubIntegrationSchema = z.union([
  z.boolean(),
  z.object({
    metadata: z.boolean().default(false),
    contributors: z.boolean().default(false),
    health: z.boolean().default(false),
    /**
     * Collect channel and media candidates (F-Droid, Flathub,
     * Repology, GitHub Releases; logos and screenshots) into the sync
     * cache. Opt-in only: the blanket `github: true` leaves it off.
     */
    candidates: z.boolean().default(false),
  }),
]);

/** Resolved per-feature GitHub integration flags. */
export interface GithubIntegrationFlags {
  metadata: boolean;
  contributors: boolean;
  health: boolean;
  candidates: boolean;
}

/**
 * Normalize the `integrations.github` config value — either a blanket
 * boolean or a partial per-feature object — into explicit flags so
 * callers (`grove sync`, CI workflows) can gate each feature.
 */
export function normalizeGithubIntegration(
  value: z.infer<typeof githubIntegrationSchema> | undefined,
): GithubIntegrationFlags {
  if (typeof value === 'boolean') {
    // Candidates make extra requests to third-party indexes, so a
    // blanket `true` written before they existed does not turn them on.
    return { metadata: value, contributors: value, health: value, candidates: false };
  }
  return {
    metadata: value?.metadata ?? false,
    contributors: value?.contributors ?? false,
    health: value?.health ?? false,
    candidates: value?.candidates ?? false,
  };
}

/**
 * A CSS `font-family` value. It is written into the `<html>` style
 * attribute, so characters that could end the declaration (`;`, braces,
 * angle brackets) are rejected.
 */
const fontStackSchema = (key: string) =>
  z
    .string()
    .trim()
    .min(1)
    .regex(
      /^[^;{}<>\\]+$/,
      `theme.fonts.${key} must be a CSS font-family list such as "Inter, sans-serif"`,
    );

export const themeSchema = z.object({
  /**
   * Optional brand color. When unset (the default), buttons and
   * accents use the neutral ink treatment — near-black on light,
   * near-white on dark — instead of injecting an arbitrary hue.
   */
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{3,8}$/, 'theme.primaryColor must be a hex color such as #4f46e5')
    .optional(),
  radius: z.enum(['none', 'soft', 'round']).default('soft'),
  density: z.enum(['compact', 'comfortable', 'spacious']).default('comfortable'),
  containerWidth: z.string().default('72rem'),
  /**
   * Optional font stacks (CSS `font-family` values). Each one replaces
   * the matching default stack: `sans` for body text, `display` for
   * headings and the hero (falls back to `sans`), `mono` for code and
   * numbers. Grove does not load font files — add the `@font-face` or
   * stylesheet link yourself, then name the family here.
   */
  fonts: z
    .object({
      sans: fontStackSchema('sans').optional(),
      display: fontStackSchema('display').optional(),
      mono: fontStackSchema('mono').optional(),
    })
    .optional(),
});

// ──────────────────────────────────────────────────────────────────────
// Audit manifest (consumed by `grove audit`)
// ──────────────────────────────────────────────────────────────────────

const auditPageTypeSchema = z.enum([
  'home',
  'directory',
  'collection',
  'record',
  'content',
  'empty',
  '404',
]);

const auditPageManifestEntrySchema = z.object({
  path: z.string().min(1),
  type: auditPageTypeSchema,
  label: z.string().min(1),
});

export const auditSchema = z.object({
  baseUrl: z.string().url().optional(),
  pages: z.array(auditPageManifestEntrySchema).min(1),
});

/**
 * README preamble configuration. Every field is optional; unset fields
 * fall back to the matching site.* field, or to a sensible default.
 *
 * `intro` is rendered as raw markdown between the H1 and the
 * `## Contents` TOC, so curators can write a hand-rolled lead section
 * (sub-headings, paragraphs, lists) without editing the generated
 * README on every regeneration.
 */
export const readmeConfigSchema = z.object({
  title: z.string().min(1).optional(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  url: z.string().url().optional(),
  browseLabel: z.string().min(1).optional(),
  intro: z.string().optional(),
  showBadge: z.boolean().default(true),
  showToc: z.boolean().default(true),
  showBrowseLink: z.boolean().default(true),
  /**
   * Where each README entry links: `homepage` (default; falls back to
   * the repository), `repository` (falls back to the homepage), or
   * `detail` — the record's page on this site, with the repository as
   * a secondary "Source" link. `detail` requires `site.url`.
   */
  entryLinkTarget: z.enum(['detail', 'homepage', 'repository']).default('homepage'),
});

/** Values of `seo.recordIndexPolicy` — see `index-policy.ts`. */
export const RECORD_INDEX_POLICIES = ['all', 'editorial', 'editorial-and-reviewed'] as const;
/** Values of `seo.collectionIndexPolicy` / `seo.taxonomyIndexPolicy`. */
export const LISTING_INDEX_POLICIES = ['all', 'editorial'] as const;

/**
 * Which generated pages are offered to search engines. Every policy
 * defaults to `all` (today's behaviour). A page a policy excludes
 * still renders, with `noindex,follow`, and is left out of the sitemap.
 */
const seoConfigSchema = z
  .object({
    /**
     * Record detail pages. `editorial`: only records with a written
     * Markdown body. `editorial-and-reviewed`: a body and
     * `curation.reviewed: true`.
     */
    recordIndexPolicy: z.enum(RECORD_INDEX_POLICIES).default('all'),
    /**
     * Collection pages. `editorial`: only collections with an
     * `editorial.introduction` (or a Markdown `content` body).
     */
    collectionIndexPolicy: z.enum(LISTING_INDEX_POLICIES).default('all'),
    /**
     * Category and stack pages. `editorial`: only terms with a
     * `description` in `data/taxonomy/*.yml`.
     */
    taxonomyIndexPolicy: z.enum(LISTING_INDEX_POLICIES).default('all'),
    /**
     * Fewest visible records a category, stack or license page needs to
     * be offered to search engines. A thinner term still renders and
     * links onwards, with `noindex,follow`, and stays out of the
     * sitemap. Default 1 (every non-empty term).
     */
    taxonomyMinCount: z.number().int().min(1).default(1),
    /**
     * Site-relative static routes listed in the sitemap besides records,
     * collections and taxonomy pages — the scaffold's `about/` and
     * `contributors/` by default. Set it when a site renames or adds a
     * static page (e.g. `['about/', 'community/']`). Never list noindex
     * routes such as `submit/` or `404`.
     */
    staticPaths: z.array(z.string().min(1)).default(['about/', 'contributors/']),
    /**
     * Former names of the site. `grove seo` fails when one still appears
     * in a title, `og:site_name` or page text — the leftovers a rename
     * tends to miss in record data and generated copy.
     */
    retiredBrands: z.array(z.string().min(1)).default([]),
    /**
     * `robots.txt`. `disallow` lists site-relative paths crawlers may not
     * fetch (e.g. `['/admin/']`). Empty by default: a noindex page such
     * as `/submit/` must stay crawlable, or crawlers never see its
     * noindex and can still list the bare URL.
     */
    robots: z
      .object({
        disallow: z.array(z.string().min(1)).default([]),
      })
      .prefault({}),
  })
  .prefault({});

/**
 * Record (detail) page copy and behavior. Every key is optional; the
 * defaults are what the page shows without a `recordPage` block.
 */
export const recordPageSchema = z
  .object({
    /**
     * Visitor-facing copy for `curation.labels` ids, merged over the
     * defaults (`new` → "New", `hot` → "Trending", `mature` →
     * "Established", `featured` → "Featured"). `false` hides a label.
     * "Trending" never shows on an archived or stale repository.
     */
    curationLabels: z.record(z.string(), z.union([z.string().min(1), z.literal(false)])).optional(),
    /** Copy for a record whose `curation.reviewed` is not `true`. */
    unreviewed: z
      .object({
        /** Note shown in the header. */
        label: z.string().min(1).default('Listed, not yet reviewed'),
        /** Optional link on the note, e.g. `/about/#reviews`. */
        href: z.string().min(1).optional(),
        /** Heading of the notes block (best for, why listed, caveats). */
        notesTitle: z.string().min(1).default('Listing notes'),
      })
      .prefault({}),
    /** Heading of the notes block on a reviewed record. */
    reviewedNotesTitle: z.string().min(1).default('Editorial summary'),
    /**
     * Caveats shown in the header verdict before an "and N more" link to
     * the full list in the notes block. `0` keeps caveats out of the
     * header.
     */
    headerCaveats: z.number().int().min(0).default(1),
    install: z
      .object({
        /**
         * Rank channels that install on the visitor's own device
         * (stores, package managers, downloads) above a hosted web app.
         */
        preferLocal: z.boolean().default(true),
      })
      .prefault({}),
    /**
     * Describe the app the code builds as a nested `SoftwareApplication`
     * (`targetProduct`: operating systems from `platforms`, category)
     * in the record's JSON-LD. Off by default: the node carries no price
     * or rating, which some validators report as incomplete.
     */
    softwareApplication: z.boolean().default(false),
  })
  .prefault({});

export type RecordPageConfig = z.infer<typeof recordPageSchema>;

export const groveConfigSchema = z.object({
  blueprint: blueprintSchema.default('project-directory'),

  site: z.object({
    name: z.string().min(1),
    tagline: z.string().default('A growing community knowledge site.'),
    description: z.string().optional(),
    url: z.string().url().optional(),
    repoUrl: z.string().url().optional(),
    /**
     * Header logo, as a path under `public/` (e.g. `/logo.svg`).
     * Rendered beside the site name. Without it the header shows a
     * neutral mark, which is the honest default for a site that has
     * no logo yet.
     */
    logo: z.string().optional(),
    /**
     * The organization behind the site, as structured data describes it
     * on every page. `logo` is a raster image (PNG or JPEG, at least
     * 112×112 px) under `public/` or an absolute URL; it falls back to
     * `site.logo` when that is not an SVG. `sameAs` lists the site's
     * profiles elsewhere (repository, social accounts).
     */
    organization: z
      .object({
        logo: z.string().min(1).optional(),
        sameAs: z.array(z.string().url()).optional(),
        alternateName: z.string().min(1).optional(),
      })
      .optional(),
    /**
     * Favicon, as a path under `public/` (e.g. `/favicon.svg`).
     * Falls back to a generated square tinted with `theme.primaryColor`.
     */
    favicon: z.string().optional(),
    /**
     * BCP-47 language tag for the published site. Drives `<html lang>`,
     * `og:locale`, and JSON-LD `inLanguage`.
     */
    locale: z.string().default('en'),
    /**
     * Twitter/X handle for the site (e.g. `@grove`). Emitted as
     * `twitter:site` on every page when set.
     */
    twitter: z.string().optional(),
    /**
     * Places that featured the site, newest first. The home hero links
     * the first one; the about page lists them all. Only list a mention
     * you can link to.
     */
    press: z
      .array(
        z.object({
          /** Publication, e.g. "Astro". */
          outlet: z.string().min(1),
          /** Title of the post or issue. */
          title: z.string().min(1),
          url: z.string().url(),
          /** Month of publication, `YYYY-MM`. */
          date: z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM'),
          /** Short hero label, e.g. "Featured in Astro's August 2026 roundup". */
          label: z.string().optional(),
          /** Outlet mark under `public/` (e.g. `/icons/brands/astro.svg`), shown on a light chip. */
          logo: z.string().optional(),
        }),
      )
      .default([]),
  }),

  /** Search-engine index policy — see `seoConfigSchema`. */
  seo: seoConfigSchema,

  analytics: z
    .object({
      googleAnalyticsId: z
        .string()
        .regex(/^G-[A-Z0-9]+$/, 'Expected a GA4 measurement ID such as G-XXXXXX')
        .optional(),
    })
    .default({}),

  nav: z.array(navItemSchema).default([]),

  /**
   * Links to a record's own site (homepage, download page, web app)
   * carry `ref=<value>` so its maintainers see this site in their
   * analytics. Defaults to the host of `site.url`; `false` turns it off.
   * Forges, app stores and package registries are never tagged — see
   * `withRef` — and outbound links keep the referrer (`rel="noopener"`),
   * which is what GitHub's traffic page reads.
   */
  outbound: z
    .object({
      ref: z.union([z.string().min(1), z.literal(false)]).optional(),
      /** Extra hosts to leave untouched, on top of the built-in list. */
      skipHosts: z.array(z.string()).default([]),
    })
    .prefault({}),

  footer: footerSchema,

  submission: submissionSchema,

  /**
   * Optional URL slug overrides. By default the blueprint id maps
   * to a route — `project-directory` → `/projects/`,
   * `resource-hub` → `/resources/`, `ecosystem-map` → `/entities/`.
   * Override either field if you want a different path or singular
   * noun without forking the template (e.g. set `directory: "books"`
   * for a custom project-directory that presents as a book list).
   */
  routes: z
    .object({
      directory: z.string().optional(),
      item: z.string().optional(),
    })
    .default({}),

  /**
   * Optional display-name overrides. Default labels are derived
   * from the blueprint id (e.g. "project" / "projects" for
   * `project-directory`). Override either field for a friendlier
   * default — useful when the project is using a different noun
   * (e.g. set `singular: "guide"` to render "Submit a guide").
   */
  labels: z
    .object({
      singular: z.string().optional(),
      plural: z.string().optional(),
    })
    .default({}),

  /**
   * Browse configuration. `facets` decides WHICH browse/submission
   * dimensions the site exposes and in WHAT ORDER the filter groups
   * render. Only the canonical ids in `FACET_IDS` validate — a typo
   * fails config parsing instead of being silently ignored. Taxonomy
   * VALUES (allowed options, labels, order) live in data/taxonomy.
   */
  browse: z
    .object({
      facets: z
        .array(z.enum(FACET_IDS))
        .refine((facets) => new Set(facets).size === facets.length, {
          message: 'browse.facets contains duplicate entries',
        })
        .default([...DEFAULT_FACETS]),
      /**
       * The order the browse list and every taxonomy page use when the
       * URL names none — and the order of their ItemList JSON-LD.
       * Default `recently-updated`. `best-overall` puts reviewed, kept
       * records first, then stars.
       */
      defaultSort: z.enum(INDEX_SORT_IDS).default('recently-updated'),
      /**
       * `<title>` of the browse list (`/<route>/`) before the site
       * suffix; pages 2+ add ", page N". Default "Browse <Items> by
       * <first facets>". Leave counts out: they change with every record.
       */
      title: z.string().min(1).optional(),
      /** Meta description of the browse list's first page. */
      description: z.string().min(1).optional(),
    })
    // `.prefault` (not `.default`) so `{}` is parsed through the inner
    // schema and the facets default applies.
    .prefault({}),

  /**
   * Listing cards (browse, taxonomy pages, home sections, collections).
   * Every default renders the card as before this block existed.
   */
  card: z
    .object({
      /**
       * Decision facts shown as one compact row under the description,
       * in this fixed order: `license` ("MIT + AGPL-3.0"), `platforms`
       * (icons), `reviewed` (a tick for `curation.reviewed`), `replaces`
       * ("Replaces X" from `alternative-to` relations). Default none.
       */
      signals: z
        .array(z.enum(CARD_SIGNALS))
        .refine((signals) => new Set(signals).size === signals.length, {
          message: 'card.signals contains duplicate entries',
        })
        .default([]),
      /**
       * When the card shows "Updated N ago": `always` (default),
       * `stale` (only past `staleAfterDays`, as a warning) or `never`.
       */
      updated: z.enum(CARD_UPDATED_MODES).default('always'),
      /** Days without a push before a card's date counts as stale. Default 180. */
      staleAfterDays: z.number().int().positive().default(DEFAULT_CARD_STALE_AFTER_DAYS),
      /** Most platform icons the `platforms` signal shows before "+N". Default 5. */
      maxPlatforms: z.number().int().positive().default(DEFAULT_CARD_MAX_PLATFORMS),
      /**
       * Fall back to the GitHub owner's avatar when a record has no
       * `logoUrl`. Set `false` when owner avatars are mostly personal
       * photos or GitHub's generated placeholders: cards then show an
       * initials tile instead. Default `true`.
       */
      ownerAvatar: z.boolean().default(true),
    })
    .prefault({}),

  /**
   * Legacy location of the facet list. Clean break: fail with a
   * pointed migration message instead of silently accepting (or
   * silently dropping) the old key.
   */
  facets: z
    .unknown()
    .optional()
    .refine((value) => value === undefined, {
      message:
        '`facets` moved to `browse.facets` in grove.config.ts. ' +
        `Supported ids: ${FACET_IDS.join(', ')} (canonical spellings only).`,
    }),

  integrations: z
    .object({
      github: githubIntegrationSchema.default(false),
    })
    .default({ github: false }),

  /**
   * How readers treat the GitHub sync cache. A cache entry whose newest
   * `partialFailures[].at` is later than `lastSuccessAt`, or whose
   * `lastSuccessAt` is missing or older than `github.maxAgeDays`, is
   * stale: build, check, cleanup and README resolve its health as
   * `status: unknown` with `staleReason: sync_stale` instead of
   * presenting the old status as current.
   */
  sync: z
    .object({
      github: z
        .object({
          maxAgeDays: z.number().int().positive().default(14),
        })
        .prefault({}),
    })
    .prefault({}),

  // `.prefault({})` runs `{}` through themeSchema's own per-field
  // defaults, so the default values live in exactly one place.
  theme: themeSchema.prefault({}),

  /**
   * Contributors page affordances. `showContributionCount` controls
   * whether each contributor tile shows the per-user commit/PR count
   * (e.g. "12 contributions"). The default is `true` to preserve the
   * V1 published behaviour; consumers that want a quieter card — e.g.
   * a directory that doesn't curate contributor activity — can opt
   * out without forking the template.
   */
  contributors: z
    .object({
      showContributionCount: z.boolean().default(true),
      /**
       * Site-relative route of the contributors page (e.g. `community/`).
       * Its canonical URL, breadcrumb and JSON-LD use it. Default
       * `contributors/`.
       */
      path: z.string().min(1).optional(),
    })
    .default({ showContributionCount: true }),

  /** Record (detail) page copy and behavior — see `recordPageSchema`. */
  recordPage: recordPageSchema,

  /**
   * Optional Lighthouse audit manifest consumed by `grove audit`.
   * Each entry is a canonical page the audit must score within the
   * default quality budget (Lighthouse "good" thresholds: scores ≥ 0.9,
   * lcp ≤ 2500ms, cls ≤ 0.25, tbt ≤ 200ms).
   */
  audit: auditSchema.optional(),

  /**
   * Override the awesome-list README preamble generated by
   * `grove readme generate`. Any field left unset falls back to the
   * matching site.* field, so a project can opt into customization
   * incrementally without rewriting everything.
   */
  readme: readmeConfigSchema.optional(),

  /**
   * Record source formats. Records are read from two places, both
   * supported permanently:
   *   - `paths.recordsDir/<slug>.yml` — YAML only, or YAML with a
   *     `content:` pointer to a Markdown body;
   *   - `paths.bodiesDir/<slug>.md` — one Markdown file per record,
   *     YAML frontmatter plus the review body.
   */
  records: z
    .object({
      /**
       * Warn (`record_format_deprecated`) for every YAML record that
       * points at its body with `content:`, to drive a move to one
       * Markdown file per record. Off by default so an existing site's
       * `grove check` does not start warning once per record.
       */
      deprecateContentPointer: z.boolean().default(false),
    })
    .default({ deprecateContentPointer: false }),

  paths: z
    .object({
      dataDir: z.string().default('data'),
      contentDir: z.string().default('content'),
      recordsDir: z.string().default('data/records'),
      pagesDir: z.string().default('content/pages'),
      bodiesDir: z.string().default('content/records'),
      publicDir: z.string().default('public'),
      taxonomyDir: z.string().default('data/taxonomy'),
      generatedDir: z.string().default('data/generated'),
      health: z.string().default('data/health.yml'),
      /**
       * Directory `grove sync github` writes one `<slug>.json` per
       * record to (GitHub metadata, health, `lastSuccessAt`,
       * `partialFailures`). Committed, unlike `generatedDir`: it is
       * observed network state, not something a build can recreate.
       */
      githubCache: z.string().default('data/cache/github'),
      decisions: z.string().default('data/decisions.yml'),
      overrides: z.string().default('data/overrides.yml'),
    })
    .default({
      dataDir: 'data',
      contentDir: 'content',
      recordsDir: 'data/records',
      pagesDir: 'content/pages',
      bodiesDir: 'content/records',
      publicDir: 'public',
      taxonomyDir: 'data/taxonomy',
      generatedDir: 'data/generated',
      health: 'data/health.yml',
      githubCache: 'data/cache/github',
      decisions: 'data/decisions.yml',
      overrides: 'data/overrides.yml',
    }),
});

export type GroveConfig = z.infer<typeof groveConfigSchema>;
export type GroveConfigInput = z.input<typeof groveConfigSchema>;
export type NavItem = z.infer<typeof navItemSchema>;
export type FooterConfig = z.infer<typeof footerSchema>;
export type SubmissionConfig = z.infer<typeof submissionSchema>;
export type GithubIntegration = z.infer<typeof githubIntegrationSchema>;
export type Theme = z.infer<typeof themeSchema>;
export type GithubMetadata = z.infer<typeof githubMetadataSchema>;
export type GithubRepository = z.infer<typeof githubRepositorySchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type HealthTier = z.infer<typeof healthTierSchema>;
export type HealthFile = z.infer<typeof healthFileSchema>;
export type HealthEntry = z.infer<typeof healthEntrySchema>;
export type DecisionsFile = z.infer<typeof decisionsFileSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type OverridesFile = z.infer<typeof overridesFileSchema>;
export type Override = z.infer<typeof overrideSchema>;
export type ProjectType = z.infer<typeof projectTypeSchema>;
export type ResourceType = z.infer<typeof resourceTypeSchema>;
export type EntityType = z.infer<typeof entityTypeSchema>;
export type AppLabel = z.infer<typeof appLabelSchema>;
export type Score = z.infer<typeof scoreSchema>;
export type Links = z.infer<typeof linksSchema>;
export type ReadmeConfig = z.infer<typeof readmeConfigSchema>;

// ──────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────

export function unwrapHealth(value: HealthFile): HealthEntry[] {
  return Array.isArray(value) ? value : value.health;
}

export function unwrapDecisions(value: DecisionsFile): Decision[] {
  return Array.isArray(value) ? value : value.decisions;
}

/** Candidate verdicts from a decisions file; the list form has none. */
export function unwrapCandidateReviews(value: DecisionsFile): CandidateReview[] {
  return Array.isArray(value) ? [] : value.candidates;
}

export function unwrapOverrides(value: OverridesFile): Override[] {
  return Array.isArray(value) ? value : value.overrides;
}

/**
 * Parse a single record YAML mapping into a typed Resource. The
 * `kind` field on the YAML selects which blueprint schema to apply.
 */
export function parseRecordYaml(text: string, fileSlug: string): Record<string, unknown> {
  // `schema: 'core'` opts out of custom-tag interpretation so a
  // record file cannot smuggle `!!binary` / `!!js/function` / etc.
  // into host objects. The default schema would interpret them.
  // (Implementation-checklist.md #27.)
  const raw = parse(text, { schema: 'core' }) ?? {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${fileSlug}: record file must contain a YAML mapping`);
  }
  return raw;
}

export function stringifyRecordYaml(record: Record<string, unknown>): string {
  return stringify(record, {
    lineWidth: 100,
    singleQuote: false,
    defaultStringType: 'PLAIN',
  });
}

export function getOwnerRepoFromUrl(
  repoUrl: string | undefined | null,
): { owner: string; repo: string } | null {
  if (!repoUrl) return null;
  const m = String(repoUrl).match(/github\.com\/([^/]+)\/([^/?#]+)/);
  if (!m) return null;
  const owner = m[1];
  const repo = m[2];
  if (!owner || !repo) return null;
  return { owner, repo: repo.replace(/\.git$/, '') };
}

// ──────────────────────────────────────────────────────────────────────
// Index payload types (records.index.json / records.full.json)
// ──────────────────────────────────────────────────────────────────────
//
// The slim projection `toIndexRecord` is the single source of truth
// for what ends up in `data/generated/records.index.json`. Adapters
// consume it as a discriminated union keyed by `kind`, so the type
// helpers below let a page write
//
//   if (r.kind === "project") { r.github.stars }
//
// without a `as ProjectRecord` cast. Projections are deliberately
// readonly; pages must not mutate the index payload.

export interface IndexBase {
  slug: string;
  kind: ResourceKind;
  /** When the record joined the directory. See `resourceBaseSchema.addedAt`. */
  addedAt?: string | undefined;
  category: string;
  tags: string[];
  links: Links;
  description: string;
  /** Open Apps-written summary, surfaced as the lead paragraph on the
   *  detail page above the original (GitHub-sourced) description. */
  summary?: string | undefined;
  /** The original GitHub description, preserved separately so curators
   *  can write their own `summary` without overwriting it. */
  sourceDescription?: string | undefined;
  content?: string | undefined;
  curation: ProjectRecord['curation'];
  licenses: string[];
  /** Relation targets only — note and evidence stay on the full record. */
  relations: Array<{ type: RelationType; to: string }>;
}

export interface IndexGithubSummary {
  fullName: string | undefined;
  /** Repository creation date, straight from the GitHub API. The
   *  honest source for JSON-LD `dateCreated`, and the last-resort
   *  fallback for the `recently-added` sort. */
  createdAt: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  language: string | null;
  pushedAt: string | null;
  archived: boolean;
  license: string | null;
  topics: string[];
}

export interface IndexProjectRecord extends IndexBase {
  kind: 'project';
  name: string;
  stack: ProjectRecord['stack'];
  stacks: string[];
  platforms: string[];
  licenses: string[];
  projectType: ProjectRecord['projectType'];
  repoUrl: ProjectRecord['repoUrl'];
  logoUrl: ProjectRecord['logoUrl'];
  screenshots: ProjectRecord['screenshots'];
  difficulty: ProjectRecord['difficulty'];
  codebaseSize: ProjectRecord['codebaseSize'];
  bestFor: string[];
  whyListed: string[];
  caveats: string[];
  health: ProjectRecord['health'];
  /** Effective visibility — decisions.yml overrides win over health. */
  visibility: DecisionVisibility;
  github: IndexGithubSummary | undefined;
}

export interface IndexResourceRecord extends IndexBase {
  kind: 'resource';
  title: string;
  type: ResourceRecord['type'];
  topic: string;
  related: string[];
  publishedAt: ResourceRecord['publishedAt'];
  author: ResourceRecord['author'];
  /** Effective visibility — decisions.yml overrides win over the record default. */
  visibility: DecisionVisibility;
}

export interface IndexEntityRecord extends IndexBase {
  kind: 'entity';
  name: string;
  type: EntityRecord['type'];
  founded: EntityRecord['founded'];
  location: EntityRecord['location'];
  members: EntityRecord['members'];
  parent: EntityRecord['parent'];
  /** Effective visibility — decisions.yml overrides win over the record default. */
  visibility: DecisionVisibility;
}

export type IndexRecord = IndexProjectRecord | IndexResourceRecord | IndexEntityRecord;

export function isIndexProject(r: IndexRecord): r is IndexProjectRecord {
  return r.kind === 'project';
}
export function isIndexResource(r: IndexRecord): r is IndexResourceRecord {
  return r.kind === 'resource';
}
export function isIndexEntity(r: IndexRecord): r is IndexEntityRecord {
  return r.kind === 'entity';
}

/**
 * Project a Resource to a stable, search-index-friendly summary
 * object. Strips out blueprint-specific heavy fields and leaves
 * only what the public list/detail UIs need.
 *
 * The return type is the discriminated `IndexRecord` union. The
 * function body uses a single `kind` literal cast per branch
 * because the `record.kind` is a `ResourceKind` (the union of
 * all three) and TypeScript cannot narrow the literal from a
 * runtime check alone. The casts are safe because each branch
 * is gated on the literal string compare.
 */
/**
 * A record's effective visibility. Project records carry it in
 * `health.visibility` (where a `paths.decisions` entry has already been
 * folded in) and fall back to their own `visibility` field; resource-hub
 * and ecosystem-map records have no health block and use the field.
 * Every output (index, README, sitemap, llms) reads visibility through
 * this rule.
 */
export function recordVisibility(record: Resource): DecisionVisibility {
  if (record.kind === 'project') return record.health?.visibility ?? record.visibility;
  return record.visibility;
}

export function toIndexRecord(record: Resource): IndexRecord {
  const base = {
    slug: record.slug,
    kind: record.kind,
    addedAt: record.addedAt,
    category: record.category,
    tags: record.tags ?? [],
    links: record.links,
    description: record.description,
    content: record.content,
    curation: record.curation,
    licenses: record.kind === 'project' ? (record.licenses ?? []) : [],
    summary: record.summary,
    sourceDescription: record.sourceDescription,
    relations: (record.relations ?? []).map((relation) => ({
      type: relation.type,
      to: relation.to,
    })),
  };

  if (record.kind === 'project') {
    const r = record;
    return {
      ...base,
      kind: 'project' as const,
      name: r.name,
      stack: r.stack,
      stacks: r.stacks ?? [],
      platforms: r.platforms ?? [],
      projectType: r.projectType,
      repoUrl: r.repoUrl,
      logoUrl: r.logoUrl,
      screenshots: r.screenshots ?? [],
      difficulty: r.difficulty,
      codebaseSize: r.codebaseSize,
      bestFor: r.bestFor,
      whyListed: r.whyListed,
      caveats: r.caveats,
      // Health surfaced alongside the record so list/detail UIs can
      // show staleness/curation tier without a second lookup.
      health: r.health,
      // Visibility comes from the health block (auto-derived from
      // signals, with any `decisions.yml` override folded in by the
      // normalizer), then the record's own field.
      visibility: recordVisibility(r),
      github: r.github?.repository
        ? {
            fullName: r.github.repository.full_name,
            createdAt: r.github.repository.created_at ?? null,
            stars: r.github.repository.stargazers_count ?? 0,
            forks: r.github.repository.forks_count ?? 0,
            openIssues: r.github.repository.open_issues_count ?? 0,
            language: r.github.repository.language ?? null,
            pushedAt: r.github.repository.pushed_at ?? null,
            archived: Boolean(r.github.repository.archived),
            license: r.github.repository.license?.spdx_id ?? null,
            topics: r.github.repository.topics ?? [],
          }
        : undefined,
    };
  }

  if (record.kind === 'resource') {
    const r = record;
    return {
      ...base,
      kind: 'resource' as const,
      title: r.title,
      type: r.type,
      topic: r.topic,
      related: r.related,
      publishedAt: r.publishedAt,
      author: r.author,
      // Non-project records store effective visibility at the top
      // level (no `health` block); applyDecision has already merged
      // any decisions.yml override into `r.visibility` by the time
      // we get here.
      visibility: r.visibility,
    };
  }

  // entity
  const e = record;
  return {
    ...base,
    kind: 'entity' as const,
    name: e.name,
    type: e.type,
    founded: e.founded,
    location: e.location,
    members: e.members,
    parent: e.parent,
    visibility: e.visibility,
  };
}

// ──────────────────────────────────────────────────────────────────────
// Health classification
// ──────────────────────────────────────────────────────────────────────
//
// The single source of truth for health derivation is `classifyHealth`
// in `./health.js`. It takes a normalized `GithubMetadata` and returns
// a full `HealthEntry` (id + github + health block). The earlier
// `healthFromSignals` helper (raw `githubRepositorySchema` + monthly
// commits input) was deleted: it had different thresholds from
// `classifyHealth` and no remaining callers. New code that needs
// health should import `classifyHealth` from `@grove-dev/core`.

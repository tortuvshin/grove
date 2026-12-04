/**
 * @grove-dev/core — headless engine for Grove.
 *
 * V1 public surface (locked). The list below is the complete set of
 * symbols exported by this package — every other symbol is internal
 * and may change without notice.
 *
 * To audit: `grep -E '^export ' src/index.ts | sort`
 */
// ── Config ────────────────────────────────────────────────────────────

export type {
  AuditResult,
  BudgetConfig,
  BudgetViolation,
  LighthouseMetrics,
  LighthouseScores,
  PageManifestEntry,
  PageType,
  Profile,
} from './audit.js';
export {
  DEFAULT_BUDGET,
  evaluateBudget,
} from './audit.js';
export type {
  AwesomeReadmeCategory,
  AwesomeReadmeInput,
  AwesomeReadmeOptions,
  AwesomeReadmeRecord,
  AwesomeReadmeSections,
  ReadmeEntryLinkTarget,
} from './awesome-readme.js';
// ── Awesome-list README ──────────────────────────────────────────────
// Generates a canonical sindresorhus/awesome-format README from the
// same record stream used by llms.txt. The output is wrapped between
// `<!-- grove-readme:start -->` / `<!-- grove-readme:end -->` sentinels
// so hand-written intro/contributing sections survive regenerations.
export {
  AWESOME_README_END,
  AWESOME_README_START,
  assertReadmeLinkConfig,
  buildAwesomeReadme,
  injectAwesomeReadmeBlock,
  parseAwesomeReadmeSections,
  recordDetailUrl,
  toAwesomeReadmeRecord,
} from './awesome-readme.js';
export type { GenerateResult, RecordsFullPayload, RecordsIndexPayload } from './build-data.js';
// ── Build pipeline ───────────────────────────────────────────────────
export { generate } from './build-data.js';
export type {
  CandidateEntry,
  CandidateLink,
  CandidateSource,
  ExtractCandidatesOptions,
} from './candidate.js';
// ── Candidate extraction (AST-based, source-preserving) ──────────────
export { extractCandidates } from './candidate.js';
// ── Channel and media candidates (integrations.github.candidates) ───
export type {
  CandidateCollectInput,
  CandidateCollection,
  CandidateCollector,
  CandidateCollectorOptions,
} from './candidate-collector.js';
export {
  CANDIDATE_REQUESTS_PER_RECORD,
  createCandidateCollector,
  REPOLOGY_MIN_INTERVAL_MS,
} from './candidate-collector.js';
export type {
  AppstreamFacts,
  FastlaneFiles,
  RepologyChannel,
  RepologyPackage,
  TreeFile,
} from './candidate-discovery.js';
export {
  findAssetLogos,
  findFastlane,
  findGradleAppFiles,
  findMetainfoFiles,
  findWebManifests,
  installableAssets,
  isExcludedPath,
  parseAppstream,
  parseGradleApplicationIds,
  pickManifestIcon,
  repologyChannels,
  sameVersion,
} from './candidate-discovery.js';
export type {
  CandidateKind,
  CandidateOrigin,
  CandidateProvenance,
  CandidateReview,
  ChannelCandidate,
  MediaCandidate,
  RecordCandidates,
} from './candidate-schema.js';
export {
  candidateKindSchema,
  candidateOriginSchema,
  candidateProvenanceSchema,
  candidateReviewSchema,
  channelCandidateSchema,
  mediaCandidateSchema,
  recordCandidatesSchema,
} from './candidate-schema.js';
// ── Listing cards: the `card.signals` row and the stale-date rule ────
export * from './card-signals.js';
export type {
  CollectionSourceRecord,
  ToCollectionEntriesOptions,
} from './collection-entries.js';
// ── Record → CollectionEntry projection ──────────────────────────────
export { toCollectionEntries } from './collection-entries.js';
export type {
  Collection,
  CollectionEditorial,
  CollectionEntry,
  CollectionFaqItem,
  CollectionKind,
  CollectionPick,
  CollectionQuery,
  CollectionRanking,
  CollectionSeo,
  RankingPreset,
} from './collections.js';
// ── Collection engine (query, ranking, editorial) ────────────────────
export {
  collectionDefinitionSchema,
  filterEntries,
  isComparisonHub,
  isHandPicked,
  queryHasCriteria,
  rankEntries,
} from './collections.js';
// ── Collection IO (YAML loading from data/collections) ───────────────
export { CollectionFileError, loadCollections, parseCollectionFile } from './collections-io.js';
export type { CollectionResult } from './collector.js';
// ── Collection runner + related resolver ─────────────────────────────
export { runCollection } from './collector.js';
export { defineConfig, loadConfig } from './config.js';
export type {
  ExtractTocOptions,
  ReadContentFileResult,
  ReadingMetrics,
  ReadingMetricsOptions,
  SplitFrontmatterResult,
  TocEntry,
} from './content-body.js';
// ── Content body ───────────────────────────────────────────────────
// Pure helpers for reading and shaping the Markdown sidecar that
// accompanies each record. No I/O of their own beyond `node:fs` for
// the optional `readContentFile`; safe to import from server-only
// contexts (Astro `getStaticPaths`, build scripts).
export {
  extractToc,
  headingSlug,
  readContentFile,
  readingMetrics,
  resolveContentPath,
  shiftHeadings,
  splitFrontmatter,
  stripFrontmatter,
  stripLeadingH1,
} from './content-body.js';
export type {
  Contributor,
  ContributorSyncResult,
  SyncContributorsOptions,
} from './contributors.js';
// ── Contributor aggregation ───────────────────────────────────────────
export { syncContributors } from './contributors.js';
export type { CleanupCandidate, CleanupReport } from './decisions.js';
// ── Cleanup ──────────────────────────────────────────────────────────
export { cleanupStale, pickCleanupCandidates } from './decisions.js';
// ── Directory presentation model ────────────────────────────────────
// Framework-independent logic shared by Astro pages and any future
// renderer. These helpers intentionally know nothing about Astro, HTML,
// generated file locations, or component structure.
export * from './directory-display.js';
export * from './directory-facets.js';
export type {
  DirectoryFilterGroupKey,
  DirectoryFilterLabel,
  DirectoryFilterParamKey,
  DirectoryTaxonomyKind,
} from './directory-filter-keys.js';
// ── Directory filter keys (single source of truth, see §22) ──────────
// One canonical mapping between facet group keys, URL param keys,
// taxonomy kinds, and display labels. Replaces three duplicated
// inline copies that pre-v1 lived in DirectoryIndexClient,
// RefinePanel, and server/directory.
export {
  DIRECTORY_FILTER_KEYS,
  DIRECTORY_FILTER_LABELS,
  DIRECTORY_TAXONOMY_KINDS,
  FACET_DIMENSION_FOR_KEY,
  isDirectoryFilterGroupKey,
} from './directory-filter-keys.js';
export * from './directory-format.js';
export * from './directory-lenses.js';
// ── Listing cards: license line and license families ───────────────
export * from './directory-licenses.js';
export * from './directory-repo.js';
export * from './directory-scores.js';
export * from './directory-search.js';
export * from './directory-taxonomy.js';
export type { EnrichedFields, EnrichResult } from './enrich.js';
// ── GitHub: HTML enrichment (token-free fallback) ────────────────────
export { enrichFromGithubHtml } from './enrich.js';
export type {
  InspectRepositoriesOptions,
  InspectRepositoryOptions,
  RepositoryEvidence,
  RepositoryEvidenceCache,
  RepositoryFetchStatus,
} from './evidence.js';
// ── GitHub: repository evidence (orchestrates fetch + fallback + cache) ──
export {
  canonicalRepoKey,
  createMemoryCache,
  inspectRepositories,
  inspectRepository,
} from './evidence.js';
export type { GithubRepoRef } from './github.js';
// ── GitHub: parsing + REST metadata ──────────────────────────────────
export {
  buildGithubSyncPatch,
  fetchGithubMetadata,
  parseGithubRepoUrl,
  pruneLegacyGithubFields,
} from './github.js';
export type {
  GithubCache,
  GithubCacheEntry,
  GithubCacheFailure,
  GithubCacheFailureSource,
  GithubCacheMigration,
  GithubCacheSource,
  GithubFieldSource,
  GithubSyncAttempt,
  GithubSyncFreshness,
  GithubSyncFreshnessOptions,
  ResolvedRecordGithub,
} from './github-cache.js';
// ── GitHub sync cache (paths.githubCache) ────────────────────────────
// The sync bot's layer: one JSON per record. Every reader resolves a
// record's github/health through `resolveRecordGithub`.
export {
  GITHUB_CACHE_MAX_FAILURES,
  GITHUB_CACHE_SCHEMA_VERSION,
  GITHUB_SYNC_MAX_AGE_DAYS,
  githubCacheConflicts,
  githubCacheDir,
  githubCacheEntrySchema,
  githubSyncFreshness,
  githubSyncFreshnessOptions,
  loadGithubCache,
  migrateRecordGithub,
  nextGithubCacheEntry,
  removeTopLevelYamlKeys,
  resolveRecordGithub,
  SYNC_STALE_REASON,
  seedGithubCacheEntry,
  serializeGithubCacheEntry,
  writeGithubCacheEntry,
} from './github-cache.js';
export type { GhFetchOptions } from './github-client.js';
// ── GitHub: client helpers (V1 public subset) ────────────────────────
export { rateLimitWaitMs, sleep } from './github-client.js';
// ── Health: classification ────────────────────────────────────────────
export { classifyHealth } from './health.js';
export type { PushAgeBand, PushAgeBandId } from './health-thresholds.js';
// One push-age table for every classifier: ≤ 6 months active, 6–18
// stale, 18–24 needs_review, > 24 inactive.
export { PUSH_AGE_BANDS, pushAgeBand } from './health-thresholds.js';
// ── Host helper ──────────────────────────────────────────────────────
// Shared by `site-artifacts.ts` (static OG SVG) and `og-image.ts`
// (per-page PNG cards). One implementation so the two social-card
// surfaces never print different hosts for the same config.
export { hostOf } from './host.js';
export type { ImageFacts, ImageFormat } from './image-probe.js';
export { IMAGE_PROBE_BYTES, imageFormatFromPath, probeImageBytes } from './image-probe.js';
export { importAwesomeList, writeImportedRecords } from './importer.js';
// ── Index policy (which generated pages are offered to search engines) ──
export type {
  CollectionIndexInput,
  IndexPolicyConfig,
  ListingIndexPolicy,
  RecordIndexInput,
  RecordIndexPolicy,
  RecordIndexSource,
  TaxonomyTermIndexInput,
} from './index-policy.js';
export {
  collectionIndexable,
  hasEditorialBody,
  NOINDEX_FOLLOW,
  recordIndexable,
  recordIndexInput,
  taxonomyTermIndexable,
} from './index-policy.js';
// ── IO helpers ────────────────────────────────────────────────────────
export { readYamlFile, writeTextFile, writeYamlFile } from './io.js';
export type {
  LlmsCategoryInput,
  LlmsCollectionInput,
  LlmsInput,
  LlmsLink,
  LlmsRecordInput,
  LlmsResult,
} from './llms.js';
// ── llms.txt ─────────────────────────────────────────────────────────
export { buildLlmsFiles, buildLlmsFullTxt, buildLlmsTxt } from './llms.js';
export type {
  ImportedRecord,
  ImportResult,
  ImportSummary,
} from './markdown.js';
// ── Importers / parsers ──────────────────────────────────────────────
export {
  detectGithubRepo,
  parseAwesomeMarkdown,
} from './markdown.js';
export type {
  NormalizedRecord,
  NormalizedRecords,
  RecordEntry,
  RecordFormat,
  RecordHealthSource,
  RecordIssue,
  RecordSource,
  RecordSources,
} from './normalize-records.js';
// ── Record normalizer ────────────────────────────────────────────────
// The one reader of the record layers (source, GitHub cache, overrides,
// health.yml, decisions). Build, check, cleanup and README all use it.
export {
  applyDecisionVisibility,
  loadNormalizedRecords,
  readRecordSources,
} from './normalize-records.js';
export type { OgBuildInput, OgBuildResult, OgTemplate } from './og-image.js';
export {
  buildOgImages,
  OG_STARS_MIN,
  OG_SUBLINE_MAX,
  ogLocale,
  ogRecordSubline,
  ogStarsLabel,
  renderOgPng,
} from './og-image.js';
export type { OrganizationLogoIssue } from './organization-logo.js';
export { ORGANIZATION_LOGO_MIN_PX, organizationLogoIssues } from './organization-logo.js';
export type { OutboundOptions } from './outbound.js';
export { DEFAULT_REF_SKIP_HOSTS, resolveOutboundRef, withRef } from './outbound.js';
// ── Page dates (published / last modified) ───────────────────────────
export type { PageDateSource, PageDates } from './page-dates.js';
export { latestDate, pageDates } from './page-dates.js';
export type {
  CollectionInput,
  ContentInput,
  Crumb,
  DocumentPageType,
  FaqInput,
  ItemPageInput,
  JsonLdNode,
  JsonLdValidationIssue,
  LinkedDocument,
  OpenGraphMetadata,
  PageDiscovery,
  PageDocument,
  PageIdentity,
  PageMetadata,
  RecordInput,
  SiteInput,
  SoftwareApplicationInput,
  SoftwareSourceCodeInput,
  SoftwareTargetProductInput,
  TwitterMetadata,
} from './page-document.js';
// ── PageDocument: unified page-level contract + JSON-LD registry ────
// Every page in a Grove project declares a `PageDocument` and the
// framework emits all SEO metadata (title, description, canonical, OG,
// Twitter, JSON-LD) from this single source. `validateJsonLd` is the
// build-time well-formedness check that runs over the node graph.
export {
  breadcrumbSchema,
  buildJsonLd,
  collectionSchema,
  contentSchema,
  definePageDocument,
  faqSchema,
  isSvgLogo,
  itemPageSchema,
  organizationId,
  recordSchema,
  SOFTWARE_APPLICATION_FIELDS,
  SOFTWARE_SOURCE_CODE_FIELDS,
  siteSchema,
  softwareApplicationSchema,
  softwareSourceCodeSchema,
  validateJsonLd,
  websiteId,
} from './page-document.js';
export type { ParsedEntry, ParsedSection } from './parseReadme.js';
export { parseEntry, parseSections } from './parseReadme.js';
export type { PrepareDirectoryResult } from './prepare.js';
export { prepareDirectory } from './prepare.js';
export type {
  ReadmeHealthEntryResult,
  ReadmeHealthReport,
  ReadmeHealthSummary,
  RunReadmeHealthCheckOptions,
} from './readme-health.js';
// ── README health: batch orchestration (candidates → evidence → health) ──
export { runReadmeHealthCheck } from './readme-health.js';
export type {
  CandidateListing,
  CandidateRow,
  CandidateStatus,
  ListCandidatesOptions,
} from './record-candidates.js';
export {
  candidateRows,
  listRecordCandidates,
  loadCandidateReviews,
  mergeRecordCandidates,
  normalizeCandidateUrl,
  sortRecordCandidates,
} from './record-candidates.js';
export type {
  YamlRecordToMarkdownOptions,
  YamlRecordToMarkdownResult,
} from './record-markdown.js';
// ── Record codemod: YAML → Markdown ──────────────────────────────────
// One YAML record (plus its body) as one Markdown record, as
// `grove migrate markdown-records` writes it.
export { MARKDOWN_RECORD_FIELD_ORDER, yamlRecordToMarkdown } from './record-markdown.js';
export type {
  CurationLabelOptions,
  InstallChannel,
  InstallChannelInput,
  InstallChannelOptions,
  LicenseModel,
  LicenseSummary,
} from './record-page.js';
// ── Record page: curation labels, install channels, license line ─────
export {
  curationLabelDisplay,
  DEFAULT_CURATION_LABELS,
  installChannels,
  licenseSummary,
  normalizeChannelType,
} from './record-page.js';
export type { FindRelatedOptions } from './related.js';
export { findRelated } from './related.js';
export type {
  RepositoryHealthConfidence,
  RepositoryHealthResult,
  RepositoryHealthStatus,
} from './repository-health.js';
// ── Repository health classification (evidence → explainable status, README-health) ──
export { classifyRepositoryHealth } from './repository-health.js';
// ── Robots + filter URL policy ───────────────────────────────────────
export { buildRobotsTxt, isIndexableFilterPath } from './robots.js';
export { directoryRoute } from './routes.js';
// ── Schema-derived types ─────────────────────────────────────────────
export type {
  AppLabel,
  Blueprint,
  Decision,
  DecisionsFile,
  DecisionVisibility,
  EntityRecord,
  EntityType,
  GithubIntegrationFlags,
  GithubMetadata,
  GithubRepository,
  GroveConfig,
  GroveConfigInput,
  HealthEntry,
  HealthFile,
  HealthStatus,
  HealthTier,
  IndexEntityRecord,
  IndexProjectRecord,
  IndexRecord,
  IndexResourceRecord,
  Links,
  Override,
  OverridesFile,
  ProjectRecord,
  ProjectType,
  ReadmeConfig,
  RecordPageConfig,
  Relation,
  RelationType,
  Resource,
  ResourceKind,
  ResourceRecord,
  ResourceType,
  Score,
  Subject,
} from './schema.js';
// ── Record YAML helpers (used by `grove import` and the generator) ──
export {
  appLabelSchema,
  auditSchema,
  blueprintKind,
  blueprintSchema,
  decisionSchema,
  decisionsFileSchema,
  entityRecordSchema,
  entityTypeSchema,
  githubLicenseSchema,
  githubMetadataSchema,
  githubRepositorySchema,
  healthBlockSchema,
  healthEntrySchema,
  healthFileSchema,
  healthStatusSchema,
  healthTierSchema,
  LISTING_INDEX_POLICIES,
  linksSchema,
  normalizeGithubIntegration,
  overrideSchema,
  overridesFileSchema,
  projectRecordSchema,
  projectTypeSchema,
  RECORD_INDEX_POLICIES,
  readmeConfigSchema,
  recordPageSchema,
  recordsFileSchema,
  recordVisibility,
  relationEvidenceSchema,
  relationSchema,
  relationTypeSchema,
  resourceKindSchema,
  resourceRecordSchema,
  resourceSchema,
  resourceTypeSchema,
  scoreSchema,
  stringifyRecordYaml,
  subjectSchema,
} from './schema.js';
// ── Built-site SEO check ─────────────────────────────────────────────
export {
  type BuiltSiteCheckOptions,
  type BuiltSiteCheckResult,
  checkBuiltSite,
} from './seo-check.js';
export type {
  SiteArtifactStats,
  SiteArtifactsResult,
} from './site-artifacts.js';
// ── Config-driven public artifacts ──────────────────────────────────
export { buildFeaturedBadgeSvg, buildOgImageSvg, buildSiteArtifacts } from './site-artifacts.js';
// ── Sitemap ──────────────────────────────────────────────────────────
export { buildSitemap, buildSitemapXml } from './sitemap.js';
// ── Schemas (Zod) ─────────────────────────────────────────────────────
// ── Slug helpers ───────────────────────────────────────────────────
// Public because the markdown renderer in @grove-dev/astro imports
// `uniqueSlug` to give heading anchors a collision-counter that
// matches the IDs `extractToc` produces from the same body.
export { slugify, uniqueSlug } from './slug.js';
export type { IconSyncOptions, IconSyncResult } from './sync-icons.js';
// ── Packaged icon assets ────────────────────────────────────────────
export { syncIconAssets } from './sync-icons.js';
export type { InferStackInput } from './taxonomy-inference.js';
// ── Taxonomy inference (stack suggestion from GitHub metadata) ───────
export { inferStackFromTopics } from './taxonomy-inference.js';
export type { ValidationIssue, ValidationResult, ValidationSeverity } from './validate.js';
// ── Validation ────────────────────────────────────────────────────────
// `validateProject` is kept public because the CLI's `check` command needs
// the structured issue output (codes + messages) that `generate`'s
// throw path does not produce. This is the only V0-era name that
// survives — every other removed name from V0 is gone.
export { validateProject } from './validate.js';
export type { ParsedRepo } from './yaml.js';
// ── YAML string helpers (submit form, future CLI emit) ───────────────
// Pure, dependency-free. Safe to use in browser (live preview) and
// in Node (server-side YAML generation).
export {
  parseGithubRepo,
  recordSlugify,
  yamlLines,
  yamlQuote,
} from './yaml.js';

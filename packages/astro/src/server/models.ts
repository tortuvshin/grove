/**
 * Page view-models for Grove's Astro adapter.
 *
 * These functions contain directory decisions and generated-data access,
 * while consumer-owned Astro pages keep control of markup and composition.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  CardDisplayConfig,
  CardSignal,
  IndexFilters,
  IndexProjectRecord,
  IndexRecord,
  IndexSort,
  ListingIndexPolicy,
  ProjectRecord,
  ReadingMetrics,
  RecordIndexPolicy,
  Resource,
  TocEntry,
} from '@grove-dev/core';
import {
  activeFilterChips,
  applySort,
  buildFacets,
  cardSignals,
  cardUpdatedState,
  collectionSchema,
  configuredFacetDefs,
  curationLabelDisplay,
  effectivePage,
  effectiveSort,
  extractToc,
  filterRecords,
  filtersFromSearchParams,
  formatDate,
  formatRelative,
  formatStars,
  getOwnerAndRepoFromRepoUrl,
  getOwnerAvatarUrl,
  groupLicensesByFamily,
  hasAnyFilter,
  hrefForClearedFilters,
  hrefForFilters,
  installChannels,
  isIndexSort,
  itemPageSchema,
  LICENSE_NOT_DETECTED,
  latestDate,
  licenseDisplay,
  licenseSummary,
  NOINDEX_FOLLOW,
  nameInitials,
  ogRecordSubline,
  PAGE_SIZE,
  pageDates,
  pagePathHref,
  paginate,
  projectStackIds,
  readContentFile,
  readingMetrics,
  recordIndexable,
  recordIndexInput,
  softwareSourceCodeSchema,
  statusDisplay,
  taxonomyTermIndexable,
  totalPages,
  truncateWords,
  websiteId,
  withIndefiniteArticle,
  withRef,
} from '@grove-dev/core';
import {
  entityBySlug,
  fullItems,
  fullProjects,
  getContentHtml,
  itemLabel,
  itemLabelPlural,
  items,
  projectBySlug,
  resourceBySlug,
  siteCardConfig,
  siteCardNames,
  taxonomyLabel,
} from './directory.js';
import {
  absoluteUrl,
  breadcrumbs,
  ogPath,
  type PageSeo,
  recordSeoDescriptor,
  type SeoOverrides,
  seoDescription,
  seoName,
  seoTitle,
  titleCaseFirst,
} from './seo.js';

export interface SiteIndexPolicy {
  recordIndexPolicy?: string;
  collectionIndexPolicy?: string;
  taxonomyIndexPolicy?: string;
  /** `seo.taxonomyMinCount`: fewest records an indexable term needs. */
  taxonomyMinCount?: number;
}

/**
 * A category, stack or licence term with its optional editorial copy
 * from `data/taxonomy/*.yml`: `description` is the page lede and meta
 * description, `heading` the H1, `seoTitle` the `<title>`.
 */
export interface TaxonomyTermCopy {
  id: string;
  name: string;
  description?: string;
  heading?: string;
  seoTitle?: string;
}

export interface DirectorySiteConfig {
  name: string;
  tagline?: string;
  description?: string;
  repoUrl?: string;
  /** Absolute site URL. `site-config.json` ships it as `siteUrl`;
   *  `url` is accepted for hand-built configs. Used to absolutize
   *  JSON-LD URLs (breadcrumbs, ItemList entries). */
  siteUrl?: string;
  url?: string;
  nav?: Array<{ label: string; href: string }>;
  browse?: {
    facets?: string[];
    /** `browse.defaultSort`: the order when the URL names none. */
    defaultSort?: string;
    /** `browse.title`: the browse list's title before the site suffix. */
    title?: string;
    /** `browse.description`: the browse list's first-page meta description. */
    description?: string;
  };
  /**
   * `card` from `grove.config.ts` — listing-card display. Plain strings:
   * `site-config.json` is a JSON import; cards read the validated copy
   * (`siteCardConfig`).
   */
  card?: {
    signals?: readonly string[];
    updated?: string;
    staleAfterDays?: number;
    maxPlatforms?: number;
    ownerAvatar?: boolean;
  };
  analytics?: {
    googleAnalyticsId?: string;
  };
  /** Index policy from `grove.config.ts` (`seo.*IndexPolicy`). Plain
   *  strings: `site-config.json` is a JSON import, and the values were
   *  already validated by the config schema. */
  seo?: SiteIndexPolicy;
  footer?: {
    columns?: Array<{
      heading: string;
      items: Array<{ label: string; href: string; external?: boolean }>;
    }>;
    copyright?: string;
    license?: string;
  };
  submission?: {
    eyebrow?: string;
    title?: string;
    description?: string;
    good?: string[];
    avoid?: string[];
  };
  blueprintConfig?: {
    routeSlug?: string;
    labelSingular?: string;
    labelPlural?: string;
  };
  taxonomy?: {
    categories?: Array<TaxonomyTermCopy>;
    stacks?: Array<TaxonomyTermCopy>;
    platforms?: Array<{ id: string; name: string }>;
    topics?: Array<{ id: string; name: string }>;
    /** `url` is the license text (e.g. its SPDX page), used in JSON-LD. */
    licenses?: Array<TaxonomyTermCopy & { url?: string }>;
    distributionChannels?: Array<{ id: string; name: string }>;
  };
  contributors?: {
    showContributionCount?: boolean;
    /** Site-relative route of the contributors page (`contributors.path`). */
    path?: string;
  };
  /** BCP-47 tag (`site.locale`): the record page formats its dates with it. */
  locale?: string;
  /** `outbound` from `grove.config.ts`, `ref` already resolved. */
  outbound?: { ref?: string | false; skipHosts?: string[] };
  /** `recordPage` from `grove.config.ts` — record page copy and behavior. */
  recordPage?: {
    curationLabels?: Record<string, string | boolean>;
    unreviewed?: { label?: string; href?: string; notesTitle?: string };
    reviewedNotesTitle?: string;
    headerCaveats?: number;
    install?: { preferLocal?: boolean };
    softwareApplication?: boolean;
  };
  stats?: {
    originalRepo?: string;
    originalStars?: number;
    originalForks?: number;
    originalContributors?: number;
    totalApps?: number;
    totalCategories?: number;
    totalStacks?: number;
    totalOwners?: number;
    totalStars?: number;
  };
}

export interface DirectoryContributor {
  username: string;
  name?: string;
  avatarUrl?: string;
  profileUrl?: string;
  contributions?: number;
}

/** Site URL used to absolutize JSON-LD links. The generated
 *  site-config always carries `siteUrl`; the fallback mirrors
 *  build-data's own default so both stay aligned. */
function siteUrlOf(site?: DirectorySiteConfig): string {
  return (site?.siteUrl ?? site?.url ?? 'https://example.com').replace(/\/$/, '');
}

/**
 * `browse.defaultSort`, validated. `undefined` keeps core's built-in
 * default, so a site without the option renders exactly as before.
 */
export function siteDefaultSort(site?: DirectorySiteConfig): IndexSort | undefined {
  const value = site?.browse?.defaultSort;
  return isIndexSort(value) ? value : undefined;
}

/** ItemList entries for listing cards, in the order they render. */
function listItemsFor(
  records: Array<{ slug: string }>,
  siteUrl: string,
  pathPrefix: string,
): Array<{ url: string; name: string; description?: string }> {
  return records.map((record) => {
    const r = record as { slug: string; name?: string; title?: string; description?: string };
    return {
      url: absoluteUrl(siteUrl, `${pathPrefix}/${r.slug}/`),
      name: r.name ?? r.title ?? r.slug,
      ...(r.description ? { description: r.description } : {}),
    };
  });
}

export function loadDirectoryContributors(root = process.cwd()): DirectoryContributor[] {
  const path = resolve(root, 'data', 'generated', 'contributors.json');
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as {
      contributors?: DirectoryContributor[];
    };
    return parsed.contributors ?? [];
  } catch {
    return [];
  }
}

/**
 * Canonical taxonomy counts — the ONE algorithm every count surface
 * uses. Counts the VISIBLE index (`items`, the same set browse
 * filters over) with the primary+supporting stack union
 * (`projectStackIds`), so the homepage grid, `/stacks`,
 * `/categories`, and the browse facet counts can never disagree.
 * (Counting `fullItems` with the singular `record.stack` was the
 * audit's "Python 3 vs 4" drift.)
 */
export function countTaxonomies() {
  const stackCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  for (const record of items) {
    if (record.category)
      categoryCounts.set(record.category, (categoryCounts.get(record.category) ?? 0) + 1);
    if (record.kind === 'project') {
      for (const stackId of projectStackIds(record)) {
        stackCounts.set(stackId, (stackCounts.get(stackId) ?? 0) + 1);
      }
    }
  }
  const toEntries = (counts: Map<string, number>, kind: 'stacks' | 'categories') =>
    [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, count]) => ({ name: taxonomyLabel(kind, id), slug: id, count }));
  return {
    stacks: toEntries(stackCounts, 'stacks'),
    categories: toEntries(categoryCounts, 'categories'),
  };
}

/**
 * Uncapped taxonomy index model for the `/stacks` and `/categories`
 * pages — same canonical counts, no homepage display cap.
 */
export function getTaxonomyIndexModel() {
  return countTaxonomies();
}

export function getHomePageModel(site: DirectorySiteConfig) {
  const slug = site.blueprintConfig?.routeSlug ?? 'projects';
  const singular = site.blueprintConfig?.labelSingular ?? itemLabel();
  const plural = site.blueprintConfig?.labelPlural ?? itemLabelPlural();
  const projects = items.filter((record) => record.kind === 'project');
  // Hot: most-starred items carrying the "hot" lens label. Without an
  // explicit sort, the filter preserves the index order, which is
  // alphabetical — so the homepage's "Trending now" panel ends up
  // showing the same 6 items as the "Established" panel (because
  // ~95% of mature items also carry the "hot" label).
  //
  // Top-up guard: when fewer than MIN_HOT records carry the "hot"
  // label, fill the remainder from the most-starred remaining
  // projects so the first lens panel can always render a full
  // three-column grid. Topped-up records are still excluded from the
  // "Recently added" / "Established" panels below.
  const MIN_HOT = 3;
  const hotLabelled = applySort(filterRecords(projects, { labels: ['hot'] }), 'most-starred').slice(
    0,
    6,
  );
  const labelledSlugs = new Set(hotLabelled.map((r) => r.slug));
  const hot =
    hotLabelled.length >= MIN_HOT
      ? hotLabelled
      : [
          ...hotLabelled,
          ...applySort(projects, 'most-starred')
            .filter((r) => !labelledSlugs.has(r.slug))
            .slice(0, MIN_HOT - hotLabelled.length),
        ];
  // Recently added: most recently reviewed items. We exclude items
  // already shown in the hot panel so the three lens sections on the
  // homepage never echo the same record card.
  const hotSlugs = new Set(hot.map((r) => r.slug));
  const recentlyAdded = applySort(
    projects.filter((r) => !hotSlugs.has(r.slug)),
    'recently-added',
  ).slice(0, 6);
  // Established: longest-running mature items, again excluding any
  // record already surfaced in the hot or recently-added panel so the
  // three sections read as distinct perspectives.
  const recentSlugs = new Set([...hotSlugs, ...recentlyAdded.map((r) => r.slug)]);
  const established = applySort(
    filterRecords(projects, { labels: ['mature'] }).filter((r) => !recentSlugs.has(r.slug)),
    'most-starred',
  ).slice(0, 6);

  // Homepage layout choice: cap the stack grid at 12. The counting
  // itself is the canonical algorithm in `countTaxonomies`.
  const { stacks: allStacks, categories } = countTaxonomies();
  const stacks = allStacks.slice(0, 12);
  const contributors = loadDirectoryContributors();
  const description = seoDescription(
    site.description,
    `A searchable directory of real ${plural} — organized by stack, category, platform, license, activity, and maturity.`,
  );
  // "{Site} — {tagline}", but never a dangling "{Site} —" when the
  // tagline is unset, and never a tagline that pushes the title past
  // the ~60-char display cap.
  const tagline = (site.tagline ?? '').trim();
  const title =
    tagline && `${site.name} — ${tagline}`.length <= 65 ? `${site.name} — ${tagline}` : site.name;
  const seo: PageSeo = {
    title,
    description,
    image: ogPath('home'),
  };

  return {
    slug,
    itemSingular: singular,
    itemPlural: plural,
    hot,
    recentlyAdded,
    established,
    stacks,
    categories,
    contributors,
    title,
    description,
    seo,
    stats: {
      originalRepo: site.stats?.originalRepo ?? '',
      apps: site.stats?.totalApps ?? 0,
      categories: site.stats?.totalCategories ?? 0,
      stacks: site.stats?.totalStacks ?? 0,
      owners: site.stats?.totalOwners ?? 0,
      stars: site.stats?.totalStars ?? 0,
    },
  };
}

/**
 * Ordered facet definitions for this site — the single registry in
 * `@grove-dev/core` resolves `browse.facets`, so visibility, ORDER,
 * labels, and selection mode all come from one place.
 */
function enabledFacetDefs(site?: DirectorySiteConfig) {
  return configuredFacetDefs(site?.browse?.facets);
}

/** Taxonomy list that labels/orders each facet dimension. */
const TAXONOMY_KIND_FOR_DIMENSION = {
  stacks: 'stacks',
  platforms: 'platforms',
  categories: 'categories',
  tags: 'topics',
  licenses: 'licenses',
} as const;

/**
 * @param options.page Route-supplied page number. The browse route is
 * prerendered per page (`/projects/`, `/projects/2/`), so the page comes
 * from the path, not from a query string the build can never see.
 * @param options.title Full `<title>` for page 1, used verbatim; pages
 * 2..n add ", page N" to it. The JSON-LD name follows it.
 * @param options.description Meta description for page 1 (pages 2..n
 * keep their page-aware default). The JSON-LD description follows it.
 */
export function getDirectoryIndexModel(
  searchParams: URLSearchParams,
  site?: DirectorySiteConfig,
  options: { page?: number } & SeoOverrides = {},
) {
  // `browse.defaultSort` decides the unqualified order — of the cards,
  // of the ItemList JSON-LD, and of every URL that leaves it out.
  const defaultSort = siteDefaultSort(site);
  const sortDefaults = { defaultSort };
  const filters = filtersFromSearchParams(searchParams, sortDefaults);
  // Taxonomy YAML owns option order: the generated arrays preserve
  // file/`order:` position, so their id sequence IS the display order.
  const taxonomyOrder = {
    stacks: site?.taxonomy?.stacks?.map((t) => t.id),
    platforms: site?.taxonomy?.platforms?.map((t) => t.id),
    categories: site?.taxonomy?.categories?.map((t) => t.id),
    tags: site?.taxonomy?.topics?.map((t) => t.id),
    licenses: site?.taxonomy?.licenses?.map((t) => t.id),
  };
  const rawFacets = buildFacets(items, {
    curatedTagIds: taxonomyOrder.tags,
    filters, // Intersection counts: each facet reflects all OTHER filters.
    order: taxonomyOrder,
  });
  const defs = enabledFacetDefs(site);
  const enabled = new Set(defs.map((def) => def.dimension));
  const labeled = (dimension: keyof typeof TAXONOMY_KIND_FOR_DIMENSION) =>
    rawFacets[dimension].map((option) => ({
      ...option,
      label: taxonomyLabel(TAXONOMY_KIND_FOR_DIMENSION[dimension], option.value),
    }));
  const facets = {
    stacks: enabled.has('stacks') ? labeled('stacks') : [],
    platforms: enabled.has('platforms') ? labeled('platforms') : [],
    categories: enabled.has('categories') ? labeled('categories') : [],
    tags: enabled.has('tags') ? labeled('tags') : [],
    licenses: enabled.has('licenses') ? labeled('licenses') : [],
  };
  // Ordered filter groups — `browse.facets` array order is the render
  // order; label + selection mode come from the core registry.
  const facetGroups = defs
    .map((def) => ({
      id: def.id,
      filterKey: def.dimension,
      label: def.label,
      single: def.single,
      options: facets[def.dimension],
      initial: (filters[def.dimension] ?? []) as string[],
    }))
    .filter((group) => group.options.length > 0);
  const plural = site?.blueprintConfig?.labelPlural ?? itemLabelPlural();
  // Placeholder names only the ENABLED dimensions, in config order.
  const searchPlaceholder = `Search ${plural}, ${defs.map((def) => def.dimension).join(', ')}...`;
  const sort = effectiveSort(filters, defaultSort);
  const sorted = applySort(filterRecords(items, filters), sort);
  const pageCount = totalPages(sorted.length);
  const page = Math.min(Math.max(1, options.page ?? effectivePage(filters)), pageCount);
  const pathPrefix = `/${site?.blueprintConfig?.routeSlug ?? 'projects'}`;
  const siteUrl = siteUrlOf(site);
  const siteName = site?.name ?? '';
  const pluralTitle = titleCaseFirst(plural);
  const where = siteName || 'this site';
  const singular = site?.blueprintConfig?.labelSingular ?? itemLabel();
  // The ItemList names exactly the cards this page renders.
  const pageItems = paginate(sorted, page);
  const listItems = listItemsFor(pageItems, siteUrl, pathPrefix);
  const pagePath = pagePathHref(pathPrefix, page);
  const pageUrl = absoluteUrl(siteUrl, pagePath);
  const listUrl = absoluteUrl(siteUrl, `${pathPrefix}/`);
  // The title says what a visitor narrows the list by; "Browse Apps"
  // alone says nothing a snippet can use. No count: it changes with
  // every record, and a stale number in a search result reads as wrong.
  // `options.title`, then `browse.title`, replace it. Pages 2..n add
  // ", page N" to the name so no two pages of the list share a title;
  // the site suffix stays as page 1 has it.
  const titleFacets = defs
    .filter((def) => def.id !== 'tags')
    .slice(0, 2)
    .map((def) => def.label);
  const defaultTitle =
    titleFacets.length > 0
      ? `Browse ${pluralTitle} by ${titleFacets.join(' and ')}`
      : `Browse All ${pluralTitle}`;
  const baseTitle =
    options.title?.trim() || seoTitle(site?.browse?.title?.trim() || defaultTitle, siteName);
  const baseName = seoName(baseTitle, siteName);
  const titleSuffix = baseTitle.slice(baseName.length);
  const pageName = page > 1 ? `${baseName}, page ${page}` : baseName;
  const pageTitle =
    page > 1 && `${pageName}${titleSuffix}`.length > 65 ? pageName : `${pageName}${titleSuffix}`;
  // Build the page-aware description BEFORE seoDescription truncates,
  // so the page suffix fits inside the 160-char cap rather than pushing
  // the sentence over and getting clipped mid-word. Page N is the
  // unfiltered list in default order — only page 1's search box and
  // filters narrow it, so only page 1 mentions them (and only page 1
  // takes `options.description`, which would otherwise repeat).
  const pageDescription = seoDescription(
    page > 1 ? undefined : options.description || site?.browse?.description,
    page > 1
      ? `Page ${page} of the full list of ${plural} on ${where}, with each one's stack, platforms and license.`
      : `Every open-source ${singular} on ${where} in one list: search and filter by category, stack, platform and license.`,
  );
  const seo: PageSeo = {
    title: pageTitle,
    description: pageDescription,
    image: ogPath('default'),
    // Every page of the list — `/{slug}/` and `/{slug}/page/N/` — is a
    // CollectionPage whose ItemList holds its own cards; positions run on
    // from the previous page and `numberOfItems` is the whole list. Its
    // name and description are the page's title and meta description.
    jsonLd: [
      ...collectionSchema({
        url: pageUrl,
        name: pageName,
        description: pageDescription,
        items: listItems,
        totalItems: sorted.length,
        startPosition: (page - 1) * PAGE_SIZE + 1,
        siteUrl,
        crumbs: [
          { url: `${siteUrl}/`, name: 'Home' },
          { url: listUrl, name: pluralTitle },
          ...(page > 1 ? [{ url: pageUrl, name: `Page ${page}` }] : []),
        ],
      }),
    ],
  };
  return {
    seo,
    items,
    total: items.length,
    filters,
    facets,
    facetGroups,
    searchPlaceholder,
    sort,
    sorted,
    /**
     * The records this page actually renders. The page used to print
     * every record and let the client hide the rest, so the DOM and the
     * HTML both scaled with the whole directory.
     */
    pageItems,
    pages: pageCount,
    page,
    /**
     * H1 for `/page/N/` — `All apps, page 2 of 9`. `null` on page 1,
     * which keeps its own heading. Pages 2..n stay self-canonical and
     * indexable; this keeps their heading distinct from page 1's.
     */
    pageHeading: page > 1 ? `All ${plural}, page ${page} of ${pageCount}` : null,
    pathPrefix,
    /**
     * Plain pages are real paths; anything the URL narrows or reorders
     * stays a query. `sort` counts: every `/page/N/` document is built
     * with the default sort, so paging out of `?sort=most-starred` onto
     * one would re-sort the list mid-journey.
     */
    hrefForResultPage: (target: number) =>
      hasAnyFilter(filters) || filters.sort
        ? hrefForFilters({ ...filters, page: target }, pathPrefix, sortDefaults)
        : pagePathHref(pathPrefix, target),
    clearFiltersHref: hrefForClearedFilters(filters, pathPrefix, sortDefaults),
    chips: activeFilterChips(filters, { taxonomy: site?.taxonomy, pathPrefix, defaultSort }),
    /** `browse.defaultSort` (validated), for the sort select and client. */
    defaultSort: effectiveSort({}, defaultSort),
    clientItemsJson: JSON.stringify(items).replace(/</g, '\\u003c'),
  };
}

/**
 * Records grouped by `submittedBy`, most submissions first. Only visible
 * records count. Each person's `id` is their lowercased login — the
 * anchor a record page's "Submitted by @login" links to.
 */
export function getSubmissionsBySubmitter(
  site: DirectorySiteConfig,
): Array<{ id: string; login: string; items: Array<{ slug: string; name: string; url: string }> }> {
  const routeSlug = site.blueprintConfig?.routeSlug ?? 'projects';
  const byLogin = new Map<
    string,
    { id: string; login: string; items: Array<{ slug: string; name: string; url: string }> }
  >();
  for (const record of fullItems) {
    const login = (record as { submittedBy?: string }).submittedBy;
    if (!login) continue;
    const id = login.toLowerCase();
    const entry = byLogin.get(id) ?? { id, login, items: [] };
    entry.items.push({
      slug: record.slug,
      name: 'name' in record && record.name ? String(record.name) : record.slug,
      url: `/${routeSlug}/${record.slug}/`,
    });
    byLogin.set(id, entry);
  }
  return [...byLogin.values()].sort(
    (a, b) => b.items.length - a.items.length || a.login.localeCompare(b.login),
  );
}

/**
 * Site-relative href of the contributors page: `contributors.path` from
 * the config (`"community/"` → `/community/`), else `/contributors/`.
 * Every link to the page uses it — the header's "Submitted by", the home
 * proof row, the footer — so moving the page is one config line.
 */
export function contributorsHref(
  site?: { contributors?: { path?: string; showContributionCount?: boolean } } | null,
): string {
  const path = (site?.contributors?.path ?? 'contributors/').replace(/^\/+|\/+$/g, '');
  return path ? `/${path}/` : '/';
}

/**
 * @param options.path The page's own route (e.g. `Astro.url.pathname`).
 * Falls back to `contributors.path` from the config, then `contributors/`.
 */
export function getContributorsPageModel(
  site: DirectorySiteConfig,
  options: { path?: string } & SeoOverrides = {},
) {
  const contributors = loadDirectoryContributors();
  const routePath = `${(options.path ?? site.contributors?.path ?? 'contributors/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')}/`;
  // Render-time guard: even if a stale `data/generated/contributors.json`
  // was produced before the sync-time filter was added, never surface
  // bot accounts (login ends with `[bot]`) on the public contributors
  // page. The ContributorsGrid uses the same total for its heading, so
  // the headline count always agrees with the rendered grid.
  const human = contributors.filter((c) => !c.username.endsWith('[bot]'));
  const sorted = [...human].sort(
    (a, b) =>
      (b.contributions ?? 0) - (a.contributions ?? 0) || a.username.localeCompare(b.username),
  );
  const repo = site.repoUrl?.replace(/\/$/, '');
  const siteUrl = siteUrlOf(site);
  const pageUrl = absoluteUrl(siteUrl, routePath);
  const title = options.title?.trim() || seoTitle(`Contributors to ${site.name}`, site.name);
  const name = seoName(title, site.name);
  const description = seoDescription(
    options.description,
    sorted.length > 0
      ? `${sorted.length} people maintain ${site.name} — every entry is a file in a public repository, and these are the contributors behind it.`
      : `The people behind ${site.name} — every entry is a file in a public repository, maintained through code, curation, and review.`,
  );
  const seo: PageSeo = {
    title,
    description,
    image: ogPath('default'),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': ['CollectionPage', 'WebPage'],
        '@id': `${pageUrl}#page`,
        url: pageUrl,
        name,
        description,
        isPartOf: { '@id': websiteId(siteUrl) },
        mainEntity: { '@id': `${pageUrl}#list` },
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        '@id': `${pageUrl}#list`,
        numberOfItems: sorted.length,
        // The page renders every contributor.
        itemListElement: sorted.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Person',
            name: c.name ?? c.username,
            ...(c.profileUrl ? { url: c.profileUrl } : {}),
            ...(c.avatarUrl ? { image: c.avatarUrl } : {}),
          },
        })),
      },
      breadcrumbs(
        siteUrl,
        [
          { path: '', name: 'Home' },
          { path: routePath, name: 'Contributors' },
        ],
        { id: `${pageUrl}#breadcrumb` },
      ),
    ],
  };
  return {
    contributors: sorted,
    total: sorted.length,
    title,
    /** The page's name without the site suffix: the H1 and JSON-LD name. */
    name,
    description,
    seo,
    contributorsGraphHref: repo ? `${repo}/graphs/contributors` : null,
    // Surface the consumer's per-user contribution-count preference to
    // the consumer page so it can render quieter cards when the
    // directory does not curate contributor activity.
    showContributionCount: site.contributors?.showContributionCount ?? true,
  };
}

export function getSubmissionPageModel(site: DirectorySiteConfig, overrides: SeoOverrides = {}) {
  const singular = site.blueprintConfig?.labelSingular ?? itemLabel();
  const enabled = new Set(enabledFacetDefs(site).map((def) => def.dimension));
  const values = (key: 'category' | 'stack') =>
    [...new Set(fullProjects.map((record) => String(record[key] ?? '')).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b),
    );
  const categories = (
    site.taxonomy?.categories?.length
      ? site.taxonomy.categories.map(({ id }) => id)
      : values('category')
  ).map((id) => ({ id, label: taxonomyLabel('categories', id) }));
  const stacks = (
    site.taxonomy?.stacks?.length ? site.taxonomy.stacks.map(({ id }) => id) : values('stack')
  ).map((id) => ({ id, label: taxonomyLabel('stacks', id) }));
  const existingFullNames = fullProjects
    .map((record) => {
      const url = String(record.repoUrl ?? record.links?.github ?? '');
      const match = url.match(/github\.com\/([^/]+)\/([^/?#]+)/i);
      return match ? `${match[1]}/${match[2].replace(/\.git$/, '')}`.toLowerCase() : null;
    })
    .filter((value): value is string => Boolean(value));

  const title = overrides.title?.trim() || seoTitle(`Submit ${singular}`, site.name);
  const description = seoDescription(
    overrides.description,
    `Submit a new ${singular} to ${site.name}. Every listing is a file in a public repository — open a pull request and it ships everywhere at once.`,
  );
  return {
    singular,
    title,
    description,
    // Thin form wrapper — kept out of the index (its links still
    // followed), so no JSON-LD. A shared link still gets the PNG card.
    seo: {
      title,
      description,
      image: ogPath('default'),
      noindex: true,
      robots: NOINDEX_FOLLOW,
    } satisfies PageSeo,
    repoUrl: site.repoUrl ?? 'https://github.com/tortuvshin/grove',
    copy: site.submission ?? {},
    fields: {
      category: enabled.has('categories'),
      stack: enabled.has('stacks'),
      platforms: enabled.has('platforms'),
      tags: enabled.has('tags'),
      // The submit form mirrors the browse dimensions: a directory
      // that filters by license also collects it at submission time.
      license: enabled.has('licenses'),
    },
    categories,
    stacks,
    existingSlugs: fullProjects.map((record) => record.slug).filter(Boolean),
    existingFullNames,
    platformOptions:
      site.taxonomy?.platforms?.map(({ id, name }) => ({ id, label: name })) ??
      ['ios', 'android', 'web', 'macos', 'windows', 'linux'].map((id) => ({
        id,
        label: taxonomyLabel('platforms', id),
      })),
    licenseOptions: site.taxonomy?.licenses?.map(({ id, name }) => ({ id, label: name })) ?? [],
    // Ids for client-side validation — without this the submit form's
    // taxonomy checks silently no-op.
    taxonomy: {
      categoryIds: categories.map((option) => option.id),
      stackIds: stacks.map((option) => option.id),
      platformIds: (site.taxonomy?.platforms ?? []).map(({ id }) => id),
    },
  };
}

type MonthlyCommit = number | { month: string; commits: number };
type ProjectExtras = {
  github?: {
    activity?: { monthlyCommits?: MonthlyCommit[] };
    files?: Record<string, boolean>;
    languages?: Record<string, number>;
  };
  health?: { status?: string; tier?: string };
};

export function getRecordDetailModel(
  recordSlug: string,
  site: DirectorySiteConfig,
  routeSlug = site.blueprintConfig?.routeSlug ?? 'projects',
) {
  const project = projectBySlug(recordSlug);
  const resource = resourceBySlug(recordSlug);
  const entity = entityBySlug(recordSlug);
  const record = project ?? resource ?? entity;
  if (!record) return null;

  const isProject = record.kind === 'project';
  const proj: ProjectRecord | null = project ?? null;
  const name = record.kind === 'resource' ? record.title : record.name;
  const singular = site.blueprintConfig?.labelSingular ?? itemLabel();
  const categoryLabel = record.category ? taxonomyLabel('categories', record.category) : undefined;
  // Fallback sentence when neither a curated summary nor a GitHub
  // description is available. The noun follows the schema.org @type
  // implied by `record.kind` so entities don't read as "open-source
  // Database project" and resources use their subtype (article, book,
  // etc.). Curated summary wins over `record.description` because the
  // latter is usually GitHub-synced and noisy.
  const fallbackSentence = recordFallbackSentence({
    name,
    kind: record.kind,
    entityType: entity?.type,
    resourceType: record.type,
    categoryLabel,
    singular,
    siteName: site.name,
  });
  const description = seoDescription(
    record.seo?.description || (record.summary && record.summary.trim()) || record.description,
    fallbackSentence,
  );
  const repoUrl = proj?.repoUrl ?? record.links?.github ?? '';
  const homepageUrl = record.links?.website ?? '';
  const stacks = projectStackIds(proj);
  const platforms = proj?.platforms ?? [];
  const github = proj?.github?.repository;
  const stars = github?.stargazers_count ?? 0;
  const forks = github?.forks_count ?? 0;
  const language = github?.language ?? null;
  const licenseSpdx = github?.license?.spdx_id ?? null;
  const pushedAt = github?.pushed_at ?? null;
  // Pre-formatted date fields for the record sidebar — computed once
  // here so the template never does its own `new Date(...)` business
  // logic (only the raw ISO string for a `<time datetime>` attribute
  // is still read directly off the record in the template).
  const firstCommitYear = github?.created_at
    ? new Date(String(github.created_at)).getUTCFullYear()
    : null;
  // One date format for the whole page: `site.locale`, read in UTC, so
  // the build machine's locale and time zone never change a label.
  const locale = site.locale || 'en-US';
  const dateLabel = (value: unknown): string | null => {
    if (!value) return null;
    const label = formatDate(String(value), locale);
    return label === '—' ? null : label;
  };
  const lastFetchedLabel = dateLabel(github?.updated_at);
  // A review date only for a reviewed record: on an unreviewed one,
  // `reviewedAt` is usually an import timestamp, not a person's review.
  const reviewedAtLabel =
    record.curation?.reviewed === true ? dateLabel(record.curation?.reviewedAt) : null;
  const addedAtLabel = dateLabel(record.addedAt);
  // The page's own dates — the same ones the sitemap and JSON-LD state.
  const dates = pageDates(record);
  // "Updated <date>" only when a content change is newer than both the
  // last review and the addition; otherwise it would repeat one of them.
  const reviewedOrAdded = latestDate(record.curation?.reviewedAt, record.addedAt);
  const updatedAt =
    dates.modified && (!reviewedOrAdded || Date.parse(dates.modified) > Date.parse(reviewedOrAdded))
      ? dates.modified
      : null;
  const updatedAtLabel = dateLabel(updatedAt);
  const isArchived = !!github?.archived;
  const isDisabled = !!github?.disabled;
  const ownerRepo = repoUrl ? getOwnerAndRepoFromRepoUrl(repoUrl) : null;
  // The record's own logo, else the GitHub owner's avatar — unless
  // `card.ownerAvatar: false`, the same rule as the listing cards; the
  // header then shows the initials.
  const ownerAvatar = (site.card?.ownerAvatar ?? siteCardConfig.ownerAvatar) !== false;
  const avatarSrc =
    proj?.logoUrl ?? (ownerRepo && ownerAvatar ? getOwnerAvatarUrl(ownerRepo.owner, 80) : null);
  const rawScores = proj?.scores;
  const scores =
    rawScores && Object.values(rawScores).some((value) => typeof value === 'number')
      ? rawScores
      : null;
  const healthStatus = proj?.health?.status;
  const extras = record as ProjectExtras;
  const monthlyCommits = (extras.github?.activity?.monthlyCommits ?? []).map(
    (value): { month: string; commits: number } =>
      typeof value === 'number'
        ? { month: '', commits: value }
        : { month: value.month ?? '', commits: value.commits ?? 0 },
  );
  const contributionLabels: Record<string, string> = {
    readme: 'README',
    contributing: 'Contributing',
    security: 'Security',
    issueTemplates: 'Issue templates',
    pullRequestTemplate: 'PR template',
  };
  const contributionFiles = extras.github?.files ?? {};
  const contributionSignals = Object.keys(contributionLabels)
    .map((key) => ({ key, label: contributionLabels[key], ok: contributionFiles[key] }))
    .filter((signal) => signal.ok !== undefined);
  const languages = extras.github?.languages
    ? Object.entries(extras.github.languages)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    : [];
  const healthLabel = healthStatus ? statusDisplay(healthStatus) : null;
  const tags = record.tags ?? [];
  const tocBody = readContentFile(typeof record.content === 'string' ? record.content : '');
  const recordPage = site.recordPage ?? {};
  // The record's own license ids (taxonomy ids such as `mpl-2.0`) win
  // over GitHub's detection, which sees only one license file.
  // Short form for the fact line: the SPDX id from the term's SPDX page
  // (`…/licenses/MPL-2.0.html` → "MPL-2.0"), else the term's name.
  const licenseTerms = (proj?.licenses ?? []).map((id) => {
    const term = site.taxonomy?.licenses?.find((entry) => entry.id === id);
    const spdx = term?.url?.match(/spdx\.org\/licenses\/([^/]+?)\.html$/)?.[1];
    return { id, name: spdx ?? term?.name ?? taxonomyLabel('licenses', id), url: term?.url };
  });
  const licenseNames =
    licenseTerms.length > 0
      ? licenseTerms.map((term) => term.name)
      : licenseSpdx
        ? [licenseDisplay(licenseSpdx)]
        : [];
  const license = licenseSummary({
    names: licenseNames.filter((n) => n && n !== LICENSE_NOT_DETECTED),
    model: proj?.licenseModel,
  });

  const siteUrl = siteUrlOf(site);
  const pageUrl = absoluteUrl(siteUrl, `${routeSlug}/${recordSlug}/`);

  let recordLd: Record<string, unknown>;
  if (isProject && proj) {
    // Only verified fields (`SOFTWARE_SOURCE_CODE_FIELDS`): nothing here
    // is inferred. `dateCreated` is the repository's creation date and
    // `dateModified` its last push — the code's dates. The page's own
    // dates go on the ItemPage node below.
    const owner = (github as { owner?: { login?: string; type?: string; html_url?: string } })
      ?.owner;
    const dateCreated = github?.created_at ? String(github.created_at) : undefined;
    recordLd = softwareSourceCodeSchema({
      url: pageUrl,
      name,
      description,
      ...(repoUrl ? { repoUrl } : {}),
      ...(homepageUrl ? { homepageUrl } : {}),
      // GitHub's SPDX id; without one, the record's own first license.
      license: licenseSpdx,
      licenseUrl: licenseTerms.find((term) => term.url)?.url ?? null,
      programmingLanguage: language,
      dateCreated,
      dateModified: pushedAt ? String(pushedAt) : null,
      // `recordPage.softwareApplication`: the app the code builds, from
      // the record's platforms and category only.
      ...(recordPage.softwareApplication
        ? {
            targetProduct: {
              name,
              operatingSystem: platforms.map((p) => taxonomyLabel('platforms', p)),
              ...(categoryLabel ? { applicationCategory: categoryLabel } : {}),
            },
          }
        : {}),
      ...(owner?.login && ownerRepo?.owner === owner.login
        ? {
            owner: {
              login: owner.login,
              type: owner.type ?? null,
              ...(owner.html_url ? { url: owner.html_url } : {}),
            },
          }
        : {}),
      // Topic names, not slugs.
      keywords: (record.tags ?? []).map((t) => taxonomyLabel('topics', t)),
    });
  } else if (record.kind === 'resource') {
    const schemaTypes: Record<string, string> = {
      article: 'Article',
      book: 'Book',
      course: 'Course',
      podcast: 'PodcastSeries',
      video: 'VideoObject',
    };
    recordLd = {
      '@context': 'https://schema.org',
      '@type': schemaTypes[record.type] ?? 'CreativeWork',
      '@id': `${pageUrl}#record`,
      name,
      headline: name,
      description,
      url: pageUrl,
      ...(homepageUrl ? { sameAs: [homepageUrl] } : {}),
      author: record.author ? { '@type': 'Person', name: record.author } : undefined,
      datePublished: record.publishedAt || undefined,
      dateModified: dates.modified,
      keywords: record.tags?.length ? record.tags.join(', ') : undefined,
    };
  } else {
    recordLd = {
      '@context': 'https://schema.org',
      '@type': entity?.type === 'person' ? 'Person' : 'Organization',
      '@id': `${pageUrl}#record`,
      name,
      headline: name,
      description,
      url: pageUrl,
      ...(homepageUrl ? { sameAs: [homepageUrl] } : {}),
      foundingDate: entity?.founded || undefined,
      location: entity?.location || undefined,
      keywords: entity?.tags?.length ? entity.tags.join(', ') : undefined,
    };
  }

  // "<Name> — <descriptor> | <Site>": the descriptor gives the search
  // snippet a reason to exist beyond the bare project name. A curator's
  // `record.seo.title` (when set) replaces the main part; the site
  // suffix is still added when it fits, so every page carries the brand.
  const descriptor = recordSeoDescriptor({
    summary: record.summary,
    description: record.description,
    ...(categoryLabel ? { categoryLabel } : {}),
    singular,
  });
  const title = seoTitle(record.seo?.title?.trim() || `${name} — ${descriptor}`, site.name);
  const pluralTitle = titleCaseFirst(site.blueprintConfig?.labelPlural ?? itemLabelPlural());
  // The page (ItemPage: part of the site, about `#record`, dated by its
  // own edits), the thing it is about, and where it sits.
  const jsonLd = [
    itemPageSchema({
      url: pageUrl,
      name: title,
      description,
      siteUrl,
      datePublished: dates.published ?? null,
      dateModified: dates.modified ?? null,
    }),
    recordLd,
    breadcrumbs(
      siteUrl,
      [
        { path: '', name: 'Home' },
        { path: `${routeSlug}/`, name: pluralTitle },
        { path: `${routeSlug}/${recordSlug}/`, name },
      ],
      { id: `${pageUrl}#breadcrumb` },
    ),
  ];
  // `seo.recordIndexPolicy`: a record without the editorial work the
  // policy asks for still renders, but as `noindex,follow` — the same
  // rule keeps it out of the sitemap (`prepareDirectory`). A hidden or
  // removed record's page is still built for old links; it renders
  // `noindex,follow` too.
  const contentHtml = isProject ? getContentHtml(recordSlug) : null;
  // `recordIndexInput` reads visibility and the record's own
  // `seo.index: false` the same way the sitemap and `grove seo` do.
  const indexable = recordIndexable(
    recordIndexInput(record, Boolean(contentHtml)),
    site.seo?.recordIndexPolicy as RecordIndexPolicy | undefined,
  );
  const cardSubline = ogRecordSubline({
    description: record.description,
    summary: record.summary,
  });
  const seo: PageSeo = {
    title,
    description,
    image: ogPath('record', recordSlug),
    // "<Name>: <short description>" — the card's own headline and sub-line.
    imageAlt: cardSubline ? `${name}: ${cardSubline}` : `${name} — ${site.name}`,
    jsonLd,
    ...(indexable ? {} : { noindex: true, robots: NOINDEX_FOLLOW }),
  };

  // ── Record page: status, verdict, facts, install ──────────────────
  const activityBadge = computeActivityBadge({ pushedAt, monthlyCommits, isArchived, isDisabled });
  const rawLabelIds: string[] = record.curation?.labels ?? [];
  const curationLabels = curationLabelDisplay(rawLabelIds, {
    names: recordPage.curationLabels,
    archived: isArchived || isDisabled,
    // "Low activity" or "Stale": a hot label would contradict the pill.
    stale: activityBadge?.tone === 'low',
  });
  const reviewed = record.curation?.reviewed === true;
  const review = reviewed
    ? { reviewed: true as const }
    : {
        reviewed: false as const,
        label: recordPage.unreviewed?.label ?? 'Listed, not yet reviewed',
        ...(recordPage.unreviewed?.href ? { href: recordPage.unreviewed.href } : {}),
      };
  const bestForAll = proj?.bestFor ?? [];
  const whyListedAll = proj?.whyListed ?? [];
  const caveatsAll = proj?.caveats ?? [];
  const headerCaveats = Math.max(0, recordPage.headerCaveats ?? 1);
  // Header shows the lead of each list; the notes block shows the rest,
  // so no line appears twice on the page.
  const verdict = {
    bestFor: bestForAll.slice(0, 2),
    whyListed: whyListedAll.slice(0, 1),
    caveats: caveatsAll.slice(0, headerCaveats),
    /** Caveats left for the notes block — the "and N more" count. */
    moreCaveats: Math.max(0, caveatsAll.length - headerCaveats),
  };
  const notes = {
    title: reviewed
      ? (recordPage.reviewedNotesTitle ?? 'Editorial summary')
      : (recordPage.unreviewed?.notesTitle ?? 'Listing notes'),
    bestFor: bestForAll.slice(verdict.bestFor.length),
    whyListed: whyListedAll.slice(verdict.whyListed.length),
    caveats: caveatsAll.slice(verdict.caveats.length),
  };
  type ReleaseInfo = { html_url?: string; tag_name?: string; name?: string; published_at?: string };
  const releases = (github?.releases as ReleaseInfo[] | undefined) ?? [];
  const release = releases[0];
  const latestRelease = release
    ? {
        tag: release.tag_name ?? release.name ?? '',
        url: release.html_url ?? (repoUrl ? `${repoUrl.replace(/\/$/, '')}/releases` : ''),
        ...(release.published_at
          ? { publishedAt: release.published_at, publishedLabel: dateLabel(release.published_at) }
          : {}),
      }
    : null;
  const facts: Array<{
    key: 'stars' | 'last-commit' | 'release' | 'license' | 'first-commit';
    label: string;
    value: string;
    qualifier?: string;
    href?: string;
    datetime?: string;
    title?: string;
  }> = [];
  if (stars > 0) facts.push({ key: 'stars', label: 'Stars', value: formatStars(stars) });
  if (pushedAt) {
    facts.push({
      key: 'last-commit',
      label: 'Last commit',
      value: formatRelative(pushedAt),
      datetime: String(pushedAt),
      title: dateLabel(pushedAt) ?? '',
    });
  }
  if (latestRelease?.tag) {
    facts.push({
      key: 'release',
      label: 'Latest release',
      value: latestRelease.tag,
      ...(latestRelease.url ? { href: latestRelease.url } : {}),
      ...(latestRelease.publishedLabel ? { qualifier: latestRelease.publishedLabel } : {}),
      ...(latestRelease.publishedAt ? { datetime: latestRelease.publishedAt } : {}),
    });
  }
  if (license) {
    facts.push({
      key: 'license',
      label: 'License',
      value: license.label,
      ...(license.qualifier ? { qualifier: license.qualifier } : {}),
      ...(license.all.length > 1 ? { title: license.all.join(', ') } : {}),
    });
  }
  if (firstCommitYear) {
    facts.push({
      key: 'first-commit',
      label: 'First commit',
      value: String(firstCommitYear),
      datetime: String(github?.created_at),
    });
  }
  const install = installChannels(proj?.distribution?.channels, {
    repoUrl,
    preferLocal: recordPage.install?.preferLocal ?? true,
    labelFor: (type) => taxonomyLabel('distributionChannels', type),
  }).map((channel) => ({
    ...channel,
    url: withRef(channel.url, { ref: site.outbound?.ref, skipHosts: site.outbound?.skipHosts }),
  }));

  return {
    slug: routeSlug,
    record,
    project: proj,
    entity,
    isProject,
    name,
    title,
    description,
    seo,
    itemSingular: site.blueprintConfig?.labelSingular ?? record.kind,
    repoUrl,
    homepageUrl,
    stacks,
    platforms,
    github,
    stars,
    forks,
    language,
    licenseSpdx,
    pushedAt,
    starsLabel: formatStars(stars),
    pushedLabel: formatRelative(pushedAt),
    firstCommitYear,
    lastFetchedLabel,
    reviewedAtLabel,
    addedAtLabel,
    /** The page's dates (`pageDates`): `published` is `addedAt`,
     *  `modified` the latest of `updatedAt`, `curation.reviewedAt`, `addedAt`. */
    pageDates: dates,
    /** Raw date for a `<time datetime>`, set only when the page changed
     *  after its last review (and after it was added). */
    updatedAt,
    /** Display label for `updatedAt`. */
    updatedAtLabel,
    ownerRepo,
    avatarSrc,
    initials: name
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 2)
      .toUpperCase(),
    bestFor: proj?.bestFor ?? [],
    whyListed: proj?.whyListed ?? [],
    caveats: proj?.caveats ?? [],
    distribution: proj?.distribution?.channels ?? [],
    scores,
    /** Display copy (`recordPage.curationLabels`); "Trending" is dropped
     *  on an archived or quiet repository. */
    curationLabels,
    tags,
    healthLabel,
    // Top-level `category` so the package's RecordHeader / RecordSidebar
    // components can render the category pill without each consumer
    // having to destructure `record.category` themselves.
    category: record.category,
    /** The category's taxonomy name ("Note-taking"), for the header pill. */
    categoryLabel: categoryLabel ?? null,
    contentHtml,
    // Curated summary (Open Apps-written) takes priority over the
    // raw `description` (typically copied from GitHub). Fall back to
    // `description` when the curator has not written a summary yet.
    summary: (record.summary && record.summary.trim()) || record.description || '',
    sourceDescription: record.sourceDescription ?? record.description ?? '',
    // Collection membership is populated by the consumer detail page
    // after calling `findCollectionsFor`. Defaulting to [] keeps the
    // model safe when the consumer doesn't wire it.
    collectionMembership: [],
    // Curated screenshots array. Defaulting to [] keeps the renderer
    // safe; RecordHeader shows a gallery strip when non-empty.
    screenshots: proj?.screenshots ?? [],
    monthlyCommits,
    maxMonthlyCommits: Math.max(1, ...monthlyCommits.map((item) => item.commits)),
    contributionSignals,
    languages,
    totalLanguageBytes: Math.max(
      1,
      languages.reduce((sum, [, bytes]) => sum + bytes, 0),
    ),
    // ── Sidebar-shape fields ────────────────────────────────
    // Read once at model-build time so pages don't repeat the
    // "is there data for this card?" logic.
    activityBadge,
    sidebar: computeSidebarVisibility({
      language,
      licenseSpdx,
      repo: github,
      pushedAt,
      isArchived,
      healthLabel,
      stacks,
      platforms,
      tags,
      category: record.category,
      contributionSignals,
      reviewedAt: record.curation?.reviewedAt,
      addedAt: record.addedAt,
      updatedAt: updatedAt ?? undefined,
    }),
    // ── Body-derived fields ──────────────────────────────────
    // Both depend on the sidecar Markdown; the body is re-read
    // here even though it's also read for `contentHtml` upstream
    // because the TOC + reading-time want the *body* (frontmatter
    // stripped), not the HTML. Re-reading is cheap and keeps the
    // pipeline self-documenting.
    // Depth 3 so subsections surface in the TOC, indented under
    // their h2 parents.
    toc: tocBody ? extractToc(tocBody.body, { maxDepth: 3 }) : [],
    readingMetrics: tocBody ? readingMetrics(tocBody.body) : { wordCount: 0, minutes: 1 },
    jsonLd,
    // ── Record page: status, verdict, facts, install ─────────
    /** Raw `curation.labels` ids; `curationLabels` is their display copy. */
    curationLabelIds: rawLabelIds,
    /** Whether a person reviewed the record, and the note shown when not. */
    review,
    /** Header verdict: the first notes, with the rest in `notes`. */
    verdict,
    /** The notes block below the header: what the verdict did not show. */
    notes,
    /** License as one fact, with an open-core / multi-license qualifier. */
    license,
    /** Latest GitHub release, when the sync recorded one. */
    latestRelease,
    /** At-a-glance facts for the header strip, in display order. */
    facts,
    /** Verified install channels, best first; `install[0]` is the main button. */
    install,
    /** "From the project's description" — the source of `sourceDescription`. */
    sourceDescriptionLabel: "From the project's description",
  };
}

/**
 * Fallback meta description when neither a curated summary nor a
 * GitHub description is available. Noun follows the schema.org
 * @type implied by `kind` so an entity never reads as
 * "an open-source Database project".
 */
function recordFallbackSentence(input: {
  name: string;
  kind: 'project' | 'resource' | 'entity';
  entityType?: string;
  resourceType?: string;
  categoryLabel?: string;
  singular: string;
  siteName: string;
}): string {
  const category = input.categoryLabel;
  const listed = `listed on ${input.siteName}.`;
  if (input.kind === 'entity') {
    if (input.entityType === 'person') {
      return `${input.name}${category ? `, ${withIndefiniteArticle(category.toLowerCase())} contributor` : ''} ${listed}`;
    }
    return `${input.name}, an open-source ${category ? `${category} ` : ''}organization ${listed}`;
  }
  if (input.kind === 'resource') {
    const type = input.resourceType ?? 'resource';
    return `${input.name}, ${withIndefiniteArticle(type)}${category ? ` in ${category}` : ''} ${listed}`;
  }
  return `${input.name}, an open-source ${category ? `${category} ` : ''}${input.singular} ${listed}`;
}

// ── Sidebar predicates ────────────────────────────────────────────

/**
 * Tone + label for the activity badge that appears in the header.
 *
 * Rules (intentionally explicit so a reader can predict the badge
 * without consulting a weighting formula):
 *
 *   - Archived or disabled repo → "Archived"
 *   - Recent monthly-commit total ≥ 50 → "Very active"
 *   - ≥ 10 recent commits, or last push < 30d ago → "Active"
 *   - ≥ 1 commit, or last push < 180d ago → "Maintained"
 *   - last push 180d–365d → "Low activity"
 *   - last push > 365d → "Stale"
 *   - no push data and no commit data → null
 *
 * Returns `null` when neither GitHub push nor monthly commits are
 * present (e.g. an un-synced record), so the badge simply doesn't
 * render.
 *
 * `pulse` is true only for "Very active" and "Active": a live dot on a
 * quiet or archived repository would claim activity it does not have.
 */
export function computeActivityBadge(input: {
  pushedAt: string | null;
  monthlyCommits: Array<{ month: string; commits: number }>;
  isArchived: boolean;
  isDisabled: boolean;
}): { label: string; tone: 'fresh' | 'ok' | 'low' | 'dead'; pulse: boolean } | null {
  if (input.isArchived || input.isDisabled) {
    return { label: 'Archived', tone: 'dead', pulse: false };
  }
  const recentCommits = (input.monthlyCommits ?? [])
    .slice(-3)
    .reduce((sum, c) => sum + (c.commits ?? 0), 0);
  if (recentCommits >= 50) return { label: 'Very active', tone: 'fresh', pulse: true };
  if (recentCommits >= 10) return { label: 'Active', tone: 'ok', pulse: true };
  if (recentCommits > 0) return { label: 'Maintained', tone: 'ok', pulse: false };
  if (input.pushedAt) {
    const days = (Date.now() - new Date(input.pushedAt).getTime()) / 86_400_000;
    if (days < 30) return { label: 'Active', tone: 'ok', pulse: true };
    if (days < 180) return { label: 'Maintained', tone: 'ok', pulse: false };
    if (days < 365) return { label: 'Low activity', tone: 'low', pulse: false };
    return { label: 'Stale', tone: 'low', pulse: false };
  }
  return null;
}

/**
 * Visibility booleans for each sidebar card. Cards with no data
 * suppress themselves entirely so the sidebar never shows "—" or
 * "0" placeholders that confuse "we haven't fetched yet" with
 * "the value is genuinely zero".
 */
export function computeSidebarVisibility(input: {
  language: string | null;
  licenseSpdx: string | null;
  repo: Record<string, unknown> | null | undefined;
  pushedAt: string | null;
  isArchived: boolean;
  healthLabel: string | null;
  stacks: string[];
  platforms: string[];
  tags: string[];
  category: string | undefined;
  contributionSignals: Array<{ key: string; label: string; ok: boolean }>;
  reviewedAt: string | undefined;
  addedAt: string | undefined;
  /** The page's last content change, when it is newer than the review. */
  updatedAt?: string | undefined;
}): {
  showActivity: boolean;
  showFreshness: boolean;
  showEcosystem: boolean;
  showSource: boolean;
} {
  const repoFields = input.repo ?? {};
  const hasRepo =
    typeof input.repo === 'object' && input.repo !== null && Object.keys(repoFields).length > 0;
  return {
    showActivity: hasRepo || !!input.language || !!input.licenseSpdx,
    showFreshness: hasRepo || !!input.pushedAt || !!input.healthLabel || input.isArchived,
    showEcosystem:
      input.stacks.length > 0 ||
      input.platforms.length > 0 ||
      input.tags.length > 0 ||
      !!input.category ||
      input.contributionSignals.length > 0,
    // Was `!!input.reviewedAt`, which hid the whole Source card — and
    // with it "Also in" and the notes word count — on every record a
    // curator had not stamped. `addedAt` is set on every record, so the
    // card now renders for all of them.
    showSource: !!input.addedAt || !!input.reviewedAt || !!input.updatedAt,
  };
}

/**
 * `getStaticPaths()` body for the consumer's detail page. Centralized
 * here so the CLI's scaffold and the example app share one definition.
 */
export function recordDetailPaths(site: DirectorySiteConfig) {
  const dirSlug = site.blueprintConfig?.routeSlug ?? 'items';
  return fullItems.map((record) => ({
    params: { slug: dirSlug, recordSlug: record.slug },
  }));
}

// ── Taxonomy page models ──────────────────────────────────────────

export type TaxonomyPageKind = 'categories' | 'stacks' | 'licenses';

const TAXONOMY_EYEBROW: Record<TaxonomyPageKind, string> = {
  categories: 'Category',
  stacks: 'Stack',
  licenses: 'License',
};

/**
 * View-model for a taxonomy detail page (`/categories/<id>/`,
 * `/stacks/<id>/`, `/licenses/<id>/`). Owns the record filtering the
 * three pages used to inline, plus the full SEO block. The three
 * title patterns are deliberately distinct so `/categories/python/`
 * and `/stacks/python/` never emit duplicate titles:
 *
 *   category: "Python projects on Open Apps"
 *   stack:    "Projects built with Python on Open Apps"
 *   license:  "MIT-licensed projects on Open Apps"
 */
export function getTaxonomyPageModel(
  kind: TaxonomyPageKind,
  id: string,
  displayName: string,
  site: DirectorySiteConfig,
  overrides: SeoOverrides = {},
  /**
   * `indexCrumb`: the trail runs Home › {Kind} › term. Default `true`
   * for categories and stacks; for licenses only when the site renders
   * the `/licenses/` index (the registry page passes `true`).
   */
  options: { indexCrumb?: boolean } = {},
) {
  const plural = site.blueprintConfig?.labelPlural ?? itemLabelPlural();
  const filters: IndexFilters =
    kind === 'categories'
      ? { categories: [id] }
      : kind === 'stacks'
        ? { stacks: [id] }
        : { licenses: [id] };
  // In the order the page renders its cards: `browse.defaultSort`, the
  // same order the page's ItemList JSON-LD lists them in.
  const records = applySort(
    filterRecords(items, filters),
    effectiveSort(filters, siteDefaultSort(site)),
  );
  const count = records.length;
  const siteUrl = siteUrlOf(site);
  const routeSlug = site.blueprintConfig?.routeSlug ?? 'projects';
  const pagePath = `${kind}/${id}/`;

  // "MIT License" → "MIT" so the license title reads "MIT-licensed
  // projects", not "MIT License-licensed projects". The description
  // uses the same stripped form ("under the MIT license") so a single
  // displayName yields a consistent title and description — Google
  // flags title/description fragments that disagree on whether the
  // word "License" appears as low quality.
  const licenseLabel = displayName.replace(/\s+license$/i, '');
  const main =
    kind === 'categories'
      ? `${displayName} ${plural} on ${site.name}`
      : kind === 'stacks'
        ? `${titleCaseFirst(plural)} built with ${displayName} on ${site.name}`
        : `${licenseLabel}-licensed ${plural} on ${site.name}`;
  // "1 curated … apps" reads as a template; count the noun.
  const noun = count === 1 ? (site.blueprintConfig?.labelSingular ?? itemLabel()) : plural;
  const description = seoDescription(
    overrides.description?.trim() || site.taxonomy?.[kind]?.find((t) => t.id === id)?.description,
    kind === 'categories'
      ? `${count} curated open-source ${noun} in the ${displayName} category on ${site.name}. Compare stars, activity, and licenses.`
      : kind === 'stacks'
        ? `${count} curated open-source ${noun} built with ${displayName}, listed on ${site.name} with stars, activity, and license data.`
        : `${count} open-source ${noun} under the ${licenseLabel} license on ${site.name}.`,
  );

  const crumbs: Array<{ path: string; name: string }> = [
    { path: '', name: 'Home' },
    // A site scaffolded before the `/licenses/` index existed has no
    // page there, so by default a license trail goes straight from
    // Home to the license itself.
    ...((options.indexCrumb ?? kind !== 'licenses')
      ? [{ path: `${kind}/`, name: titleCaseFirst(kind) }]
      : []),
    { path: pagePath, name: displayName },
  ];
  // A taxonomy page renders every card in its scope, unpaginated.
  const listItems = listItemsFor(records, siteUrl, `/${routeSlug}`);
  // `seo.taxonomyIndexPolicy` covers categories, stacks and licences:
  // under `editorial` a term needs intro copy (`description` in
  // data/taxonomy). An empty term is left to the page, as before.
  const term = site.taxonomy?.[kind]?.find((t) => t.id === id);
  const excludedByPolicy =
    count > 0 &&
    !taxonomyTermIndexable(
      { count, description: term?.description, minCount: site.seo?.taxonomyMinCount },
      site.seo?.taxonomyIndexPolicy as ListingIndexPolicy | undefined,
    );
  // `main` already names the site, so seoTitle appends nothing — it
  // still runs for the length/whitespace normalization. An override is
  // the full title, verbatim.
  const title =
    overrides.title?.trim() ||
    seoTitle(term?.seoTitle?.trim() || term?.heading?.trim() || main, site.name);
  const seo: PageSeo = {
    ...(excludedByPolicy ? { noindex: true, robots: NOINDEX_FOLLOW } : {}),
    title,
    description,
    image: ogPath(kind === 'categories' ? 'category' : kind === 'stacks' ? 'stack' : 'license', id),
    imageAlt: `${displayName} — ${site.name}`,
    jsonLd: [
      ...collectionSchema({
        url: absoluteUrl(siteUrl, pagePath),
        // One name for the page: the title without the site suffix.
        name: seoName(title, site.name),
        description,
        items: listItems,
        siteUrl,
        crumbs: crumbs.map((c) => ({
          url: absoluteUrl(siteUrl, c.path),
          name: c.name,
        })),
      }),
    ],
  };

  return {
    kind,
    id,
    displayName,
    eyebrow: TAXONOMY_EYEBROW[kind],
    /** Editorial H1 (`heading`), when the term has one. */
    heading: term?.heading?.trim() || undefined,
    /** Editorial lede (`description`), when the term has one. */
    lede: term?.description?.trim() || undefined,
    records,
    count,
    seo,
    /**
     * The visible breadcrumb: the same trail, in the same order and
     * with the same names, as the page's BreadcrumbList JSON-LD. Paths
     * are site-relative (`/categories/`); the last one is the page.
     */
    breadcrumbs: crumbs.map((c) => ({ href: `/${c.path}`, name: c.name })),
  };
}

/**
 * SEO block for the `/categories/` and `/stacks/` index pages.
 * `overrides.title` is the full `<title>`, verbatim; the JSON-LD name is
 * the title without the site suffix and its description the meta
 * description, so the page carries one name.
 */
export function getTaxonomyIndexSeo(
  kind: 'categories' | 'stacks',
  site: DirectorySiteConfig,
  overrides: SeoOverrides = {},
): PageSeo {
  const plural = site.blueprintConfig?.labelPlural ?? itemLabelPlural();
  const { categories, stacks } = countTaxonomies();
  const entries = kind === 'categories' ? categories : stacks;
  const sample = entries
    .slice(0, 3)
    .map((entry) => entry.name)
    .join(', ');
  const siteUrl = siteUrlOf(site);
  const title =
    overrides.title?.trim() ||
    seoTitle(
      `${titleCaseFirst(plural)} by ${kind === 'categories' ? 'Category' : 'Stack'}`,
      site.name,
    );
  const description = seoDescription(
    overrides.description,
    kind === 'categories'
      ? `Browse all ${entries.length} categories of ${plural} on ${site.name}${sample ? ` — from ${sample} and more` : ''}.`
      : `Browse ${plural} on ${site.name} by technology stack — ${entries.length} stacks${sample ? ` including ${sample}` : ''}.`,
  );
  return {
    title,
    description,
    image: ogPath('default'),
    jsonLd: [
      ...collectionSchema({
        url: absoluteUrl(siteUrl, `${kind}/`),
        name: seoName(title, site.name),
        description,
        items: entries.map((entry) => ({
          url: absoluteUrl(siteUrl, `${kind}/${entry.slug}/`),
          name: entry.name,
        })),
        crumbs: [
          { url: `${siteUrl}/`, name: 'Home' },
          { url: absoluteUrl(siteUrl, `${kind}/`), name: titleCaseFirst(kind) },
        ],
      }),
    ],
  };
}

/**
 * View-model for the `/licenses/` index: every license some visible
 * record uses, grouped by family (permissive, copyleft, network
 * copyleft, other) from its SPDX id, most-used first inside a group.
 * Only terms with a detail page (count > 0) are listed, so every link
 * resolves. `overrides` work as on `getTaxonomyIndexSeo`.
 */
export function getLicenseIndexModel(site: DirectorySiteConfig, overrides: SeoOverrides = {}) {
  const plural = site.blueprintConfig?.labelPlural ?? itemLabelPlural();
  const terms = (site.taxonomy?.licenses ?? [])
    .map((term) => ({
      id: term.id,
      name: term.name,
      count: (term as { count?: number }).count ?? 0,
      description: term.description?.trim() || undefined,
      href: `/licenses/${term.id}/`,
    }))
    .filter((term) => term.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const groups = groupLicensesByFamily(terms);
  const siteUrl = siteUrlOf(site);
  const title =
    overrides.title?.trim() || seoTitle(`${titleCaseFirst(plural)} by License`, site.name);
  const description = seoDescription(
    overrides.description,
    `Browse ${plural} on ${site.name} by license — ${terms.length} ${
      terms.length === 1 ? 'license' : 'licenses'
    }, grouped into ${groups.map((group) => group.label.toLowerCase()).join(', ')}.`,
  );
  const crumbs = [
    { href: '/', name: 'Home' },
    { href: '/licenses/', name: 'Licenses' },
  ];
  const seo: PageSeo = {
    title,
    description,
    image: ogPath('default'),
    ...(terms.length === 0 ? { noindex: true, robots: NOINDEX_FOLLOW } : {}),
    jsonLd:
      terms.length === 0
        ? []
        : [
            ...collectionSchema({
              url: absoluteUrl(siteUrl, 'licenses/'),
              name: seoName(title, site.name),
              description,
              // In the order the page lists them: by family, then count.
              items: groups.flatMap((group) =>
                group.terms.map((term) => ({
                  url: absoluteUrl(siteUrl, `licenses/${term.id}/`),
                  name: term.name,
                })),
              ),
              crumbs: crumbs.map((c) => ({
                url: c.href === '/' ? `${siteUrl}/` : absoluteUrl(siteUrl, c.href.slice(1)),
                name: c.name,
              })),
            }),
          ],
  };
  return {
    /** The visible H1: the title without the site suffix. */
    heading: seoName(title, site.name),
    groups,
    total: terms.length,
    breadcrumbs: crumbs,
    seo,
  };
}

/**
 * SEO block for the static About page. `overrides` work as on the
 * other page models: the title verbatim, the JSON-LD following both.
 */
export function getAboutPageSeo(site: DirectorySiteConfig, overrides: SeoOverrides = {}): PageSeo {
  const siteUrl = siteUrlOf(site);
  const title = overrides.title?.trim() || seoTitle(`About ${site.name}`, site.name);
  const description = seoDescription(
    overrides.description,
    `About ${site.name}: ${site.tagline ?? site.description ?? 'a file-first knowledge site.'}`,
  );
  return {
    title,
    description,
    image: ogPath('default'),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': ['AboutPage', 'WebPage'],
        '@id': `${absoluteUrl(siteUrl, 'about/')}#page`,
        url: absoluteUrl(siteUrl, 'about/'),
        name: seoName(title, site.name),
        description,
      },
      breadcrumbs(siteUrl, [
        { path: '', name: 'Home' },
        { path: 'about/', name: 'About' },
      ]),
    ],
  };
}

// ── ProjectCard view-model ──────────────────────────────────────────

/**
 * The raw shapes `ProjectCard` has historically been asked to render:
 * a slim index record (browse/home lists), a full `Resource` (a
 * project or resource sidecar), a full `ProjectRecord`, or the
 * index-projected `IndexProjectRecord`. `buildProjectCardModel`
 * absorbs all four so the component itself never branches on `kind`.
 */
export type CardRecord = IndexRecord | Resource | ProjectRecord | IndexProjectRecord;

export interface ProjectCardModel {
  name: string;
  slug?: string;
  description: string;
  initials: string;
  avatarUrl?: string;
  repoHref?: string;
  owner?: string;
  repo?: string;
  /** True when repoHref+owner+repo all resolved — the card renders
   *  as an `<article>` with a stretched title link. */
  isArticle: boolean;
  stars?: number;
  starsLabel: string | null;
  hasStars: boolean;
  pushedAt?: string | null;
  updatedLabel: string | null;
  hasUpdated: boolean;
  stackIds: string[];
  /** First 4 stack ids — what the card footer actually renders. */
  visibleStacks: string[];
  /** `stackIds.length - visibleStacks.length`. */
  stackOverflow: number;
  hasStacks: boolean;
  /**
   * The `card.signals` row (license, platforms, reviewed, replaces), in
   * render order. Empty unless the site turns signals on. Optional so
   * hand-built models (adapters written before signals) still type-check.
   */
  signals?: CardSignal[];
  /** The last update is older than `card.staleAfterDays`. */
  isStale?: boolean;
}

/** Display options for `buildProjectCardModel`. Omitted: the site's `card` config. */
export interface ProjectCardModelOptions {
  card?: CardDisplayConfig;
  names?: {
    platforms?: ReadonlyArray<{ id: string; name: string }>;
    subjects?: ReadonlyArray<{ id: string; name: string }>;
  };
  /** Clock for the staleness check (tests). */
  now?: number;
}

/** Explicit overrides for record-derived `ProjectCardModel` fields.
 *  Adapters that only have a lightweight shape (e.g. `CollectionEntry`)
 *  pass these instead of a `record`; explicit values always win over
 *  whatever the record would have derived. */
export interface ProjectCardModelOverrides {
  logoUrl?: string;
  description?: string;
  name?: string;
  slug?: string;
  repoUrl?: string;
  stars?: number;
  pushedAt?: string | null;
  stack?: string;
}

/**
 * Build the presentation-ready model for `ProjectCard` — every
 * branch/cast/format call that used to live in the component's
 * frontmatter, extracted verbatim. Registry UI reads `model.*` and
 * does no derivation of its own (see `v1-architecture.md` §7-14).
 */
export function buildProjectCardModel(
  record?: CardRecord,
  overrides: ProjectCardModelOverrides = {},
  options: ProjectCardModelOptions = {},
): ProjectCardModel {
  const card = options.card ?? siteCardConfig;
  const {
    logoUrl: logoUrlProp,
    description: descriptionProp,
    name: nameProp,
    slug: slugProp,
    repoUrl: repoUrlProp,
    stars: starsProp,
    pushedAt: pushedAtProp,
    stack: stackProp,
  } = overrides;

  const isProject = record?.kind === 'project';
  const name =
    nameProp ??
    (record
      ? record.kind === 'resource'
        ? (record as { title: string }).title
        : (record as { name: string }).name
      : '');
  const slug = slugProp ?? (record as { slug?: string } | undefined)?.slug;
  const repoHref =
    repoUrlProp ??
    (isProject
      ? (record as { repoUrl?: string }).repoUrl
      : (record as { links?: { github?: string } } | undefined)?.links?.github);

  const { owner, repo } = getOwnerAndRepoFromRepoUrl(repoHref ?? '');
  // The record's own logo first. The GitHub owner's avatar is only a
  // fallback, and `card.ownerAvatar: false` turns it off: for many
  // repositories it is a personal photo or GitHub's generated
  // placeholder, which says nothing about the app. The card then shows
  // its initials tile.
  const avatarUrl =
    logoUrlProp ??
    (isProject ? (record as { logoUrl?: string }).logoUrl : undefined) ??
    (card.ownerAvatar === false ? undefined : getOwnerAvatarUrl(owner, 80)) ??
    undefined;

  const initials = nameInitials(name);

  // Trimmed on a word boundary before the two-line clamp gets to it: a
  // CSS clamp cuts at whatever character the box runs out of room on,
  // which is what produced "…and multi-", "…and retrieval", "…an" across
  // a grid.
  const description = truncateWords(
    descriptionProp ?? (record as { description?: string } | undefined)?.description ?? '',
  );

  const stars =
    starsProp ??
    (isProject ? (record as { github?: { stars?: number } }).github?.stars : undefined);
  const pushedAt =
    pushedAtProp ??
    (isProject
      ? (record as { github?: { pushedAt?: string | null } }).github?.pushedAt
      : (record as { publishedAt?: string | null } | undefined)?.publishedAt);
  const stackIds = stackProp
    ? [stackProp]
    : isProject
      ? projectStackIds(record as { stack?: string; stacks?: string[] })
      : [];

  const starsLabel = formatStars(stars);
  const updatedLabel = formatRelative(pushedAt);

  const hasStars = starsLabel !== null && typeof stars === 'number' && stars > 0;
  // `card.updated`: every card (default), only stale ones, or none.
  const updatedState = cardUpdatedState(pushedAt, card, options.now);
  const hasUpdated = updatedState.show;
  const signals = record
    ? cardSignals(record as Parameters<typeof cardSignals>[0], card, options.names ?? siteCardNames)
    : [];

  // `<a>`-in-`<a>` is invalid HTML, and the `owner/repo` line is its own
  // link to the repository — so any card that shows one renders as an
  // `<article>` whose title link is stretched over the whole card.
  const isArticle = Boolean(repoHref && owner && repo);

  const visibleStacks = stackIds.slice(0, 4);
  const stackOverflow = stackIds.length - visibleStacks.length;
  const hasStacks = visibleStacks.length > 0;

  return {
    name,
    slug,
    description,
    initials,
    avatarUrl,
    repoHref,
    owner: owner ?? undefined,
    repo: repo ?? undefined,
    isArticle,
    stars,
    starsLabel,
    hasStars,
    pushedAt,
    updatedLabel,
    hasUpdated,
    isStale: updatedState.stale,
    signals,
    stackIds,
    visibleStacks,
    stackOverflow,
    hasStacks,
  };
}

export type DirectoryIndexModel = ReturnType<typeof getDirectoryIndexModel>;
export type DirectoryHomeModel = ReturnType<typeof getHomePageModel>;
export type SubmissionPageModel = ReturnType<typeof getSubmissionPageModel>;
export type ContributorsPageModel = ReturnType<typeof getContributorsPageModel>;
export type RecordDetailModel = NonNullable<ReturnType<typeof getRecordDetailModel>>;
export type TaxonomyPageModel = ReturnType<typeof getTaxonomyPageModel>;
export type { IndexFilters };

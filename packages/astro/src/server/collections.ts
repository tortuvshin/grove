import type {
  Collection,
  CollectionEntry,
  CollectionSourceRecord,
  ListingIndexPolicy,
} from '@grove-dev/core';
import {
  collectionIndexable,
  collectionSchema,
  faqSchema,
  findRelated,
  hasEditorialBody,
  isComparisonHub,
  isHandPicked,
  NOINDEX_FOLLOW,
  runCollection,
  toCollectionEntries,
} from '@grove-dev/core';
import {
  absoluteUrl,
  ogPath,
  type PageSeo,
  type SeoOverrides,
  seoDescription,
  seoName,
  seoTitle,
  titleCaseFirst,
} from './seo.js';

// Collection YAML loading lives in @grove-dev/core (it also feeds the
// sitemap and OG-image pipelines there); re-exported for page code.
export { loadCollections } from '@grove-dev/core';

interface RouteHint {
  routeSlug?: string;
  blueprintConfig?: { routeSlug?: string };
  /** `card.ownerAvatar: false` keeps the GitHub owner avatar off every entry. */
  card?: { ownerAvatar?: boolean };
}

/**
 * Map a list of full records (shape produced by `records.json`) to
 * the lightweight `CollectionEntry` shape consumed by `runCollection`.
 *
 * The projection itself is `toCollectionEntries` in `@grove-dev/core` —
 * shared with the OG-image pipeline so both count a collection the same
 * way. This wrapper only resolves the directory route slug from the
 * site payload, so an entry's `url` points at the consumer's detail page,
 * and applies `card.ownerAvatar`: with `false`, an entry's `avatarUrl` is
 * the record's own logo or nothing (components show initials).
 */
export function recordsToCollectionEntries(
  records: CollectionSourceRecord[],
  site: RouteHint,
): CollectionEntry[] {
  const routeSlug = site.routeSlug ?? site.blueprintConfig?.routeSlug ?? 'projects';
  return toCollectionEntries(records, {
    routeSlug,
    ...(site.card?.ownerAvatar === false ? { ownerAvatar: false } : {}),
  });
}

// ── Collection view-models ──────────────────────────────────────
//
// A Collection is a curated or generated grouping of records
// (see `@grove-dev/core`'s `runCollection` engine). These view-models
// produce the input the `CollectionPage`, `CollectionIndex`, and
// `CollectionTeaser` components consume.

/**
 * What a reader comes to a collection for, from its definition:
 * `alternatives` — a comparison hub (a `subject` or `query.relatedTo`);
 * `curated` — a hand-picked list, or one with curator notes;
 * `live` — rules over the directory, re-ranked as it changes.
 */
export type CollectionIntent = 'alternatives' | 'curated' | 'live';

export function collectionIntent(
  collection: Collection,
  members: CollectionEntry[],
): CollectionIntent {
  if (isComparisonHub(collection)) return 'alternatives';
  if (isHandPicked(collection) || members.some((entry) => Boolean(entry.note))) return 'curated';
  return 'live';
}

export interface CollectionPageModel {
  collection: {
    slug: string;
    title: string;
    description: string;
    kind: 'curated' | 'generated';
    /** Reader intent: alternatives, a curated list or a live view. */
    intent: CollectionIntent;
    selectionNote?: string;
    introduction?: string;
    lastReviewedAt?: string;
    /** Path of the Markdown body; render it with `getCollectionBodyHtml`. */
    content?: string;
  };
  /** Questions rendered on the page and emitted as `FAQPage` JSON-LD. */
  faq: Array<{ q: string; a: string }>;
  total: number;
  isEmpty: boolean;
  entries: CollectionEntry[];
  /** Complete head block: honors the collection's `seo.title`,
   *  `seo.description`, and `seo.index` overrides. Pass to BaseLayout. */
  seo: PageSeo;
  related: Array<{ slug: string; title: string; url: string }>;
  /** Home › Collections › this page: the visible trail, same as the JSON-LD. */
  breadcrumbs: Array<{ href: string; name: string }>;
}

export interface CollectionIndexModel {
  total: number;
  collections: Array<{
    slug: string;
    title: string;
    description: string;
    kind: 'curated' | 'generated';
    /** Reader intent: alternatives, a curated list or a live view. */
    intent: CollectionIntent;
    count: number;
    url: string;
  }>;
  /** Head block for the /collections/ index — present when the caller
   *  passes a site config. */
  seo?: PageSeo;
}

export interface CollectionTeaserModel {
  total: number;
  collections: CollectionIndexModel['collections'];
}

export function getCollectionPageModel(
  collection: Collection,
  entries: CollectionEntry[],
  allCollections: Collection[],
  site?: {
    name?: string;
    url?: string;
    siteUrl?: string;
    blueprintConfig?: { labelPlural?: string };
    /** `seo.collectionIndexPolicy` is read from here. */
    seo?: { collectionIndexPolicy?: string };
  },
): CollectionPageModel {
  const result = runCollection(collection, entries);
  // Related comparison pages: shared facets, subjects or member
  // categories; only collections whose page is indexed.
  const related = findRelated(collection, allCollections, 4, {
    entries,
    members: (c) => resolved(c, entries).entries,
    isEligible: (c) => collectionPageIndexable(c, entries, site?.seo?.collectionIndexPolicy),
  }).map((c) => ({
    slug: c.slug,
    title: c.title,
    url: `/collections/${c.slug}/`,
  }));
  const siteUrl = (site?.siteUrl ?? site?.url ?? 'https://example.com').replace(/\/$/, '');
  const siteName = site?.name ?? '';
  const plural = site?.blueprintConfig?.labelPlural ?? 'items';
  const pageUrl = absoluteUrl(siteUrl, `collections/${collection.slug}/`);
  // The curator's `seo.title` / `seo.description` overrides win
  // verbatim; the fallback pattern advertises the list size.
  const title =
    collection.seo?.title?.trim() ||
    seoTitle(`${collection.title} — ${result.entries.length} ${plural}`, siteName);
  const description = seoDescription(collection.seo?.description, collection.description);
  // One trail for the visible breadcrumb and the BreadcrumbList.
  const breadcrumbs = [
    { href: '/', name: 'Home' },
    { href: '/collections/', name: 'Collections' },
    { href: `/collections/${collection.slug}/`, name: collection.title },
  ];
  // CollectionPage + ItemList + BreadcrumbList. The page renders every
  // entry, so the ItemList names every entry, in the same order. The
  // page's name and description are its title (without the site
  // suffix) and its meta description: one name per page.
  const jsonLd = collectionSchema({
    url: pageUrl,
    name: seoName(title, siteName),
    description,
    siteUrl,
    items: result.entries.map((entry) => ({
      url: entry.url.startsWith('http') ? entry.url : absoluteUrl(siteUrl, entry.url),
      name: entry.title,
      // The curator's note is what the page shows for a hand-picked
      // entry, so it is what the markup describes it with too.
      ...(entry.note || entry.description ? { description: entry.note ?? entry.description } : {}),
    })),
    totalItems: result.entries.length,
    crumbs: breadcrumbs.map((crumb) => ({
      url: absoluteUrl(siteUrl, crumb.href),
      name: crumb.name,
    })),
  });
  const faq = collection.faq ?? [];
  if (faq.length > 0) {
    jsonLd.push(
      faqSchema({
        url: pageUrl,
        items: faq.map((item) => ({ question: item.q, answer: item.a })),
      }),
    );
  }
  // A collection marked `seo.index: false` renders `noindex,follow`: it is
  // left out of the index, but the records it links to still are not.
  // `seo.collectionIndexPolicy: 'editorial'` also noindexes (with
  // `follow`) a non-empty collection that has no intro or body.
  const optedOut = collection.seo?.index === false;
  const excludedByPolicy =
    collection.seo?.index !== false &&
    !result.isEmpty &&
    !collectionIndexable(
      {
        introduction: collection.editorial?.introduction,
        hasBody: hasEditorialBody(collection.content),
        seoIndex: collection.seo?.index,
        entryCount: result.entries.length,
      },
      site?.seo?.collectionIndexPolicy as ListingIndexPolicy | undefined,
    );
  const seo: PageSeo = {
    title,
    description,
    image: ogPath('collection', collection.slug),
    ...(siteName ? { imageAlt: `${collection.title} — ${siteName}` } : {}),
    jsonLd: jsonLd as unknown as Record<string, unknown>[],
    // An empty collection has nothing to rank for; it also stays out of
    // the sitemap (see `prepareDirectory`).
    noindex: optedOut || result.isEmpty || excludedByPolicy,
    ...(optedOut || excludedByPolicy ? { robots: NOINDEX_FOLLOW } : {}),
  };
  return {
    collection: {
      slug: collection.slug,
      title: collection.title,
      description: collection.description,
      kind: collection.kind,
      intent: collectionIntent(collection, result.entries),
      selectionNote: collection.editorial?.selectionNote,
      introduction: collection.editorial?.introduction,
      lastReviewedAt: collection.editorial?.lastReviewedAt,
      content: collection.content,
    },
    faq,
    total: result.entries.length,
    isEmpty: result.isEmpty,
    entries: result.entries,
    related,
    breadcrumbs,
    seo,
  };
}

export function getCollectionIndexModel(
  collections: Collection[],
  entries: CollectionEntry[],
  site?: {
    name?: string;
    url?: string;
    siteUrl?: string;
    blueprintConfig?: { labelPlural?: string };
  },
  overrides: SeoOverrides = {},
): CollectionIndexModel {
  const rows = collections.map((c) => {
    const result = runCollection(c, entries);
    return {
      slug: c.slug,
      title: c.title,
      description: c.description,
      kind: c.kind,
      intent: collectionIntent(c, result.entries),
      count: result.entries.length,
      url: `/collections/${c.slug}/`,
    };
  });
  let seo: PageSeo | undefined;
  if (site) {
    const siteUrl = (site.siteUrl ?? site.url ?? 'https://example.com').replace(/\/$/, '');
    const siteName = site.name ?? '';
    const plural = site.blueprintConfig?.labelPlural ?? 'items';
    // `overrides.title` is the full `<title>`, verbatim.
    const title =
      overrides.title?.trim() ||
      seoTitle(`Curated Collections of ${titleCaseFirst(plural)}`, siteName);
    // Reader words only: what the lists are for, not how they are built.
    const present = new Set(rows.map((row) => row.intent));
    const kinds = [
      present.has('alternatives') ? 'side-by-side alternatives' : null,
      present.has('curated') ? 'hand-picked shortlists' : null,
      present.has('live') ? 'live rankings' : null,
    ].filter((kind): kind is string => kind !== null);
    const kindsText =
      kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds[0];
    const description = seoDescription(
      overrides.description,
      `${rows.length} ${rows.length === 1 ? 'collection' : 'collections'} of ${plural} on ${siteName || 'this site'}${kindsText ? `: ${kindsText}` : ''}.`,
    );
    seo = {
      title,
      description,
      image: ogPath('default'),
      jsonLd: collectionSchema({
        url: absoluteUrl(siteUrl, 'collections/'),
        name: seoName(title, siteName),
        description,
        items: rows.map((row) => ({
          url: absoluteUrl(siteUrl, row.url),
          name: row.title,
          ...(row.description ? { description: row.description } : {}),
        })),
        crumbs: [
          { url: `${siteUrl}/`, name: 'Home' },
          { url: absoluteUrl(siteUrl, 'collections/'), name: 'Collections' },
        ],
      }) as unknown as Record<string, unknown>[],
    };
  }
  return {
    total: collections.length,
    collections: rows,
    ...(seo ? { seo } : {}),
  };
}

export function getCollectionTeaserModel(
  collections: Collection[],
  entries: CollectionEntry[],
  limit = 3,
): CollectionTeaserModel {
  const full = getCollectionIndexModel(collections, entries);
  return {
    total: full.total,
    collections: full.collections.slice(0, limit),
  };
}

/**
 * Reverse lookup — given a record, return the slugs of every
 * curated collection that includes it. Walks each collection's
 * query + ranking once, applies the same filter the collection
 * page uses, and returns the collection slugs that contain the
 * target record. Used by the detail page's sidebar to show
 * "Also in" / "Collection membership" links.
 *
 * The returned array includes `{slug, title}` pairs so the
 * sidebar can render both the link target and a user-facing
 * label without re-loading the collection YAML.
 */
export function findCollectionsFor(
  target: {
    slug?: string;
    stack?: string;
    stacks?: string[];
    platforms?: string[];
    licenses?: string[];
    category?: string;
    visibility?: string;
    status?: string;
  },
  collections: Collection[],
  entries: CollectionEntry[],
): { slug: string; title: string; url: string }[] {
  if (!target.slug) return [];
  const result: { slug: string; title: string; url: string }[] = [];
  for (const collection of collections) {
    const filtered = runCollection(collection, entries).entries;
    if (filtered.some((entry) => entry.slug === target.slug)) {
      result.push({
        slug: collection.slug,
        title: collection.title,
        url: `/collections/${collection.slug}/`,
      });
    }
  }
  return result;
}

// ── Record context: relations, related records, membership ──────

const RELATION_LABELS: Record<string, string> = {
  'alternative-to': 'Alternative to',
};

export interface RecordContextSubject {
  id: string;
  name: string;
  /** The subject's own page (e.g. the vendor's), when the vocabulary has one. */
  url?: string;
}

export interface RecordContextModel {
  /** The record's relations, resolved against the subject vocabulary. */
  relations: Array<{
    type: string;
    /** Human label for the relation type, e.g. "Alternative to". */
    label: string;
    subject: RecordContextSubject;
    note?: string;
    evidence?: { type: string; url?: string; quote?: string; checkedAt?: string };
    /** The collection that declares `subject: <id>`, if there is one. */
    hub?: { title: string; url: string };
  }>;
  /** Other visible records that share one of the record's subjects. */
  relatedRecords: Array<{
    subject: RecordContextSubject;
    label: string;
    hub?: { title: string; url: string };
    records: Array<{ slug: string; title: string; url: string; description: string }>;
  }>;
  /**
   * Records like this one by category, stack, tags and platforms — set
   * only when the record's evidenced relations yield fewer than four
   * related records. Separate from `relatedRecords`, which are siblings
   * by subject.
   */
  similarRecords?: {
    /** "More Notes apps" / "More Flutter apps". */
    label: string;
    records: Array<{ slug: string; title: string; url: string; description: string }>;
  };
  /** Collections whose resolved entries include the record. */
  collectionMembership: Array<{
    slug: string;
    title: string;
    url: string;
    /** The collection page is indexable — show "Featured in" chips only for these. */
    indexable: boolean;
    /** `hub` for a comparison hub (a collection with a subject), else `list`. */
    kind: 'hub' | 'list';
  }>;
}

interface RecordContextInput {
  collections: Collection[];
  entries: CollectionEntry[];
  /** `site-config.json` → `taxonomy.subjects`. */
  subjects?: Array<{ id: string; name: string; url?: unknown }>;
  /** Cap on related records listed per subject (default 6). */
  relatedLimit?: number;
  /** `site-config.json` → `taxonomy`: names for the similar-records label. */
  taxonomy?: {
    categories?: Array<{ id: string; name: string }>;
    stacks?: Array<{ id: string; name: string }>;
  };
  /** Plural item noun for the similar-records label (default "items"). */
  plural?: string;
  /** `seo.collectionIndexPolicy` — decides each membership's `indexable`. */
  collectionIndexPolicy?: string;
  /**
   * Extra filter on similar records: return `false` for a slug the page
   * should not link to (e.g. one the site's record index policy keeps
   * out). Hidden and `seo.index: false` records are always left out.
   */
  isRelatedEligible?: (slug: string) => boolean;
}

/** Records a page lists before similar records are added. */
const SIMILAR_THRESHOLD = 4;
const SIMILAR_LIMIT = 6;

/** 32-bit FNV-1a: a stable tie-break that favours no record by its stars or name. */
function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

interface SimilarSource {
  slug: string;
  category?: string | undefined;
  stack?: string | undefined;
  tags?: string[] | undefined;
  platforms?: string[] | undefined;
}

/**
 * Records like `source`, best first, ranked by what they share: tags
 * first (what the software does), then stack and platforms (what it is
 * built with and runs on), then category. A record must share at least
 * two tags, one tag plus the category or stack, or both the category
 * and the stack; weaker matches are left out rather than padding the
 * list, so a page may show fewer than the limit, or none. Ties break on
 * an FNV-1a hash of the two slugs: the order is stable and independent
 * of popularity.
 */
export function pickSimilarRecords(
  source: SimilarSource,
  entries: CollectionEntry[],
  options: { exclude?: Set<string>; limit?: number; eligible?: (slug: string) => boolean } = {},
): CollectionEntry[] {
  const tags = new Set((source.tags ?? []).map((t) => t.toLowerCase()));
  const platforms = new Set(source.platforms ?? []);
  const scored: Array<{
    entry: CollectionEntry;
    tags: number;
    build: number;
    category: number;
    tie: number;
  }> = [];
  for (const entry of entries) {
    if (entry.slug === source.slug || entry.noindex) continue;
    if (options.exclude?.has(entry.slug)) continue;
    if (options.eligible && !options.eligible(entry.slug)) continue;
    const sharedTags = Math.min(
      3,
      (entry.tags ?? []).filter((t) => tags.has(t.toLowerCase())).length,
    );
    const sameStack = Boolean(source.stack && entry.stack === source.stack);
    const sameCategory = Boolean(source.category && entry.category === source.category);
    const sharedPlatforms = (entry.platform ?? []).filter((p) => platforms.has(p)).length;
    const strong =
      sharedTags >= 2 ||
      (sharedTags === 1 && (sameCategory || sameStack)) ||
      (sameCategory && sameStack);
    if (!strong) continue;
    scored.push({
      entry,
      tags: sharedTags,
      build: (sameStack ? 2 : 0) + 0.5 * Math.min(3, sharedPlatforms),
      category: sameCategory ? 1 : 0,
      tie: fnv1a(`${source.slug}\u0000${entry.slug}`),
    });
  }
  scored.sort(
    (a, b) =>
      b.tags - a.tags ||
      b.build - a.build ||
      b.category - a.category ||
      a.tie - b.tie ||
      (a.entry.slug < b.entry.slug ? -1 : 1),
  );
  return scored.slice(0, options.limit ?? SIMILAR_LIMIT).map((item) => item.entry);
}

/**
 * A detail page is rendered once per record, and each render needs every
 * collection resolved. Cache the resolved slug sets per entry stream so a
 * 100-record, 20-collection site runs 20 collections, not 2,000.
 */
const membershipCache = new WeakMap<
  CollectionEntry[],
  Map<Collection, { entries: CollectionEntry[]; slugs: Set<string> }>
>();

function resolved(collection: Collection, entries: CollectionEntry[]) {
  let byCollection = membershipCache.get(entries);
  if (!byCollection) {
    byCollection = new Map();
    membershipCache.set(entries, byCollection);
  }
  let hit = byCollection.get(collection);
  if (!hit) {
    const members = runCollection(collection, entries).entries;
    hit = { entries: members, slugs: new Set(members.map((entry) => entry.slug)) };
    byCollection.set(collection, hit);
  }
  return hit;
}

function membersOf(collection: Collection, entries: CollectionEntry[]): Set<string> {
  return resolved(collection, entries).slugs;
}

/**
 * Everything a record page links *out* to: the subjects it relates to
 * (and the hub collection for each), sibling records that share a
 * subject, and the collections it appears in. Pure — the caller passes
 * the collections, the entry stream and the subject vocabulary.
 */
export function getRecordContextModel(
  record: {
    slug: string;
    category?: string | undefined;
    stack?: string | undefined;
    stacks?: string[] | undefined;
    tags?: string[] | undefined;
    platforms?: string[] | undefined;
    relations?: Array<{
      type: string;
      to: string;
      note?: string | undefined;
      evidence?:
        | {
            type: string;
            url?: string | undefined;
            quote?: string | undefined;
            checkedAt?: string | undefined;
          }
        | undefined;
    }>;
  },
  input: RecordContextInput,
): RecordContextModel {
  const { collections, entries } = input;
  const limit = input.relatedLimit ?? 6;
  const subjects = new Map(
    (input.subjects ?? []).map((subject) => [
      subject.id,
      {
        id: subject.id,
        name: subject.name,
        ...(typeof subject.url === 'string' ? { url: subject.url } : {}),
      } satisfies RecordContextSubject,
    ]),
  );
  const hubFor = (subjectId: string) => {
    const hub = collections.find((collection) => collection.subject === subjectId);
    return hub ? { title: hub.title, url: `/collections/${hub.slug}/` } : undefined;
  };

  const relations: RecordContextModel['relations'] = [];
  const relatedRecords: RecordContextModel['relatedRecords'] = [];
  const seenSubjects = new Set<string>();
  /** Records reached through a relation that carries evidence. */
  const evidencedRelated = new Set<string>();
  for (const relation of record.relations ?? []) {
    const subject = subjects.get(relation.to);
    if (!subject) continue;
    const label = RELATION_LABELS[relation.type] ?? relation.type;
    const hub = hubFor(subject.id);
    const evidence = relation.evidence
      ? {
          type: relation.evidence.type,
          ...(relation.evidence.url ? { url: relation.evidence.url } : {}),
          ...(relation.evidence.quote ? { quote: relation.evidence.quote } : {}),
          ...(relation.evidence.checkedAt ? { checkedAt: relation.evidence.checkedAt } : {}),
        }
      : undefined;
    relations.push({
      type: relation.type,
      label,
      subject,
      ...(relation.note ? { note: relation.note } : {}),
      ...(evidence ? { evidence } : {}),
      ...(hub ? { hub } : {}),
    });

    const key = `${relation.type}:${subject.id}`;
    if (seenSubjects.has(key)) continue;
    seenSubjects.add(key);
    const siblings = entries
      .filter(
        (entry) =>
          entry.slug !== record.slug &&
          (entry.relations ?? []).some((r) => r.to === subject.id && r.type === relation.type),
      )
      .sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))
      .slice(0, limit)
      .map((entry) => ({
        slug: entry.slug,
        title: entry.title,
        url: entry.url,
        description: entry.description,
      }));
    if (siblings.length > 0) {
      relatedRecords.push({ subject, label, ...(hub ? { hub } : {}), records: siblings });
      if (relation.evidence) for (const s of siblings) evidencedRelated.add(s.slug);
    }
  }

  const collectionMembership = collections
    .filter((collection) => membersOf(collection, entries).has(record.slug))
    .map((collection) => ({
      slug: collection.slug,
      title: collection.title,
      url: `/collections/${collection.slug}/`,
      indexable: collectionPageIndexable(collection, entries, input.collectionIndexPolicy),
      kind: isComparisonHub(collection) ? ('hub' as const) : ('list' as const),
    }));

  // Too few evidenced siblings to lead anywhere: add records like this
  // one by category and stack, so no page is a dead end.
  let similarRecords: RecordContextModel['similarRecords'];
  if (evidencedRelated.size < SIMILAR_THRESHOLD) {
    const self = entries.find((entry) => entry.slug === record.slug);
    const source: SimilarSource = {
      slug: record.slug,
      category: record.category ?? self?.category,
      stack: record.stack ?? record.stacks?.[0] ?? self?.stack,
      tags: record.tags ?? self?.tags,
      platforms: record.platforms ?? self?.platform,
    };
    const picks = pickSimilarRecords(source, entries, {
      exclude: new Set(relatedRecords.flatMap((group) => group.records.map((r) => r.slug))),
      ...(input.isRelatedEligible ? { eligible: input.isRelatedEligible } : {}),
    });
    if (picks.length > 0) {
      const nameOf = (list: Array<{ id: string; name: string }> | undefined, id: string) =>
        list?.find((term) => term.id === id)?.name ?? id;
      const plural = input.plural ?? 'items';
      const sameCategory = picks.filter(
        (p) => source.category && p.category === source.category,
      ).length;
      const label =
        source.category && (sameCategory >= 3 || !source.stack)
          ? `More ${nameOf(input.taxonomy?.categories, source.category)} ${plural}`
          : source.stack
            ? `More ${nameOf(input.taxonomy?.stacks, source.stack)} ${plural}`
            : `Similar ${plural}`;
      similarRecords = {
        label,
        records: picks.map((entry) => ({
          slug: entry.slug,
          title: entry.title,
          url: entry.url,
          description: entry.description,
        })),
      };
    }
  }

  return {
    relations,
    relatedRecords,
    ...(similarRecords ? { similarRecords } : {}),
    collectionMembership,
  };
}

/** Same rule the collection page applies to its own robots meta. */
function collectionPageIndexable(
  collection: Collection,
  entries: CollectionEntry[],
  policy: string | undefined,
): boolean {
  if (collection.seo?.index === false) return false;
  const count = membersOf(collection, entries).size;
  if (count === 0) return false;
  return collectionIndexable(
    {
      introduction: collection.editorial?.introduction,
      hasBody: hasEditorialBody(collection.content),
      seoIndex: collection.seo?.index,
      entryCount: count,
    },
    policy as ListingIndexPolicy | undefined,
  );
}

// ── Collection tiles ────────────────────────────────────────────

/** One collection as a card: what the index and "related" rows render. */
export interface CollectionTile {
  slug: string;
  url: string;
  title: string;
  /** First sentence of the editorial introduction, else the description. */
  takeaway: string;
  /** True when a curator wrote a note for at least one entry. */
  editorial: boolean;
  kind: 'curated' | 'generated';
  /** Reader intent — the index groups tiles by it. */
  intent: CollectionIntent;
  count: number;
  countLabel: string;
  /** Up to eight entries with an image, in collection order. */
  faces: Array<{ title: string; avatarUrl?: string }>;
  /** First entries, for "Includes …" lines and quick picks. */
  examples: Array<{
    slug: string;
    title: string;
    url: string;
    note?: string;
    avatarUrl?: string;
    stars?: number;
  }>;
  /** ISO date of the last editorial review, when the collection has one. */
  reviewedAt?: string;
  isEmpty: boolean;
}

function firstSentence(text: string | undefined): string | undefined {
  const clean = text?.trim().replace(/\s+/g, ' ');
  if (!clean) return undefined;
  const match = clean.match(/^.+?[.!?](?=\s|$)/);
  return match ? match[0] : clean;
}

/**
 * Cards for `collections`, in the order given. `countNoun` defaults to
 * the site's blueprint labels.
 */
export function getCollectionTiles(
  collections: Collection[],
  entries: CollectionEntry[],
  site?: { blueprintConfig?: { labelSingular?: string; labelPlural?: string } },
): CollectionTile[] {
  const singular = site?.blueprintConfig?.labelSingular ?? 'item';
  const plural = site?.blueprintConfig?.labelPlural ?? 'items';
  return collections.map((collection) => {
    const result = runCollection(collection, entries);
    const count = result.entries.length;
    return {
      slug: collection.slug,
      url: `/collections/${collection.slug}/`,
      title: collection.title,
      takeaway: firstSentence(collection.editorial?.introduction) ?? collection.description,
      editorial: result.entries.some((entry) => Boolean(entry.note)),
      kind: collection.kind,
      intent: collectionIntent(collection, result.entries),
      count,
      countLabel: `${count} ${count === 1 ? singular : plural}`,
      faces: result.entries
        .filter((entry) => entry.avatarUrl)
        .slice(0, 8)
        .map((entry) => ({ title: entry.title, avatarUrl: entry.avatarUrl })),
      examples: result.entries.slice(0, 4).map((entry) => ({
        slug: entry.slug,
        title: entry.title,
        url: entry.url,
        ...(entry.note ? { note: entry.note } : {}),
        ...(entry.avatarUrl ? { avatarUrl: entry.avatarUrl } : {}),
        ...(entry.stars !== undefined ? { stars: entry.stars } : {}),
      })),
      ...(collection.editorial?.lastReviewedAt
        ? { reviewedAt: collection.editorial.lastReviewedAt }
        : {}),
      isEmpty: result.isEmpty,
    };
  });
}

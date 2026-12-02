import type { Collection, CollectionEntry, CollectionQuery } from './collections.js';
import { isComparisonHub } from './collections.js';
import { runCollection } from './collector.js';

export interface FindRelatedOptions {
  /**
   * The entry stream. With it, collections whose members share most of
   * their categories are related too, and shared member tags break ties.
   */
  entries?: CollectionEntry[];
  /** Resolved members of a collection — pass a cached lookup to avoid re-running queries. */
  members?: (collection: Collection) => CollectionEntry[];
  /** Only collections this accepts are returned (e.g. indexable pages). */
  isEligible?: (collection: Collection) => boolean;
}

/** Share of member categories two collections must have in common. */
const CATEGORY_OVERLAP_MIN = 0.5;

/**
 * Collections to link from `target`'s page, best first.
 *
 * `target.related` (slugs, in order) replaces the computed list when set.
 * Otherwise a collection is related when it shares a query facet or a
 * subject with `target`, or — given `entries` — when at least half of
 * the smaller collection's member categories also appear in the other's.
 * Comparison hubs come before plain lists; then shared facets, shared
 * categories, and shared member tags decide; the slug settles any tie,
 * so the order never depends on file order.
 */
export function findRelated(
  target: Collection,
  all: Collection[],
  limit: number,
  options: FindRelatedOptions = {},
): Collection[] {
  const eligible = (c: Collection) =>
    c.slug !== target.slug && (options.isEligible ? options.isEligible(c) : true);

  const override = target.related;
  if (override && override.length > 0) {
    const bySlug = new Map(all.map((c) => [c.slug, c]));
    return [...new Set(override)]
      .map((slug) => bySlug.get(slug))
      .filter((c): c is Collection => Boolean(c) && eligible(c as Collection))
      .slice(0, limit);
  }

  const members =
    options.members ??
    (options.entries
      ? (c: Collection) => runCollection(c, options.entries as CollectionEntry[]).entries
      : undefined);
  const profile = (c: Collection) => {
    const list = members ? members(c) : [];
    return {
      categories: new Set(list.map((e) => e.category).filter((v): v is string => Boolean(v))),
      tags: new Set(list.flatMap((e) => e.tags ?? []).map((t) => t.toLowerCase())),
    };
  };

  const targetKeys = collectionKeys(target);
  const targetProfile = profile(target);
  return all
    .filter(eligible)
    .map((c) => {
      const keyOverlap = collectionKeys(c).filter((k) => targetKeys.includes(k)).length;
      const p = profile(c);
      const sharedCategories = [...p.categories].filter((v) =>
        targetProfile.categories.has(v),
      ).length;
      const smaller = Math.min(p.categories.size, targetProfile.categories.size);
      const categoryOverlap = smaller > 0 ? sharedCategories / smaller : 0;
      const tagOverlap = [...p.tags].filter((t) => targetProfile.tags.has(t)).length;
      return { c, keyOverlap, categoryOverlap, tagOverlap, hub: isComparisonHub(c) };
    })
    .filter((r) => r.keyOverlap > 0 || r.categoryOverlap >= CATEGORY_OVERLAP_MIN)
    .sort(
      (a, b) =>
        Number(b.hub) - Number(a.hub) ||
        b.keyOverlap - a.keyOverlap ||
        b.categoryOverlap - a.categoryOverlap ||
        b.tagOverlap - a.tagOverlap ||
        (a.c.slug < b.c.slug ? -1 : a.c.slug > b.c.slug ? 1 : 0),
    )
    .slice(0, limit)
    .map((r) => r.c);
}

/**
 * The facets two collections can share. Subjects count too — from the
 * collection's own `subject` and from `query.relatedTo` — so the hub for
 * one product links to a collection that also covers it.
 */
function collectionKeys(collection: Collection): string[] {
  const q: CollectionQuery = collection.query;
  const subjects = new Set([
    ...(collection.subject ? [collection.subject] : []),
    ...(q.relatedTo?.subjects ?? []),
  ]);
  return [
    ...(q.stacks ?? []).map((v) => `stack:${v}`),
    ...(q.platforms ?? []).map((v) => `platform:${v}`),
    ...(q.categories ?? []).map((v) => `category:${v}`),
    ...[...subjects].map((v) => `subject:${v}`),
  ];
}

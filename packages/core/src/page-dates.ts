/**
 * Page dates — when a record's detail page was published and when its
 * content last changed.
 *
 * One function for every output that states a page date: the sitemap
 * `lastmod`, the record JSON-LD and the dates printed on the page. They
 * read the same fields so they never disagree.
 *
 *   - `published` is `addedAt`, the day the record joined the directory.
 *   - `modified` is the latest of `updatedAt` (the last change to the
 *     page's text, notes, facts or outgoing links), `curation.reviewedAt`
 *     and `addedAt`.
 *
 * A date that does not parse is ignored. The upstream repository's push
 * date is never a page date: a commit to the project does not change
 * the page about it.
 */

export interface PageDateSource {
  addedAt?: string | null | undefined;
  updatedAt?: string | null | undefined;
  curation?: { reviewedAt?: string | null | undefined } | null | undefined;
}

export interface PageDates {
  /** `addedAt`, when it is a valid date. */
  published?: string;
  /** The latest valid date of `updatedAt`, `curation.reviewedAt` and `addedAt`. */
  modified?: string;
}

function valid(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Date.parse(value));
}

/** The latest of the given dates, as written; invalid or missing ones are skipped. */
export function latestDate(...values: Array<string | null | undefined>): string | undefined {
  let best: string | undefined;
  for (const value of values) {
    if (!valid(value)) continue;
    if (best === undefined || Date.parse(value) > Date.parse(best)) best = value;
  }
  return best;
}

export function pageDates(record: PageDateSource): PageDates {
  const published = valid(record.addedAt) ? record.addedAt : undefined;
  const modified = latestDate(record.updatedAt, record.curation?.reviewedAt, record.addedAt);
  return {
    ...(published ? { published } : {}),
    ...(modified ? { modified } : {}),
  };
}

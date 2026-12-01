import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { type GroveConfig, loadConfig } from './config.js';
import { totalPages } from './directory-search.js';
import { directoryRoute } from './routes.js';

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  /** Written when set. `buildSitemap` leaves it out: Google ignores it. */
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  /** Written when set. `buildSitemap` leaves it out: Google ignores it. */
  priority?: number;
}

export interface SitemapInput {
  siteUrl?: string;
  /** Build time. Never used as a `lastmod`: a date that moves on every
   *  deploy tells a crawler nothing, and teaches it to ignore the field. */
  generatedAt: string;
  items: Array<{
    slug: string;
    visibility?: string;
    /** @deprecated The upstream repository's activity is not a change to
     *  the page. Accepted for compatibility; no longer read. */
    lastCommitAt?: string | null;
    addedAt?: string | null;
    /** When a curator last reviewed the record (`curation.reviewedAt`). */
    reviewedAt?: string | null;
    /** `false` for a record page the index policy renders noindex —
     *  it is still counted for browse pagination but not listed. */
    index?: boolean;
  }>;
  indexSlug?: string;
  /** Collections to list under /collections/. Entries with `index: false`
   *  are noindex pages and are excluded. Passing the array (even empty)
   *  also emits the /collections/ index URL. */
  collections?: Array<{
    slug: string;
    index?: boolean;
    lastReviewedAt?: string;
  }>;
  /** Taxonomy route ids (matching the scaffold's getStaticPaths params).
   *  Emits /categories/, /stacks/ indexes plus each detail URL.
   *  Licenses have detail pages only (the scaffold has no licenses index). */
  taxonomies?: {
    categories?: string[];
    stacks?: string[];
    licenses?: string[];
  };
  /** Additional indexable static routes (site-relative, e.g. "about/").
   *  Defaults to the scaffold's about + contributors pages. Noindex
   *  routes (submit, 404, empty) must never be listed here. */
  staticPaths?: string[];
}

export interface SitemapResult {
  path: string;
  urlCount: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function entryToXml(entry: SitemapEntry): string {
  const lines: string[] = [`  <url>`, `    <loc>${escapeXml(entry.loc)}</loc>`];
  if (entry.lastmod) lines.push(`    <lastmod>${entry.lastmod}</lastmod>`);
  if (entry.changefreq) lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
  if (typeof entry.priority === 'number')
    lines.push(`    <priority>${entry.priority.toFixed(1)}</priority>`);
  lines.push(`  </url>`);
  return lines.join('\n');
}

export function buildSitemapXml(entries: SitemapEntry[]): string {
  const body = entries.map(entryToXml).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

/** The later of two ISO dates; either may be missing or unparseable. */
function latest(a: string | null | undefined, b: string | null | undefined): string | undefined {
  const time = (s: string | null | undefined) => (s ? Date.parse(s) : Number.NaN);
  const ta = time(a);
  const tb = time(b);
  if (Number.isNaN(ta)) return Number.isNaN(tb) ? undefined : (b ?? undefined);
  if (Number.isNaN(tb)) return a ?? undefined;
  return tb > ta ? (b ?? undefined) : (a ?? undefined);
}

/**
 * Build a sitemap from generated records data + Grove config.
 * Writes to public/sitemap.xml.
 *
 * Every loc ends with a trailing slash to match the canonical URLs the
 * pages emit (`build.format: 'directory'`) — a loc that disagrees with
 * the page's own canonical makes search engines pick one arbitrarily.
 *
 * A `lastmod` is written only where the files hold a real date: a
 * record's review or addition, a collection's review. Search engines
 * trust `lastmod` only on sites where it is consistently accurate, so
 * a page without such a date gets none rather than the build time.
 * `changefreq` and `priority` are not written: Google ignores both.
 */
export async function buildSitemap(
  input: SitemapInput,
  cwd = process.cwd(),
  config?: GroveConfig,
): Promise<SitemapResult> {
  const cfg = config ?? (await loadConfig(cwd));
  const siteUrl = (input.siteUrl ?? cfg.site.url ?? 'https://example.com').replace(/\/$/, '');
  const indexSlug = input.indexSlug ?? directoryRoute(cfg);
  const entries: SitemapEntry[] = [];
  const withDate = (loc: string, lastmod: string | undefined): SitemapEntry =>
    lastmod ? { loc, lastmod } : { loc };

  const listed = input.items.filter(
    (item) => item.visibility !== 'hide' && item.visibility !== 'remove',
  );
  const recordDate = (item: SitemapInput['items'][number]) => latest(item.reviewedAt, item.addedAt);
  // The home page and the browse pages list records; they change when a
  // record is added or reviewed, and not otherwise.
  const newestRecord = listed.reduce<string | undefined>(
    (acc, item) => latest(acc, recordDate(item)),
    undefined,
  );

  entries.push(withDate(`${siteUrl}/`, newestRecord));
  entries.push(withDate(`${siteUrl}/${indexSlug}/`, newestRecord));

  // Browse pages 2..n. They are prerendered documents, and on a large
  // directory they are the path a crawler takes to every record that
  // is not on page 1 — leaving them out is the one thing that would
  // make paginating them pointless.
  for (let page = 2; page <= totalPages(listed.length); page += 1) {
    entries.push(withDate(`${siteUrl}/${indexSlug}/page/${page}/`, newestRecord));
  }

  for (const item of listed) {
    if (item.index === false) continue;
    entries.push(withDate(`${siteUrl}/${indexSlug}/${item.slug}/`, recordDate(item)));
  }

  // Collections — the priority curated surface. Only indexable ones;
  // a collection with `seo.index: false` renders with noindex and must
  // not be advertised here.
  if (input.collections) {
    entries.push({ loc: `${siteUrl}/collections/` });
    for (const collection of input.collections) {
      if (collection.index === false) continue;
      entries.push(
        withDate(`${siteUrl}/collections/${collection.slug}/`, collection.lastReviewedAt),
      );
    }
  }

  // Taxonomy landing pages. Categories and stacks have index pages in
  // the scaffold; licenses only have detail pages.
  const tax = input.taxonomies;
  if (tax) {
    for (const facet of ['categories', 'stacks'] as const) {
      const ids = tax[facet];
      if (!ids?.length) continue;
      entries.push({ loc: `${siteUrl}/${facet}/` });
      for (const id of ids) entries.push({ loc: `${siteUrl}/${facet}/${id}/` });
    }
    for (const id of tax.licenses ?? []) entries.push({ loc: `${siteUrl}/licenses/${id}/` });
  }

  for (const path of input.staticPaths ?? ['about/', 'contributors/']) {
    entries.push({ loc: `${siteUrl}/${path.replace(/^\//, '')}` });
  }

  const xml = buildSitemapXml(entries);
  const publicDir = resolve(cwd, cfg.paths.publicDir);
  await mkdir(publicDir, { recursive: true });
  const path = join(publicDir, 'sitemap.xml');
  await writeFile(path, xml, 'utf8');
  return { path, urlCount: entries.length };
}

export interface SitemapSection {
  pages: string[];
  records: string[];
  collections: string[];
  taxonomies: string[];
}

export function buildSitemapIndex(baseUrl: string, sections: SitemapSection): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const subs: Array<[string, string[]]> = [
    ['pages', sections.pages],
    ['records', sections.records],
    ['collections', sections.collections],
    ['taxonomies', sections.taxonomies],
  ];
  // No `lastmod`: today's date on every build is not when a section changed.
  const body = subs
    .filter(([, urls]) => urls.length > 0)
    .map(([name]) => `<sitemap><loc>${escapeXml(base)}sitemaps/${name}.xml</loc></sitemap>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>`;
}

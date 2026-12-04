/**
 * SEO primitives — the ONE place page titles, meta descriptions, OG
 * image paths, and breadcrumb JSON-LD are shaped.
 *
 * Every page model funnels through `seoTitle` / `seoDescription`, so
 * the separator (` | ` before the site name, ` — ` inside the main
 * part), the length caps, and the truncation rules can never drift
 * between pages. The pure helpers take every input as an argument —
 * no generated-data imports — so they are unit-testable in isolation.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { breadcrumbSchema, type JsonLdNode } from '@grove-dev/core';

/** Everything a page passes to BaseLayout for its `<head>`. */
export interface PageSeo {
  title: string;
  description: string;
  /** Root-relative OG image (e.g. "/og/records/langchain.png"). */
  image?: string;
  imageAlt?: string;
  jsonLd?: Record<string, unknown>[];
  noindex?: boolean;
  /** Exact robots meta value, when it differs from the layout's
   *  `noindex` default — `noindex,follow` for a page the index policy
   *  excludes (see `seo.*IndexPolicy`). Pass to BaseLayout's `robots`. */
  robots?: string;
}

/** Google truncates titles around 60 chars; suffixing past ~65 only
 *  buys an ellipsis, so the suffix is skipped instead of clipped. */
const TITLE_SUFFIX_MAX = 65;
/** Meta descriptions display up to ~160 chars in search results. */
const DESCRIPTION_MAX = 160;

/**
 * Compose `<main> | <siteName>`. The suffix is dropped when the main
 * part already names the site (taxonomy titles end "... on {Site}")
 * or when appending it would push the title past the display cap —
 * a truncated site name is worse than none.
 */
export function seoTitle(main: string, siteName: string): string {
  const cleaned = main.trim();
  if (!cleaned) return siteName;
  if (!siteName || cleaned.includes(siteName)) return cleaned;
  const suffixed = `${cleaned} | ${siteName}`;
  return suffixed.length <= TITLE_SUFFIX_MAX ? suffixed : cleaned;
}

/**
 * The page's name without the site suffix: `seoTitle`'s inverse. JSON-LD
 * `name` uses it, so the structured data, the `<title>` and the visible
 * heading all carry one name for the page instead of three.
 */
export function seoName(title: string, siteName: string): string {
  const cleaned = title.trim();
  if (!siteName) return cleaned;
  for (const separator of [' | ', ' — ', ' - ', ' · ']) {
    const suffix = `${separator}${siteName}`;
    if (cleaned.endsWith(suffix) && cleaned.length > suffix.length) {
      return cleaned.slice(0, -suffix.length).trim();
    }
  }
  return cleaned;
}

/**
 * Title and description a page model accepts in place of its defaults.
 * `title` is the full `<title>` and is used verbatim (no site suffix is
 * added); `description` is normalized like any meta description. The
 * page's JSON-LD `name` and `description` follow whatever wins.
 */
export interface SeoOverrides {
  title?: string | undefined;
  description?: string | undefined;
}

/** A cut on a sentence end must keep at least this much of the text. */
const SENTENCE_CUT_MIN = 90;

/**
 * Normalize a meta description: prefer `raw`, fall back, collapse
 * whitespace, and keep it within ~160 chars. Too-long text ends on its
 * last full sentence that fits; only when no sentence ends late enough
 * is it cut on a word boundary with an ellipsis — a snippet that stops
 * mid-thought reads as broken.
 */
export function seoDescription(raw: string | undefined, fallback: string): string {
  const source = (raw ?? '').replace(/\s+/g, ' ').trim() || fallback.replace(/\s+/g, ' ').trim();
  if (source.length <= DESCRIPTION_MAX) return source;
  const sentenceEnd = Math.max(
    ...['. ', '! ', '? '].map((end) => source.lastIndexOf(end, DESCRIPTION_MAX - 1)),
  );
  if (sentenceEnd + 1 >= SENTENCE_CUT_MIN) return source.slice(0, sentenceEnd + 1);
  const cut = source.slice(0, DESCRIPTION_MAX - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`;
}

/** Capitalize the first character (for titles like "Browse Projects"). */
export function titleCaseFirst(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * Short record descriptor for `<Name> — <descriptor> | <Site>` titles.
 * Prefers the curator-written summary's first clause when it is short
 * enough to fit a title, then the description's; otherwise falls back
 * to the category label, or the item noun when there is none.
 */
export function recordSeoDescriptor(input: {
  summary?: string;
  description?: string;
  categoryLabel?: string;
  singular: string;
}): string {
  const firstClause = (text?: string) =>
    (text ?? '')
      .split(/[.!?\n]|\s[—–]\s/)[0]
      ?.replace(/\s+/g, ' ')
      .trim();
  // The short card description often has a usable first clause when the
  // summary's runs long.
  for (const clause of [firstClause(input.summary), firstClause(input.description)]) {
    if (clause && clause.length <= 45) return clause;
  }
  // Last resort: the category on its own ("Flip — Games"), never glued
  // to the item noun — "Games app" and "Open-source Games app" read as
  // broken, and not every directory lists open-source software.
  const category = input.categoryLabel?.trim();
  return category && category.toLowerCase() !== 'uncategorized'
    ? category
    : titleCaseFirst(input.singular);
}

export type OgKind =
  | 'home'
  | 'default'
  | 'record'
  | 'collection'
  | 'category'
  | 'stack'
  | 'license';

const OG_DIR: Record<OgKind, string> = {
  home: 'home.png',
  default: 'default.png',
  record: 'records',
  collection: 'collections',
  category: 'categories',
  stack: 'stacks',
  license: 'licenses',
};

/**
 * Resolve the OG image URL for a page. Returns the generated
 * `/og/...png` when the build pipeline produced it, otherwise the
 * site-wide `/og-image.svg` — so a failed or skipped OG build
 * degrades to the static default instead of a 404.
 */
export function ogPath(kind: OgKind, slug?: string, cwd = process.cwd()): string {
  const rel =
    kind === 'home' || kind === 'default'
      ? `og/${OG_DIR[kind]}`
      : slug
        ? `og/${OG_DIR[kind]}/${slug}.png`
        : 'og/default.png';
  if (existsSync(resolve(cwd, 'public', rel))) return `/${rel}`;
  // Per-page image missing — try the generated default before the SVG.
  if (rel !== 'og/default.png' && existsSync(resolve(cwd, 'public', 'og/default.png'))) {
    return '/og/default.png';
  }
  return '/og-image.svg';
}

/** Join a site-relative path onto the site URL (trailing-slash safe). */
export function absoluteUrl(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

/**
 * BreadcrumbList JSON-LD from site-relative paths. Wraps core's
 * `breadcrumbSchema` so pages pass paths, not absolute URLs.
 */
export function breadcrumbs(
  siteUrl: string,
  crumbs: Array<{ path: string; name: string }>,
  options: { id?: string } = {},
): JsonLdNode {
  return breadcrumbSchema(
    crumbs.map((c) => ({
      url: absoluteUrl(siteUrl, c.path.endsWith('/') || c.path === '' ? c.path : `${c.path}/`),
      name: c.name,
    })),
    options,
  );
}

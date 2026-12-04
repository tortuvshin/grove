/**
 * Crawl smoke test over a built Grove site (`dist/`).
 *
 * Lighthouse (`grove audit`) runs page by page, so it cannot see problems
 * that only exist *across* pages. `checkBuiltSite` reads every built HTML
 * file and reports:
 *
 *   - a missing or empty `<title>` / meta description on an indexable page
 *   - two indexable pages sharing a `<title>` or a meta description
 *   - a canonical that is missing, duplicated, or points somewhere other
 *     than the page's own URL on the site URL
 *   - a `noindex` page the sitemap lists, or an indexable page it leaves
 *     out — the two must agree
 *   - a `noindex` page inside the Pagefind index (`data-pagefind-body`),
 *     unless the index policy excluded it (those stay findable on-site)
 *   - a record, collection or taxonomy page whose robots meta disagrees
 *     with `seo.*IndexPolicy`; a policy-excluded page must say exactly
 *     `noindex,follow`
 *   - a page without the parameter-URL robots script
 *     (`data-grove-param-robots`)
 *   - an indexable record page without its ItemPage and SoftwareSourceCode
 *     nodes, a record node typed SoftwareApplication, or record JSON-LD
 *     outside the SoftwareSourceCode allowlist
 *   - a retired brand name (`seo.retiredBrands`) in a title,
 *     `og:site_name` or visible page text
 *   - an internal link or form that lands on a redirect: a slashless
 *     `/apps` or `/apps?tag=x` for the built `/apps/`, a redirect stub,
 *     or a `_redirects` source. Each one costs a crawler a hop, and a
 *     host that answers with a temporary redirect leaves the variant URL
 *     in search results.
 *   - a link from an indexable page to a path with no built page, file
 *     or redirect behind it (error), or to a hidden record (warning)
 *
 * Over-long titles and descriptions are warnings: search engines truncate
 * them, nothing breaks. So are a description clipped with an ellipsis
 * and an H1 that is a repository slug — copy a reader sees as broken.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { loadCollections } from './collections-io.js';
import {
  collectionIndexable,
  hasEditorialBody,
  type ListingIndexPolicy,
  type RecordIndexPolicy,
  recordIndexable,
  recordIndexInput,
  taxonomyTermIndexable,
} from './index-policy.js';
import { SOFTWARE_SOURCE_CODE_FIELDS } from './page-document.js';

export interface BuiltSiteCheckOptions {
  /** Project root. Default: `process.cwd()`. */
  root?: string;
  /** Built site. Default: `dist`. */
  distDir?: string;
  /** Where `site-config.json` and `records.full.json` live. Default: `data/generated`. */
  generatedDir?: string;
  /** Brand names that must not appear on the site any more. */
  retiredBrands?: string[];
  /** Title length that triggers a warning. Default: 65. */
  titleMax?: number;
  /** Description length that triggers a warning. Default: 160. */
  descriptionMax?: number;
}

export interface BuiltSiteCheckResult {
  errors: string[];
  warnings: string[];
  indexable: number;
  noindex: number;
  /** Pages the index policy excluded (noindex,follow, still on-site). */
  policyNoindex: number;
  /** Pages checked against the index policy, by type. */
  checked: Record<string, number>;
}

type Expected = 'index' | 'policy-noindex' | 'noindex';
interface Expectation {
  type: string;
  why: string;
  expected: Expected;
  /** A record whose visibility is `hide` or `remove`. */
  hidden?: boolean;
}

interface GeneratedSiteConfig {
  siteUrl?: string;
  seo?: {
    recordIndexPolicy?: RecordIndexPolicy;
    collectionIndexPolicy?: ListingIndexPolicy;
    taxonomyIndexPolicy?: ListingIndexPolicy;
    taxonomyMinCount?: number;
  };
  blueprintConfig?: { routeSlug?: string };
  taxonomy?: Record<string, Array<{ id: string; count?: number; description?: string }>>;
}

interface GeneratedRecordLite {
  slug: string;
  content?: string;
  visibility?: string;
  health?: { visibility?: string };
  curation?: { reviewed?: boolean };
  seo?: { index?: boolean };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function decode(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function walk(dir: string): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return walk(path);
      return path.endsWith('.html') ? [path] : [];
    });
}

function jsonLdNodes(head: string): Record<string, unknown>[] {
  return [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      try {
        const parsed = JSON.parse(m[1] ?? '');
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return [];
      }
    },
  );
}

const typesOf = (node: Record<string, unknown> | undefined): string[] =>
  [node?.['@type']].flat().filter((t): t is string => typeof t === 'string');

export async function checkBuiltSite(
  options: BuiltSiteCheckOptions = {},
): Promise<BuiltSiteCheckResult> {
  const root = options.root ?? process.cwd();
  const dist = resolve(root, options.distDir ?? 'dist');
  const generated = resolve(root, options.generatedDir ?? 'data/generated');
  const titleMax = options.titleMax ?? 65;
  const descriptionMax = options.descriptionMax ?? 160;
  const retired = (options.retiredBrands ?? [])
    .filter((b) => b.trim())
    .map((b) => ({ name: b, re: new RegExp(`\\b${escapeRegExp(b)}\\b`) }));

  const errors: string[] = [];
  const warnings: string[] = [];
  const result = (): BuiltSiteCheckResult => ({
    errors,
    warnings,
    indexable: indexable.length,
    noindex: noindexCount,
    policyNoindex,
    checked,
  });
  const indexable: string[] = [];
  let noindexCount = 0;
  let policyNoindex = 0;
  const checked: Record<string, number> = {};

  if (!existsSync(dist)) {
    errors.push(`${options.distDir ?? 'dist'}/ does not exist — build the site first`);
    return result();
  }
  const siteConfigPath = join(generated, 'site-config.json');
  if (!existsSync(siteConfigPath)) {
    errors.push(`${siteConfigPath} is missing — run \`grove check\` or the build first`);
    return result();
  }
  const site = JSON.parse(readFileSync(siteConfigPath, 'utf8')) as GeneratedSiteConfig;
  const siteUrl = site.siteUrl?.replace(/\/$/, '');
  if (!siteUrl) {
    errors.push('site.url is not set — canonicals and the sitemap cannot be checked');
    return result();
  }
  const routeSlug = site.blueprintConfig?.routeSlug ?? 'projects';

  // ── What each page type should say, from the data ───────────────
  const expectations = new Map<string, Expectation>();
  const recordsPath = join(generated, 'records.full.json');
  const records: GeneratedRecordLite[] = existsSync(recordsPath)
    ? ((JSON.parse(readFileSync(recordsPath, 'utf8')) as { records?: GeneratedRecordLite[] })
        .records ?? [])
    : [];
  const recordPolicy = site.seo?.recordIndexPolicy ?? 'all';
  for (const record of records) {
    const visibility = record.health?.visibility ?? record.visibility;
    const hidden = visibility === 'hide' || visibility === 'remove';
    const body = record.content
      ? hasEditorialBody(record.content, [resolve(root, record.content)])
      : false;
    const reviewed = record.curation?.reviewed === true;
    const index = recordIndexable(recordIndexInput(record, body), recordPolicy);
    expectations.set(`/${routeSlug}/${record.slug}/`, {
      type: 'record',
      why: hidden
        ? `hidden (${visibility})`
        : index
          ? 'meets policy'
          : record.seo?.index === false
            ? 'seo.index: false'
            : `${recordPolicy}: ${body ? 'body' : 'no body'}, ${reviewed ? 'reviewed' : 'not reviewed'}`,
      expected: hidden ? 'noindex' : index ? 'index' : 'policy-noindex',
      ...(hidden ? { hidden } : {}),
    });
  }

  const collectionPolicy = site.seo?.collectionIndexPolicy ?? 'all';
  for (const collection of await loadCollections(root)) {
    const hasBody = collection.content
      ? hasEditorialBody(collection.content, [resolve(root, collection.content)])
      : false;
    // Entry count is read from the page's ItemList below; assume one here.
    const index = collectionIndexable(
      {
        introduction: collection.editorial?.introduction,
        hasBody,
        seoIndex: collection.seo?.index,
        entryCount: 1,
      },
      collectionPolicy,
    );
    expectations.set(`/collections/${collection.slug}/`, {
      type: 'collection',
      why:
        collection.seo?.index === false
          ? 'seo.index: false'
          : index
            ? 'meets policy'
            : `${collectionPolicy}: no introduction`,
      expected: collection.seo?.index === false ? 'noindex' : index ? 'index' : 'policy-noindex',
    });
  }

  const taxonomyPolicy = site.seo?.taxonomyIndexPolicy ?? 'all';
  for (const kind of ['categories', 'stacks', 'licenses']) {
    for (const term of site.taxonomy?.[kind] ?? []) {
      const count = term.count ?? 0;
      // A term no record uses gets no page at all.
      if (count === 0) continue;
      const minCount = site.seo?.taxonomyMinCount ?? 1;
      const index = taxonomyTermIndexable(
        { count, description: term.description, minCount },
        taxonomyPolicy,
      );
      expectations.set(`/${kind}/${term.id}/`, {
        type: kind,
        why: index
          ? 'meets policy'
          : count < minCount
            ? `taxonomyMinCount: ${count} < ${minCount}`
            : `${taxonomyPolicy}: no description`,
        expected: index ? 'index' : 'policy-noindex',
      });
    }
  }

  // ── The sitemap: the data's second opinion ──────────────────────
  const sitemapFiles = readdirSync(dist).filter((name) => /^sitemap.*\.xml$/.test(name));
  const listed = new Set(
    sitemapFiles.flatMap((name) =>
      [...readFileSync(join(dist, name), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) =>
        decode(m[1] ?? '').replace(/\/$/, ''),
      ),
    ),
  );
  const inSitemap = (path: string) => listed.has(`${siteUrl}${path}`.replace(/\/$/, ''));

  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  const built = new Set<string>();
  const stubs = new Set<string>();
  /** Built page path → its robots meta value (`''` when it has none). */
  const robotsByPath = new Map<string, string>();
  /** Internal link target path → pages that link to it (first few kept). */
  const links = new Map<string, { count: number; from: string[] }>();
  /** The same, counting only links from indexable pages. */
  const indexableLinks = new Map<string, { count: number; from: string[] }>();
  const addLink = (
    map: Map<string, { count: number; from: string[] }>,
    target: string,
    from: string,
  ) => {
    const entry = map.get(target) ?? { count: 0, from: [] };
    entry.count += 1;
    if (entry.from.length < 3 && !entry.from.includes(from)) entry.from.push(from);
    map.set(target, entry);
  };

  for (const file of walk(dist)) {
    const html = readFileSync(file, 'utf8');
    const head = html.slice(0, html.indexOf('</head>') + 1 || html.length);
    const rel = relative(dist, file).split(sep).join('/');
    const path =
      rel === 'index.html'
        ? '/'
        : `/${rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel}`;

    // Redirect stubs carry a meta refresh and nothing to index.
    if (/http-equiv="refresh"/i.test(head)) {
      stubs.add(path);
      continue;
    }
    built.add(path);
    const targets = internalLinkPaths(html, siteUrl);
    for (const target of targets) addLink(links, target, path);

    const title = decode(head.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '');
    const description = decode(
      head.match(/<meta name="description" content="([^"]*)"/i)?.[1] ?? '',
    );
    const canonicals = [...head.matchAll(/<link rel="canonical" href="([^"]*)"/gi)].map(
      (m) => m[1] ?? '',
    );
    const robots = head.match(/<meta name="robots" content="([^"]*)"/i)?.[1] ?? '';
    const siteName = decode(
      head.match(/<meta property="og:site_name" content="([^"]*)"/i)?.[1] ?? '',
    );
    const noindex = /noindex/i.test(robots);
    const expectation = expectations.get(path);
    robotsByPath.set(path, robots);
    if (!noindex) for (const target of targets) addLink(indexableLinks, target, path);

    // Every page rendered through the Seo layout has a canonical.
    if (canonicals.length > 0 && !/data-grove-param-robots/.test(html)) {
      errors.push(`${path}: no parameter-URL robots script (data-grove-param-robots)`);
    }

    if (expectation) {
      checked[expectation.type] = (checked[expectation.type] ?? 0) + 1;
      const itemCount = jsonLdNodes(head).find((n) =>
        typesOf(n).includes('ItemList'),
      )?.numberOfItems;
      const empty = expectation.type === 'collection' && itemCount === 0;
      if (expectation.expected === 'index' && noindex && !empty) {
        errors.push(`${path}: noindex (${robots}), but the policy indexes it (${expectation.why})`);
      } else if (expectation.expected !== 'index' && !noindex) {
        errors.push(`${path}: indexable, but expected noindex (${expectation.why})`);
      } else if (expectation.expected === 'policy-noindex' && robots !== 'noindex,follow') {
        errors.push(
          `${path}: excluded by policy (${expectation.why}), robots must be "noindex,follow", got "${robots}"`,
        );
      }
    }

    if (expectation?.type === 'record' && expectation.expected === 'index') {
      const nodes = jsonLdNodes(head);
      const code = nodes.find((n) => typesOf(n).includes('SoftwareSourceCode'));
      if (!nodes.some((n) => typesOf(n).includes('ItemPage'))) {
        errors.push(`${path}: no ItemPage JSON-LD`);
      }
      if (!code) {
        errors.push(`${path}: no SoftwareSourceCode JSON-LD`);
      } else {
        if (typesOf(code).includes('SoftwareApplication')) {
          errors.push(
            `${path}: record JSON-LD is typed SoftwareApplication — it needs an offer or rating the directory cannot vouch for`,
          );
        }
        const allowed = new Set<string>(SOFTWARE_SOURCE_CODE_FIELDS);
        const extra = Object.keys(code).filter((key) => !allowed.has(key));
        if (extra.length) errors.push(`${path}: unverified JSON-LD field(s): ${extra.join(', ')}`);
      }
    }

    if (noindex) {
      noindexCount += 1;
      if (inSitemap(path)) errors.push(`${path}: noindex, but listed in the sitemap`);
      if (expectation?.expected === 'policy-noindex') policyNoindex += 1;
      else if (/data-pagefind-body/.test(html)) {
        errors.push(`${path}: noindex, but in the search index`);
      }
      continue;
    }

    if (!title) errors.push(`${path}: missing <title>`);
    if (!description) errors.push(`${path}: missing meta description`);
    if (retired.length) {
      const visibleText = html
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
        .replace(/<[^>]+>/g, ' ');
      for (const { name, re } of retired) {
        if (re.test(title)) errors.push(`${path}: retired brand "${name}" in <title>`);
        else if (re.test(siteName)) errors.push(`${path}: retired brand "${name}" in og:site_name`);
        else if (re.test(visibleText)) errors.push(`${path}: retired brand "${name}" in page text`);
      }
    }

    if (canonicals.length !== 1) {
      errors.push(`${path}: expected 1 canonical, found ${canonicals.length}`);
    } else if (canonicals[0]?.replace(/\/$/, '') !== `${siteUrl}${path}`.replace(/\/$/, '')) {
      errors.push(`${path}: canonical points to ${canonicals[0]}`);
    }

    if (title.length > titleMax) warnings.push(`${path}: title is ${title.length} chars`);
    if (description.length > descriptionMax + 1) {
      warnings.push(`${path}: description is ${description.length} chars`);
    } else if (description.endsWith('…')) {
      // `seoDescription` clipped the source copy mid-sentence. The fix is
      // shorter source copy (a record's `seo.description`), not a wider cap.
      warnings.push(`${path}: description is clipped — shorten its source copy`);
    }
    // An H1 that is a repository slug ("my-cool_app") means the record
    // has no `name` and the page shows its file name to readers.
    const h1 = decode(
      (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').replace(/<[^>]+>/g, '').trim(),
    );
    if (/^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(h1)) {
      warnings.push(`${path}: H1 "${h1}" looks like a repository slug — set the record's name`);
    }

    indexable.push(path);
    if (title) titles.set(title, [...(titles.get(title) ?? []), path]);
    if (description)
      descriptions.set(description, [...(descriptions.get(description) ?? []), path]);
  }

  for (const [title, paths] of titles) {
    if (paths.length > 1) errors.push(`duplicate <title> "${title}": ${paths.join(', ')}`);
  }
  for (const [description, paths] of descriptions) {
    if (paths.length > 1) {
      errors.push(`duplicate description "${description.slice(0, 60)}…": ${paths.join(', ')}`);
    }
  }

  if (sitemapFiles.length === 0) errors.push('no sitemap*.xml in the built site');
  for (const path of indexable) {
    if (!inSitemap(path)) errors.push(`${path}: indexable but not in the sitemap`);
  }
  for (const [path, expectation] of expectations) {
    if (expectation.expected === 'index' && !built.has(path)) {
      errors.push(`${path}: indexable by policy, but not built`);
    }
  }

  // ── Links that land on a redirect ───────────────────────────────
  const { sources: redirectSources, patterns: redirectPatterns } = readRedirectRules(dist);
  for (const [target, { count, from }] of links) {
    const where = `${count} link(s), e.g. from ${from.join(', ')}`;
    if (redirectSources.has(target)) {
      errors.push(`link to ${target} hits a _redirects rule — link the destination (${where})`);
    } else if (stubs.has(target) || stubs.has(`${target}/`)) {
      errors.push(`link to ${target} hits a redirect page — link the destination (${where})`);
    } else if (!target.endsWith('/') && built.has(`${target}/`)) {
      errors.push(`link to ${target} redirects to ${target}/ — add the trailing slash (${where})`);
    }
  }

  // ── Links from indexable pages that lead nowhere useful ─────────
  // A link to a path with no page, file or redirect behind it is a 404
  // for every reader and crawler that follows it. A link to a hidden
  // record points at a page the directory itself has withdrawn. Links to
  // `noindex,follow` pages (policy-excluded taxonomy terms, collections)
  // are fine: those pages exist and pass their links on.
  const hiddenRecords = new Set(
    [...expectations].filter(([, expectation]) => expectation.hidden).map(([path]) => path),
  );
  const resolves = (target: string) =>
    built.has(target) ||
    built.has(`${target}/`) ||
    stubs.has(target) ||
    stubs.has(`${target}/`) ||
    redirectSources.has(target) ||
    redirectPatterns.some((pattern) => pattern.test(target)) ||
    existsInDist(dist, target);
  for (const [target, { from }] of indexableLinks) {
    const sources = [...from].sort().join(', ');
    const record = hiddenRecords.has(target) ? target : `${target}/`;
    if (hiddenRecords.has(record)) {
      const robots = robotsByPath.get(record);
      warnings.push(
        `link to hidden record ${record}${robots ? ` (${robots})` : ''} from indexable page(s) ${sources} — drop the link or list the record again`,
      );
    } else if (!resolves(target)) {
      errors.push(
        `link to ${target} from indexable page(s) ${sources} leads nowhere — no page, file or redirect is built there`,
      );
    }
  }

  return result();
}

/** A built file at `target` (an asset, a feed, a page in a non-slash format). */
function existsInDist(dist: string, target: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(target);
  } catch {
    return false;
  }
  const file = join(dist, path);
  if (!file.startsWith(dist)) return false;
  return [file, `${file}.html`, join(file, 'index.html')].some(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

/**
 * Paths of the internal `<a href>` and `<form action>` targets in a page,
 * without query or fragment. Script and style bodies are skipped: their
 * strings are not links a crawler follows.
 */
function internalLinkPaths(html: string, siteUrl: string): string[] {
  const markup = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
  const origin = siteUrl.replace(/\/$/, '');
  const paths: string[] = [];
  for (const m of markup.matchAll(/<(?:a|form)\b[^>]*?\s(?:href|action)="([^"]*)"/gi)) {
    let url = decode(m[1] ?? '');
    if (url.startsWith(origin)) url = url.slice(origin.length) || '/';
    if (!url.startsWith('/') || url.startsWith('//')) continue;
    const path = url.split(/[?#]/)[0] ?? '';
    if (path) paths.push(path);
  }
  return paths;
}

/**
 * Source paths of the host's `_redirects` file, when the build has one:
 * exact sources, and the splat (`*`) / placeholder (`:name`) sources as
 * patterns.
 */
function readRedirectRules(dist: string): { sources: Set<string>; patterns: RegExp[] } {
  const file = join(dist, '_redirects');
  if (!existsSync(file)) return { sources: new Set(), patterns: [] };
  const all = readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/)[0] ?? '')
    .filter((source) => source.startsWith('/'));
  const dynamic = (source: string) => source.includes('*') || source.includes(':');
  return {
    sources: new Set(all.filter((source) => !dynamic(source))),
    patterns: all.filter(dynamic).map(
      (source) =>
        new RegExp(
          `^${source
            .split('/')
            .map((part) =>
              part === '*' ? '.*' : part.startsWith(':') ? '[^/]+' : escapeRegExp(part),
            )
            .join('/')}$`,
        ),
    ),
  };
}

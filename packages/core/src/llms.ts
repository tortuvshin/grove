import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { type GroveConfig, loadConfig } from './config.js';
import { directoryRoute } from './routes.js';

export interface LlmsRecordInput {
  slug: string;
  name: string;
  description?: string;
  category?: string;
  stack?: string;
  /** @deprecated Not written: a star count changes daily and would change the file with it. */
  stars?: number;
  visibility?: string;
  detail?: string;
  homepageUrl?: string;
  repoUrl?: string;
  license?: string;
  lastCommitAt?: string | null;
  addedAt?: string | null;
  /** `false` for a record kept out of the index (`seo.index: false`). */
  index?: boolean;
}

/** A record the llms files list: visible and not kept out of the index. */
function listed(record: LlmsRecordInput): boolean {
  return record.visibility !== 'hide' && record.visibility !== 'remove' && record.index !== false;
}

/** A collection page `llms.txt` links to. */
export interface LlmsCollectionInput {
  slug: string;
  title: string;
  description?: string;
  /** A comparison hub (a collection with a `subject`). Hubs are listed first. */
  hub?: boolean;
  /** `false` for a collection kept out of the index (or empty). */
  index?: boolean;
}

/** A category page `llms.txt` links to. */
export interface LlmsCategoryInput {
  id: string;
  name: string;
  description?: string;
  /** Records in the category; a category with none has no page. */
  count?: number;
  /** `false` for a category the taxonomy index policy keeps out. */
  index?: boolean;
}

/** A link in the `## About` section. `url` may be site-relative. */
export interface LlmsLink {
  title: string;
  url: string;
  description?: string;
}

export interface LlmsInput {
  siteUrl?: string;
  /**
   * @deprecated Ignored. The files carry no build timestamp, so the same
   * input always produces the same bytes.
   */
  generatedAt?: string;
  records: LlmsRecordInput[];
  collections?: LlmsCollectionInput[];
  categories?: LlmsCategoryInput[];
  /** About, community and contributing links. Default: the site's
   *  `seo.staticPaths` pages. */
  about?: LlmsLink[];
}

export interface LlmsResult {
  txtPath: string;
  fullPath: string;
  indexed: number;
}

const BLUEPRINT_PLURAL: Record<string, string> = {
  'project-directory': 'Projects',
  'resource-hub': 'Resources',
  'ecosystem-map': 'Entities',
};

function pluralLabel(config: GroveConfig): string {
  const label = config.labels.plural ?? BLUEPRINT_PLURAL[config.blueprint] ?? 'Items';
  return label.replace(/^./, (value) => value.toUpperCase());
}

function truncate(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').slice(0, max);
}

/** One line of text: whitespace collapsed. */
function oneLine(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * An absolute URL with a trailing slash for a site path (`apps/x`,
 * `/about/`). A path with a file extension (`llms-full.txt`) keeps none.
 */
function pageUrl(siteUrl: string, path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!clean) return `${siteUrl}/`;
  return /\.[a-z0-9]+$/i.test(clean) ? `${siteUrl}/${clean}` : `${siteUrl}/${clean}/`;
}

function compareTitles(a: string, b: string): number {
  return a.localeCompare(b, 'en') || (a < b ? -1 : a > b ? 1 : 0);
}

function linkLine(title: string, url: string, description?: string): string {
  const text = oneLine(description);
  return `- [${oneLine(title)}](${url})${text ? `: ${text}` : ''}`;
}

/** `about/` → "About", `open-source/` → "Open source". */
export function staticPageTitle(path: string): string {
  const segments = path.replace(/^\/+|\/+$/g, '').split('/');
  const last = segments[segments.length - 1] ?? '';
  const words = last.replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Home';
}

function buildIndexLine(record: LlmsRecordInput, siteUrl: string, indexSlug: string): string {
  const desc = truncate(record.description ?? '', 120);
  const cat = record.category ?? '—';
  const stack = record.stack ?? '—';
  const url = pageUrl(siteUrl, `${indexSlug}/${record.slug}`);
  return `- [${record.name}](${url}) — ${cat} · ${stack} — ${desc}`;
}

function buildDetailSection(record: LlmsRecordInput, siteUrl: string, indexSlug: string): string {
  const lines: string[] = [
    `### ${record.name}`,
    '',
    record.description ? `${record.description}` : '',
    '',
    `- slug: ${record.slug}`,
    `- category: ${record.category ?? '—'}`,
    `- stack: ${record.stack ?? '—'}`,
    record.license ? `- license: ${record.license}` : '',
    record.repoUrl ? `- repo: ${record.repoUrl}` : '',
    record.homepageUrl ? `- homepage: ${record.homepageUrl}` : '',
    `- url: ${pageUrl(siteUrl, `${indexSlug}/${record.slug}`)}`,
    record.lastCommitAt ? `- lastCommit: ${record.lastCommitAt.slice(0, 10)}` : '',
    record.addedAt ? `- added: ${record.addedAt.slice(0, 10)}` : '',
  ].filter(Boolean);
  if (record.detail) {
    lines.push('', '#### Detail', '', record.detail);
  }
  return lines.join('\n');
}

/**
 * `llms.txt`: what the site is, then links an assistant can follow —
 * comparison hubs and other collections, categories, and the about
 * pages. Every link is absolute; the text holds no build timestamp or
 * star counts, so it changes only when the content does.
 */
export function buildLlmsTxt(input: LlmsInput, config: GroveConfig): string {
  const siteUrl = (input.siteUrl ?? config.site.url ?? '').replace(/\/$/, '');
  const indexSlug = directoryRoute(config);
  const visible = input.records.filter(listed);
  const plural = pluralLabel(config).toLowerCase();
  const description = oneLine(config.site.description ?? config.site.tagline);

  const lines: string[] = [`# ${config.site.name}`, ''];
  if (description) lines.push(`> ${description}`, '');
  lines.push(
    `${config.site.name} lists ${visible.length} ${plural} at ${pageUrl(siteUrl, indexSlug)}. Each one has its own page; ${pageUrl(siteUrl, 'llms-full.txt')} holds the details of every listed record. Cite the record pages.`,
  );

  const collections = (input.collections ?? []).filter((c) => c.index !== false);
  if (collections.length > 0) {
    const ordered = [...collections].sort(
      (a, b) =>
        Number(Boolean(b.hub)) - Number(Boolean(a.hub)) ||
        compareTitles(a.title, b.title) ||
        compareTitles(a.slug, b.slug),
    );
    lines.push('', '## Collections', '');
    for (const c of ordered) {
      lines.push(linkLine(c.title, pageUrl(siteUrl, `collections/${c.slug}`), c.description));
    }
  }

  const categories = (input.categories ?? []).filter(
    (c) => c.index !== false && (c.count === undefined || c.count > 0),
  );
  if (categories.length > 0) {
    lines.push('', '## Categories', '');
    for (const c of categories) {
      lines.push(linkLine(c.name, pageUrl(siteUrl, `categories/${c.id}`), c.description));
    }
  }

  const about: LlmsLink[] =
    input.about ??
    (config.seo?.staticPaths ?? []).map((path) => ({ title: staticPageTitle(path), url: path }));
  if (about.length > 0) {
    lines.push('', '## About', '');
    for (const link of about) {
      lines.push(linkLine(link.title, pageUrl(siteUrl, link.url), link.description));
    }
  }
  return `${lines.join('\n')}\n`;
}

export interface LlmsFullSite {
  name: string;
  url: string;
  description: string;
}

export interface LlmsFullRecord {
  url: string;
  title: string;
  description: string;
  stack?: string;
  license?: string;
}

interface LlmsFullCatalogInput {
  site: LlmsFullSite;
  records: LlmsFullRecord[];
  taxonomies: Array<{ url: string; title: string; description?: string }>;
  updatedAt: string;
}

export function buildLlmsFullTxt(input: LlmsInput, config: GroveConfig): string;
export function buildLlmsFullTxt(input: LlmsFullCatalogInput): string;
export function buildLlmsFullTxt(
  input: LlmsInput | LlmsFullCatalogInput,
  config?: GroveConfig,
): string {
  // Discriminate on input shape rather than `config` presence: a caller that
  // mistakenly passes a catalog-shaped input alongside a config would otherwise
  // be routed into the legacy path and crash on missing legacy fields.
  if (!('taxonomies' in input)) {
    const legacyInput = input as LlmsInput;
    const siteUrl = (legacyInput.siteUrl ?? config?.site.url ?? '').replace(/\/$/, '');
    const indexSlug = config ? directoryRoute(config) : 'items';
    const visible = legacyInput.records.filter(listed);
    const plural = config ? pluralLabel(config) : 'Records';
    const index = visible.map((record) => buildIndexLine(record, siteUrl, indexSlug)).join('\n');
    const sections = visible
      .map((record) => buildDetailSection(record, siteUrl, indexSlug))
      .join('\n\n');
    return [
      `# ${config?.site.name ?? legacyInput.siteUrl ?? 'Directory'} — full directory`,
      '',
      // Count the listed records — the same number llms.txt states. No
      // build timestamp: the same input always produces the same file.
      `> ${visible.length} ${plural.toLowerCase()} listed at ${pageUrl(siteUrl, indexSlug)}.`,
      '',
      'Each section below mirrors one record detail page.',
      '',
      '## Index',
      '',
      index,
      '',
      sections ? `## ${plural}` : '',
      '',
      sections,
      '',
    ].join('\n');
  }

  const catalogInput = input as LlmsFullCatalogInput;
  const lines: string[] = [];
  lines.push(`# ${catalogInput.site.name} — full catalog`);
  lines.push('');
  lines.push(`> ${catalogInput.site.description}`);
  lines.push(`Updated: ${catalogInput.updatedAt}`);
  lines.push('');
  lines.push(`Site: ${catalogInput.site.url}`);
  lines.push('');
  lines.push('## Taxonomies');
  for (const taxonomy of catalogInput.taxonomies) {
    lines.push(`### ${taxonomy.title}`);
    lines.push('');
    if (taxonomy.description) lines.push(taxonomy.description);
    lines.push(`URL: ${taxonomy.url}`);
    lines.push('');
  }
  lines.push('## Records');
  for (const record of catalogInput.records) {
    lines.push(`### ${record.title}`);
    lines.push('');
    lines.push(record.description);
    if (record.stack) lines.push(`Stack: ${record.stack}`);
    if (record.license) lines.push(`License: ${record.license}`);
    lines.push(`URL: ${record.url}`);
    lines.push('');
  }
  return lines.join('\n');
}

export async function buildLlmsFiles(
  input: LlmsInput,
  cwd = process.cwd(),
  config?: GroveConfig,
): Promise<LlmsResult> {
  const cfg = config ?? (await loadConfig(cwd));
  const publicDir = resolve(cwd, cfg.paths.publicDir);
  await mkdir(publicDir, { recursive: true });
  const txtPath = join(publicDir, 'llms.txt');
  const fullPath = join(publicDir, 'llms-full.txt');
  await writeFile(txtPath, buildLlmsTxt(input, cfg), 'utf8');
  await writeFile(fullPath, buildLlmsFullTxt(input, cfg), 'utf8');
  return {
    txtPath,
    fullPath,
    indexed: input.records.filter(listed).length,
  };
}

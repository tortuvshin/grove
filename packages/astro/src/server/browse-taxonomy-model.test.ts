/**
 * Real-module tests for the browse and taxonomy options:
 * `browse.defaultSort` (cards and ItemList JSON-LD in one order),
 * `seo.taxonomyMinCount`, the visible breadcrumb a taxonomy model
 * returns, and the `/licenses/` index model.
 */
import { describe, expect, it, vi } from 'vitest';

function indexRecord(
  slug: string,
  options: { reviewed: boolean; stars: number; pushedAt: string; licenses?: string[] },
) {
  return {
    kind: 'project',
    slug,
    name: slug,
    description: `${slug} description`,
    category: 'tools',
    tags: [],
    stack: 'python',
    stacks: ['python'],
    platforms: ['linux'],
    licenses: options.licenses ?? [],
    projectType: 'real-app',
    bestFor: [],
    whyListed: [],
    caveats: [],
    links: {},
    relations: [],
    distribution: { channels: [] },
    source: { type: 'manual' },
    curation: { reviewed: options.reviewed, labels: [], lenses: [] },
    visibility: 'keep',
    github: { stars: options.stars, pushedAt: options.pushedAt },
  };
}

const records = [
  indexRecord('fresh-unreviewed', {
    reviewed: false,
    stars: 10,
    pushedAt: '2026-11-30T00:00:00Z',
    licenses: ['mit'],
  }),
  indexRecord('old-reviewed', {
    reviewed: true,
    stars: 5,
    pushedAt: '2024-01-01T00:00:00Z',
    licenses: ['agpl-3.0'],
  }),
  indexRecord('popular-reviewed', {
    reviewed: true,
    stars: 900,
    pushedAt: '2025-06-01T00:00:00Z',
    licenses: ['gpl-3.0'],
  }),
];

vi.mock('@grove/generated/records.full.json', () => ({ default: { records } }));
vi.mock('@grove/generated/records.index.json', () => ({ default: { records } }));
vi.mock('@grove/generated/site-config.json', () => ({ default: {} }));

const { getDirectoryIndexModel, getLicenseIndexModel, getTaxonomyPageModel } = await import(
  './models.js'
);

type Site = Parameters<typeof getDirectoryIndexModel>[1] & {};
const base = {
  name: 'Demo',
  url: 'https://example.com',
  blueprintConfig: { routeSlug: 'apps', labelSingular: 'app', labelPlural: 'apps' },
} as Site;
const bestFirst = { ...base, browse: { defaultSort: 'best-overall' } } as Site;

type Node = Record<string, unknown>;
const nodeOf = (nodes: unknown, type: string) =>
  (nodes as Node[]).find((node) => [node['@type']].flat().includes(type)) as Node;
const listUrls = (jsonLd: unknown) =>
  (nodeOf(jsonLd, 'ItemList').itemListElement as Array<{ url: string }>).map((e) => e.url);

describe('browse.defaultSort', () => {
  it('keeps the built-in recently-updated order without the option', () => {
    const model = getDirectoryIndexModel(new URLSearchParams(), base);
    expect(model.sort).toBe('recently-updated');
    expect(model.defaultSort).toBe('recently-updated');
    expect(model.pageItems.map((r) => r.slug)).toEqual([
      'fresh-unreviewed',
      'popular-reviewed',
      'old-reviewed',
    ]);
  });

  it('orders the cards and the ItemList JSON-LD by the configured default', () => {
    const model = getDirectoryIndexModel(new URLSearchParams(), bestFirst);
    expect(model.sort).toBe('best-overall');
    const slugs = model.pageItems.map((r) => r.slug);
    expect(slugs).toEqual(['popular-reviewed', 'old-reviewed', 'fresh-unreviewed']);
    expect(listUrls(model.seo.jsonLd)).toEqual(slugs.map((s) => `https://example.com/apps/${s}/`));
  });

  it('treats ?sort=<default> as the default view and keeps other sorts in URLs', () => {
    const named = getDirectoryIndexModel(new URLSearchParams('sort=best-overall'), bestFirst);
    expect(named.filters.sort).toBeUndefined();
    expect(named.clearFiltersHref).toBe('/apps/');
    const other = getDirectoryIndexModel(new URLSearchParams('sort=recently-updated'), bestFirst);
    expect(other.sort).toBe('recently-updated');
    expect(other.clearFiltersHref).toBe('/apps/?sort=recently-updated');
  });

  it('orders taxonomy pages and their JSON-LD the same way', () => {
    const model = getTaxonomyPageModel('categories', 'tools', 'Tools', bestFirst as never);
    const slugs = model.records.map((r) => r.slug);
    expect(slugs).toEqual(['popular-reviewed', 'old-reviewed', 'fresh-unreviewed']);
    expect(listUrls(model.seo.jsonLd)).toEqual(slugs.map((s) => `https://example.com/apps/${s}/`));
  });
});

describe('taxonomy pages', () => {
  it('returns a visible breadcrumb that matches its BreadcrumbList', () => {
    const model = getTaxonomyPageModel('categories', 'tools', 'Tools', base as never);
    expect(model.breadcrumbs).toEqual([
      { href: '/', name: 'Home' },
      { href: '/categories/', name: 'Categories' },
      { href: '/categories/tools/', name: 'Tools' },
    ]);
    const crumbs = nodeOf(model.seo.jsonLd, 'BreadcrumbList').itemListElement as Node[];
    expect(crumbs.map((c) => c.name)).toEqual(model.breadcrumbs.map((c) => c.name));
  });

  it('adds the Licenses crumb only when the site has the index', () => {
    const without = getTaxonomyPageModel('licenses', 'mit', 'MIT', base as never);
    expect(without.breadcrumbs.map((c) => c.name)).toEqual(['Home', 'MIT']);
    const indexCrumb = { indexCrumb: true };
    const withIndex = getTaxonomyPageModel('licenses', 'mit', 'MIT', base as never, {}, indexCrumb);
    expect(withIndex.breadcrumbs.map((c) => c.href)).toEqual(['/', '/licenses/', '/licenses/mit/']);
  });

  it('keeps terms under seo.taxonomyMinCount out of the index', () => {
    const thin = getTaxonomyPageModel('categories', 'tools', 'Tools', {
      ...base,
      seo: { taxonomyMinCount: 5 },
    } as never);
    expect(thin.seo.robots).toBe('noindex,follow');
    const enough = getTaxonomyPageModel('categories', 'tools', 'Tools', {
      ...base,
      seo: { taxonomyMinCount: 3 },
    } as never);
    expect(enough.seo.noindex).toBeUndefined();
  });
});

describe('getLicenseIndexModel', () => {
  const site = {
    ...base,
    taxonomy: {
      licenses: [
        { id: 'agpl-3.0', name: 'GNU AGPL v3', count: 1 },
        { id: 'mit', name: 'MIT License', count: 4 },
        { id: 'gpl-3.0', name: 'GNU GPL v3', count: 2 },
        { id: 'unused', name: 'Unused', count: 0 },
      ],
    },
  } as never;

  it('groups used licenses by family, in family order', () => {
    const model = getLicenseIndexModel(site);
    expect(model.groups.map((g) => g.family)).toEqual([
      'permissive',
      'copyleft',
      'network-copyleft',
    ]);
    expect(model.total).toBe(3);
    expect(model.groups[0]?.terms[0]).toMatchObject({ id: 'mit', href: '/licenses/mit/' });
  });

  it('lists the terms in JSON-LD in page order, under a matching trail', () => {
    const model = getLicenseIndexModel(site);
    expect(listUrls(model.seo.jsonLd)).toEqual([
      'https://example.com/licenses/mit/',
      'https://example.com/licenses/gpl-3.0/',
      'https://example.com/licenses/agpl-3.0/',
    ]);
    const crumbs = nodeOf(model.seo.jsonLd, 'BreadcrumbList').itemListElement as Node[];
    expect(crumbs.map((c) => c.name)).toEqual(['Home', 'Licenses']);
  });

  it('is noindex with no licenses', () => {
    const model = getLicenseIndexModel(base);
    expect(model.total).toBe(0);
    expect(model.seo.robots).toBe('noindex,follow');
  });
});

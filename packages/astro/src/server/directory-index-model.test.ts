/**
 * Real-module tests for `getDirectoryIndexModel`'s page copy: the
 * meta description of page 1 and of `/page/N/`, and the page-N heading.
 */
import { describe, expect, it, vi } from 'vitest';

function indexRecord(slug: string) {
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
    projectType: 'real-app',
    bestFor: [],
    whyListed: [],
    caveats: [],
    links: {},
    distribution: { channels: [] },
    source: { type: 'manual' },
    curation: { reviewed: true, labels: [], lenses: [] },
    visibility: 'keep',
  };
}

const records = Array.from({ length: 45 }, (_, i) => indexRecord(`app-${i + 1}`));

vi.mock('@grove/generated/records.full.json', () => ({ default: { records } }));
vi.mock('@grove/generated/records.index.json', () => ({ default: { records } }));
vi.mock('@grove/generated/site-config.json', () => ({ default: {} }));

const { getContributorsPageModel, getDirectoryIndexModel, getTaxonomyPageModel } = await import(
  './models.js'
);

type Site = Parameters<typeof getDirectoryIndexModel>[1];
const site = {
  name: 'Open Apps',
  url: 'https://example.com',
  blueprintConfig: { routeSlug: 'apps', labelSingular: 'app', labelPlural: 'apps' },
} as Site;

describe('getDirectoryIndexModel page copy', () => {
  it('describes page 1 as the searchable list and keeps its own heading', () => {
    const model = getDirectoryIndexModel(new URLSearchParams(), site, { page: 1 });
    expect(model.pages).toBe(3);
    expect(model.seo.description).toBe(
      'Every open-source app on Open Apps in one list: search and filter by category, stack, platform and licence.',
    );
    expect(model.pageHeading).toBeNull();
  });

  it('describes page N as a page of the full list, without claiming filters', () => {
    const model = getDirectoryIndexModel(new URLSearchParams(), site, { page: 2 });
    expect(model.seo.description).toBe(
      "Page 2 of 3 in the full list of 45 apps on Open Apps, with each one's stack, platforms and licence.",
    );
    expect(model.seo.description).not.toContain('filter');
    expect(model.pageHeading).toBe('All apps, page 2 of 3');
    // Self-canonical and indexable: the model sets no robots override.
    expect(model.seo.noindex).toBeUndefined();
    expect(model.seo.robots).toBeUndefined();
  });
});

type Node = Record<string, unknown>;
const nodeOf = (nodes: unknown, type: string) =>
  (nodes as Node[]).find((node) => [node['@type']].flat().includes(type)) as Node;

describe('listing JSON-LD matches the cards on the page', () => {
  it('lists exactly the rendered page of cards, on every page', () => {
    for (const page of [1, 2, 3]) {
      const model = getDirectoryIndexModel(new URLSearchParams(), site, { page });
      const list = nodeOf(model.seo.jsonLd, 'ItemList');
      const elements = list.itemListElement as Array<{ position: number; url: string }>;
      expect(elements).toHaveLength(model.pageItems.length);
      expect(elements.map((e) => e.url)).toEqual(
        model.pageItems.map((r) => `https://example.com/apps/${r.slug}/`),
      );
      expect(elements[0]?.position).toBe((page - 1) * 20 + 1);
      expect(list.numberOfItems).toBe(45);
    }
  });

  it('wraps page N in its own CollectionPage and breadcrumb', () => {
    const model = getDirectoryIndexModel(new URLSearchParams(), site, { page: 2 });
    const pageUrl = 'https://example.com/apps/page/2/';
    expect(nodeOf(model.seo.jsonLd, 'CollectionPage')).toMatchObject({
      '@id': `${pageUrl}#page`,
      isPartOf: { '@id': 'https://example.com/#website' },
      mainEntity: { '@id': `${pageUrl}#list` },
      breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
    });
    const crumbs = nodeOf(model.seo.jsonLd, 'BreadcrumbList').itemListElement as Node[];
    expect(crumbs.map((c) => c.item)).toEqual([
      'https://example.com/',
      'https://example.com/apps/',
      pageUrl,
    ]);
  });

  it('lists every card of a taxonomy page, not a capped slice', () => {
    const model = getTaxonomyPageModel(
      'categories',
      'tools',
      'Tools',
      site as Parameters<typeof getTaxonomyPageModel>[3],
    );
    const list = nodeOf(model.seo.jsonLd, 'ItemList');
    expect(model.records).toHaveLength(45);
    expect(list.itemListElement).toHaveLength(45);
  });

  it('points the contributors page markup at its configured route', () => {
    const model = getContributorsPageModel({
      ...site,
      contributors: { path: 'community/' },
    } as Parameters<typeof getContributorsPageModel>[0]);
    expect(nodeOf(model.seo.jsonLd, 'CollectionPage')['@id']).toBe(
      'https://example.com/community/#page',
    );
    const fromRoute = getContributorsPageModel(
      site as Parameters<typeof getContributorsPageModel>[0],
      { path: '/people' },
    );
    expect(nodeOf(fromRoute.seo.jsonLd, 'CollectionPage').url).toBe('https://example.com/people/');
  });
});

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

const { getDirectoryIndexModel } = await import('./models.js');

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
      'Page 2 of 3 in the full list of 45 apps on Open Apps, with search and filters by category, stack and platform.',
    );
    expect(model.seo.description).not.toContain('filter');
    expect(model.pageHeading).toBe('All apps, page 2 of 3');
    // Self-canonical and indexable: the model sets no robots override.
    expect(model.seo.noindex).toBeUndefined();
    expect(model.seo.robots).toBeUndefined();
  });
});

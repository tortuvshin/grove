import { describe, expect, it } from 'vitest';
import { buildLlmsFullTxt, buildLlmsTxt } from './llms.js';
import type { GroveConfig } from './schema.js';

const config = {
  blueprint: 'project-directory',
  site: {
    name: 'Open Apps',
    tagline: 'Open-source apps with real codebases.',
    url: 'https://openappscout.com',
  },
  routes: { directory: 'apps' },
  labels: { singular: 'app', plural: 'apps' },
} as GroveConfig;

const input = {
  generatedAt: '2026-06-24T00:00:00.000Z',
  records: [
    {
      slug: 'immich',
      name: 'Immich',
      description: 'Self-hosted photo backup.',
      category: 'tools',
      stack: 'flutter',
    },
  ],
};

const URL_RE = /\]\(([^)]+)\)|https?:\/\/[^\s)]*[^\s).,;]/g;

/** Every link target in the text, site-internal ones only. */
function siteLinks(text: string): string[] {
  return [...text.matchAll(URL_RE)]
    .map((m) => m[1] ?? m[0])
    .filter((url) => url.startsWith('https://openappscout.com'));
}

describe('LLM outputs', () => {
  it('uses the configured directory route in the compact index', () => {
    const text = buildLlmsTxt(input, config);

    expect(text).toContain('https://openappscout.com/apps/');
    expect(text).not.toContain('/projects');
  });

  it('uses configured route and plural label in the full index', () => {
    const text = buildLlmsFullTxt(input, config);

    expect(text).toContain('listed at https://openappscout.com/apps/.');
    expect(text).toContain('## Apps');
    expect(text).toContain('- [Immich](https://openappscout.com/apps/immich/) — tools · flutter');
    expect(text).toContain('- url: https://openappscout.com/apps/immich/\n');
    expect(text).not.toContain('/projects');
  });

  it('leaves out a record kept out of the index or hidden', () => {
    const withExcluded = {
      ...input,
      records: [
        ...input.records,
        { slug: 'quiet', name: 'Quiet', index: false },
        { slug: 'gone', name: 'Gone', visibility: 'hide' },
      ],
    };
    expect(buildLlmsTxt(withExcluded, config)).toContain('lists 1 apps');
    const full = buildLlmsFullTxt(withExcluded, config);
    expect(full).toContain('> 1 apps listed');
    expect(full).not.toContain('/apps/quiet/');
    expect(full).not.toContain('/apps/gone/');
  });

  it('writes no timestamps, build notes or star counts, so equal input gives equal bytes', () => {
    const starred = {
      generatedAt: '2026-06-24T00:00:00.000Z',
      records: [{ ...input.records[0], stars: 81234 }],
    };
    const later = { ...starred, generatedAt: '2026-06-25T00:00:00.000Z' };
    for (const build of [buildLlmsTxt, buildLlmsFullTxt]) {
      const text = build(starred, config);
      expect(text).toBe(build(later, config));
      expect(text).not.toMatch(/2026-06-2[45]|Regenerate|pnpm build|★|81234|stars/);
    }
  });

  it('lists collections (hubs first), categories and about pages with absolute slash URLs', () => {
    const text = buildLlmsTxt(
      {
        ...input,
        collections: [
          {
            slug: 'privacy-apps',
            title: 'Privacy apps',
            description: 'Apps that keep data local.',
          },
          { slug: 'notion-alternatives', title: 'Notion alternatives', hub: true },
          { slug: 'drafts', title: 'Drafts', index: false },
        ],
        categories: [
          { id: 'tools', name: 'Tools', description: 'Everyday utilities.', count: 3 },
          { id: 'empty', name: 'Empty', count: 0 },
          { id: 'quiet', name: 'Quiet', count: 2, index: false },
        ],
      },
      { ...config, seo: { staticPaths: ['about/', 'community'] } } as GroveConfig,
    );
    expect(text).toBe(
      [
        '# Open Apps',
        '',
        '> Open-source apps with real codebases.',
        '',
        'Open Apps lists 1 apps at https://openappscout.com/apps/. Each one has its own page; https://openappscout.com/llms-full.txt holds the details of every listed record. Cite the record pages.',
        '',
        '## Collections',
        '',
        '- [Notion alternatives](https://openappscout.com/collections/notion-alternatives/)',
        '- [Privacy apps](https://openappscout.com/collections/privacy-apps/): Apps that keep data local.',
        '',
        '## Categories',
        '',
        '- [Tools](https://openappscout.com/categories/tools/): Everyday utilities.',
        '',
        '## About',
        '',
        '- [About](https://openappscout.com/about/)',
        '- [Community](https://openappscout.com/community/)',
        '',
      ].join('\n'),
    );
    for (const url of siteLinks(text)) {
      expect(url).toMatch(/\/$|\.txt$/);
    }
  });
});

describe('buildLlmsFullTxt catalog export', () => {
  it('includes full record summaries and taxonomy descriptions', () => {
    const out = buildLlmsFullTxt({
      site: {
        name: 'Example',
        url: 'https://example.com/',
        description: 'Full catalog',
      },
      records: [
        {
          url: 'https://example.com/apps/a/',
          title: 'App A',
          description: 'Top app',
          stack: 'TypeScript',
          license: 'MIT',
        },
      ],
      taxonomies: [
        {
          url: 'https://example.com/stacks/flutter/',
          title: 'Flutter',
          description: 'Flutter stack',
        },
      ],
      updatedAt: '2026-07-24T00:00:00Z',
    });

    expect(out).toContain('Updated: 2026-07-24');
    expect(out).toContain('### Flutter');
    expect(out).toContain('App A');
    expect(out).toContain('License: MIT');
  });
});

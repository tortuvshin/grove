import { describe, expect, it } from 'vitest';
import {
  breadcrumbSchema,
  buildJsonLd,
  collectionSchema,
  contentSchema,
  definePageDocument,
  faqSchema,
  isSvgLogo,
  itemPageSchema,
  organizationId,
  recordSchema,
  SOFTWARE_APPLICATION_FIELDS,
  SOFTWARE_SOURCE_CODE_FIELDS,
  siteSchema,
  softwareApplicationSchema,
  softwareSourceCodeSchema,
  validateJsonLd,
  websiteId,
} from './page-document.js';

describe('definePageDocument', () => {
  it('requires title and description', () => {
    expect(() =>
      definePageDocument({
        identity: {
          type: 'home',
          canonical: new URL('https://example.com/'),
          language: 'en',
        },
        metadata: {
          title: '',
          description: 'x',
          robots: 'index,follow',
          openGraph: {
            title: 'x',
            description: 'x',
            url: 'https://example.com/',
            image: 'https://example.com/og.png',
            type: 'website',
          },
          twitter: { card: 'summary' },
        },
        structuredData: [],
        discovery: {
          includeInSitemap: true,
          includeInLlms: true,
          relatedLinks: [],
        },
      }),
    ).toThrow(/title/);
  });

  it('requires OG URL to match canonical', () => {
    expect(() =>
      definePageDocument({
        identity: {
          type: 'home',
          canonical: new URL('https://example.com/'),
          language: 'en',
        },
        metadata: {
          title: 'Example',
          description: 'Example domain',
          robots: 'index,follow',
          openGraph: {
            title: 'Example',
            description: 'Example domain',
            url: 'https://other.com/',
            image: 'https://example.com/og.png',
            type: 'website',
          },
          twitter: { card: 'summary' },
        },
        structuredData: [],
        discovery: {
          includeInSitemap: true,
          includeInLlms: true,
          relatedLinks: [],
        },
      }),
    ).toThrow(/canonical/);
  });
});

describe('JSON-LD schemas', () => {
  it('siteSchema produces separate WebSite and Organization nodes', () => {
    const nodes = siteSchema({
      url: 'https://example.com/',
      name: 'Example',
      orgName: 'Example Org',
      orgUrl: 'https://example.com/',
      orgAlternateName: 'Ex',
      orgLogo: 'https://example.com/logo.png',
      sameAs: ['https://github.com/example', 'https://github.com/example'],
    });
    expect(nodes.map((n) => n['@type'])).toEqual(['WebSite', 'Organization']);
    expect(nodes[0]).toMatchObject({
      '@id': 'https://example.com/#website',
      url: 'https://example.com/',
      publisher: { '@id': 'https://example.com/#org' },
    });
    expect(nodes[1]).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': 'https://example.com/#org',
      name: 'Example Org',
      alternateName: 'Ex',
      url: 'https://example.com/',
      logo: { '@type': 'ImageObject', url: 'https://example.com/logo.png' },
      sameAs: ['https://github.com/example'],
    });
    expect(validateJsonLd(nodes)).toEqual([]);
  });

  it('siteSchema never emits an SVG as the Organization logo', () => {
    const [, org] = siteSchema({
      url: 'https://example.com',
      name: 'Example',
      orgName: 'Example',
      orgUrl: 'https://example.com',
      orgLogo: 'https://example.com/logo.svg',
    });
    expect(org).not.toHaveProperty('logo');
    expect(isSvgLogo('/logo.SVG?v=2')).toBe(true);
    expect(isSvgLogo('/logo.png')).toBe(false);
    expect(websiteId('https://example.com/')).toBe('https://example.com/#website');
    expect(organizationId('https://example.com')).toBe('https://example.com/#org');
  });

  it('collectionSchema requires ≥2 breadcrumbs', () => {
    expect(() =>
      collectionSchema({
        url: 'https://example.com/c/',
        name: 'x',
        description: 'x',
        items: [],
        crumbs: [{ url: 'https://example.com/', name: 'Home' }],
      }),
    ).toThrow(/breadcrumb/);
  });

  it('collectionSchema produces 3 nodes with item count', () => {
    const nodes = collectionSchema({
      url: 'https://example.com/c/',
      name: 'Top',
      description: 'x',
      items: [
        { url: 'https://example.com/a/', name: 'A' },
        { url: 'https://example.com/b/', name: 'B' },
      ],
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/c/', name: 'Top' },
      ],
    });
    expect(nodes).toHaveLength(3);
    expect((nodes[1] as { numberOfItems?: number }).numberOfItems).toBe(2);
    expect(nodes[0]).toMatchObject({
      '@id': 'https://example.com/c/#page',
      isPartOf: { '@id': 'https://example.com/#website' },
      mainEntity: { '@id': 'https://example.com/c/#list' },
      breadcrumb: { '@id': 'https://example.com/c/#breadcrumb' },
    });
    expect(nodes[1]?.['@id']).toBe('https://example.com/c/#list');
    expect(nodes[2]?.['@id']).toBe('https://example.com/c/#breadcrumb');
  });

  it('collectionSchema numbers a later page from its first position', () => {
    const nodes = collectionSchema({
      url: 'https://example.com/c/page/2/',
      name: 'Top, page 2',
      description: 'x',
      items: [{ url: 'https://example.com/a/', name: 'A' }],
      totalItems: 21,
      startPosition: 21,
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/c/', name: 'Top' },
      ],
    });
    const list = nodes[1] as { itemListElement: Array<{ position: number }> };
    expect(list.itemListElement[0]?.position).toBe(21);
  });

  it('collectionSchema reports the full list size when items are a capped slice', () => {
    const nodes = collectionSchema({
      url: 'https://example.com/c/',
      name: 'Top',
      description: 'x',
      items: [{ url: 'https://example.com/a/', name: 'A' }],
      totalItems: 79,
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/c/', name: 'Top' },
      ],
    });
    const list = nodes[1] as { numberOfItems?: number; itemListElement?: unknown[] };
    expect(list.numberOfItems).toBe(79);
    expect(list.itemListElement).toHaveLength(1);
  });

  it('collectionSchema passes item descriptions through', () => {
    const nodes = collectionSchema({
      url: 'https://example.com/c/',
      name: 'Top',
      description: 'x',
      items: [
        { url: 'https://example.com/a/', name: 'A', description: 'First app' },
        { url: 'https://example.com/b/', name: 'B' },
      ],
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/c/', name: 'Top' },
      ],
    });
    const list = nodes[1] as { itemListElement: Array<Record<string, unknown>> };
    expect(list.itemListElement[0]?.description).toBe('First app');
    expect(list.itemListElement[1]).not.toHaveProperty('description');
  });

  it('siteSchema emits inLanguage on the WebSite and sameAs on the Organization', () => {
    const [site, org] = siteSchema({
      url: 'https://example.com',
      name: 'Example',
      orgName: 'Example',
      orgUrl: 'https://example.com',
      inLanguage: 'en',
      sameAs: ['https://github.com/example/repo'],
    });
    expect(site?.inLanguage).toBe('en');
    expect(org?.sameAs).toEqual(['https://github.com/example/repo']);
  });

  it('breadcrumbSchema builds positioned ListItems', () => {
    const node = breadcrumbSchema([
      { url: 'https://example.com/', name: 'Home' },
      { url: 'https://example.com/c/', name: 'C' },
    ]);
    expect(node['@type']).toBe('BreadcrumbList');
    const items = node.itemListElement as Array<{ position: number; item: string }>;
    expect(items.map((i) => i.position)).toEqual([1, 2]);
    expect(items[1]?.item).toBe('https://example.com/c/');
  });

  it('recordSchema branches on kind', () => {
    const app = recordSchema({
      url: 'https://example.com/a/',
      name: 'A',
      description: 'x',
      kind: 'application',
      repoUrl: 'https://github.com/a/b',
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/a/', name: 'A' },
      ],
    });
    expect(app[0]?.['@type']).toEqual(['SoftwareApplication', 'SoftwareSourceCode']);

    const art = recordSchema({
      url: 'https://example.com/a/',
      name: 'A',
      description: 'x',
      kind: 'article',
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/a/', name: 'A' },
      ],
    });
    expect(art[0]?.['@type']).toEqual(['CreativeWork', 'WebPage']);
  });

  it('softwareApplicationSchema emits only allowlisted, verified fields', () => {
    const node = softwareApplicationSchema({
      url: 'https://example.com/apps/a/',
      name: 'A',
      description: 'An app.',
      repoUrl: 'https://github.com/a/b',
      homepageUrl: 'https://a.example',
      license: 'AGPL-3.0',
      platforms: ['Android', 'iOS'],
      category: 'Tools',
      downloadUrls: ['https://f-droid.org/packages/a/', 'https://f-droid.org/packages/a/'],
      programmingLanguage: 'Dart',
      dateCreated: '2020-01-01T00:00:00Z',
      datePublished: '2025-03-01',
      dateModified: '2026-01-01T00:00:00Z',
      owner: { login: 'a', type: 'User' },
      keywords: ['photos', 'backup'],
    });
    expect(node['@type']).toEqual(['SoftwareApplication', 'SoftwareSourceCode']);
    expect(node['@id']).toBe('https://example.com/apps/a/#record');
    expect(node.codeRepository).toBe('https://github.com/a/b');
    expect(node.sameAs).toEqual(['https://github.com/a/b', 'https://a.example']);
    expect(node.license).toBe('https://spdx.org/licenses/AGPL-3.0.html');
    expect(node.operatingSystem).toBe('Android, iOS');
    expect(node.applicationCategory).toBe('Tools');
    expect(node.downloadUrl).toBe('https://f-droid.org/packages/a/');
    expect(node.author).toEqual({
      '@type': 'Person',
      name: 'a',
      url: 'https://github.com/a',
    });
    expect(node.keywords).toBe('photos, backup');
    expect(node.datePublished).toBe('2025-03-01');
    for (const key of Object.keys(node)) {
      expect(SOFTWARE_APPLICATION_FIELDS).toContain(key);
    }
    for (const invented of ['offers', 'aggregateRating', 'review', 'isAccessibleForFree']) {
      expect(SOFTWARE_APPLICATION_FIELDS).not.toContain(invented);
    }
    expect(validateJsonLd([node])).toEqual([]);
  });

  it('softwareApplicationSchema leaves out what it cannot verify', () => {
    const node = softwareApplicationSchema({
      url: 'https://example.com/apps/a/',
      name: 'A',
      description: 'An app.',
      license: 'NOASSERTION',
      owner: { login: 'a' },
      downloadUrls: [],
      platforms: [],
    });
    expect(Object.keys(node).sort()).toEqual(
      ['@context', '@id', '@type', 'description', 'name', 'url'].sort(),
    );
    expect(
      softwareApplicationSchema({
        url: 'https://e.x/',
        name: 'A',
        description: 'x',
        license: 'other',
      }).license,
    ).toBeUndefined();
    expect(
      softwareApplicationSchema({
        url: 'https://e.x/',
        name: 'A',
        description: 'x',
        owner: { login: 'org', type: 'Organization' },
        downloadUrls: ['https://a.example/1', 'https://a.example/2'],
      }),
    ).toMatchObject({
      author: { '@type': 'Organization', name: 'org' },
      downloadUrl: ['https://a.example/1', 'https://a.example/2'],
    });
  });

  it('softwareSourceCodeSchema emits only allowlisted, verified fields', () => {
    const node = softwareSourceCodeSchema({
      url: 'https://example.com/apps/a/',
      name: 'A',
      description: 'An app.',
      repoUrl: 'https://github.com/a/b',
      homepageUrl: 'https://a.example',
      license: 'MIT',
      programmingLanguage: 'Rust',
      dateCreated: '2020-01-01T00:00:00Z',
      dateModified: '2026-11-30T00:00:00Z',
      owner: { login: 'acme', type: 'Organization' },
      keywords: ['notes'],
    });
    expect(node).toEqual({
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      '@id': 'https://example.com/apps/a/#record',
      name: 'A',
      description: 'An app.',
      url: 'https://example.com/apps/a/',
      codeRepository: 'https://github.com/a/b',
      sameAs: ['https://github.com/a/b', 'https://a.example'],
      license: 'https://spdx.org/licenses/MIT.html',
      programmingLanguage: 'Rust',
      dateCreated: '2020-01-01T00:00:00Z',
      dateModified: '2026-11-30T00:00:00Z',
      author: { '@type': 'Organization', name: 'acme', url: 'https://github.com/acme' },
      keywords: 'notes',
    });
    for (const key of Object.keys(node)) expect(SOFTWARE_SOURCE_CODE_FIELDS).toContain(key);
    for (const dropped of ['offers', 'downloadUrl', 'operatingSystem', 'applicationCategory']) {
      expect(SOFTWARE_SOURCE_CODE_FIELDS).not.toContain(dropped);
    }
    const bare = softwareSourceCodeSchema({
      url: 'https://e.x/a/',
      name: 'A',
      description: 'x',
      license: 'NOASSERTION',
      owner: { login: 'who' },
    });
    expect(Object.keys(bare).sort()).toEqual(
      ['@context', '@id', '@type', 'description', 'name', 'url'].sort(),
    );
  });

  it('softwareSourceCodeSchema nests the app as targetProduct and falls back to a license URL', () => {
    const node = softwareSourceCodeSchema({
      url: 'https://e.x/a/',
      name: 'A',
      description: 'x',
      license: 'NOASSERTION',
      licenseUrl: 'https://spdx.org/licenses/MPL-2.0.html',
      targetProduct: {
        name: 'A',
        operatingSystem: ['Linux', 'macOS', 'Linux'],
        applicationCategory: 'Notes',
      },
    });
    expect(node['@type']).toBe('SoftwareSourceCode');
    expect(node.license).toBe('https://spdx.org/licenses/MPL-2.0.html');
    expect(node.targetProduct).toEqual({
      '@type': 'SoftwareApplication',
      name: 'A',
      operatingSystem: 'Linux, macOS',
      applicationCategory: 'Notes',
    });
    // Nothing to say about the app: no node.
    const empty = softwareSourceCodeSchema({
      url: 'https://e.x/a/',
      name: 'A',
      description: 'x',
      targetProduct: { name: 'A', operatingSystem: [] },
    });
    expect(empty).not.toHaveProperty('targetProduct');
  });

  it('itemPageSchema links the page to the site, its subject and its breadcrumb', () => {
    const node = itemPageSchema({
      url: 'https://example.com/apps/a/',
      name: 'A | Example',
      description: 'An app.',
      siteUrl: 'https://example.com',
      datePublished: '2025-01-01',
      dateModified: '2026-02-01',
    });
    expect(node).toEqual({
      '@context': 'https://schema.org',
      '@type': 'ItemPage',
      '@id': 'https://example.com/apps/a/#page',
      url: 'https://example.com/apps/a/',
      name: 'A | Example',
      description: 'An app.',
      isPartOf: { '@id': 'https://example.com/#website' },
      mainEntity: { '@id': 'https://example.com/apps/a/#record' },
      breadcrumb: { '@id': 'https://example.com/apps/a/#breadcrumb' },
      publisher: { '@id': 'https://example.com/#org' },
      datePublished: '2025-01-01',
      dateModified: '2026-02-01',
    });
    expect(
      breadcrumbSchema([{ url: 'https://example.com/', name: 'Home' }], {
        id: 'https://example.com/apps/a/#breadcrumb',
      })['@id'],
    ).toBe('https://example.com/apps/a/#breadcrumb');
  });

  it('contentSchema produces Article + BreadcrumbList', () => {
    const nodes = contentSchema({
      url: 'https://example.com/about/',
      headline: 'About',
      description: 'x',
      author: 'Example Org',
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/about/', name: 'About' },
      ],
    });
    expect(nodes.map((n) => n['@type'])).toEqual([['Article', 'WebPage'], 'BreadcrumbList']);
  });
});

describe('faqSchema', () => {
  it('builds a FAQPage with one Question per item', () => {
    const node = faqSchema({
      url: 'https://example.com/c/',
      items: [
        { question: 'Is it free?', answer: 'Yes.' },
        { question: 'Can I self-host it?', answer: 'Yes, with Docker.' },
      ],
    });
    expect(node['@type']).toBe('FAQPage');
    expect(node['@id']).toBe('https://example.com/c/#faq');
    expect(node.mainEntity).toEqual([
      {
        '@type': 'Question',
        name: 'Is it free?',
        acceptedAnswer: { '@type': 'Answer', text: 'Yes.' },
      },
      {
        '@type': 'Question',
        name: 'Can I self-host it?',
        acceptedAnswer: { '@type': 'Answer', text: 'Yes, with Docker.' },
      },
    ]);
    expect(validateJsonLd([node])).toEqual([]);
  });
});

describe('buildJsonLd', () => {
  it('dispatches to recordSchema', () => {
    const nodes = buildJsonLd({
      url: 'https://example.com/a/',
      name: 'A',
      description: 'x',
      kind: 'application',
      crumbs: [
        { url: 'https://example.com/', name: 'Home' },
        { url: 'https://example.com/a/', name: 'A' },
      ],
    });
    expect(nodes[0]?.['@type']).toEqual(['SoftwareApplication', 'SoftwareSourceCode']);
  });
});

describe('validateJsonLd', () => {
  it('flags missing @context', () => {
    const issues = validateJsonLd([{ '@type': 'WebSite' } as never]);
    expect(issues.some((i) => i.code === 'missing-context')).toBe(true);
  });
  it('flags relative URLs', () => {
    const issues = validateJsonLd([
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        url: '/relative',
      },
    ]);
    expect(issues.some((i) => i.code === 'relative-url')).toBe(true);
  });
  it('flags duplicate @id', () => {
    const a = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': 'x',
    };
    const b = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': 'x',
    };
    expect(validateJsonLd([a, b]).some((i) => i.code === 'duplicate-id')).toBe(true);
  });
});

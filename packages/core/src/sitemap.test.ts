import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { GroveConfig } from './schema.js';
import { buildSitemap, buildSitemapIndex } from './sitemap.js';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('buildSitemap', () => {
  it('uses the configured directory route for index and record URLs', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: {
        name: 'Open Apps',
        tagline: 'Open-source apps with real codebases.',
        url: 'https://openappscout.com',
      },
      routes: { directory: 'apps' },
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [{ slug: 'immich' }],
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');

    // Trailing slashes: locs must match the pages' own canonicals
    // (`build.format: 'directory'`).
    expect(xml).toContain('<loc>https://openappscout.com/apps/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/apps/immich/</loc>');
    expect(xml).not.toContain('/projects');
  });

  it('lists collections, taxonomies, and static pages with trailing slashes', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: {},
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [{ slug: 'immich' }],
        collections: [
          { slug: 'top-photos', index: true, lastReviewedAt: '2026-06-01' },
          { slug: 'secret-drafts', index: false },
        ],
        taxonomies: {
          categories: ['photos'],
          stacks: ['typescript'],
          licenses: ['agpl-3.0'],
        },
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');

    expect(xml).toContain('<loc>https://openappscout.com/collections/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/collections/top-photos/</loc>');
    // `seo.index: false` collections must never be advertised.
    expect(xml).not.toContain('secret-drafts');
    expect(xml).toContain('<loc>https://openappscout.com/categories/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/categories/photos/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/stacks/typescript/</loc>');
    // Without `licenseIndex` the site has no /licenses/ page — detail URL only.
    expect(xml).not.toContain('<loc>https://openappscout.com/licenses/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/licenses/agpl-3.0/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/about/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/contributors/</loc>');
    // lastReviewedAt drives the collection's lastmod.
    expect(xml).toMatch(/top-photos\/<\/loc>\s*<lastmod>2026-06-01<\/lastmod>/);
  });

  it('lists the /licenses/ index when the site renders one', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: {},
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;
    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [],
        taxonomies: { licenses: ['mit'], licenseIndex: true },
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');
    expect(xml).toContain('<loc>https://openappscout.com/licenses/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/licenses/mit/</loc>');
  });

  it('keeps hidden records out and never lists noindex routes', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: {},
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [{ slug: 'visible' }, { slug: 'ghost', visibility: 'hide' }],
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');
    expect(xml).toContain('/projects/visible/');
    expect(xml).not.toContain('ghost');
    expect(xml).not.toContain('/submit');
  });

  it('lists the configured static routes instead of the scaffold defaults', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: {},
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [],
        staticPaths: ['about/', '/community/'],
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');
    expect(xml).toContain('<loc>https://openappscout.com/about/</loc>');
    expect(xml).toContain('<loc>https://openappscout.com/community/</loc>');
    expect(xml).not.toContain('/contributors/');
  });

  it('writes lastmod only from real dates, never the build time', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: { directory: 'apps' },
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-12-01T14:45:22.064Z',
        items: [
          // Upstream activity is not a page change.
          { slug: 'busy', addedAt: '2026-08-01', lastCommitAt: '2026-11-30T02:57:25Z' },
          { slug: 'reviewed', addedAt: '2026-08-01', reviewedAt: '2026-10-05' },
          {
            slug: 'edited',
            addedAt: '2026-08-01',
            reviewedAt: '2026-09-01',
            updatedAt: '2026-10-20',
          },
          { slug: 'bad-date', addedAt: '2026-08-01', updatedAt: 'tomorrow' },
          { slug: 'undated' },
        ],
        taxonomies: { categories: ['photos'] },
        collections: [{ slug: 'top', index: true }],
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');

    expect(xml).not.toContain('2026-12-01');
    expect(xml).not.toContain('2026-11-30');
    expect(xml).not.toContain('<changefreq>');
    expect(xml).not.toContain('<priority>');
    expect(xml).toMatch(/apps\/busy\/<\/loc>\s*<lastmod>2026-08-01<\/lastmod>/);
    // The later of review and addition.
    expect(xml).toMatch(/apps\/reviewed\/<\/loc>\s*<lastmod>2026-10-05<\/lastmod>/);
    // A content update beats an older review; an invalid date is ignored.
    expect(xml).toMatch(/apps\/edited\/<\/loc>\s*<lastmod>2026-10-20<\/lastmod>/);
    expect(xml).toMatch(/apps\/bad-date\/<\/loc>\s*<lastmod>2026-08-01<\/lastmod>/);
    expect(xml).toMatch(/apps\/undated\/<\/loc>\s*<\/url>/);
    // Lists change when their newest record does.
    expect(xml).toMatch(/openappscout\.com\/<\/loc>\s*<lastmod>2026-10-20<\/lastmod>/);
    expect(xml).toMatch(/\/apps\/<\/loc>\s*<lastmod>2026-10-20<\/lastmod>/);
    expect(xml).toMatch(/categories\/photos\/<\/loc>\s*<\/url>/);
    expect(xml).toMatch(/collections\/top\/<\/loc>\s*<\/url>/);
  });

  it('leaves out a record page the index policy renders noindex', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-sitemap-'));
    roots.push(cwd);
    const config = {
      blueprint: 'project-directory',
      site: { name: 'Open Apps', url: 'https://openappscout.com' },
      routes: {},
      labels: { singular: 'app', plural: 'apps' },
      paths: { publicDir: 'public' },
    } as GroveConfig;

    const result = await buildSitemap(
      {
        generatedAt: '2026-06-24T00:00:00.000Z',
        items: [{ slug: 'reviewed' }, { slug: 'imported', index: false }],
      },
      cwd,
      config,
    );
    const xml = await readFile(result.path, 'utf8');
    expect(xml).toContain('/projects/reviewed/');
    expect(xml).not.toContain('imported');
  });
});

describe('buildSitemapIndex', () => {
  it('includes only non-empty sections', () => {
    const xml = buildSitemapIndex('https://example.com', {
      pages: [],
      records: ['https://example.com/apps/a/'],
      collections: ['https://example.com/c/top/'],
      taxonomies: [],
    });
    expect(xml).toMatch(/<sitemapindex/);
    expect(xml).toMatch(/records\.xml/);
    expect(xml).toMatch(/collections\.xml/);
    expect(xml).not.toMatch(/pages\.xml/);
    expect(xml).not.toMatch(/taxonomies\.xml/);
  });
});

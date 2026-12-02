import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildOgImages,
  ogLocale,
  ogRecordSubline,
  ogStarsLabel,
  renderOgPng,
  templateToElement,
} from './og-image.js';
import type { GroveConfig } from './schema.js';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function configFor(): GroveConfig {
  return {
    blueprint: 'project-directory',
    site: {
      name: 'Open Apps',
      tagline: 'Open-source apps with real codebases.',
      url: 'https://openappscout.com',
    },
    labels: { singular: 'app', plural: 'apps' },
    theme: { primaryColor: '#3b82f6' },
    paths: { publicDir: 'public', generatedDir: 'data/generated' },
  } as GroveConfig;
}

describe('renderOgPng', () => {
  it('renders a 1200×630 PNG for a record template', { timeout: 30_000 }, async () => {
    const png = Buffer.from(
      await renderOgPng({
        kind: 'record',
        siteName: 'Open Apps',
        name: 'Immich',
        descriptor: 'Self-hosted photo and video backup',
        stars: 12345,
        category: 'Photos',
        host: 'openappscout.com',
        accent: '#3b82f6',
      }),
    );
    expect(png.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    // IHDR width/height live at fixed offsets in the first chunk.
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
});

describe('card text', () => {
  it('compacts stars and draws none under 1,000', () => {
    expect(ogStarsLabel(81_234)).toBe('81K');
    expect(ogStarsLabel(1_234)).toBe('1.2K');
    expect(ogStarsLabel(3_374_800)).toBe('3.4M');
    expect(ogStarsLabel(999)).toBeUndefined();
    expect(ogStarsLabel(undefined)).toBeUndefined();
  });

  it('uses the short description, else the first sentence of the summary, cut on a word', () => {
    expect(ogRecordSubline({ description: 'Self-hosted photo backup.', summary: 'Long.' })).toBe(
      'Self-hosted photo backup.',
    );
    expect(
      ogRecordSubline({ summary: 'Backs up photos from your phone. It also runs on a NAS.' }),
    ).toBe('Backs up photos from your phone.');
    const long = ogRecordSubline({
      description:
        'A self-hosted photo and video management solution that backs up, organises and shares the pictures from every phone in a household',
    });
    expect(long?.length).toBeLessThanOrEqual(111);
    expect(long).toMatch(/…$/);
    // Ends on a whole word: the text before the ellipsis is a prefix of words.
    expect(long?.slice(0, -1)).toBe(
      'A self-hosted photo and video management solution that backs up, organises and shares the pictures from every',
    );
    expect(ogRecordSubline({})).toBeUndefined();
  });

  it('draws licence, three platforms and compact stars; "curated" only for hand-picked lists', () => {
    const texts = (node: unknown): string[] => {
      const props = (node as { props: { children?: unknown } }).props;
      const children = props.children;
      if (typeof children === 'string') return [children];
      return Array.isArray(children) ? children.flatMap(texts) : [];
    };
    const record = texts(
      templateToElement({
        kind: 'record',
        siteName: 'Open Apps',
        name: 'Immich',
        descriptor: 'Photo backup.',
        stars: 81_234,
        license: 'AGPL-3.0',
        platforms: ['Android', 'iOS', 'Linux', 'Web'],
        host: 'openappscout.com',
      }),
    );
    expect(record).toContain('AGPL-3.0 · Android · iOS · Linux');
    expect(record).toContain('★ 81K');
    const list = (curated: boolean) =>
      texts(
        templateToElement({
          kind: 'collection',
          siteName: 'Open Apps',
          title: 'Notes apps',
          count: 7,
          noun: 'apps',
          curated,
          host: 'openappscout.com',
        }),
      );
    expect(list(true)).toContain('7 curated apps');
    expect(list(false)).toContain('7 apps');
  });

  it('draws no placeholder shapes without a brand colour', () => {
    const shapes = (node: unknown): number => {
      type Node = { props: { style: Record<string, unknown>; children?: unknown } };
      const { style, children } = (node as Node).props;
      const own = style.backgroundColor ? 1 : 0;
      return own + (Array.isArray(children) ? children.reduce((n, c) => n + shapes(c), 0) : 0);
    };
    const base = { kind: 'default' as const, siteName: 'Open Apps', host: 'openappscout.com' };
    expect(shapes(templateToElement(base))).toBe(0);
    expect(shapes(templateToElement({ ...base, accent: '#3b82f6' }))).toBe(2);
  });

  it('formats og:locale as language_TERRITORY', () => {
    expect(ogLocale('en')).toBe('en_US');
    expect(ogLocale('en-GB')).toBe('en_GB');
    expect(ogLocale('pt_br')).toBe('pt_BR');
    expect(ogLocale('de')).toBe('de_DE');
    expect(ogLocale('ja')).toBe('ja_JP');
    expect(ogLocale(undefined)).toBe('en_US');
  });
});

describe('buildOgImages', () => {
  it('writes the full og/ tree and skips unchanged images on rebuild', {
    timeout: 60_000,
  }, async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-og-'));
    roots.push(cwd);
    const input = {
      records: [{ slug: 'immich', name: 'Immich', descriptor: 'Photo backup', stars: 10 }],
      collections: [{ slug: 'top-photos', title: 'Top Photo Apps', count: 4 }],
      taxonomies: [{ facet: 'category' as const, id: 'photos', label: 'Photos', count: 4 }],
      stats: { totalRecords: 1, repositoryStars: 100 },
    };

    const first = await buildOgImages(cwd, configFor(), input);
    expect(first.failed).toBe(false);
    // home + default + 1 record + 1 collection + 1 taxonomy = 5
    expect(first.written).toBe(5);
    for (const rel of [
      'og/home.png',
      'og/default.png',
      'og/records/immich.png',
      'og/collections/top-photos.png',
      'og/categories/photos.png',
    ]) {
      const info = await stat(join(cwd, 'public', rel));
      expect(info.size).toBeGreaterThan(0);
    }
    const manifest = JSON.parse(
      await readFile(join(cwd, 'data/generated/og-manifest.json'), 'utf8'),
    ) as Record<string, string>;
    expect(Object.keys(manifest)).toHaveLength(5);

    // Second run with identical input: everything skips.
    const second = await buildOgImages(cwd, configFor(), input);
    expect(second).toMatchObject({ written: 0, skipped: 5, failed: false });

    // Changing one record's input regenerates only that image.
    const third = await buildOgImages(cwd, configFor(), {
      ...input,
      records: [{ slug: 'immich', name: 'Immich', descriptor: 'Now different', stars: 10 }],
    });
    expect(third).toMatchObject({ written: 1, skipped: 4, failed: false });
  });

  it('keeps a card unchanged while stars move within the same compact label', {
    timeout: 60_000,
  }, async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-og-'));
    roots.push(cwd);
    const base = { collections: [], taxonomies: [] };
    const record = { slug: 'immich', name: 'Immich', descriptor: 'Photo backup' };
    await buildOgImages(cwd, configFor(), { ...base, records: [{ ...record, stars: 81_234 }] });
    const nextDay = await buildOgImages(cwd, configFor(), {
      ...base,
      records: [{ ...record, stars: 81_301 }],
    });
    expect(nextDay).toMatchObject({ written: 0, skipped: 3 });
    // Under 1,000 stars no count is drawn, so 12 → 40 changes nothing either.
    await buildOgImages(cwd, configFor(), { ...base, records: [{ ...record, stars: 12 }] });
    const small = await buildOgImages(cwd, configFor(), {
      ...base,
      records: [{ ...record, stars: 40 }],
    });
    expect(small).toMatchObject({ written: 0, skipped: 3 });
  });

  it('deletes cards the manifest recorded but the build no longer produces', {
    timeout: 60_000,
  }, async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-og-'));
    roots.push(cwd);
    const base = { collections: [], taxonomies: [] };
    await buildOgImages(cwd, configFor(), {
      ...base,
      records: [
        { slug: 'kept', name: 'Kept' },
        { slug: 'gone', name: 'Gone' },
      ],
    });
    // A hand-placed image the manifest never recorded.
    await writeFile(join(cwd, 'public/og/records/custom.png'), 'x');
    const result = await buildOgImages(cwd, configFor(), {
      ...base,
      records: [{ slug: 'kept', name: 'Kept' }],
    });
    expect(result.removed).toBe(1);
    await expect(stat(join(cwd, 'public/og/records/gone.png'))).rejects.toThrow();
    expect((await stat(join(cwd, 'public/og/records/kept.png'))).size).toBeGreaterThan(0);
    expect((await stat(join(cwd, 'public/og/records/custom.png'))).size).toBe(1);
    const manifest = JSON.parse(
      await readFile(join(cwd, 'data/generated/og-manifest.json'), 'utf8'),
    ) as Record<string, string>;
    expect(Object.keys(manifest)).toEqual(['default.png', 'home.png', 'records/kept.png']);
  });

  it('regenerates when the manifest is corrupt instead of failing', {
    timeout: 60_000,
  }, async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-og-'));
    roots.push(cwd);
    const input = { records: [], collections: [], taxonomies: [] };
    await buildOgImages(cwd, configFor(), input);
    await writeFile(join(cwd, 'data/generated/og-manifest.json'), 'not json', 'utf8');
    const result = await buildOgImages(cwd, configFor(), input);
    expect(result.failed).toBe(false);
    expect(result.written).toBe(2); // home + default
  });
});

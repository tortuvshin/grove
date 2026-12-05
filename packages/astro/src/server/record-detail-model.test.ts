/**
 * Real-module tests for `getRecordDetailModel`'s pre-formatted date
 * fields (`firstCommitYear`, `lastFetchedLabel`, `reviewedAtLabel`).
 *
 * The audit found the sidebar template doing its own `new Date(...)`
 * business logic — this covers the server-side formatting that
 * replaced it, following the same real-module + mocked-generated-JSON
 * pattern as `models-home.test.ts`.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const bodyDir = mkdtempSync(join(tmpdir(), 'grove-record-body-'));
const bodyPath = join(bodyDir, 'with-body.md');
writeFileSync(bodyPath, '# With body\n\nA written review of the project.\n');

function projectRecord() {
  return {
    kind: 'project',
    slug: 'demo',
    name: 'demo',
    description: 'demo description',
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
    visibility: 'keep',
    github: {
      repository: {
        full_name: 'demo/demo',
        stargazers_count: 10,
        forks_count: 2,
        pushed_at: '2026-01-15T00:00:00Z',
        created_at: '2019-03-02T00:00:00Z',
        updated_at: '2026-02-01T00:00:00Z',
        archived: false,
      },
    },
    curation: {
      reviewed: true,
      labels: [],
      lenses: [],
      reviewedAt: '2025-06-10T00:00:00Z',
    },
  };
}

function projectRecordWithoutDates() {
  const record = projectRecord();
  return {
    ...record,
    slug: 'no-dates',
    github: { repository: { full_name: 'demo/no-dates' } },
    curation: { reviewed: true, labels: [], lenses: [] },
  };
}

function projectRecordWithSeoOverride() {
  const record = projectRecord();
  return {
    ...record,
    slug: 'with-seo',
    seo: { title: 'A hand-written title', description: 'A hand-written description.' },
  };
}

function projectRecordWithBody(reviewed: boolean) {
  const record = projectRecord();
  return {
    ...record,
    slug: reviewed ? 'body-reviewed' : 'body-unreviewed',
    content: bodyPath,
    curation: { ...record.curation, reviewed },
  };
}

function hiddenProjectRecord() {
  return { ...projectRecord(), slug: 'hidden', health: { visibility: 'hide' } };
}

const records = [
  projectRecord(),
  projectRecordWithoutDates(),
  projectRecordWithSeoOverride(),
  projectRecordWithBody(true),
  projectRecordWithBody(false),
  hiddenProjectRecord(),
  { ...projectRecord(), slug: 'opted-out', seo: { index: false } },
  { ...projectRecord(), slug: 'with-repo', repoUrl: 'https://github.com/someone/with-repo' },
  { ...projectRecord(), slug: 'updated', addedAt: '2025-01-05', updatedAt: '2026-11-20' },
  { ...projectRecord(), slug: 'stale-update', addedAt: '2025-01-05', updatedAt: '2025-02-01' },
  {
    ...projectRecord(),
    slug: 'rich',
    licenses: ['mpl-2.0', 'mit'],
    licenseModel: 'open-core',
    platforms: ['linux', 'macos'],
    bestFor: ['Teams', 'Solo writers', 'Students'],
    whyListed: ['Local-first', 'Exports Markdown'],
    caveats: ['No mobile app', 'Sync is paid', 'Small team'],
    distribution: {
      channels: [
        { type: 'web', url: 'https://app.rich.example', verified: true },
        { type: 'flatpak', url: 'https://flathub.org/apps/rich', verified: true },
        { type: 'website', url: 'https://github.com/demo/demo', verified: true },
        { type: 'apk', url: 'https://rich.example/app.apk', verified: false },
      ],
    },
    github: {
      repository: {
        ...projectRecord().github.repository,
        archived: true,
        license: { spdx_id: 'NOASSERTION' },
        releases: [
          {
            tag_name: 'v2.1.0',
            html_url: 'https://github.com/demo/demo/releases/tag/v2.1.0',
            published_at: '2026-03-04T00:00:00Z',
          },
        ],
      },
    },
    curation: { reviewed: false, labels: ['hot', 'mature'], lenses: [] },
  },
];

vi.mock('@grove/generated/records.full.json', () => ({ default: { records } }));
vi.mock('@grove/generated/records.index.json', () => ({ default: { records: [] } }));
vi.mock('@grove/generated/site-config.json', () => ({ default: {} }));

const { getRecordDetailModel } = await import('./models.js');

const site = {
  name: 'Test Directory',
  blueprintConfig: {
    id: 'project-directory',
    kind: 'project',
    routeSlug: 'projects',
    itemSlug: 'project',
    labelSingular: 'project',
    labelPlural: 'projects',
  },
};

describe('getRecordDetailModel date fields', () => {
  it('formats firstCommitYear, lastFetchedLabel, and reviewedAtLabel from the raw ISO fields', () => {
    const detail = getRecordDetailModel('demo', site as Parameters<typeof getRecordDetailModel>[1]);
    expect(detail).not.toBeNull();
    expect(detail!.firstCommitYear).toBe(new Date('2019-03-02T00:00:00Z').getUTCFullYear());
    // One format, read in UTC: `site.locale` (default en-US).
    expect(detail!.lastFetchedLabel).toBe('Feb 1, 2026');
    expect(detail!.reviewedAtLabel).toBe('Jun 10, 2025');
    const gb = getRecordDetailModel('demo', {
      ...site,
      locale: 'en-GB',
    } as Parameters<typeof getRecordDetailModel>[1]);
    expect(gb!.reviewedAtLabel).toBe('10 Jun 2025');
  });

  it('returns null for each field when the source data is missing', () => {
    const detail = getRecordDetailModel(
      'no-dates',
      site as Parameters<typeof getRecordDetailModel>[1],
    );
    expect(detail).not.toBeNull();
    expect(detail!.firstCommitYear).toBeNull();
    expect(detail!.lastFetchedLabel).toBeNull();
    expect(detail!.reviewedAtLabel).toBeNull();
  });

  it('shows no review date on an unreviewed record, whose reviewedAt is an import time', () => {
    const detail = getRecordDetailModel(
      'body-unreviewed',
      site as Parameters<typeof getRecordDetailModel>[1],
    );
    expect(detail?.reviewedAtLabel).toBeNull();
  });
});

describe('getRecordDetailModel header identity', () => {
  type Site = Parameters<typeof getRecordDetailModel>[1];

  it('falls back to the owner avatar by default, and not with card.ownerAvatar: false', () => {
    const withOwner = getRecordDetailModel('with-repo', site as Site);
    expect(withOwner?.avatarSrc).toBe('https://github.com/someone.png?size=80');
    const ownOnly = getRecordDetailModel('with-repo', {
      ...site,
      card: { ownerAvatar: false },
    } as Site);
    expect(ownOnly?.avatarSrc).toBeNull();
  });

  it('names the category for the header pill', () => {
    const detail = getRecordDetailModel('demo', site as Site);
    expect(detail?.category).toBe('tools');
    expect(detail?.categoryLabel).toBe('Tools');
  });
});

describe('getRecordDetailModel page dates', () => {
  type Site = Parameters<typeof getRecordDetailModel>[1];
  const nodes = (slug: string) =>
    getRecordDetailModel(slug, site as Site)!.seo.jsonLd as Array<Record<string, unknown>>;
  const pageNode = (slug: string) => nodes(slug)[0]!;

  it('dates the page from the record, never from the repository push', () => {
    const detail = getRecordDetailModel('updated', site as Site)!;
    expect(detail.pageDates).toEqual({ published: '2025-01-05', modified: '2026-11-20' });
    expect(pageNode('updated').datePublished).toBe('2025-01-05');
    expect(pageNode('updated').dateModified).toBe('2026-11-20');
    // No addedAt or updatedAt: the review date, not pushed_at (2026-01-15).
    expect(pageNode('demo').dateModified).toBe('2025-06-10T00:00:00Z');
    expect(pageNode('no-dates').dateModified).toBeUndefined();
  });

  it('describes the page as an ItemPage about the source code', () => {
    const [page, code, crumbs] = nodes('demo');
    const url = 'https://example.com/projects/demo/';
    expect(page).toMatchObject({
      '@type': 'ItemPage',
      '@id': `${url}#page`,
      isPartOf: { '@id': 'https://example.com/#website' },
      mainEntity: { '@id': `${url}#record` },
      breadcrumb: { '@id': `${url}#breadcrumb` },
      publisher: { '@id': 'https://example.com/#org' },
    });
    expect(code).toMatchObject({
      '@type': 'SoftwareSourceCode',
      '@id': `${url}#record`,
      dateCreated: '2019-03-02T00:00:00Z',
      // The code's dates: the repository's last push.
      dateModified: '2026-01-15T00:00:00Z',
    });
    for (const dropped of ['downloadUrl', 'offers', 'operatingSystem', 'applicationCategory']) {
      expect(code).not.toHaveProperty(dropped);
    }
    expect(crumbs).toMatchObject({ '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb` });
  });

  it('describes the share card as "<Name>: <short description>"', () => {
    expect(getRecordDetailModel('demo', site as Site)!.seo.imageAlt).toBe('demo: demo description');
  });

  it('shows "Updated" only when the change is newer than the review and the addition', () => {
    const updated = getRecordDetailModel('updated', site as Site)!;
    expect(updated.updatedAt).toBe('2026-11-20');
    expect(updated.updatedAtLabel).toBe('Nov 20, 2026');
    // Reviewed 2025-06-10, after this update.
    expect(getRecordDetailModel('stale-update', site as Site)!.updatedAt).toBeNull();
    expect(getRecordDetailModel('demo', site as Site)!.updatedAtLabel).toBeNull();
  });
});

describe('getRecordDetailModel seo override', () => {
  it('uses record.seo.title instead of the computed descriptor, with the site suffix', () => {
    const detail = getRecordDetailModel(
      'with-seo',
      site as Parameters<typeof getRecordDetailModel>[1],
    );
    expect(detail).not.toBeNull();
    expect(detail!.seo.title).toBe('A hand-written title | Test Directory');
  });

  it('uses record.seo.description over the curated summary and GitHub description', () => {
    const detail = getRecordDetailModel(
      'with-seo',
      site as Parameters<typeof getRecordDetailModel>[1],
    );
    expect(detail).not.toBeNull();
    expect(detail!.seo.description).toBe('A hand-written description.');
  });

  it('falls back to the computed title/description when no override is set', () => {
    const detail = getRecordDetailModel('demo', site as Parameters<typeof getRecordDetailModel>[1]);
    expect(detail).not.toBeNull();
    expect(detail!.seo.title).not.toBe('A hand-written title');
    expect(detail!.seo.title).toContain('demo');
  });
});

describe('getRecordDetailModel index policy', () => {
  type Site = Parameters<typeof getRecordDetailModel>[1];
  const withPolicy = (recordIndexPolicy: 'all' | 'editorial' | 'editorial-and-reviewed') =>
    ({ ...site, seo: { recordIndexPolicy } }) as Site;
  const robotsFor = (slug: string, s: Site) => {
    const { seo } = getRecordDetailModel(slug, s)!;
    return seo.noindex ? seo.robots : 'index';
  };

  it('indexes every record by default, with no robots override', () => {
    for (const slug of ['demo', 'body-reviewed', 'body-unreviewed']) {
      const { seo } = getRecordDetailModel(slug, site as Site)!;
      expect(seo.noindex).toBeUndefined();
      expect(seo.robots).toBeUndefined();
    }
  });

  it("'editorial' noindexes (follow) records without a written body", () => {
    const s = withPolicy('editorial');
    expect(robotsFor('demo', s)).toBe('noindex,follow');
    expect(robotsFor('body-unreviewed', s)).toBe('index');
    expect(robotsFor('body-reviewed', s)).toBe('index');
  });

  it('renders a hidden record noindex,follow under every policy', () => {
    expect(robotsFor('hidden', site as Site)).toBe('noindex,follow');
    expect(robotsFor('hidden', withPolicy('editorial'))).toBe('noindex,follow');
  });

  it('renders a record with seo.index: false noindex,follow', () => {
    expect(robotsFor('opted-out', site as Site)).toBe('noindex,follow');
  });

  it("'editorial-and-reviewed' also needs curation.reviewed", () => {
    const s = withPolicy('editorial-and-reviewed');
    expect(robotsFor('demo', s)).toBe('noindex,follow');
    expect(robotsFor('body-unreviewed', s)).toBe('noindex,follow');
    expect(robotsFor('body-reviewed', s)).toBe('index');
  });
});

describe('getRecordDetailModel record page', () => {
  type Site = Parameters<typeof getRecordDetailModel>[1];
  const siteWith = {
    ...site,
    taxonomy: {
      licenses: [
        {
          id: 'mpl-2.0',
          name: 'Mozilla Public License 2.0',
          url: 'https://spdx.org/licenses/MPL-2.0.html',
        },
        { id: 'mit', name: 'MIT License', url: 'https://spdx.org/licenses/MIT.html' },
      ],
    },
    outbound: { ref: 'dir.example' },
  } as Site;

  it('static archived status: no pulse, no "Trending", human label copy', () => {
    const rich = getRecordDetailModel('rich', siteWith)!;
    expect(rich.activityBadge).toEqual({ label: 'Archived', tone: 'dead', pulse: false });
    expect(rich.curationLabelIds).toEqual(['hot', 'mature']);
    expect(rich.curationLabels).toEqual(['Established']);
    const renamed = getRecordDetailModel('rich', {
      ...siteWith,
      recordPage: { curationLabels: { mature: 'Long-running' } },
    } as Site)!;
    expect(renamed.curationLabels).toEqual(['Long-running']);
  });

  it('marks an unreviewed record and titles its notes "Listing notes"', () => {
    const rich = getRecordDetailModel('rich', siteWith)!;
    expect(rich.review).toEqual({ reviewed: false, label: 'Listed, not yet reviewed' });
    expect(rich.notes.title).toBe('Listing notes');
    const custom = getRecordDetailModel('rich', {
      ...siteWith,
      recordPage: {
        unreviewed: { label: 'Not reviewed', href: '/about/#reviews', notesTitle: 'Notes' },
      },
    } as Site)!;
    expect(custom.review).toEqual({
      reviewed: false,
      label: 'Not reviewed',
      href: '/about/#reviews',
    });
    expect(custom.notes.title).toBe('Notes');
    const demo = getRecordDetailModel('demo', siteWith)!;
    expect(demo.review).toEqual({ reviewed: true });
    expect(demo.notes.title).toBe('Editorial summary');
  });

  it('splits notes between the header verdict and the notes block without repeats', () => {
    const rich = getRecordDetailModel('rich', siteWith)!;
    expect(rich.verdict).toEqual({
      bestFor: ['Teams', 'Solo writers'],
      whyListed: ['Local-first'],
      caveats: ['No mobile app'],
      moreCaveats: 2,
    });
    expect(rich.notes).toMatchObject({
      bestFor: ['Students'],
      whyListed: ['Exports Markdown'],
      caveats: ['Sync is paid', 'Small team'],
    });
    const none = getRecordDetailModel('rich', {
      ...siteWith,
      recordPage: { headerCaveats: 0 },
    } as Site)!;
    expect(none.verdict.caveats).toEqual([]);
    expect(none.notes.caveats).toHaveLength(3);
  });

  it('builds the fact strip with a qualified license and the latest release', () => {
    const rich = getRecordDetailModel('rich', siteWith)!;
    expect(rich.facts.map((f) => f.key)).toEqual([
      'stars',
      'last-commit',
      'release',
      'license',
      'first-commit',
    ]);
    expect(rich.facts.find((f) => f.key === 'license')).toMatchObject({
      value: 'MPL-2.0',
      qualifier: 'open core',
      title: 'MPL-2.0, MIT',
    });
    expect(rich.facts.find((f) => f.key === 'release')).toMatchObject({
      value: 'v2.1.0',
      qualifier: 'Mar 4, 2026',
    });
  });

  it('orders verified install channels local-first, never the repository', () => {
    const rich = getRecordDetailModel('rich', siteWith)!;
    expect(rich.install.map((c) => c.type)).toEqual(['flathub', 'web-app']);
    // Stores keep their URLs; the app's own site carries the ref.
    expect(rich.install[1]?.url).toBe('https://app.rich.example/?ref=dir.example');
  });

  it('falls back to the record license and nests the app when asked', () => {
    const code = (s: Site) =>
      (getRecordDetailModel('rich', s)!.seo.jsonLd as Array<Record<string, unknown>>)[1]!;
    expect(code(siteWith).license).toBe('https://spdx.org/licenses/MPL-2.0.html');
    expect(code(siteWith)).not.toHaveProperty('targetProduct');
    const withApp = code({ ...siteWith, recordPage: { softwareApplication: true } } as Site);
    expect(withApp['@type']).toBe('SoftwareSourceCode');
    expect(withApp.targetProduct).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'demo',
      applicationCategory: expect.any(String),
    });
    expect(String((withApp.targetProduct as { operatingSystem: string }).operatingSystem)).toMatch(
      /linux/i,
    );
  });
});

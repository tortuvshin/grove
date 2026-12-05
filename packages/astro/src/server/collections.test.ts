import type { Collection, CollectionEntry } from '@grove-dev/core';
import { describe, expect, it } from 'vitest';
import {
  getCollectionIndexModel,
  getCollectionPageModel,
  getCollectionTeaserModel,
  getCollectionTiles,
  getRecordContextModel,
  pickSimilarRecords,
  recordsToCollectionEntries,
} from './collections.js';

describe('recordsToCollectionEntries', () => {
  it('maps a full record to a CollectionEntry', () => {
    const records = [
      {
        slug: 'crewai',
        name: 'CrewAI',
        description: 'Agent framework',
        stack: 'python',
        stacks: ['python'],
        platforms: ['linux', 'macos'],
        license: 'MIT',
        visibility: 'keep',
        stars: 100,
        pushedAt: '2026-01-15T00:00:00Z',
        lastCommitAt: '2026-02-01T00:00:00Z',
        category: 'agents',
        tags: ['multi-agent', 'automation'],
        scores: { curation: 0.8, activity: 0.7 },
      },
    ];
    const entries = recordsToCollectionEntries(records as never, { routeSlug: 'projects' });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      slug: 'crewai',
      title: 'CrewAI',
      description: 'Agent framework',
      url: '/projects/crewai/',
      stack: 'python',
      platform: ['linux', 'macos'],
      licenses: ['MIT'],
      status: 'keep',
      stars: 100,
      pushedAt: '2026-01-15T00:00:00Z',
      curationScore: 0.8,
      activityScore: 0.7,
      categories: expect.arrayContaining(['agents', 'multi-agent', 'automation']),
    });
  });

  it('filters out hidden records', () => {
    const records = [
      { slug: 'a', name: 'A', visibility: 'keep' },
      { slug: 'b', name: 'B', visibility: 'hide' },
    ];
    const entries = recordsToCollectionEntries(records as never, { routeSlug: 'projects' });
    expect(entries.map((e) => e.slug)).toEqual(['a']);
  });

  it('applies card.ownerAvatar: false — the record logo or no avatar at all', () => {
    const records = [
      { slug: 'own', name: 'Own', logoUrl: '/logos/own.svg', repoUrl: 'https://github.com/o/own' },
      { slug: 'owner', name: 'Owner', repoUrl: 'https://github.com/someone/owner' },
    ];
    const withOwner = recordsToCollectionEntries(records as never, { routeSlug: 'apps' });
    expect(withOwner[1]?.avatarUrl).toBe('https://github.com/someone.png?size=80');
    const ownOnly = recordsToCollectionEntries(records as never, {
      blueprintConfig: { routeSlug: 'apps' },
      card: { ownerAvatar: false },
    });
    expect(ownOnly[0]?.avatarUrl).toBe('/logos/own.svg');
    expect(ownOnly[1]?.avatarUrl).toBeUndefined();
  });

  it('falls back to stacks[0] when stack is missing', () => {
    const records = [{ slug: 'x', name: 'X', stacks: ['node'] }];
    const entries = recordsToCollectionEntries(records as never, { routeSlug: 'projects' });
    expect(entries[0].stack).toBe('node');
  });

  it('prefers lastCommitAt when pushedAt is missing', () => {
    const records = [{ slug: 'x', name: 'X', lastCommitAt: '2026-03-01T00:00:00Z' }];
    const entries = recordsToCollectionEntries(records as never, { routeSlug: 'projects' });
    expect(entries[0].pushedAt).toBe('2026-03-01T00:00:00Z');
  });

  it('deduplicates categories when category is also in tags', () => {
    const records = [{ slug: 'x', name: 'X', category: 'agents', tags: ['agents', 'x'] }];
    const entries = recordsToCollectionEntries(records as never, { routeSlug: 'projects' });
    expect(entries[0].categories).toEqual(['agents', 'x']);
  });

  it("defaults routeSlug to 'projects' when not provided", () => {
    const records = [{ slug: 'x', name: 'X' }];
    const entries = recordsToCollectionEntries(records as never, {});
    expect(entries[0].url).toBe('/projects/x/');
  });

  it('populates repoHref from repoUrl and homepageHref from links.website', () => {
    const records = [
      {
        slug: 'crewai',
        name: 'CrewAI',
        repoUrl: 'https://github.com/crewAIInc/crewAI',
        links: { github: 'https://github.com/other/repo', website: 'https://crewai.com' },
      },
    ];
    const entries = recordsToCollectionEntries(records as never, {});
    expect(entries[0].repoHref).toBe('https://github.com/crewAIInc/crewAI');
    expect(entries[0].homepageHref).toBe('https://crewai.com');
  });

  it('falls back to links.github when repoUrl is missing', () => {
    const records = [{ slug: 'x', name: 'X', links: { github: 'https://github.com/foo/bar' } }];
    const entries = recordsToCollectionEntries(records as never, {});
    expect(entries[0].repoHref).toBe('https://github.com/foo/bar');
  });
});

const collection: Collection = {
  slug: 'top-ai-agents',
  kind: 'curated',
  title: 'Top AI Agents',
  description: 'Best agent frameworks.',
  query: { stacks: ['python'] },
  ranking: { preset: 'quality' },
  seo: { index: true },
  editorial: { selectionNote: 'Ranked by activity and curation.' },
};

const otherCollection: Collection = {
  slug: 'top-tools',
  kind: 'curated',
  title: 'Top Tools',
  description: 'All tools.',
  query: { stacks: ['python'] },
  ranking: { preset: 'recency' },
  seo: { index: true },
};

const emptyCollection: Collection = {
  slug: 'no-matches',
  kind: 'curated',
  title: 'No Matches',
  description: "Won't match anything.",
  query: { stacks: ['rust'] },
  ranking: { preset: 'recency' },
  seo: { index: true },
};

const entries: CollectionEntry[] = [
  {
    slug: 'crewai',
    title: 'CrewAI',
    description: 'Agent framework',
    url: '/projects/crewai/',
    stack: 'python',
    curationScore: 0.9,
    activityScore: 0.8,
  },
  {
    slug: 'dify',
    title: 'Dify',
    description: 'LLM platform',
    url: '/projects/dify/',
    stack: 'python',
    curationScore: 0.7,
    activityScore: 0.6,
  },
  {
    slug: 'flowise',
    title: 'Flowise',
    description: 'Node tool',
    url: '/projects/flowise/',
    stack: 'node',
    curationScore: 0.5,
    activityScore: 0.4,
  },
];

describe('getCollectionPageModel', () => {
  it('returns ranked entries filtered by query', () => {
    const model = getCollectionPageModel(collection, entries, [collection, otherCollection]);
    expect(model.total).toBe(2);
    expect(model.isEmpty).toBe(false);
    expect(model.entries.map((e) => e.slug)).toEqual(['crewai', 'dify']);
  });

  it('exposes editorial selection note', () => {
    const model = getCollectionPageModel(collection, entries, [collection]);
    expect(model.collection.selectionNote).toBe('Ranked by activity and curation.');
  });

  it('returns related collections (max 4)', () => {
    const model = getCollectionPageModel(collection, entries, [collection, otherCollection]);
    expect(model.related).toHaveLength(1);
    expect(model.related[0].slug).toBe('top-tools');
  });

  it('reports empty when no entries match, and keeps the empty page out of the index', () => {
    const model = getCollectionPageModel(emptyCollection, entries, [collection, otherCollection]);
    expect(model.isEmpty).toBe(true);
    expect(model.seo.noindex).toBe(true);
  });

  it('describes a hand-picked entry with its note and reports the full list size', () => {
    const picked: Collection = {
      ...collection,
      query: {},
      entries: [{ slug: 'dify', note: 'Pick it for the workflow editor.', pinned: true }],
    };
    const model = getCollectionPageModel(picked, entries, [picked], {
      siteUrl: 'https://example.com',
    });
    expect(model.entries.map((e) => e.slug)).toEqual(['dify']);
    expect(model.entries[0]?.note).toBe('Pick it for the workflow editor.');
    const list = (model.seo.jsonLd as Array<Record<string, unknown>>).find(
      (node) => node['@type'] === 'ItemList',
    ) as { numberOfItems: number; itemListElement: Array<{ description?: string }> };
    expect(list.numberOfItems).toBe(1);
    expect(list.itemListElement[0]?.description).toBe('Pick it for the workflow editor.');
  });

  it('exposes faq, review date and body path, and emits FAQPage only when there are questions', () => {
    const withFaq: Collection = {
      ...collection,
      content: './content/collections/top.md',
      editorial: { ...collection.editorial, lastReviewedAt: '2026-09-01' },
      faq: [{ q: 'Is it free?', a: 'Yes.' }],
    };
    const model = getCollectionPageModel(withFaq, entries, [withFaq], {
      siteUrl: 'https://example.com',
    });
    expect(model.faq).toEqual([{ q: 'Is it free?', a: 'Yes.' }]);
    expect(model.collection.lastReviewedAt).toBe('2026-09-01');
    expect(model.collection.content).toBe('./content/collections/top.md');
    const types = (model.seo.jsonLd as Array<Record<string, unknown>>).map((node) => node['@type']);
    expect(types).toContain('FAQPage');

    const plain = getCollectionPageModel(collection, entries, [collection]);
    expect(plain.faq).toEqual([]);
    expect(
      (plain.seo.jsonLd as Array<Record<string, unknown>>).map((node) => node['@type']),
    ).not.toContain('FAQPage');
  });
});

describe('getCollectionPageModel index policy', () => {
  const editorialSite = { seo: { collectionIndexPolicy: 'editorial' as const } };

  it("indexes a non-empty collection by default and under 'all'", () => {
    for (const site of [undefined, { seo: { collectionIndexPolicy: 'all' as const } }]) {
      const model = getCollectionPageModel(collection, entries, [collection], site);
      expect(model.seo.noindex).toBe(false);
      expect(model.seo.robots).toBeUndefined();
    }
  });

  it("'editorial' noindexes (follow) a collection without an introduction", () => {
    const model = getCollectionPageModel(collection, entries, [collection], editorialSite);
    expect(model.seo.noindex).toBe(true);
    expect(model.seo.robots).toBe('noindex,follow');
  });

  it("'editorial' keeps a collection with an introduction indexable", () => {
    const introduced: Collection = {
      ...collection,
      editorial: { ...collection.editorial, introduction: 'Why these four, and for whom.' },
    };
    const model = getCollectionPageModel(introduced, entries, [introduced], editorialSite);
    expect(model.seo.noindex).toBe(false);
  });

  it('renders seo.index: false as noindex,follow', () => {
    const optedOut: Collection = { ...collection, seo: { index: false } };
    for (const site of [undefined, editorialSite]) {
      const model = getCollectionPageModel(optedOut, entries, [optedOut], site);
      expect(model.seo.noindex).toBe(true);
      expect(model.seo.robots).toBe('noindex,follow');
    }
  });

  it('does not let seo.index: true override the policy', () => {
    const forced: Collection = { ...collection, seo: { index: true } };
    const model = getCollectionPageModel(forced, entries, [forced], editorialSite);
    expect(model.seo.noindex).toBe(true);
    expect(model.seo.robots).toBe('noindex,follow');
  });

  it('leaves an empty collection on its own noindex rule', () => {
    const model = getCollectionPageModel(emptyCollection, entries, [collection], editorialSite);
    expect(model.seo.noindex).toBe(true);
    expect(model.seo.robots).toBeUndefined();
  });
});

describe('collection page: one name across title, meta and JSON-LD', () => {
  const site = { name: 'Open Apps', siteUrl: 'https://example.com' };
  const node = (jsonLd: unknown, type: string) =>
    (jsonLd as Array<Record<string, unknown>>).find((n) => [n['@type']].flat().includes(type));

  it('names the CollectionPage by the title without the site suffix', () => {
    const model = getCollectionPageModel(collection, entries, [collection], site);
    expect(model.seo.title).toBe('Top AI Agents — 2 items | Open Apps');
    expect(node(model.seo.jsonLd, 'CollectionPage')).toMatchObject({
      name: 'Top AI Agents — 2 items',
      description: model.seo.description,
    });
  });

  it('follows the seo.title and seo.description overrides', () => {
    const overridden: Collection = {
      ...collection,
      seo: { index: true, title: 'Best AI Agent Frameworks', description: 'Four picks, compared.' },
    };
    const model = getCollectionPageModel(overridden, entries, [overridden], site);
    expect(model.seo.title).toBe('Best AI Agent Frameworks');
    expect(node(model.seo.jsonLd, 'CollectionPage')).toMatchObject({
      name: 'Best AI Agent Frameworks',
      description: 'Four picks, compared.',
    });
  });

  it('keeps the meta description and JSON-LD description identical when truncated', () => {
    const long: Collection = { ...collection, description: `${'A long sentence. '.repeat(20)}` };
    const model = getCollectionPageModel(long, entries, [long], site);
    expect(node(model.seo.jsonLd, 'CollectionPage')?.description).toBe(model.seo.description);
    expect(model.seo.description.length).toBeLessThanOrEqual(160);
  });
});

describe('collection intent', () => {
  const hub: Collection = {
    ...collection,
    slug: 'notion-alternatives',
    subject: 'notion',
    query: { relatedTo: { subjects: ['notion'] } },
  };
  const handPicked: Collection = {
    ...collection,
    slug: 'picks',
    query: {},
    entries: [{ slug: 'dify' }],
  };

  it('classifies hubs, hand-picked lists and live views', () => {
    const model = getCollectionIndexModel([hub, handPicked, collection], entries);
    expect(model.collections.map((c) => [c.slug, c.intent])).toEqual([
      ['notion-alternatives', 'alternatives'],
      ['picks', 'curated'],
      ['top-ai-agents', 'live'],
    ]);
    const tiles = getCollectionTiles([hub, handPicked, collection], entries);
    expect(tiles.map((t) => t.intent)).toEqual(['alternatives', 'curated', 'live']);
    expect(getCollectionPageModel(hub, entries, [hub]).collection.intent).toBe('alternatives');
  });

  it('counts a list with curator notes as curated, even with a query', () => {
    const noted: Collection = { ...collection, entries: [{ slug: 'dify', note: 'Why.' }] };
    expect(getCollectionPageModel(noted, entries, [noted]).collection.intent).toBe('curated');
  });

  it('describes the index without build jargon, naming only the groups it has', () => {
    const model = getCollectionIndexModel([handPicked, collection], entries, {
      name: 'Open Apps',
      blueprintConfig: { labelPlural: 'apps' },
    });
    expect(model.seo?.description).toBe(
      '2 collections of apps on Open Apps: hand-picked shortlists and live rankings.',
    );
    expect(model.seo?.description).not.toMatch(/generated|source files/);
  });

  it('takes title and description overrides on the index', () => {
    const model = getCollectionIndexModel(
      [collection],
      entries,
      { name: 'Open Apps', siteUrl: 'https://example.com' },
      { title: 'Open Source App Collections', description: 'Lists worth reading.' },
    );
    expect(model.seo?.title).toBe('Open Source App Collections');
    expect(model.seo?.description).toBe('Lists worth reading.');
    const page = ((model.seo?.jsonLd ?? []) as Array<Record<string, unknown>>).find((n) =>
      [n['@type']].flat().includes('CollectionPage'),
    );
    expect(page).toMatchObject({
      name: 'Open Source App Collections',
      description: 'Lists worth reading.',
    });
  });
});

describe('getCollectionIndexModel', () => {
  it('counts entries per collection', () => {
    const model = getCollectionIndexModel([collection, otherCollection], entries);
    expect(model.total).toBe(2);
    expect(model.collections).toHaveLength(2);
    const agentCol = model.collections.find((c) => c.slug === 'top-ai-agents');
    expect(agentCol?.count).toBe(2);
    expect(agentCol?.url).toBe('/collections/top-ai-agents/');
  });
});

describe('getCollectionTeaserModel', () => {
  it('respects the limit', () => {
    const model = getCollectionTeaserModel([collection, otherCollection], entries, 1);
    expect(model.collections).toHaveLength(1);
  });

  it("uses the project's route slug for entry URLs", () => {
    const model = getCollectionTeaserModel([collection], entries, 5);
    expect(model.collections[0].count).toBe(2);
  });
});

describe('getRecordContextModel', () => {
  const stream: CollectionEntry[] = [
    {
      slug: 'appflowy',
      title: 'AppFlowy',
      description: 'Docs and wikis.',
      url: '/apps/appflowy/',
      stars: 60000,
      relations: [{ type: 'alternative-to', to: 'notion' }],
    },
    {
      slug: 'affine',
      title: 'AFFiNE',
      description: 'Docs and whiteboards.',
      url: '/apps/affine/',
      stars: 40000,
      relations: [{ type: 'alternative-to', to: 'notion' }],
    },
    {
      slug: 'anytype',
      title: 'Anytype',
      description: 'Local-first notes.',
      url: '/apps/anytype/',
      stars: 5000,
      relations: [{ type: 'alternative-to', to: 'notion' }],
    },
    {
      slug: 'mattermost',
      title: 'Mattermost',
      description: 'Team chat.',
      url: '/apps/mattermost/',
      relations: [{ type: 'alternative-to', to: 'slack' }],
    },
  ];
  const base = {
    kind: 'curated' as const,
    description: 'd',
    ranking: { preset: 'curated' as const },
    seo: { index: true },
  };
  const hub: Collection = {
    ...base,
    slug: 'open-source-notion-alternatives',
    title: 'Open Source Notion Alternatives',
    subject: 'notion',
    query: { relatedTo: { type: 'alternative-to', subjects: ['notion'] } },
  };
  const chat: Collection = {
    ...base,
    slug: 'team-chat',
    title: 'Team chat',
    query: {},
    entries: [{ slug: 'mattermost' }],
  };
  const subjects = [
    { id: 'notion', name: 'Notion', url: 'https://www.notion.com' },
    { id: 'slack', name: 'Slack' },
  ];
  const input = { collections: [hub, chat], entries: stream, subjects };

  it('resolves relations against the vocabulary and links the hub', () => {
    const model = getRecordContextModel(
      {
        slug: 'appflowy',
        relations: [
          {
            type: 'alternative-to',
            to: 'notion',
            evidence: { type: 'self-described', quote: 'The open source Notion alternative' },
          },
          { type: 'alternative-to', to: 'not-in-vocabulary' },
        ],
      },
      input,
    );
    expect(model.relations).toEqual([
      {
        type: 'alternative-to',
        label: 'Alternative to',
        subject: { id: 'notion', name: 'Notion', url: 'https://www.notion.com' },
        evidence: { type: 'self-described', quote: 'The open source Notion alternative' },
        hub: {
          title: 'Open Source Notion Alternatives',
          url: '/collections/open-source-notion-alternatives/',
        },
      },
    ]);
  });

  it('lists sibling records by stars, without the record itself', () => {
    const model = getRecordContextModel(
      { slug: 'anytype', relations: [{ type: 'alternative-to', to: 'notion' }] },
      { ...input, relatedLimit: 1 },
    );
    expect(model.relatedRecords).toHaveLength(1);
    expect(model.relatedRecords[0]?.records.map((r) => r.slug)).toEqual(['appflowy']);
    expect(model.relatedRecords[0]?.hub?.url).toBe('/collections/open-source-notion-alternatives/');
  });

  it('omits the hub when no collection declares the subject, and sibling groups with nobody in them', () => {
    const model = getRecordContextModel(
      { slug: 'mattermost', relations: [{ type: 'alternative-to', to: 'slack' }] },
      input,
    );
    expect(model.relations[0]?.hub).toBeUndefined();
    expect(model.relatedRecords).toEqual([]);
  });

  it('reports the collections the record appears in, by query or by pick', () => {
    expect(
      getRecordContextModel({ slug: 'affine' }, input).collectionMembership.map((c) => c.slug),
    ).toEqual(['open-source-notion-alternatives']);
    expect(
      getRecordContextModel({ slug: 'mattermost' }, input).collectionMembership.map((c) => c.slug),
    ).toEqual(['team-chat']);
  });

  it('marks each membership with its kind and whether its page is indexable', () => {
    const quiet: Collection = { ...chat, slug: 'quiet-chat', seo: { index: false } };
    const [hubMembership] = getRecordContextModel({ slug: 'affine' }, input).collectionMembership;
    expect(hubMembership).toMatchObject({ kind: 'hub', indexable: true });
    const memberships = getRecordContextModel(
      { slug: 'mattermost' },
      { ...input, collections: [chat, quiet] },
    ).collectionMembership;
    expect(memberships.map((m) => [m.slug, m.kind, m.indexable])).toEqual([
      ['team-chat', 'list', true],
      ['quiet-chat', 'list', false],
    ]);
    // Under the editorial policy a list with no introduction is noindex.
    expect(
      getRecordContextModel(
        { slug: 'mattermost' },
        { ...input, collections: [chat], collectionIndexPolicy: 'editorial' },
      ).collectionMembership[0]?.indexable,
    ).toBe(false);
  });
});

describe('similar records', () => {
  const entry = (slug: string, extra: Partial<CollectionEntry>): CollectionEntry => ({
    slug,
    title: slug.toUpperCase(),
    description: `${slug} description`,
    url: `/apps/${slug}/`,
    ...extra,
  });
  const stream: CollectionEntry[] = [
    entry('self', { category: 'notes', stack: 'flutter', tags: ['markdown', 'sync'] }),
    entry('same-cat-stack', { category: 'notes', stack: 'flutter', stars: 1 }),
    entry('same-cat', { category: 'notes', stack: 'rust', stars: 90_000 }),
    entry('same-cat-tags', { category: 'notes', tags: ['markdown', 'sync'] }),
    entry('tags-elsewhere', { category: 'games', tags: ['markdown', 'sync'] }),
    entry('tag-and-cat', { category: 'notes', tags: ['sync'] }),
    entry('tag-and-stack', { category: 'games', stack: 'flutter', tags: ['markdown'] }),
    entry('stack-only', { category: 'games', stack: 'flutter' }),
    entry('one-tag', { category: 'games', tags: ['markdown'] }),
    entry('platforms-only', { category: 'games', platform: ['android', 'ios', 'linux', 'web'] }),
    entry('quiet', { category: 'notes', stack: 'flutter', noindex: true }),
    entry('vetoed', { category: 'notes', stack: 'flutter' }),
  ];
  const self = {
    slug: 'self',
    category: 'notes',
    stack: 'flutter',
    tags: ['markdown', 'sync'],
    platforms: ['android', 'ios', 'linux', 'web'],
  };

  it('ranks by tags, then stack and platforms, then category, never by stars', () => {
    const picks = pickSimilarRecords(self, stream, { eligible: (slug) => slug !== 'vetoed' });
    // Two shared tags lead (same category breaks their tie); one tag plus
    // the stack beats one tag plus the category; category + stack alone
    // comes last. Weak matches — category only, stack only, one tag only,
    // platforms only — are left out; quiet (noindex) and vetoed too.
    expect(picks.map((p) => p.slug)).toEqual([
      'same-cat-tags',
      'tags-elsewhere',
      'tag-and-stack',
      'tag-and-cat',
      'same-cat-stack',
    ]);
    // Deterministic: the same input always gives the same order.
    const reversed = pickSimilarRecords(self, [...stream].reverse(), {
      eligible: (s) => s !== 'vetoed',
    });
    expect(reversed).toEqual(picks);
  });

  it('adds a labelled group when evidenced relations give fewer than four records', () => {
    const model = getRecordContextModel(self, {
      collections: [],
      entries: stream,
      taxonomy: {
        categories: [{ id: 'notes', name: 'Notes' }],
        stacks: [{ id: 'flutter', name: 'Flutter' }],
      },
      plural: 'apps',
      isRelatedEligible: (slug) => slug !== 'vetoed',
    });
    expect(model.relatedRecords).toEqual([]);
    expect(model.similarRecords?.label).toBe('More Notes apps');
    expect(model.similarRecords?.records).toHaveLength(5);
    expect(model.similarRecords?.records[0]).toMatchObject({
      url: expect.stringMatching(/^\/apps\//),
    });
  });

  it('shows nothing rather than weak matches', () => {
    const model = getRecordContextModel(
      { slug: 'lonely', category: 'notes', stack: 'go', tags: ['unique'] },
      { collections: [], entries: stream, plural: 'apps' },
    );
    expect(model.similarRecords).toBeUndefined();
  });

  it('labels by stack when fewer than three picks share the category', () => {
    const model = getRecordContextModel(
      { ...self, category: 'tools' },
      {
        collections: [],
        entries: stream,
        taxonomy: { stacks: [{ id: 'flutter', name: 'Flutter' }] },
        plural: 'apps',
      },
    );
    expect(model.similarRecords?.label).toBe('More Flutter apps');
  });
});

describe('getCollectionTiles', () => {
  const entries: CollectionEntry[] = [
    {
      slug: 'a',
      title: 'A',
      description: '',
      url: '/apps/a/',
      avatarUrl: 'https://img/a',
      stars: 10,
    },
    { slug: 'b', title: 'B', description: '', url: '/apps/b/' },
  ];
  const curated = {
    slug: 'picks',
    kind: 'curated',
    title: 'Picks',
    description: 'Fallback.',
    query: {},
    ranking: { preset: 'curated' },
    entries: [{ slug: 'a', note: 'Best for X.' }, { slug: 'b' }],
    editorial: { introduction: 'First sentence. Second one.', lastReviewedAt: '2026-09-01' },
  } as unknown as Collection;

  it('builds a card with takeaway, faces, examples and review date', () => {
    const [tile] = getCollectionTiles([curated], entries, {
      blueprintConfig: { labelSingular: 'app', labelPlural: 'apps' },
    });
    expect(tile?.takeaway).toBe('First sentence.');
    expect(tile?.editorial).toBe(true);
    expect(tile?.countLabel).toBe('2 apps');
    expect(tile?.faces).toEqual([{ title: 'A', avatarUrl: 'https://img/a' }]);
    expect(tile?.examples[0]).toMatchObject({ slug: 'a', note: 'Best for X.', stars: 10 });
    expect(tile?.reviewedAt).toBe('2026-09-01');
  });
});

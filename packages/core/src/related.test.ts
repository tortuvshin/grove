import { describe, expect, it } from 'vitest';
import type { Collection, CollectionEntry } from './collections.js';
import { findRelated } from './related.js';

const collections: Collection[] = [
  {
    slug: 'top-flutter',
    kind: 'curated',
    title: 'Top Flutter',
    description: 'x',
    query: { stacks: ['flutter'] },
    ranking: { preset: 'quality' },
    seo: { index: true },
  },
  {
    slug: 'active-flutter',
    kind: 'curated',
    title: 'Active Flutter',
    description: 'x',
    query: { stacks: ['flutter'], excludeStatuses: ['archived'] },
    ranking: { preset: 'active' },
    seo: { index: true },
  },
  {
    slug: 'top-finance',
    kind: 'curated',
    title: 'Top Finance',
    description: 'x',
    query: { categories: ['finance'] },
    ranking: { preset: 'quality' },
    seo: { index: true },
  },
  {
    slug: 'flutter-mobile',
    kind: 'curated',
    title: 'Flutter Mobile',
    description: 'flutter for mobile',
    query: { stacks: ['flutter'] },
    ranking: { preset: 'quality' },
    seo: { index: true },
  },
];

describe('findRelated', () => {
  it('returns collections sharing query keys', () => {
    const out = findRelated(collections[0], collections, 5);
    expect(out.map((c) => c.slug)).toContain('active-flutter');
    expect(out.map((c) => c.slug)).toContain('flutter-mobile');
    expect(out.map((c) => c.slug)).not.toContain('top-flutter');
  });
  it('respects the limit and orders by overlap', () => {
    const out = findRelated(collections[0], collections, 1);
    expect(out).toHaveLength(1);
    // Both active-flutter and flutter-mobile have 1 overlapping key (stack:flutter).
    // With limit 1, the first one defined in the input array wins (stable sort).
    expect(out[0].slug).toBe('active-flutter');
  });
});

describe('findRelated — subjects', () => {
  const make = (slug: string, extra: Partial<Collection>): Collection => ({
    slug,
    kind: 'curated',
    title: slug,
    description: 'x',
    query: {},
    ranking: { preset: 'curated' },
    seo: { index: true },
    ...extra,
  });

  const entry = (slug: string, category: string, tags: string[] = []): CollectionEntry => ({
    slug,
    title: slug,
    description: '',
    url: `/apps/${slug}/`,
    category,
    tags,
  });
  const entries = [
    entry('obsidian', 'notes', ['markdown']),
    entry('joplin', 'notes', ['markdown', 'sync']),
    entry('logseq', 'notes', ['outliner']),
    entry('immich', 'photos', ['backup']),
    entry('mattermost', 'chat', ['team']),
  ];
  const picks = (...slugs: string[]) => slugs.map((slug) => ({ slug }));

  it('relates collections whose members share categories, hubs first, tags breaking ties', () => {
    const hub = make('notion-alternatives', {
      subject: 'notion',
      entries: picks('obsidian', 'joplin'),
    });
    const markdown = make('markdown-notes', { entries: picks('joplin') });
    const outliners = make('outliners', { entries: picks('logseq') });
    const evernote = make('evernote-alternatives', {
      subject: 'evernote',
      entries: picks('logseq', 'immich'),
    });
    const chat = make('team-chat', { entries: picks('mattermost') });
    const all = [chat, outliners, markdown, evernote, hub];
    const out = findRelated(hub, all, 4, { entries }).map((c) => c.slug);
    // evernote-alternatives: a hub, 1 of 2 categories shared (50%) → first.
    // markdown-notes and outliners: notes only (100%); markdown shares a tag.
    expect(out).toEqual(['evernote-alternatives', 'markdown-notes', 'outliners']);
    // The order does not depend on the file order.
    expect(findRelated(hub, [...all].reverse(), 4, { entries }).map((c) => c.slug)).toEqual(out);
  });

  it('leaves out collections the caller rejects, and honours a `related` override', () => {
    const hub = make('notion-alternatives', { subject: 'notion', entries: picks('obsidian') });
    const markdown = make('markdown-notes', { entries: picks('joplin') });
    const outliners = make('outliners', { entries: picks('logseq') });
    const chat = make('team-chat', { entries: picks('mattermost') });
    const all = [hub, markdown, outliners, chat];
    expect(
      findRelated(hub, all, 4, {
        entries,
        isEligible: (c) => c.slug !== 'outliners',
      }).map((c) => c.slug),
    ).toEqual(['markdown-notes']);
    const pinned = { ...hub, related: ['team-chat', 'missing', 'outliners'] };
    expect(findRelated(pinned, all, 4, { entries }).map((c) => c.slug)).toEqual([
      'team-chat',
      'outliners',
    ]);
  });

  it('relates a hub to a collection that queries the same subject', () => {
    const hub = make('notion-alternatives', { subject: 'notion' });
    const notes = make('note-apps', { query: { relatedTo: { subjects: ['notion', 'evernote'] } } });
    const other = make('chat-apps', { subject: 'slack' });
    expect(findRelated(hub, [hub, notes, other], 4).map((c) => c.slug)).toEqual(['note-apps']);
  });
});

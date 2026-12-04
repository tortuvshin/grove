/**
 * `card` config on `buildProjectCardModel`: the signal row, the
 * stale-only update line and the owner-avatar fallback. The defaults
 * (no site `card` block) must reproduce the card as it was.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@grove/generated/records.full.json', () => ({ default: { records: [] } }));
vi.mock('@grove/generated/records.index.json', () => ({ default: { records: [] } }));
vi.mock('@grove/generated/site-config.json', () => ({ default: {} }));

const { buildProjectCardModel } = await import('./models.js');

const now = Date.parse('2026-12-01T00:00:00Z');

function projectRecord(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'project' as const,
    slug: 'demo-app',
    name: 'Demo App',
    description: 'A demo project record.',
    category: 'tools',
    tags: [],
    stacks: [],
    platforms: ['linux', 'windows'],
    licenses: ['mit', 'agpl-3.0'],
    relations: [{ type: 'alternative-to', to: 'notion' }],
    repoUrl: 'https://github.com/acme/demo-app',
    github: { stars: 10, pushedAt: '2026-11-25T00:00:00Z', license: 'NOASSERTION' },
    links: {},
    curation: { reviewed: true, labels: [], lenses: [] },
    visibility: 'keep',
    ...overrides,
  };
}

describe('buildProjectCardModel card options', () => {
  it('renders the pre-option card by default', () => {
    const model = buildProjectCardModel(projectRecord() as never, {}, { now });
    expect(model.signals).toEqual([]);
    expect(model.hasUpdated).toBe(true);
    expect(model.isStale).toBe(false);
    expect(model.avatarUrl).toBe('https://avatars.githubusercontent.com/acme?v=4&s=80');
  });

  it('builds the signal row from card.signals', () => {
    const model = buildProjectCardModel(
      projectRecord() as never,
      {},
      {
        card: { signals: ['license', 'platforms', 'reviewed', 'replaces'] },
        names: { subjects: [{ id: 'notion', name: 'Notion' }] },
        now,
      },
    );
    expect(model.signals.map((s) => [s.id, s.label])).toEqual([
      ['license', 'MIT + AGPL-3.0'],
      ['platforms', 'linux, windows'],
      ['reviewed', 'Reviewed'],
      ['replaces', 'Replaces Notion'],
    ]);
  });

  it('shows the update line only as a stale warning in `stale` mode', () => {
    const card = { updated: 'stale' as const, staleAfterDays: 180 };
    const fresh = buildProjectCardModel(projectRecord() as never, {}, { card, now });
    expect(fresh.hasUpdated).toBe(false);
    const old = buildProjectCardModel(
      projectRecord({ github: { stars: 1, pushedAt: '2025-01-01T00:00:00Z' } }) as never,
      {},
      { card, now },
    );
    expect(old.hasUpdated).toBe(true);
    expect(old.isStale).toBe(true);
  });

  it('prefers the record logo, and drops the owner avatar when turned off', () => {
    const logo = buildProjectCardModel(
      projectRecord({ logoUrl: 'https://example.com/logo.png' }) as never,
      {},
      { card: { ownerAvatar: false } },
    );
    expect(logo.avatarUrl).toBe('https://example.com/logo.png');
    const none = buildProjectCardModel(
      projectRecord() as never,
      {},
      { card: { ownerAvatar: false } },
    );
    expect(none.avatarUrl).toBeUndefined();
    expect(none.initials).toBeTruthy();
  });
});

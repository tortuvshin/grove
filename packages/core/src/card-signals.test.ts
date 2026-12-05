import { describe, expect, it } from 'vitest';
import {
  cardSignals,
  cardUpdatedState,
  isOlderThanDays,
  normalizeCardConfig,
} from './card-signals.js';

const record = {
  licenses: ['mit', 'agpl-3.0'],
  github: { license: 'NOASSERTION' },
  platforms: ['linux', 'macos', 'windows', 'android', 'ios', 'web'],
  curation: { reviewed: true },
  relations: [
    { type: 'alternative-to', to: 'notion' },
    { type: 'alternative-to', to: 'obsidian' },
    { type: 'alternative-to', to: 'evernote' },
  ],
};

const names = {
  platforms: [{ id: 'macos', name: 'macOS' }],
  subjects: [
    { id: 'notion', name: 'Notion' },
    { id: 'obsidian', name: 'Obsidian' },
  ],
};

describe('cardSignals', () => {
  it('renders nothing by default', () => {
    expect(cardSignals(record)).toEqual([]);
  });

  it('builds the configured signals in fixed order', () => {
    const signals = cardSignals(
      record,
      { signals: ['replaces', 'reviewed', 'platforms', 'license'] },
      names,
    );
    expect(signals.map((s) => s.id)).toEqual(['license', 'platforms', 'reviewed', 'replaces']);
  });

  it('shows every curated license and ignores GitHub NOASSERTION', () => {
    const [license] = cardSignals(record, { signals: ['license'] });
    expect(license?.label).toBe('MIT + AGPL-3.0');
  });

  it('names a license from the taxonomy, and spells an unnamed one in capitals', () => {
    const [license] = cardSignals(
      { licenses: ['mit', 'aal', 'bsd'] },
      { signals: ['license'] },
      { licenses: [{ id: 'mit', name: 'MIT License' }] },
    );
    expect(license?.label).toBe('MIT License + AAL + BSD');
    if (license?.id !== 'license') throw new Error('expected license');
    expect(license.ids).toEqual(['MIT', 'AAL', 'BSD']);
  });

  it('caps platform icons and counts the rest', () => {
    const [platforms] = cardSignals(record, { signals: ['platforms'], maxPlatforms: 5 }, names);
    expect(platforms?.id).toBe('platforms');
    if (platforms?.id !== 'platforms') throw new Error('expected platforms');
    expect(platforms.items).toHaveLength(5);
    expect(platforms.items[1]).toEqual({ id: 'macos', label: 'macOS' });
    expect(platforms.overflow).toBe(1);
  });

  it('names at most two replaced products', () => {
    const [replaces] = cardSignals(record, { signals: ['replaces'] }, names);
    expect(replaces?.label).toBe('Replaces Notion, Obsidian +1');
  });

  it('leaves out signals with nothing to say', () => {
    expect(
      cardSignals(
        { licenses: [], github: { license: 'NOASSERTION' }, curation: { reviewed: false } },
        { signals: ['license', 'platforms', 'reviewed', 'replaces'] },
      ),
    ).toEqual([]);
  });
});

describe('cardUpdatedState', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const fresh = '2026-11-20T00:00:00Z';
  const old = '2025-12-01T00:00:00Z';

  it('shows every date by default', () => {
    expect(cardUpdatedState(fresh, {}, now)).toEqual({ show: true, stale: false });
    expect(cardUpdatedState(old, {}, now)).toEqual({ show: true, stale: true });
  });

  it('shows only stale dates in `stale` mode', () => {
    expect(cardUpdatedState(fresh, { updated: 'stale' }, now).show).toBe(false);
    expect(cardUpdatedState(old, { updated: 'stale' }, now).show).toBe(true);
    expect(cardUpdatedState(old, { updated: 'stale', staleAfterDays: 400 }, now).show).toBe(false);
  });

  it('never shows a date in `never` mode or without one', () => {
    expect(cardUpdatedState(old, { updated: 'never' }, now).show).toBe(false);
    expect(cardUpdatedState(null, {}, now).show).toBe(false);
  });

  it('ignores invalid dates', () => {
    expect(isOlderThanDays('not a date', 1, now)).toBe(false);
  });
});

describe('normalizeCardConfig', () => {
  it('keeps known values and drops unknown ones', () => {
    expect(
      normalizeCardConfig({
        signals: ['replaces', 'bogus', 'license'],
        updated: 'sometimes',
        staleAfterDays: 90,
        maxPlatforms: 0,
        ownerAvatar: false,
      }),
    ).toEqual({ signals: ['license', 'replaces'], staleAfterDays: 90, ownerAvatar: false });
  });

  it('returns an empty config for missing input', () => {
    expect(normalizeCardConfig(undefined)).toEqual({});
    expect(normalizeCardConfig('x')).toEqual({});
  });
});

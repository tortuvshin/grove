import { describe, expect, it } from 'vitest';
import { latestDate, pageDates } from './page-dates.js';
import { resourceSchema } from './schema.js';

describe('pageDates', () => {
  it('publishes on addedAt and modifies on the latest of updatedAt, reviewedAt and addedAt', () => {
    expect(
      pageDates({
        addedAt: '2026-01-10',
        updatedAt: '2026-11-02',
        curation: { reviewedAt: '2026-06-01T00:00:00Z' },
      }),
    ).toEqual({ published: '2026-01-10', modified: '2026-11-02' });
    expect(
      pageDates({ addedAt: '2026-01-10', curation: { reviewedAt: '2026-06-01T00:00:00Z' } }),
    ).toEqual({ published: '2026-01-10', modified: '2026-06-01T00:00:00Z' });
  });

  it('ignores invalid dates', () => {
    expect(pageDates({ addedAt: 'soon', updatedAt: 'not a date' })).toEqual({});
    expect(pageDates({ addedAt: '2026-01-10', updatedAt: '' })).toEqual({
      published: '2026-01-10',
      modified: '2026-01-10',
    });
  });

  it('works without addedAt', () => {
    expect(pageDates({ updatedAt: '2026-03-01' })).toEqual({ modified: '2026-03-01' });
    expect(pageDates({})).toEqual({});
  });
});

describe('record updatedAt', () => {
  const record = (updatedAt: string) =>
    resourceSchema.safeParse({ kind: 'project', slug: 'a', name: 'A', updatedAt });

  it('accepts YYYY-MM-DD and ISO date-times, and rejects anything else', () => {
    expect(record('2026-12-03').success).toBe(true);
    expect(record('2026-12-03T10:15:00Z').success).toBe(true);
    expect(record('2026-12-03T10:15:00.000+02:00').success).toBe(true);
    expect(record('last week').success).toBe(false);
    expect(record('2026-13-40').success).toBe(false);
  });
});

describe('latestDate', () => {
  it('compares instants, not strings', () => {
    expect(latestDate('2026-05-01T23:00:00-05:00', '2026-05-02')).toBe('2026-05-01T23:00:00-05:00');
    expect(latestDate(undefined, null, 'x')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { formatDate } from './directory-format.js';
import { curationLabelDisplay, installChannels, licenseSummary } from './record-page.js';

describe('curationLabelDisplay', () => {
  it('maps curator shorthand to visitor copy', () => {
    expect(curationLabelDisplay(['hot', 'mature', 'new'])).toEqual([
      'Trending',
      'Established',
      'New',
    ]);
  });

  it('drops "Trending" on an archived or stale repository', () => {
    expect(curationLabelDisplay(['hot', 'mature'], { archived: true })).toEqual(['Established']);
    expect(curationLabelDisplay(['hot'], { stale: true })).toEqual([]);
  });

  it('takes overrides, hides a label set to false and capitalizes unknown ids', () => {
    expect(
      curationLabelDisplay(['hot', 'featured', 'beta'], {
        names: { hot: 'Popular', featured: false },
      }),
    ).toEqual(['Popular', 'Beta']);
  });
});

describe('installChannels', () => {
  const repoUrl = 'https://github.com/acme/app';

  it('keeps verified channels only and never the repository', () => {
    const out = installChannels(
      [
        { type: 'fdroid', url: 'https://f-droid.org/packages/app', verified: false },
        { type: 'website', url: repoUrl, verified: true },
        { type: 'website', url: 'https://github.com/acme/other', verified: true },
        { type: 'github-releases', url: `${repoUrl}/releases`, verified: true },
      ],
      { repoUrl },
    );
    expect(out.map((c) => c.type)).toEqual(['github-releases']);
    expect(out[0]?.action).toBe('Download from GitHub Releases');
  });

  it('ranks local installs above a hosted web app by default', () => {
    const channels = [
      { type: 'web', url: 'https://app.example.com', verified: true },
      { type: 'self-host', url: 'https://docs.example.com/docker', verified: true },
      { type: 'flatpak', url: 'https://flathub.org/apps/x', verified: true },
    ];
    expect(installChannels(channels).map((c) => c.type)).toEqual([
      'flathub',
      'self-host',
      'web-app',
    ]);
    expect(installChannels(channels, { preferLocal: false }).map((c) => c.type)).toEqual([
      'web-app',
      'flathub',
      'self-host',
    ]);
  });

  it('puts the channel marked primary first', () => {
    const out = installChannels([
      { type: 'app-store', url: 'https://apps.apple.com/x', verified: true },
      { type: 'website', url: 'https://example.com/download', verified: true, primary: true },
    ]);
    expect(out[0]).toMatchObject({ type: 'website', primary: true, host: 'example.com' });
    expect(out[0]?.action).toBe('Download from example.com');
  });

  it('names a channel from its label, the lookup, then its type', () => {
    const out = installChannels(
      [
        { type: 'fdroid', url: 'https://f-droid.org/a', verified: true },
        { type: 'play-store', url: 'https://play.google.com/a', verified: true, label: 'Play' },
        { type: 'microsoft-store', url: 'https://apps.microsoft.com/a', verified: true },
      ],
      { labelFor: (type) => (type === 'fdroid' ? 'F-Droid' : undefined) },
    );
    expect(out.map((c) => c.action)).toEqual([
      'Get it on F-Droid',
      'Get it on Play',
      'Get it on Microsoft Store',
    ]);
  });
});

describe('licenseSummary', () => {
  it('shows one license plainly', () => {
    expect(licenseSummary({ names: ['MIT'] })).toEqual({ label: 'MIT', all: ['MIT'] });
  });

  it('qualifies open core and several licenses', () => {
    expect(licenseSummary({ names: ['MIT'], model: 'open-core' })?.qualifier).toBe('open core');
    expect(licenseSummary({ names: ['MIT', 'MPL-2.0'] })?.qualifier).toBe('+1 more');
    expect(licenseSummary({ names: ['GPL-3.0'], model: 'multi-license' })?.qualifier).toBe(
      'multiple licenses',
    );
  });

  it('returns null without a license', () => {
    expect(licenseSummary({ names: [] })).toBeNull();
  });
});

describe('formatDate', () => {
  it('reads the date in UTC and in the given locale', () => {
    expect(formatDate('2026-01-05')).toBe('Jan 5, 2026');
    expect(formatDate('2026-01-05T23:30:00Z')).toBe('Jan 5, 2026');
    expect(formatDate('2026-01-05', 'en-GB')).toBe('5 Jan 2026');
    expect(formatDate(null)).toBe('—');
  });
});

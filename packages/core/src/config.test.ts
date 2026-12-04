import { describe, expect, it } from 'vitest';
import { defineConfig } from './config.js';

describe('Grove config', () => {
  it('accepts an optional GA4 measurement id', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      analytics: { googleAnalyticsId: 'G-TEST123' },
    });

    expect(config.analytics.googleAnalyticsId).toBe('G-TEST123');
  });

  it('rejects analytics ids that are not GA4 measurement ids', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        analytics: { googleAnalyticsId: 'UA-123-1' },
      }),
    ).toThrow(/GA4 measurement ID/);
  });
});

describe('footer.poweredBy', () => {
  it('defaults to on so a Grove site says it is one', () => {
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.footer.poweredBy).toBe(true);
  });

  it('can be turned off', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      footer: { poweredBy: false },
    });
    expect(config.footer.poweredBy).toBe(false);
  });
});

describe('browse.facets contract', () => {
  it('preserves the configured facet order', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      browse: { facets: ['stack', 'license', 'category'] },
    });
    expect(config.browse.facets).toEqual(['stack', 'license', 'category']);
  });

  it('defaults to category + tags when browse is omitted', () => {
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.browse.facets).toEqual(['category', 'tags']);
  });

  it('rejects unknown facet ids instead of silently dropping them', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        // @ts-expect-error deliberate typo — must fail at runtime too
        browse: { facets: ['category', 'platfrom'] },
      }),
    ).toThrow();
  });

  it('rejects plural spellings — canonical ids only', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        // @ts-expect-error plural spelling is not canonical
        browse: { facets: ['categories'] },
      }),
    ).toThrow();
  });

  it('rejects duplicate facet ids', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        browse: { facets: ['category', 'category'] },
      }),
    ).toThrow(/duplicate/);
  });

  it('fails legacy top-level facets with a migration message', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        // @ts-expect-error legacy key — clean break with pointed error
        facets: ['category', 'tags'],
      }),
    ).toThrow(/browse\.facets/);
  });
});

describe('theme.primaryColor validation', () => {
  it('has NO default — unset means the neutral ink treatment', () => {
    // No arbitrary brand hue is injected: without a configured
    // primaryColor, BaseLayout emits no --grove-theme-primary* vars
    // and styles.css falls back to the foreground color.
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.theme.primaryColor).toBeUndefined();
  });

  it('accepts an explicit brand hex', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      theme: { primaryColor: '#4f46e5' },
    });
    expect(config.theme.primaryColor).toBe('#4f46e5');
  });

  it('rejects non-hex values', () => {
    expect(() =>
      defineConfig({
        site: { name: 'Directory' },
        theme: { primaryColor: 'rebeccapurple' },
      }),
    ).toThrow(/hex color/);
  });
});

describe('theme.fonts', () => {
  it('is optional — the default system stacks stay in place', () => {
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.theme.fonts).toBeUndefined();
  });

  it('accepts font-family lists, quoted family names included', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      theme: { fonts: { sans: '"Inter Variable", Inter, sans-serif', mono: 'JetBrains Mono' } },
    });
    expect(config.theme.fonts?.sans).toBe('"Inter Variable", Inter, sans-serif');
    expect(config.theme.fonts?.display).toBeUndefined();
    expect(config.theme.fonts?.mono).toBe('JetBrains Mono');
  });

  it('rejects values that could break out of the style attribute', () => {
    for (const sans of ['Inter; color: red', 'Inter}', '</style>']) {
      expect(() =>
        defineConfig({ site: { name: 'Directory' }, theme: { fonts: { sans } } }),
      ).toThrow(/font-family/);
    }
  });
});

describe('press, outbound and nav menus', () => {
  it('accepts press mentions, outbound settings and nav menus', () => {
    const config = defineConfig({
      site: {
        name: 'Directory',
        press: [
          { outlet: 'Astro', title: 'Roundup', url: 'https://astro.build/x/', date: '2026-08' },
        ],
      },
      outbound: { ref: 'directory.dev' },
      nav: [
        { label: 'Browse', href: '/apps/', children: [{ label: 'Stacks', href: '/stacks/' }] },
        { label: 'Collections', href: '/collections/', menu: 'collections' },
      ],
    });
    expect(config.site.press[0]?.outlet).toBe('Astro');
    expect(config.outbound.ref).toBe('directory.dev');
    expect(config.nav[0]?.children?.[0]?.href).toBe('/stacks/');
  });

  it('defaults press to empty and outbound to the site host', () => {
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.site.press).toEqual([]);
    expect(config.outbound.ref).toBeUndefined();
    expect(config.outbound.skipHosts).toEqual([]);
  });

  it('rejects a press date that is not YYYY-MM', () => {
    expect(() =>
      defineConfig({
        site: {
          name: 'Directory',
          press: [{ outlet: 'A', title: 'B', url: 'https://a.dev/', date: 'August' }],
        },
      }),
    ).toThrow(/YYYY-MM/);
  });
});

describe('seo.staticPaths', () => {
  it('defaults to the scaffold about and contributors pages', () => {
    const config = defineConfig({ site: { name: 'Directory' } });
    expect(config.seo.staticPaths).toEqual(['about/', 'contributors/']);
  });

  it('accepts renamed static pages', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      seo: { staticPaths: ['about/', 'community/'] },
    });
    expect(config.seo.staticPaths).toEqual(['about/', 'community/']);
  });
});

describe('nav featured collections', () => {
  it('keeps the featured slugs of a collections menu in order', () => {
    const config = defineConfig({
      site: { name: 'Directory' },
      nav: [
        { label: 'Collections', href: '/collections/', menu: 'collections', featured: ['b', 'a'] },
      ],
    });
    expect(config.nav[0]?.featured).toEqual(['b', 'a']);
  });
});

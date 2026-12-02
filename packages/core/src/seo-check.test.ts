import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkBuiltSite } from './seo-check.js';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const SITE = 'https://example.com';

function page(opts: {
  path: string;
  title: string;
  description?: string;
  robots?: string;
  canonical?: string;
  body?: string;
  jsonLd?: unknown[];
}): string {
  const canonical = opts.canonical ?? `${SITE}${opts.path}`;
  return [
    '<html><head>',
    ...(opts.jsonLd
      ? [`<script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>`]
      : []),
    `<title>${opts.title}</title>`,
    `<meta name="description" content="${opts.description ?? `About ${opts.title}`}">`,
    `<meta name="robots" content="${opts.robots ?? 'index,follow'}">`,
    `<link rel="canonical" href="${canonical}">`,
    '<script data-grove-param-robots>/* */</script>',
    '</head><body>',
    opts.body ?? '<p>content</p>',
    '</body></html>',
  ].join('\n');
}

async function site(pages: Record<string, string>, sitemap: string[]) {
  const root = await mkdtemp(join(tmpdir(), 'grove-seo-check-'));
  roots.push(root);
  await mkdir(join(root, 'data', 'generated'), { recursive: true });
  await mkdir(join(root, 'data', 'collections'), { recursive: true });
  await writeFile(
    join(root, 'data', 'generated', 'site-config.json'),
    JSON.stringify({ siteUrl: SITE, blueprintConfig: { routeSlug: 'apps' } }),
  );
  await writeFile(
    join(root, 'data', 'generated', 'records.full.json'),
    JSON.stringify({ records: [] }),
  );
  for (const [path, html] of Object.entries(pages)) {
    const dir = join(root, 'dist', path);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), html);
  }
  await writeFile(
    join(root, 'dist', 'sitemap.xml'),
    `<urlset>${sitemap.map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('')}</urlset>`,
  );
  return root;
}

describe('checkBuiltSite', () => {
  it('passes a consistent site', async () => {
    const root = await site(
      {
        '/': page({ path: '/', title: 'Home' }),
        '/about/': page({ path: '/about/', title: 'About' }),
      },
      ['/', '/about/'],
    );
    const result = await checkBuiltSite({ root });
    expect(result.errors).toEqual([]);
    expect(result.indexable).toBe(2);
  });

  it('flags duplicate titles, a foreign canonical and a page missing from the sitemap', async () => {
    const root = await site(
      {
        '/': page({ path: '/', title: 'Same' }),
        '/a/': page({ path: '/a/', title: 'Same', canonical: `${SITE}/elsewhere/` }),
      },
      ['/'],
    );
    const { errors } = await checkBuiltSite({ root });
    expect(errors).toEqual(
      expect.arrayContaining([
        '/a/: canonical points to https://example.com/elsewhere/',
        '/a/: indexable but not in the sitemap',
        expect.stringMatching(/^duplicate <title> "Same"/),
      ]),
    );
  });

  it('warns about a clipped description and a repository-slug H1', async () => {
    const root = await site(
      {
        '/apps/my-app/': page({
          path: '/apps/my-app/',
          title: 'My App',
          description: 'A tool that does many things and then stops in the middle of…',
          body: '<h1 class="x">my-cool_app</h1>',
        }),
        '/apps/glim/': page({ path: '/apps/glim/', title: 'Glim', body: '<h1>Glim</h1>' }),
      },
      ['/apps/my-app/', '/apps/glim/'],
    );
    const { errors, warnings } = await checkBuiltSite({ root });
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      '/apps/my-app/: description is clipped — shorten its source copy',
      '/apps/my-app/: H1 "my-cool_app" looks like a repository slug — set the record\'s name',
    ]);
  });

  it('flags a noindex page the sitemap still lists', async () => {
    const root = await site(
      { '/hidden/': page({ path: '/hidden/', title: 'Hidden', robots: 'noindex,follow' }) },
      ['/hidden/'],
    );
    const { errors } = await checkBuiltSite({ root });
    expect(errors).toContain('/hidden/: noindex, but listed in the sitemap');
  });

  it('finds a retired brand in visible text, not in scripts', async () => {
    const root = await site(
      {
        '/': page({
          path: '/',
          title: 'Home',
          body: '<p>Reviewed by Old Name curators</p><script>var x = "Old Name";</script>',
        }),
      },
      ['/'],
    );
    const { errors } = await checkBuiltSite({ root, retiredBrands: ['Old Name'] });
    expect(errors).toEqual(['/: retired brand "Old Name" in page text']);
  });

  it('flags internal links that land on a redirect', async () => {
    const body = [
      '<a href="/apps?tag=rust">rust</a>',
      '<a href="/apps?tag=go">go</a>',
      `<a href="${SITE}/about">About</a>`,
      '<form action="/apps" method="get"></form>',
      '<a href="/contributors/">Community</a>',
      // Fine: slash paths, files, external and fragment links, scripts.
      '<a href="/apps/?tag=rust">rust</a>',
      '<a href="/llms.txt">llms</a>',
      '<a href="https://github.com/x/y">repo</a>',
      '<a href="#top">top</a>',
      '<script>const u = "<a href=\\"/apps\\">";</script>',
    ].join('\n');
    const root = await site(
      {
        '/': page({ path: '/', title: 'Home', body }),
        '/apps/': page({ path: '/apps/', title: 'Apps' }),
        '/about/': page({ path: '/about/', title: 'About' }),
      },
      ['/', '/apps/', '/about/'],
    );
    await writeFile(join(root, 'dist', '_redirects'), '/contributors/ /community/ 301\n');
    await writeFile(join(root, 'dist', 'llms.txt'), '# llms\n');
    const { errors } = await checkBuiltSite({ root });
    expect(errors).toEqual([
      'link to /apps redirects to /apps/ — add the trailing slash (3 link(s), e.g. from /)',
      'link to /about redirects to /about/ — add the trailing slash (1 link(s), e.g. from /)',
      'link to /contributors/ hits a _redirects rule — link the destination (1 link(s), e.g. from /)',
    ]);
  });

  it('flags links from indexable pages that lead nowhere, and links to hidden records', async () => {
    const links = [
      '<a href="/apps/gone/">gone</a>',
      '<a href="/apps/hidden-one/">hidden</a>',
      '<a href="/old/thing/">old</a>',
      '<a href="/rss.xml">feed</a>',
      '<a href="/categories/quiet/">quiet</a>',
    ].join('\n');
    const root = await site(
      {
        '/': page({ path: '/', title: 'Home', body: links }),
        '/about/': page({ path: '/about/', title: 'About', body: links }),
        '/apps/hidden-one/': page({
          path: '/apps/hidden-one/',
          title: 'Hidden one',
          robots: 'noindex,follow',
        }),
        '/categories/quiet/': page({
          path: '/categories/quiet/',
          title: 'Quiet',
          robots: 'noindex,follow',
        }),
        // A noindex page's own dead links are not reported.
        '/submit/': page({
          path: '/submit/',
          title: 'Submit',
          robots: 'noindex,nofollow',
          body: '<a href="/nowhere/">x</a>',
        }),
      },
      ['/', '/about/'],
    );
    await writeFile(
      join(root, 'data', 'generated', 'records.full.json'),
      JSON.stringify({ records: [{ slug: 'hidden-one', health: { visibility: 'hide' } }] }),
    );
    await writeFile(join(root, 'dist', '_redirects'), '/old/* /new/:splat 301\n');
    await writeFile(join(root, 'dist', 'rss.xml'), '<rss/>');
    const { errors, warnings } = await checkBuiltSite({ root });
    expect(errors).toEqual([
      'link to /apps/gone/ from indexable page(s) /, /about/ leads nowhere — no page, file or redirect is built there',
    ]);
    expect(warnings).toEqual([
      'link to hidden record /apps/hidden-one/ (noindex,follow) from indexable page(s) /, /about/ — drop the link or list the record again',
    ]);
  });

  it('expects noindex,follow on a record with seo.index: false', async () => {
    const root = await site(
      {
        '/': page({ path: '/', title: 'Home', body: '<a href="/apps/quiet/">q</a>' }),
        '/apps/quiet/': page({ path: '/apps/quiet/', title: 'Quiet' }),
        '/apps/kept/': page({ path: '/apps/kept/', title: 'Kept', robots: 'noindex,follow' }),
      },
      ['/', '/apps/quiet/'],
    );
    await writeFile(
      join(root, 'data', 'generated', 'records.full.json'),
      JSON.stringify({
        records: [
          { slug: 'quiet', seo: { index: false } },
          { slug: 'kept', seo: { index: false } },
        ],
      }),
    );
    const result = await checkBuiltSite({ root });
    expect(result.errors).toEqual([
      '/apps/quiet/: indexable, but expected noindex (seo.index: false)',
    ]);
    expect(result.warnings).toEqual([]);
    expect(result.policyNoindex).toBe(1);
  });

  it('expects an ItemPage and an allowlisted SoftwareSourceCode node on record pages', async () => {
    const code = {
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      '@id': `${SITE}/apps/good/#record`,
      name: 'Good',
      description: 'x',
    };
    const itemPage = { '@context': 'https://schema.org', '@type': 'ItemPage' };
    const root = await site(
      {
        '/apps/good/': page({ path: '/apps/good/', title: 'Good', jsonLd: [itemPage, code] }),
        '/apps/old/': page({
          path: '/apps/old/',
          title: 'Old',
          jsonLd: [
            {
              ...code,
              '@type': ['SoftwareApplication', 'SoftwareSourceCode'],
              downloadUrl: 'https://x.example/dl',
            },
          ],
        }),
      },
      ['/apps/good/', '/apps/old/'],
    );
    await writeFile(
      join(root, 'data', 'generated', 'records.full.json'),
      JSON.stringify({ records: [{ slug: 'good' }, { slug: 'old' }] }),
    );
    const { errors } = await checkBuiltSite({ root });
    expect(errors).toEqual([
      '/apps/old/: no ItemPage JSON-LD',
      '/apps/old/: record JSON-LD is typed SoftwareApplication — it needs an offer or rating the directory cannot vouch for',
      '/apps/old/: unverified JSON-LD field(s): downloadUrl',
    ]);
  });

  it('reports a missing build instead of throwing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'grove-seo-check-empty-'));
    roots.push(root);
    const { errors } = await checkBuiltSite({ root });
    expect(errors[0]).toMatch(/does not exist/);
  });
});

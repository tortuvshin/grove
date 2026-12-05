/**
 * Tests for the markdown → safe-HTML pipeline in `directory.ts`.
 *
 * `directory.ts` imports `@grove/generated/*.json` at module load (build-time
 * artifacts), which don't exist in the test environment. We mock those JSON
 * imports so the module can be loaded for its pure functions (specifically
 * `renderMarkdownToSafeHtml`).
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@grove/generated/records.full.json', () => ({ default: { records: [] } }));
vi.mock('@grove/generated/records.index.json', () => ({ default: { records: [] } }));
vi.mock('@grove/generated/site-config.json', () => ({ default: {} }));

const { renderMarkdownToSafeHtml, renderPageMarkdownToSafeHtml } = await import('./directory.js');

describe('renderMarkdownToSafeHtml', () => {
  it('renders basic paragraphs', () => {
    const html = renderMarkdownToSafeHtml('Hello, **world**.');
    expect(html).toContain('<strong>world</strong>');
  });

  it('renders headings with stable ids', () => {
    const html = renderMarkdownToSafeHtml('## My Section');
    expect(html).toMatch(/<h2[^>]*id="my-section"[^>]*>My Section<\/h2>/);
  });

  it('deduplicates repeated heading ids', () => {
    const html = renderMarkdownToSafeHtml('## Examples\n\n## Examples\n');
    const ids = [...html.matchAll(/id="(examples(?:-\d+)?)"/g)].map((m) => m[1]);
    expect(ids).toEqual(['examples', 'examples-2']);
  });

  it('strips script tags from the body', () => {
    const html = renderMarkdownToSafeHtml(
      'Some text.\n\n<script>alert("xss")</script>\n\nMore text.',
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert(');
  });

  it('strips inline event handler attributes from links', () => {
    const html = renderMarkdownToSafeHtml('[click](https://example.com "onclick=alert(1)")');
    // The sanitizer's allowlist is `["href", "title", "rel", "target"]` for
    // `<a>` tags — `onclick` is never an attribute. (The substring `onclick=`
    // may appear inside a `title="…"` tooltip, but that's plain text.)
    expect(html).not.toMatch(/<a[^>]*\sonclick\s*=/i);
    expect(html).toContain('href="https://example.com"');
  });

  it('opens external links with noopener and keeps the referrer', () => {
    const html = renderMarkdownToSafeHtml('[link](https://example.com)');
    expect(html).toContain('rel="noopener"');
    expect(html).not.toContain('noreferrer');
    expect(html).toContain('target="_blank"');
  });

  it('keeps links that stay on the site in the same tab', () => {
    for (const href of ['/apps/immich/', '#setup', '../stacks/flutter/']) {
      const html = renderMarkdownToSafeHtml(`[link](${href})`);
      expect(html).toContain(`href="${href}"`);
      expect(html).not.toContain('target=');
      expect(html).not.toContain('rel=');
    }
  });

  it('treats protocol-relative links as external', () => {
    const html = renderMarkdownToSafeHtml('[link](//example.com/x)');
    expect(html).toContain('target="_blank"');
  });

  it('rejects javascript: URLs', () => {
    const html = renderMarkdownToSafeHtml('[evil](javascript:alert(1))');
    expect(html).not.toContain('javascript:');
    expect(html).not.toMatch(/<a[^>]*href/);
  });

  it('forces img loading=lazy decoding=async', () => {
    const html = renderMarkdownToSafeHtml('![alt](https://example.com/img.png)');
    expect(html).toMatch(/loading="lazy"/);
    expect(html).toMatch(/decoding="async"/);
  });

  it('strips style attributes from disallowed tags', () => {
    const html = renderMarkdownToSafeHtml(
      '<a href="https://example.com" style="color:red">link</a>',
    );
    expect(html).not.toMatch(/<a[^>]*style/);
  });

  it('renders GFM tables inside the table-wrap div', () => {
    const md = `
| col1 | col2 |
| ---- | ---- |
| a    | b    |
`;
    const html = renderMarkdownToSafeHtml(md);
    expect(html).toContain('grove-prose-table-wrap');
    expect(html).toContain('<table>');
    expect(html).toContain('<thead>');
    expect(html).toContain('<tbody>');
  });

  it('renders a comparison table with row headers, a named corner and column labels', () => {
    const md = `
| | [AppFlowy](/apps/appflowy/) | AFFiNE |
|---|---|---|
| Platforms | macOS, Linux | web |
| License | AGPL-3.0 | MIT |
`;
    const html = renderMarkdownToSafeHtml(md);
    expect(html).toContain('<th scope="col" aria-label="Feature"></th>');
    expect(html).toContain('<th scope="row">Platforms</th>');
    expect(html).toContain('<td data-label="AppFlowy">macOS, Linux</td>');
    expect(html).toContain('<td data-label="AFFiNE">MIT</td>');
    expect(html).toContain('grove-prose-table-stack');
    expect(html).toMatch(/role="region" aria-label="Comparison table" tabindex="0"/);
  });

  it('gives page bodies the same table wrapper and row headers', () => {
    const md = `
| | Ours | Theirs |
|---|---|---|
| License | MIT | GPL-3.0 |
`;
    const html = renderPageMarkdownToSafeHtml(md);
    expect(html).toMatch(
      /<div class="grove-prose-table-wrap grove-prose-table-stack" role="region" aria-label="Comparison table" tabindex="0"><table>/,
    );
    expect(html).toContain('<th scope="row">License</th>');
    expect(html).toContain('<td data-label="Ours">MIT</td>');
  });

  it('keeps only the table-wrapper classes on a page body div', () => {
    const html = renderPageMarkdownToSafeHtml('<div class="evil grove-prose-table-wrap">x</div>');
    expect(html).toBe('<div class="grove-prose-table-wrap">x</div>');
  });

  it('keeps a one-column table plain, without row headers', () => {
    const html = renderMarkdownToSafeHtml('| Name |\n| --- |\n| a |\n');
    expect(html).toContain('<td data-label="Name">a</td>');
    expect(html).not.toContain('scope="row"');
    expect(html).not.toContain('grove-prose-table-stack');
  });

  it('escapes column labels in data-label', () => {
    const html = renderMarkdownToSafeHtml('| a | "b" & c |\n| - | - |\n| x | y |\n');
    expect(html).toContain('data-label="&quot;b&quot; &amp; c"');
  });

  it('renders task-list checkboxes as disabled', () => {
    const md = '- [x] done\n- [ ] todo\n';
    const html = renderMarkdownToSafeHtml(md);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled');
  });

  it('accepts a narrower page allowlist', () => {
    const html = renderMarkdownToSafeHtml('<details><summary>x</summary>y</details>', {
      allowlist: [
        'h1',
        'h2',
        'h3',
        'h4',
        'p',
        'br',
        'hr',
        'ul',
        'ol',
        'li',
        'strong',
        'em',
        'b',
        'i',
        'u',
        's',
        'del',
        'a',
        'code',
        'pre',
        'blockquote',
        'img',
      ],
    });
    expect(html).not.toContain('<details');
  });

  it('strips raw iframe tags', () => {
    const html = renderMarkdownToSafeHtml(
      'Text.\n\n<iframe src="https://evil.example"></iframe>\n\nMore.',
    );
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('evil.example');
  });

  it('strips raw svg tags (including script-bearing svgs)', () => {
    const html = renderMarkdownToSafeHtml(
      'Text.\n\n<svg><script>alert("xss")</script></svg>\n\nMore.',
    );
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<script');
  });

  it('strips raw object and embed tags', () => {
    const html = renderMarkdownToSafeHtml(
      '<object data="https://evil.example/x.swf"></object>\n<embed src="x">',
    );
    expect(html).not.toContain('<object');
    expect(html).not.toContain('<embed');
  });

  it('filters malicious CSS from <span style> (closes the url(javascript:) bypass)', () => {
    const html = renderMarkdownToSafeHtml(
      '<span style="background:url(javascript:alert(1));color:red">x</span>',
    );
    expect(html).not.toContain('javascript:');
    // The color: declaration is also stripped because it doesn't pass
    // the allowStyles regex (no semicolon-terminated hex / rgb / hsl).
    expect(html).not.toMatch(/<span[^>]*style=/);
  });

  it('preserves Shiki-emitted CSS variable declarations on <span>', () => {
    const html = renderMarkdownToSafeHtml(
      '<span style="--shiki-light:#fff;--shiki-dark:#000;color:#fff">x</span>',
    );
    expect(html).toMatch(/--shiki-light/);
    expect(html).toMatch(/--shiki-dark/);
  });

  it('rejects data: URLs on <a> but allows them on <img>', () => {
    const html = renderMarkdownToSafeHtml(
      '[evil](data:text/html,<script>alert(1)</script>)\n\n![ok](data:image/png;base64,iVBORw0KG)',
    );
    // The malicious <a> URL must be removed; the inline <img> data: URL
    // (a base64 PNG) is allowed by the per-tag scheme rule.
    expect(html).not.toMatch(/<a[^>]*href="data:/);
    expect(html).toMatch(/<img[^>]*src="data:image\/png/);
  });
});

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GroveConfig } from '@grove-dev/core';
import { afterEach, describe, expect, it } from 'vitest';
import { isIsoDate, setUpdatedAt, today, touchRecords } from './touch-cli.js';

const YAML_RECORD = [
  '# A hand-kept comment',
  'kind: project',
  'slug: demo',
  'name: "Demo"   # quoted on purpose',
  'addedAt: "2026-01-10"',
  'tags: [a,  b]',
  'curation:',
  '  reviewed: true',
  '  updatedAt: nested-is-not-touched',
  '',
].join('\n');

const MARKDOWN_RECORD = [
  '---',
  'kind: project',
  'name: Demo',
  'addedAt: 2026-01-10',
  'category: tools',
  '---',
  '',
  '# Demo',
  '',
  'Body text.  Two spaces stay.',
  '',
  '---',
  '',
  'After a rule.',
].join('\n');

describe('setUpdatedAt', () => {
  it('adds the line after addedAt in a YAML record, in its quote style, nothing else changed', () => {
    expect(setUpdatedAt(YAML_RECORD, 'yaml', '2026-12-03')).toBe(
      [
        '# A hand-kept comment',
        'kind: project',
        'slug: demo',
        'name: "Demo"   # quoted on purpose',
        'addedAt: "2026-01-10"',
        'updatedAt: "2026-12-03"',
        'tags: [a,  b]',
        'curation:',
        '  reviewed: true',
        '  updatedAt: nested-is-not-touched',
        '',
      ].join('\n'),
    );
  });

  it('rewrites an existing top-level updatedAt in place, keeping its comment', () => {
    const text = 'slug: demo\nupdatedAt: 2025-01-01 # last rewrite\nname: Demo\n';
    expect(setUpdatedAt(text, 'yaml', '2026-12-03')).toBe(
      'slug: demo\nupdatedAt: 2026-12-03 # last rewrite\nname: Demo\n',
    );
  });

  it('appends at the end of a YAML record without addedAt, with or without a final newline', () => {
    expect(setUpdatedAt('slug: demo\nname: Demo\n', 'yaml', '2026-12-03')).toBe(
      'slug: demo\nname: Demo\nupdatedAt: 2026-12-03\n',
    );
    expect(setUpdatedAt('slug: demo\nname: Demo', 'yaml', '2026-12-03')).toBe(
      'slug: demo\nname: Demo\nupdatedAt: 2026-12-03',
    );
  });

  it('edits only the frontmatter of a Markdown record', () => {
    expect(setUpdatedAt(MARKDOWN_RECORD, 'markdown', '2026-12-03')).toBe(
      [
        '---',
        'kind: project',
        'name: Demo',
        'addedAt: 2026-01-10',
        'updatedAt: 2026-12-03',
        'category: tools',
        '---',
        '',
        '# Demo',
        '',
        'Body text.  Two spaces stay.',
        '',
        '---',
        '',
        'After a rule.',
      ].join('\n'),
    );
    const noAdded = '---\nname: Demo\n---\nBody\n';
    expect(setUpdatedAt(noAdded, 'markdown', '2026-12-03')).toBe(
      '---\nname: Demo\nupdatedAt: 2026-12-03\n---\nBody\n',
    );
  });

  it('keeps CRLF line endings', () => {
    expect(setUpdatedAt('slug: demo\r\naddedAt: 2026-01-10\r\n', 'yaml', '2026-12-03')).toBe(
      'slug: demo\r\naddedAt: 2026-01-10\r\nupdatedAt: 2026-12-03\r\n',
    );
  });

  it('refuses a Markdown file without frontmatter', () => {
    expect(setUpdatedAt('# Just a body\n', 'markdown', '2026-12-03')).toBeNull();
  });
});

describe('dates', () => {
  it('accepts only real YYYY-MM-DD dates', () => {
    expect(isIsoDate('2026-12-03')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-12-3')).toBe(false);
    expect(isIsoDate('2026-12-03T10:00:00Z')).toBe(false);
  });

  it('formats today as a local YYYY-MM-DD', () => {
    expect(today(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

describe('touchRecords', () => {
  const roots: string[] = [];
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function project() {
    const cwd = await mkdtemp(join(tmpdir(), 'grove-touch-'));
    roots.push(cwd);
    await mkdir(join(cwd, 'data', 'records'), { recursive: true });
    await mkdir(join(cwd, 'content', 'records'), { recursive: true });
    await writeFile(join(cwd, 'data', 'records', 'demo.yml'), YAML_RECORD);
    await writeFile(join(cwd, 'content', 'records', 'notes.md'), MARKDOWN_RECORD);
    const config = {
      blueprint: 'project-directory',
      paths: { recordsDir: 'data/records', bodiesDir: 'content/records' },
    } as GroveConfig;
    return { cwd, config };
  }

  it('stamps YAML and Markdown records', async () => {
    const { cwd, config } = await project();
    const result = await touchRecords({
      cwd,
      config,
      slugs: ['demo', 'notes'],
      date: '2026-12-03',
    });
    expect(result.problems).toEqual([]);
    expect(result.touched.map((t) => t.slug)).toEqual(['demo', 'notes']);
    expect(await readFile(join(cwd, 'data', 'records', 'demo.yml'), 'utf8')).toBe(
      setUpdatedAt(YAML_RECORD, 'yaml', '2026-12-03'),
    );
    expect(await readFile(join(cwd, 'content', 'records', 'notes.md'), 'utf8')).toBe(
      setUpdatedAt(MARKDOWN_RECORD, 'markdown', '2026-12-03'),
    );
  });

  it('writes nothing when a slug is not a record', async () => {
    const { cwd, config } = await project();
    const result = await touchRecords({
      cwd,
      config,
      slugs: ['demo', 'ghost'],
      date: '2026-12-03',
    });
    expect(result.problems).toEqual(['ghost: no record with this slug']);
    expect(result.touched).toEqual([]);
    expect(await readFile(join(cwd, 'data', 'records', 'demo.yml'), 'utf8')).toBe(YAML_RECORD);
  });
});

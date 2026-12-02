import { readFile, writeFile } from 'node:fs/promises';
import { type GroveConfig, loadConfig, readRecordSources } from '@grove-dev/core';
import { Command } from 'commander';

/** `YYYY-MM-DD`, a real calendar date. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today's date in the local time zone, as `YYYY-MM-DD`. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Set `updatedAt: <date>` in a record file's YAML — the whole file for a
 * YAML record, the frontmatter for a Markdown record — and leave every
 * other byte as it was. An existing top-level `updatedAt` line is
 * rewritten in place (its quote style and trailing comment kept);
 * otherwise the line goes right after `addedAt`, or at the end of the
 * YAML. Returns `null` when a Markdown file has no frontmatter.
 */
export function setUpdatedAt(
  text: string,
  format: 'yaml' | 'markdown',
  date: string,
): string | null {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  let start = 0;
  let end = lines.length;
  if (format === 'markdown') {
    if (lines[0]?.trim() !== '---') return null;
    const close = lines.slice(1, 200).findIndex((line) => line.trim() === '---');
    if (close < 0) return null;
    start = 1;
    end = close + 1;
  } else if (lines.at(-1) === '') {
    // The final newline: the region ends before it.
    end = lines.length - 1;
  }

  const topLevel = (key: string) => {
    const re = new RegExp(`^${key}\\s*:`);
    for (let i = start; i < end; i += 1) if (re.test(lines[i] ?? '')) return i;
    return -1;
  };
  const quoteOf = (line: string) => line.match(/^\w+\s*:\s*(["'])/)?.[1] ?? '';

  const existing = topLevel('updatedAt');
  if (existing >= 0) {
    const line = lines[existing] ?? '';
    const comment = line.match(/\s+#.*$/)?.[0] ?? '';
    const quote = quoteOf(line);
    lines[existing] = `updatedAt: ${quote}${date}${quote}${comment}`;
    return lines.join(eol);
  }

  const added = topLevel('addedAt');
  const quote = added >= 0 ? quoteOf(lines[added] ?? '') : '';
  const at = added >= 0 ? added + 1 : end;
  lines.splice(at, 0, `updatedAt: ${quote}${date}${quote}`);
  return lines.join(eol);
}

export interface TouchResult {
  touched: Array<{ slug: string; file: string }>;
  /** Slugs that are not records, or whose file could not be edited. */
  problems: string[];
}

/**
 * Stamp `updatedAt` on each record. Nothing is written unless every slug
 * resolves to a record file.
 */
export async function touchRecords(options: {
  cwd: string;
  config: GroveConfig;
  slugs: string[];
  date: string;
}): Promise<TouchResult> {
  const { sources } = await readRecordSources(options.config, options.cwd);
  const bySlug = new Map(sources.map((source) => [source.slug, source] as const));
  const problems: string[] = [];
  const edits: Array<{ slug: string; file: string; path: string; text: string }> = [];
  for (const slug of [...new Set(options.slugs)]) {
    const source = bySlug.get(slug);
    if (!source) {
      problems.push(`${slug}: no record with this slug`);
      continue;
    }
    const text = await readFile(source.path, 'utf8');
    const next = setUpdatedAt(
      text,
      source.format === 'markdown' ? 'markdown' : 'yaml',
      options.date,
    );
    if (next === null) {
      problems.push(`${slug}: ${source.file} has no frontmatter to write to`);
      continue;
    }
    edits.push({ slug, file: source.file, path: source.path, text: next });
  }
  if (problems.length > 0) return { touched: [], problems };
  for (const edit of edits) await writeFile(edit.path, edit.text, 'utf8');
  return { touched: edits.map(({ slug, file }) => ({ slug, file })), problems };
}

/**
 * `grove touch <slug...>` — record that a page's content changed: its
 * text, notes, facts or outgoing links. Not for tag or automation
 * changes. The date becomes the page's modified date in the sitemap,
 * the JSON-LD and the "Updated" line on the page.
 */
export function buildTouchCommand(): Command {
  return new Command('touch')
    .description(
      'Set updatedAt on records whose page content changed (text, notes, facts or links). Edits only that line.',
    )
    .argument('<slug...>', 'record slugs')
    .option('--date <YYYY-MM-DD>', 'date to write (default: today)')
    .action(async (slugs: string[], opts: { date?: string }) => {
      const date = opts.date ?? today();
      if (!isIsoDate(date)) {
        console.error(`error --date must be a calendar date as YYYY-MM-DD, got "${date}"`);
        process.exitCode = 1;
        return;
      }
      const cwd = process.cwd();
      const config = await loadConfig(cwd);
      const result = await touchRecords({ cwd, config, slugs, date });
      for (const problem of result.problems) console.error(`error ${problem}`);
      if (result.problems.length > 0) {
        console.error('Nothing was written.');
        process.exitCode = 1;
        return;
      }
      for (const { file } of result.touched) console.log(`updatedAt ${date}  ${file}`);
    });
}

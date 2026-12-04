/**
 * License helpers for listing surfaces: one record's license line
 * ("MIT + AGPL-3.0"), the family a SPDX id belongs to, and the grouping
 * a licenses index renders.
 *
 * Pure and dependency-free, so cards, record pages and a client script
 * all read the same answer.
 */
import { isDetectedLicense } from './directory-display.js';

/**
 * Canonical SPDX casing for the ids directories meet most. Curated ids
 * are lowercase (`apache-2.0`) and GitHub's are canonical (`Apache-2.0`);
 * both display the canonical form. `-only` / `-or-later` suffixes are
 * handled by `spdxDisplayId`.
 */
const SPDX_CANONICAL: Record<string, string> = {
  '0bsd': '0BSD',
  'afl-3.0': 'AFL-3.0',
  'agpl-3.0': 'AGPL-3.0',
  'apache-2.0': 'Apache-2.0',
  'artistic-2.0': 'Artistic-2.0',
  'bsd-2-clause': 'BSD-2-Clause',
  'bsd-3-clause': 'BSD-3-Clause',
  'bsd-3-clause-clear': 'BSD-3-Clause-Clear',
  'bsl-1.0': 'BSL-1.0',
  'cc0-1.0': 'CC0-1.0',
  'cc-by-4.0': 'CC-BY-4.0',
  'cc-by-sa-4.0': 'CC-BY-SA-4.0',
  'cddl-1.0': 'CDDL-1.0',
  'cddl-1.1': 'CDDL-1.1',
  'cecill-2.1': 'CECILL-2.1',
  'cpal-1.0': 'CPAL-1.0',
  'ecl-2.0': 'ECL-2.0',
  'epl-1.0': 'EPL-1.0',
  'epl-2.0': 'EPL-2.0',
  'eupl-1.1': 'EUPL-1.1',
  'eupl-1.2': 'EUPL-1.2',
  'gpl-2.0': 'GPL-2.0',
  'gpl-3.0': 'GPL-3.0',
  isc: 'ISC',
  'lgpl-2.1': 'LGPL-2.1',
  'lgpl-3.0': 'LGPL-3.0',
  'lppl-1.3c': 'LPPL-1.3c',
  mit: 'MIT',
  'mit-0': 'MIT-0',
  'mpl-2.0': 'MPL-2.0',
  'ms-pl': 'MS-PL',
  'ms-rl': 'MS-RL',
  ncsa: 'NCSA',
  'osl-3.0': 'OSL-3.0',
  postgresql: 'PostgreSQL',
  'psf-2.0': 'PSF-2.0',
  'rpl-1.5': 'RPL-1.5',
  unlicense: 'Unlicense',
  'upl-1.0': 'UPL-1.0',
  wtfpl: 'WTFPL',
  zlib: 'Zlib',
};

const VERSION_SUFFIX = /-(only|or-later)$/i;

/** `apache-2.0` → `Apache-2.0`, `gpl-3.0-or-later` → `GPL-3.0-or-later`. Unknown ids pass through. */
export function spdxDisplayId(id: string): string {
  const trimmed = id.trim();
  const lower = trimmed.toLowerCase();
  const exact = SPDX_CANONICAL[lower];
  if (exact) return exact;
  const suffix = VERSION_SUFFIX.exec(lower)?.[1];
  if (suffix) {
    const base = SPDX_CANONICAL[lower.slice(0, -(suffix.length + 1))];
    if (base) return `${base}-${suffix}`;
  }
  return trimmed;
}

/** The license fields a listing reads from a record. */
export interface RecordLicenseSource {
  licenses?: readonly string[] | undefined;
  github?: { license?: string | null | undefined } | null | undefined;
}

/**
 * The record's license ids, curated first. A curated `licenses` list
 * wins over the GitHub-detected id, so a repository GitHub reports as
 * `NOASSERTION` still shows the licenses a curator recorded. GitHub's
 * placeholders (`NOASSERTION`, `OTHER`, …) are never returned. Ids are
 * de-duplicated case-insensitively and keep their first spelling.
 *
 * Same precedence as the license facet (`buildFacets`), so a card and
 * the filter never disagree about a record.
 */
export function recordLicenseIds(record: RecordLicenseSource): string[] {
  const curated = (record.licenses ?? []).filter((id) => isDetectedLicense(id));
  const synced = record.github?.license ?? null;
  const ids = curated.length > 0 ? curated : isDetectedLicense(synced) ? [synced as string] : [];
  const seen = new Set<string>();
  return ids.filter((id) => {
    const key = id.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * One line for a record's licenses: `MIT`, `MIT + AGPL-3.0`. `null`
 * when nothing is known — callers show nothing rather than a
 * "not detected" placeholder.
 */
export function licenseListLabel(ids: readonly string[]): string | null {
  if (ids.length === 0) return null;
  return ids.map(spdxDisplayId).join(' + ');
}

/** `licenseListLabel(recordLicenseIds(record))`. */
export function recordLicenseLabel(record: RecordLicenseSource): string | null {
  return licenseListLabel(recordLicenseIds(record));
}

// ── Families ───────────────────────────────────────────────────────

/**
 * License families, in the order a licenses index lists them.
 * - `permissive`: use, change and ship, keeping the notice.
 * - `copyleft`: changes you distribute stay under the same license
 *   (strong and file-level/weak copyleft alike).
 * - `network-copyleft`: copyleft that also applies when the software
 *   is offered over a network.
 * - `other`: anything this table does not classify.
 */
export const LICENSE_FAMILIES = ['permissive', 'copyleft', 'network-copyleft', 'other'] as const;
export type LicenseFamily = (typeof LICENSE_FAMILIES)[number];

export const LICENSE_FAMILY_LABELS: Record<LicenseFamily, string> = {
  permissive: 'Permissive',
  copyleft: 'Copyleft',
  'network-copyleft': 'Network copyleft',
  other: 'Other licenses',
};

/** One plain sentence per family, for an index page under each heading. */
export const LICENSE_FAMILY_DESCRIPTIONS: Record<LicenseFamily, string> = {
  permissive:
    'Use, change and ship the code, closed products included, as long as the notice stays.',
  copyleft: 'Changes you distribute must be shared under the same license.',
  'network-copyleft':
    'Copyleft that also applies when you run the software as a service for other people.',
  other: 'Licenses this list does not classify. Read the license text before you rely on it.',
};

const FAMILY_BY_ID: Record<string, LicenseFamily> = {
  '0bsd': 'permissive',
  'afl-3.0': 'permissive',
  'apache-2.0': 'permissive',
  'bsd-2-clause': 'permissive',
  'bsd-3-clause': 'permissive',
  'bsd-3-clause-clear': 'permissive',
  'bsl-1.0': 'permissive',
  'cc0-1.0': 'permissive',
  'ecl-2.0': 'permissive',
  isc: 'permissive',
  mit: 'permissive',
  'mit-0': 'permissive',
  ncsa: 'permissive',
  postgresql: 'permissive',
  'psf-2.0': 'permissive',
  unlicense: 'permissive',
  'upl-1.0': 'permissive',
  wtfpl: 'permissive',
  zlib: 'permissive',
  'cddl-1.0': 'copyleft',
  'cddl-1.1': 'copyleft',
  'cecill-2.1': 'copyleft',
  'epl-1.0': 'copyleft',
  'epl-2.0': 'copyleft',
  'eupl-1.1': 'copyleft',
  'eupl-1.2': 'copyleft',
  'gpl-2.0': 'copyleft',
  'gpl-3.0': 'copyleft',
  'lgpl-2.1': 'copyleft',
  'lgpl-3.0': 'copyleft',
  'mpl-2.0': 'copyleft',
  'ms-rl': 'copyleft',
  'agpl-3.0': 'network-copyleft',
  'osl-3.0': 'network-copyleft',
  'rpl-1.5': 'network-copyleft',
};

/** The family of a SPDX id (case-insensitive, `-only`/`-or-later` folded). */
export function licenseFamily(id: string): LicenseFamily {
  const lower = id.trim().toLowerCase();
  return FAMILY_BY_ID[lower] ?? FAMILY_BY_ID[lower.replace(VERSION_SUFFIX, '')] ?? 'other';
}

export interface LicenseFamilyGroup<T> {
  family: LicenseFamily;
  label: string;
  description: string;
  terms: T[];
}

/**
 * Group license terms by family, in `LICENSE_FAMILIES` order. Empty
 * families are left out; terms keep their input order inside a group.
 */
export function groupLicensesByFamily<T extends { id: string }>(
  terms: readonly T[],
): Array<LicenseFamilyGroup<T>> {
  const groups = new Map<LicenseFamily, T[]>();
  for (const term of terms) {
    const family = licenseFamily(term.id);
    const list = groups.get(family) ?? [];
    list.push(term);
    groups.set(family, list);
  }
  return LICENSE_FAMILIES.filter((family) => groups.has(family)).map((family) => ({
    family,
    label: LICENSE_FAMILY_LABELS[family],
    description: LICENSE_FAMILY_DESCRIPTIONS[family],
    terms: groups.get(family) ?? [],
  }));
}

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
  aal: 'AAL',
  'afl-3.0': 'AFL-3.0',
  'agpl-1.0': 'AGPL-1.0',
  'agpl-3.0': 'AGPL-3.0',
  'apache-1.1': 'Apache-1.1',
  'apache-2.0': 'Apache-2.0',
  'apsl-2.0': 'APSL-2.0',
  'artistic-1.0': 'Artistic-1.0',
  'artistic-2.0': 'Artistic-2.0',
  'blueoak-1.0.0': 'BlueOak-1.0.0',
  // Not an SPDX id, but a common curated shorthand for "a BSD license".
  bsd: 'BSD',
  'bsd-1-clause': 'BSD-1-Clause',
  'bsd-2-clause': 'BSD-2-Clause',
  'bsd-2-clause-patent': 'BSD-2-Clause-Patent',
  'bsd-3-clause': 'BSD-3-Clause',
  'bsd-3-clause-clear': 'BSD-3-Clause-Clear',
  'bsd-4-clause': 'BSD-4-Clause',
  'bsl-1.0': 'BSL-1.0',
  'cc0-1.0': 'CC0-1.0',
  'cc-by-3.0': 'CC-BY-3.0',
  'cc-by-4.0': 'CC-BY-4.0',
  'cc-by-sa-3.0': 'CC-BY-SA-3.0',
  'cc-by-sa-4.0': 'CC-BY-SA-4.0',
  'cddl-1.0': 'CDDL-1.0',
  'cddl-1.1': 'CDDL-1.1',
  'cecill-2.1': 'CECILL-2.1',
  'cecill-b': 'CECILL-B',
  'cecill-c': 'CECILL-C',
  'cpal-1.0': 'CPAL-1.0',
  'ecl-2.0': 'ECL-2.0',
  'efl-2.0': 'EFL-2.0',
  'epl-1.0': 'EPL-1.0',
  'epl-2.0': 'EPL-2.0',
  'eupl-1.1': 'EUPL-1.1',
  'eupl-1.2': 'EUPL-1.2',
  'gpl-1.0': 'GPL-1.0',
  'gpl-2.0': 'GPL-2.0',
  'gpl-3.0': 'GPL-3.0',
  isc: 'ISC',
  'lgpl-2.0': 'LGPL-2.0',
  'lgpl-2.1': 'LGPL-2.1',
  'lgpl-3.0': 'LGPL-3.0',
  'lppl-1.3c': 'LPPL-1.3c',
  mit: 'MIT',
  'mit-0': 'MIT-0',
  'mpl-1.1': 'MPL-1.1',
  'mpl-2.0': 'MPL-2.0',
  'ms-pl': 'MS-PL',
  'ms-rl': 'MS-RL',
  'mulanpsl-2.0': 'MulanPSL-2.0',
  ncsa: 'NCSA',
  'ofl-1.1': 'OFL-1.1',
  'osl-3.0': 'OSL-3.0',
  postgresql: 'PostgreSQL',
  'psf-2.0': 'PSF-2.0',
  'python-2.0': 'Python-2.0',
  'rpl-1.5': 'RPL-1.5',
  unlicense: 'Unlicense',
  'upl-1.0': 'UPL-1.0',
  vim: 'Vim',
  wtfpl: 'WTFPL',
  x11: 'X11',
  zlib: 'Zlib',
  'zpl-2.1': 'ZPL-2.1',
};

const VERSION_SUFFIX = /-(only|or-later)$/i;

/**
 * `apache-2.0` → `Apache-2.0`, `gpl-3.0-or-later` → `GPL-3.0-or-later`.
 * An id the table does not know keeps its spelling when it has capitals
 * (GitHub sends canonical ids, e.g. `PolyForm-Noncommercial-1.0.0`); an
 * all-lowercase one (a curated id) is upper-cased, so `foo-1.0` reads
 * `FOO-1.0` rather than as a slug.
 */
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
  return trimmed === lower ? trimmed.toUpperCase() : trimmed;
}

/** A license id → display name map (e.g. taxonomy `licenses` names), matched case-insensitively. */
export type LicenseNames = ReadonlyArray<{ id: string; name?: string | undefined }>;

/**
 * Display label for one license id: the taxonomy name when `names` has
 * one for the id (case-insensitive, e.g. "MIT License"), otherwise the
 * canonical SPDX spelling (`spdxDisplayId`).
 */
export function licenseDisplayLabel(id: string, names?: LicenseNames): string {
  const key = id.trim().toLowerCase();
  const name = names?.find((term) => term.id.trim().toLowerCase() === key)?.name?.trim();
  return name || spdxDisplayId(id);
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
 * "not detected" placeholder. With `names` (taxonomy license names),
 * an id that has a name reads by it: `MIT License + AGPL-3.0`.
 */
export function licenseListLabel(ids: readonly string[], names?: LicenseNames): string | null {
  if (ids.length === 0) return null;
  return ids.map((id) => licenseDisplayLabel(id, names)).join(' + ');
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
  aal: 'permissive',
  'afl-3.0': 'permissive',
  'apache-1.1': 'permissive',
  'apache-2.0': 'permissive',
  'blueoak-1.0.0': 'permissive',
  bsd: 'permissive',
  'bsd-1-clause': 'permissive',
  'bsd-2-clause': 'permissive',
  'bsd-2-clause-patent': 'permissive',
  'bsd-3-clause': 'permissive',
  'bsd-3-clause-clear': 'permissive',
  'bsd-4-clause': 'permissive',
  'bsl-1.0': 'permissive',
  'cc0-1.0': 'permissive',
  'cecill-b': 'permissive',
  'ecl-2.0': 'permissive',
  'efl-2.0': 'permissive',
  isc: 'permissive',
  mit: 'permissive',
  'mit-0': 'permissive',
  'mulanpsl-2.0': 'permissive',
  ncsa: 'permissive',
  postgresql: 'permissive',
  'psf-2.0': 'permissive',
  'python-2.0': 'permissive',
  unlicense: 'permissive',
  'upl-1.0': 'permissive',
  wtfpl: 'permissive',
  x11: 'permissive',
  zlib: 'permissive',
  'zpl-2.1': 'permissive',
  'cddl-1.0': 'copyleft',
  'cddl-1.1': 'copyleft',
  'cecill-2.1': 'copyleft',
  'cecill-c': 'copyleft',
  'epl-1.0': 'copyleft',
  'epl-2.0': 'copyleft',
  'eupl-1.1': 'copyleft',
  'eupl-1.2': 'copyleft',
  'gpl-1.0': 'copyleft',
  'gpl-2.0': 'copyleft',
  'gpl-3.0': 'copyleft',
  'lgpl-2.0': 'copyleft',
  'lgpl-2.1': 'copyleft',
  'lgpl-3.0': 'copyleft',
  'mpl-1.1': 'copyleft',
  'mpl-2.0': 'copyleft',
  'ms-rl': 'copyleft',
  'ofl-1.1': 'copyleft',
  'agpl-1.0': 'network-copyleft',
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

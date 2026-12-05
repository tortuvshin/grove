import { describe, expect, it } from 'vitest';
import {
  groupLicensesByFamily,
  licenseDisplayLabel,
  licenseFamily,
  licenseListLabel,
  recordLicenseIds,
  recordLicenseLabel,
  spdxDisplayId,
} from './directory-licenses.js';

describe('spdxDisplayId', () => {
  it('maps curated lowercase ids to canonical SPDX casing', () => {
    expect(spdxDisplayId('mit')).toBe('MIT');
    expect(spdxDisplayId('apache-2.0')).toBe('Apache-2.0');
    expect(spdxDisplayId('agpl-3.0')).toBe('AGPL-3.0');
    expect(spdxDisplayId('gpl-3.0-or-later')).toBe('GPL-3.0-or-later');
  });

  it('passes unknown ids with capitals through unchanged', () => {
    expect(spdxDisplayId('Elastic-2.0')).toBe('Elastic-2.0');
  });

  it('knows AAL, BSD and other common ids', () => {
    expect(spdxDisplayId('aal')).toBe('AAL');
    expect(spdxDisplayId('bsd')).toBe('BSD');
    expect(spdxDisplayId('bsd-2-clause-patent')).toBe('BSD-2-Clause-Patent');
    expect(spdxDisplayId('blueoak-1.0.0')).toBe('BlueOak-1.0.0');
    expect(spdxDisplayId('lgpl-2.0-only')).toBe('LGPL-2.0-only');
  });

  it('upper-cases an unknown all-lowercase id instead of showing a slug', () => {
    expect(spdxDisplayId('foo-1.0')).toBe('FOO-1.0');
  });
});

describe('licenseDisplayLabel', () => {
  const names = [
    { id: 'mit', name: 'MIT License' },
    { id: 'aal', name: 'Attribution Assurance License' },
    { id: 'gpl-3.0' },
  ];

  it('uses the taxonomy name, matched case-insensitively', () => {
    expect(licenseDisplayLabel('MIT', names)).toBe('MIT License');
    expect(licenseDisplayLabel('aal', names)).toBe('Attribution Assurance License');
  });

  it('falls back to the SPDX spelling without a name', () => {
    expect(licenseDisplayLabel('gpl-3.0', names)).toBe('GPL-3.0');
    expect(licenseDisplayLabel('bsd')).toBe('BSD');
  });
});

describe('recordLicenseIds', () => {
  it('prefers curated licenses over GitHub detection', () => {
    expect(
      recordLicenseIds({ licenses: ['mit', 'agpl-3.0'], github: { license: 'NOASSERTION' } }),
    ).toEqual(['mit', 'agpl-3.0']);
  });

  it('falls back to a detected GitHub license', () => {
    expect(recordLicenseIds({ licenses: [], github: { license: 'MIT' } })).toEqual(['MIT']);
  });

  it('never returns GitHub placeholders', () => {
    expect(recordLicenseIds({ licenses: [], github: { license: 'NOASSERTION' } })).toEqual([]);
    expect(recordLicenseIds({ licenses: ['NOASSERTION'], github: { license: 'OTHER' } })).toEqual(
      [],
    );
  });

  it('de-duplicates case-insensitively', () => {
    expect(recordLicenseIds({ licenses: ['mit', 'MIT'] })).toEqual(['mit']);
  });
});

describe('licenseListLabel', () => {
  it('joins several licenses with " + "', () => {
    expect(licenseListLabel(['mit', 'agpl-3.0'])).toBe('MIT + AGPL-3.0');
  });

  it('reads a license by its taxonomy name when it has one', () => {
    expect(licenseListLabel(['mit', 'agpl-3.0'], [{ id: 'mit', name: 'MIT License' }])).toBe(
      'MIT License + AGPL-3.0',
    );
  });

  it('is null when nothing is known, never a placeholder', () => {
    expect(licenseListLabel([])).toBeNull();
    expect(recordLicenseLabel({ github: { license: 'NOASSERTION' } })).toBeNull();
  });
});

describe('licenseFamily', () => {
  it('classifies common SPDX ids', () => {
    expect(licenseFamily('MIT')).toBe('permissive');
    expect(licenseFamily('apache-2.0')).toBe('permissive');
    expect(licenseFamily('GPL-3.0-only')).toBe('copyleft');
    expect(licenseFamily('mpl-2.0')).toBe('copyleft');
    expect(licenseFamily('AGPL-3.0-or-later')).toBe('network-copyleft');
    expect(licenseFamily('elastic-2.0')).toBe('other');
  });
});

describe('groupLicensesByFamily', () => {
  it('groups in family order, drops empty families and keeps input order', () => {
    const groups = groupLicensesByFamily([
      { id: 'agpl-3.0' },
      { id: 'mit' },
      { id: 'gpl-3.0' },
      { id: 'apache-2.0' },
    ]);
    expect(groups.map((g) => g.family)).toEqual(['permissive', 'copyleft', 'network-copyleft']);
    expect(groups[0]?.terms.map((t) => t.id)).toEqual(['mit', 'apache-2.0']);
    expect(groups[0]?.label).toBe('Permissive');
    expect(groups[0]?.description).toBeTruthy();
  });
});

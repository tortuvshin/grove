import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { organizationLogoIssues } from './organization-logo.js';

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpegHeader(width: number, height: number): Uint8Array {
  // SOI, then a SOF0 segment: length, precision, height, width.
  const bytes = new Uint8Array(20);
  bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08], 0);
  const view = new DataView(bytes.buffer);
  view.setUint16(7, height);
  view.setUint16(9, width);
  return bytes;
}

let root = '';
function project(files: Record<string, Uint8Array | string>): string {
  root = mkdtempSync(join(tmpdir(), 'grove-org-logo-'));
  mkdirSync(join(root, 'public'), { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(root, 'public', name), content);
  }
  return root;
}

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = '';
});

describe('organizationLogoIssues', () => {
  it('accepts a large enough PNG or JPEG', () => {
    const dir = project({ 'logo.png': pngHeader(512, 512), 'logo.jpg': jpegHeader(200, 120) });
    expect(organizationLogoIssues('/logo.png', dir)).toEqual([]);
    expect(organizationLogoIssues('/logo.jpg', dir)).toEqual([]);
  });

  it('warns about a raster smaller than 112 px', () => {
    const dir = project({ 'small.png': pngHeader(64, 64), 'thin.jpg': jpegHeader(400, 100) });
    expect(organizationLogoIssues('/small.png', dir).map((i) => i.code)).toEqual([
      'organization_logo_small',
    ]);
    expect(organizationLogoIssues('thin.jpg', dir)[0]?.message).toContain('400×100');
  });

  it('warns about an SVG and a missing file', () => {
    const dir = project({ 'logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    expect(organizationLogoIssues('/logo.svg', dir).map((i) => i.code)).toEqual([
      'organization_logo_svg',
    ]);
    expect(organizationLogoIssues('/nope.png', dir).map((i) => i.code)).toEqual([
      'organization_logo_missing',
    ]);
  });

  it('skips remote URLs and an unset logo', () => {
    expect(organizationLogoIssues('https://cdn.example.com/logo.svg', '/nowhere')).toEqual([]);
    expect(organizationLogoIssues(undefined, '/nowhere')).toEqual([]);
  });
});

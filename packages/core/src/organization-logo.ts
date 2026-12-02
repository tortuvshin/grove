/**
 * Checks for the Organization logo the site's structured data names.
 * Google shows an organization logo only when it is a raster image of at
 * least 112×112 px; an SVG is ignored. The checks read local files under
 * `public/` only — a remote URL is left alone.
 */
import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import { resolve } from 'node:path';
import { probeImageBytes } from './image-probe.js';
import { isSvgLogo } from './page-document.js';

/** Smallest logo side Google accepts for an organization logo. */
export const ORGANIZATION_LOGO_MIN_PX = 112;

export interface OrganizationLogoIssue {
  code: 'organization_logo_svg' | 'organization_logo_small' | 'organization_logo_missing';
  message: string;
}

const HEADER_BYTES = 65_536;

function readHeader(path: string): Uint8Array {
  const fd = openSync(path, 'r');
  try {
    const buffer = new Uint8Array(HEADER_BYTES);
    const read = readSync(fd, buffer, 0, HEADER_BYTES, 0);
    return buffer.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

/**
 * Problems with a configured organization logo. `logo` is a path under
 * `public/` (`/logo.png`) or an absolute URL; remote URLs are skipped.
 */
export function organizationLogoIssues(
  logo: string | undefined,
  root = process.cwd(),
): OrganizationLogoIssue[] {
  if (!logo || /^[a-z][a-z0-9+.-]*:/i.test(logo) || logo.startsWith('//')) return [];
  if (isSvgLogo(logo)) {
    return [
      {
        code: 'organization_logo_svg',
        message: `site.organization.logo "${logo}" is an SVG — search engines need a PNG or JPEG of at least ${ORGANIZATION_LOGO_MIN_PX}×${ORGANIZATION_LOGO_MIN_PX} px, so no logo is emitted`,
      },
    ];
  }
  const path = resolve(root, 'public', logo.replace(/^\/+/, '').split(/[?#]/)[0] ?? '');
  if (!existsSync(path)) {
    return [
      {
        code: 'organization_logo_missing',
        message: `site.organization.logo "${logo}" does not exist under public/`,
      },
    ];
  }
  const facts = probeImageBytes(readHeader(path));
  if (
    (facts.format === 'png' || facts.format === 'jpeg') &&
    facts.width !== undefined &&
    facts.height !== undefined &&
    Math.min(facts.width, facts.height) < ORGANIZATION_LOGO_MIN_PX
  ) {
    return [
      {
        code: 'organization_logo_small',
        message: `site.organization.logo "${logo}" is ${facts.width}×${facts.height} px — use at least ${ORGANIZATION_LOGO_MIN_PX}×${ORGANIZATION_LOGO_MIN_PX} px`,
      },
    ];
  }
  return [];
}

/**
 * Pure helpers behind the record (detail) page: how curation labels,
 * install channels and the license line read to a visitor. The Astro
 * page model calls them; they take plain data and return plain data, so
 * a site that renders its own page can reuse the same rules.
 */

/**
 * Visitor-facing copy for the `curation.labels` ids. `hot` and `mature`
 * are curator shorthand; a reader sees "Trending" and "Established".
 * Override any of them with `recordPage.curationLabels`.
 */
export const DEFAULT_CURATION_LABELS: Readonly<Record<string, string>> = {
  new: 'New',
  hot: 'Trending',
  mature: 'Established',
  featured: 'Featured',
};

export interface CurationLabelOptions {
  /**
   * Id → display copy; `false` hides the label (`true` keeps the
   * default). Merged over the defaults.
   */
  names?: Record<string, string | boolean> | undefined;
  /** The repository is archived or disabled. */
  archived?: boolean | undefined;
  /** The repository has had no push for a year or more. */
  stale?: boolean | undefined;
}

/**
 * Display copy for a record's curation labels, in the record's order.
 * "Trending" (`hot`) is dropped for an archived or stale repository: a
 * pill that says the project is hot next to "Archived" contradicts
 * itself. Unknown ids render with their first letter capitalized.
 */
export function curationLabelDisplay(
  labels: readonly string[] | undefined,
  options: CurationLabelOptions = {},
): string[] {
  const out: string[] = [];
  for (const id of labels ?? []) {
    if (id === 'hot' && (options.archived || options.stale)) continue;
    const override = options.names?.[id];
    if (override === false) continue;
    const name = typeof override === 'string' ? override : DEFAULT_CURATION_LABELS[id];
    const label = name ?? (id ? id.charAt(0).toUpperCase() + id.slice(1) : '');
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

// ── Install channels ───────────────────────────────────────────────

export interface InstallChannelInput {
  type: string;
  url: string;
  label?: string | undefined;
  platform?: string | undefined;
  verified?: boolean | undefined;
  /** The curator's choice for the main install button. */
  primary?: boolean | undefined;
}

export interface InstallChannel {
  /** Normalized channel type (`snap` → `snapcraft`, `docker` → `self-host`). */
  type: string;
  url: string;
  /** Store or channel name, e.g. "F-Droid". */
  label: string;
  /** Button copy, e.g. "Get it on F-Droid". */
  action: string;
  platform?: string;
  /** Hostname of the link, for an external-link hint. */
  host: string;
  /** Marked `primary: true` in the record. */
  primary: boolean;
}

export interface InstallChannelOptions {
  /** The record's source repository: a link to it is never an install. */
  repoUrl?: string | null | undefined;
  /**
   * Rank channels that install the software on the visitor's own device
   * (stores, package managers, downloads) above a hosted web app.
   * Default `true`.
   */
  preferLocal?: boolean | undefined;
  /** Name for a channel type without a `label`, e.g. from a taxonomy. */
  labelFor?: ((type: string) => string | undefined) | undefined;
}

/** Legacy or free-form types mapped onto the usual channel ids. */
const CHANNEL_TYPE_ALIASES: Record<string, string> = {
  snap: 'snapcraft',
  flatpak: 'flathub',
  'docker-compose': 'self-host',
  docker: 'self-host',
  cloud: 'web-app',
  web: 'web-app',
};

/** Store-style channels read "Get it on …". */
const STORE_TYPES = new Set([
  'app-store',
  'play-store',
  'fdroid',
  'flathub',
  'snapcraft',
  'microsoft-store',
  'testflight',
]);

/** Package managers: an install command on the visitor's own machine. */
const PACKAGE_TYPES = new Set([
  'homebrew',
  'winget',
  'scoop',
  'chocolatey',
  'apt',
  'aur',
  'nix',
  'npm',
  'pypi',
  'cargo',
]);

const DOWNLOAD_TYPES = new Set(['github-releases', 'apk', 'website', 'download']);

export function normalizeChannelType(type: string): string {
  const t = type.trim().toLowerCase();
  return CHANNEL_TYPE_ALIASES[t] ?? t;
}

function channelRank(type: string, preferLocal: boolean): number {
  if (STORE_TYPES.has(type) || PACKAGE_TYPES.has(type)) return 0;
  if (type === 'web-app') return preferLocal ? 3 : 0;
  if (DOWNLOAD_TYPES.has(type)) return 1;
  if (type === 'self-host') return 2;
  return 4;
}

function channelAction(type: string, label: string, host: string): string {
  if (STORE_TYPES.has(type)) return `Get it on ${label}`;
  if (PACKAGE_TYPES.has(type)) return `Install with ${label}`;
  if (type === 'web-app') return `Try ${label}`;
  if (type === 'github-releases') return 'Download from GitHub Releases';
  if (type === 'apk') return 'Download APK';
  if (type === 'website' || type === 'download') return host ? `Download from ${host}` : label;
  return label;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** A bare repository URL (`github.com/owner/repo`) is source code, not an install. */
function isRepositoryUrl(url: string, repoUrl?: string | null): boolean {
  const normalize = (u: string) => u.replace(/\/+$/, '').toLowerCase();
  if (repoUrl && normalize(url) === normalize(repoUrl)) return true;
  try {
    const u = new URL(url);
    return u.hostname === 'github.com' && u.pathname.replace(/\/+$/, '').split('/').length === 3;
  } catch {
    return false;
  }
}

function titleCase(id: string): string {
  return id
    .split('-')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}

/**
 * The record's install options, best first. Only channels a curator
 * marked `verified: true` are returned, and a link to the source
 * repository never is: the page already links to the code.
 *
 * Order: a channel marked `primary: true` first; then stores and package
 * managers, downloads, self-hosting, a hosted web app (with
 * `preferLocal: false` the web app ranks with the stores); then anything
 * else. The record's own order is kept within each rank.
 */
export function installChannels(
  channels: readonly InstallChannelInput[] | undefined,
  options: InstallChannelOptions = {},
): InstallChannel[] {
  const preferLocal = options.preferLocal ?? true;
  const seen = new Set<string>();
  const out: Array<InstallChannel & { rank: number }> = [];
  for (const channel of channels ?? []) {
    if (!channel?.verified || !channel.url) continue;
    if (isRepositoryUrl(channel.url, options.repoUrl)) continue;
    const key = `${channel.url}|${channel.platform ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const type = normalizeChannelType(channel.type);
    const label = channel.label?.trim() || options.labelFor?.(type) || titleCase(type);
    const host = hostOf(channel.url);
    out.push({
      type,
      url: channel.url,
      label,
      action: channelAction(type, label, host),
      ...(channel.platform ? { platform: channel.platform } : {}),
      host,
      primary: channel.primary === true,
      rank: channelRank(type, preferLocal),
    });
  }
  // Array.prototype.sort is stable: the record's order survives within a rank.
  out.sort((a, b) => Number(b.primary) - Number(a.primary) || a.rank - b.rank);
  return out.map(({ rank: _rank, ...channel }) => channel);
}

// ── License line ───────────────────────────────────────────────────

export type LicenseModel = 'open-core' | 'multi-license';

export interface LicenseSummary {
  /** The license name to show, e.g. "MIT". */
  label: string;
  /** Short qualifier when one license does not tell the whole story. */
  qualifier?: string;
  /** Every license name, for a title or a list. */
  all: string[];
}

/**
 * The license as one fact: the first license, plus a qualifier when the
 * project is open core or ships under more than one license. A clean
 * "MIT" chip on an open-core product would overstate what is open.
 */
export function licenseSummary(input: {
  /** License display names, first is the main one. */
  names: readonly string[];
  model?: LicenseModel | undefined;
}): LicenseSummary | null {
  const all = [...new Set(input.names.filter(Boolean))];
  const label = all[0];
  if (!label) return null;
  if (input.model === 'open-core') return { label, qualifier: 'open core', all };
  if (input.model === 'multi-license' || all.length > 1) {
    return {
      label,
      qualifier: all.length > 1 ? `+${all.length - 1} more` : 'multiple licenses',
      all,
    };
  }
  return { label, all };
}

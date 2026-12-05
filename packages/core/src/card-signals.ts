/**
 * Card signals — the one compact row of decision facts a listing card
 * can carry under its description (license, platforms, a reviewed tick,
 * "Replaces X"), plus the rule for when a card mentions its last update.
 *
 * Configured by `card` in `grove.config.ts`. Every default reproduces
 * the card as it rendered before the option existed: no signal row, an
 * "Updated N ago" line on every card, the GitHub owner avatar as the
 * logo fallback.
 *
 * Pure: the page model (`buildProjectCardModel`) calls this with the
 * record and the taxonomy names, and the component only renders.
 */
import { licenseListLabel, recordLicenseIds, spdxDisplayId } from './directory-licenses.js';

/** Signals a card can show, in the order they render. */
export const CARD_SIGNALS = ['license', 'platforms', 'reviewed', 'replaces'] as const;
export type CardSignalId = (typeof CARD_SIGNALS)[number];

/**
 * When the card shows "Updated N ago":
 * - `always` (default): on every card with a date.
 * - `stale`: only once the last update is older than `staleAfterDays`,
 *   as a warning. A fresh date tells a reader nothing a list needs.
 * - `never`.
 */
export const CARD_UPDATED_MODES = ['always', 'stale', 'never'] as const;
export type CardUpdatedMode = (typeof CARD_UPDATED_MODES)[number];

export const DEFAULT_CARD_STALE_AFTER_DAYS = 180;
export const DEFAULT_CARD_MAX_PLATFORMS = 5;

/** `card` in `grove.config.ts`, as the page models read it. All optional. */
export interface CardDisplayConfig {
  signals?: readonly CardSignalId[] | undefined;
  updated?: CardUpdatedMode | undefined;
  staleAfterDays?: number | undefined;
  maxPlatforms?: number | undefined;
  /** Fall back to the GitHub owner's avatar when a record has no logo. Default `true`. */
  ownerAvatar?: boolean | undefined;
}

/**
 * Read a `card` block from untyped JSON (`site-config.json`): unknown
 * signals and modes are dropped, so a stale or hand-edited payload
 * falls back to the defaults instead of breaking a card.
 */
export function normalizeCardConfig(raw: unknown): CardDisplayConfig {
  if (!raw || typeof raw !== 'object') return {};
  const input = raw as Record<string, unknown>;
  const out: CardDisplayConfig = {};
  if (Array.isArray(input.signals)) {
    out.signals = CARD_SIGNALS.filter((id) => (input.signals as unknown[]).includes(id));
  }
  if ((CARD_UPDATED_MODES as readonly unknown[]).includes(input.updated)) {
    out.updated = input.updated as CardUpdatedMode;
  }
  if (typeof input.staleAfterDays === 'number' && input.staleAfterDays > 0) {
    out.staleAfterDays = input.staleAfterDays;
  }
  if (typeof input.maxPlatforms === 'number' && input.maxPlatforms > 0) {
    out.maxPlatforms = input.maxPlatforms;
  }
  if (typeof input.ownerAvatar === 'boolean') out.ownerAvatar = input.ownerAvatar;
  return out;
}

export interface CardSignalItem {
  id: string;
  label: string;
}

export type CardSignal =
  | { id: 'license'; label: string; ids: string[] }
  | { id: 'platforms'; label: string; items: CardSignalItem[]; overflow: number }
  | { id: 'reviewed'; label: string }
  | { id: 'replaces'; label: string; items: CardSignalItem[] };

/** The record fields signals read. Every field is optional. */
export interface CardSignalSource {
  licenses?: readonly string[] | undefined;
  github?: { license?: string | null | undefined } | null | undefined;
  platforms?: readonly string[] | undefined;
  curation?: { reviewed?: boolean | undefined } | undefined;
  relations?: ReadonlyArray<{ type: string; to: string }> | undefined;
}

export interface CardSignalNames {
  platforms?: ReadonlyArray<{ id: string; name: string }> | undefined;
  subjects?: ReadonlyArray<{ id: string; name: string }> | undefined;
  /** Taxonomy license names: the `license` signal reads an id by its name when it has one. */
  licenses?: ReadonlyArray<{ id: string; name?: string | undefined }> | undefined;
}

function nameOf(list: ReadonlyArray<{ id: string; name: string }> | undefined, id: string) {
  return list?.find((entry) => entry.id === id)?.name ?? id;
}

/**
 * Build the signals a card shows, in `CARD_SIGNALS` order. A signal
 * with nothing to say (no license known, no platforms, not reviewed,
 * no `alternative-to` relation) is left out, never shown as a
 * placeholder.
 */
export function cardSignals(
  record: CardSignalSource,
  config: CardDisplayConfig = {},
  names: CardSignalNames = {},
): CardSignal[] {
  const wanted = new Set(config.signals ?? []);
  if (wanted.size === 0) return [];
  const out: CardSignal[] = [];

  if (wanted.has('license')) {
    const ids = recordLicenseIds(record);
    const label = licenseListLabel(ids, names.licenses);
    if (label) out.push({ id: 'license', label, ids: ids.map(spdxDisplayId) });
  }

  if (wanted.has('platforms')) {
    const platforms = [...new Set(record.platforms ?? [])];
    const max = Math.max(1, config.maxPlatforms ?? DEFAULT_CARD_MAX_PLATFORMS);
    if (platforms.length > 0) {
      const items = platforms
        .slice(0, max)
        .map((id) => ({ id, label: nameOf(names.platforms, id) }));
      out.push({
        id: 'platforms',
        label: platforms.map((id) => nameOf(names.platforms, id)).join(', '),
        items,
        overflow: platforms.length - items.length,
      });
    }
  }

  if (wanted.has('reviewed') && record.curation?.reviewed === true) {
    out.push({ id: 'reviewed', label: 'Reviewed' });
  }

  if (wanted.has('replaces')) {
    const targets = [
      ...new Set(
        (record.relations ?? [])
          .filter((relation) => relation.type === 'alternative-to')
          .map((r) => r.to),
      ),
    ];
    if (targets.length > 0) {
      const items = targets.map((id) => ({ id, label: nameOf(names.subjects, id) }));
      // Two names fit a card row; more read as a list, not a signal.
      const shown = items.slice(0, 2).map((item) => item.label);
      const rest = items.length - shown.length;
      out.push({
        id: 'replaces',
        label: `Replaces ${shown.join(', ')}${rest > 0 ? ` +${rest}` : ''}`,
        items,
      });
    }
  }

  return out;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** True when `iso` is a valid date more than `days` days before `now`. */
export function isOlderThanDays(
  iso: string | null | undefined,
  days: number,
  now: number = Date.now(),
): boolean {
  if (!iso) return false;
  const time = new Date(iso).valueOf();
  if (Number.isNaN(time)) return false;
  return now - time > days * DAY_MS;
}

/**
 * Whether a card shows its "Updated N ago" line, and whether that line
 * is a staleness warning. `stale` is computed in every mode so a theme
 * can style an old date even when it shows all of them.
 */
export function cardUpdatedState(
  pushedAt: string | null | undefined,
  config: CardDisplayConfig = {},
  now: number = Date.now(),
): { show: boolean; stale: boolean } {
  const stale = isOlderThanDays(
    pushedAt,
    config.staleAfterDays ?? DEFAULT_CARD_STALE_AFTER_DAYS,
    now,
  );
  const mode = config.updated ?? 'always';
  const show = Boolean(pushedAt) && (mode === 'always' || (mode === 'stale' && stale));
  return { show, stale };
}

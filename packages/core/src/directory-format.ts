/**
 * Shared formatting helpers used across components.
 *
 * Keep these dependency-free so they can be imported by both server-
 * rendered Astro components and any future client-side scripts.
 */

/**
 * Format a number compactly: 1234 → "1.2k", 12345 → "12k", 79 → "79",
 * 3374800 → "3.4M". Used for hero/header star counts and other
 * large-num displays — a directory-wide star total runs into millions.
 */
export function compact(n: number): string {
  // 999_950 would round to "1000k"; it reads as "1.0M" instead.
  if (n >= 999_950) {
    const m = n / 1_000_000;
    return (m >= 10 ? Math.round(m).toString() : m.toFixed(1)) + 'M';
  }
  if (n >= 1000) {
    const k = n / 1000;
    return (k >= 10 ? Math.round(k).toString() : k.toFixed(1)) + 'k';
  }
  return n.toString();
}

/**
 * Format a star count compactly. Returns null when input is not a
 * finite number, so callers can render "—" without an extra guard.
 */
export function formatStars(n: number | null | undefined): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  return compact(n);
}

/**
 * Format an ISO date as a human "Xd ago" / "Xmo ago" / "Xy ago" string.
 * Returns "—" for missing or invalid input, and "today" for future
 * dates (which can happen with bad upstream timestamps).
 */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return '—';
  const days = Math.floor((Date.now() - d.valueOf()) / (1000 * 60 * 60 * 24));
  if (days <= 0) return 'today';
  if (days === 1) return '1d ago';
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months === 1) return '1mo ago';
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  if (years === 1) return '1y ago';
  return `${years}y ago`;
}

/**
 * Trim text to `max` characters on a **word boundary**, appending an
 * ellipsis when anything was dropped.
 *
 * Card descriptions are also `line-clamp`ed, but a CSS clamp cuts at
 * the character the box runs out of room on — which is how a grid ends
 * up reading "…and multi-", "…and retrieval", "…an". Trimming first
 * means the clamp has nothing left to cut mid-word on a normal card.
 */
export function truncateWords(text: string, max = 140): string {
  const value = text.trim();
  if (value.length <= max) return value;
  const window = value.slice(0, max);
  const lastSpace = window.lastIndexOf(' ');
  // A single word longer than the budget has no boundary to cut on;
  // the hard slice is the honest fallback.
  const head = lastSpace > max * 0.5 ? window.slice(0, lastSpace) : window;
  return `${head.replace(/[\s.,;:!?—-]+$/, '')}…`;
}

/**
 * Pick the singular or plural noun for a count. The plural form is
 * explicit — never derived with a naive `+"s"` — so blueprint labels
 * with irregular plurals ("entity"/"entities") render correctly.
 */
export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

/**
 * Format a count with its noun: `formatCount(1, {singular: "project",
 * plural: "projects"})` → "1 project". The noun pair typically comes
 * from the blueprint labels, so every surface (grids, collection
 * cards, browse results) counts with the same vocabulary.
 */
export function formatCount(count: number, noun: { singular: string; plural: string }): string {
  return `${count} ${pluralize(count, noun.singular, noun.plural)}`;
}

/** Vowel letters that still take "a" ("a user", "a one-off", "a European"). */
const A_BEFORE_VOWEL = /^(?:uni|use|usu|uti|ure|eu|ewe|one|once|ubiq)/i;
/** Consonant letters that take "an" (a silent h). */
const AN_BEFORE_CONSONANT = /^(?:hour|honest|honou?r|heir)/i;

/**
 * "a" or "an" for a noun, by its first sound as far as spelling shows
 * it: `indefiniteArticle("app")` → "an", `("project")` → "a",
 * `("user guide")` → "a", `("hour")` → "an". An all-capitals
 * abbreviation reads letter by letter: `("API")` → "an", `("SDK")` → "an".
 */
export function indefiniteArticle(noun: string): 'a' | 'an' {
  const word = noun.trim();
  if (!word) return 'a';
  const first = word.split(/[\s-]/)[0] ?? word;
  if (first.length > 1 && first === first.toUpperCase() && /^[A-Z]/.test(first)) {
    // Letter names that start with a vowel sound: A E F H I L M N O R S X.
    return /^[AEFHILMNORSX]/.test(first) ? 'an' : 'a';
  }
  if (AN_BEFORE_CONSONANT.test(word)) return 'an';
  if (/^[aeiou]/i.test(word)) return A_BEFORE_VOWEL.test(word) ? 'a' : 'an';
  return 'a';
}

/** The noun with its indefinite article: `withIndefiniteArticle("app")` → "an app". */
export function withIndefiniteArticle(noun: string): string {
  return `${indefiniteArticle(noun)} ${noun.trim()}`;
}

/**
 * Format an ISO date as a localized short date (e.g. "Jan 5, 2026").
 * Returns the original string for unparseable input, or "—" when
 * no value is provided.
 *
 * `locale` is a BCP-47 tag (`site.locale`; default `en-US`). The date is
 * read in UTC, so a date-only value such as `2026-01-05` shows as the
 * 5th everywhere, whatever the build machine's time zone. An unknown
 * locale falls back to `en-US`.
 */
export function formatDate(iso: string | null | undefined, locale = 'en-US'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso;
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  };
  try {
    return d.toLocaleDateString(locale || 'en-US', options);
  } catch {
    return d.toLocaleDateString('en-US', options);
  }
}

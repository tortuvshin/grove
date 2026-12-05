/**
 * Parse a GitHub repo URL into its owner and repo components.
 * Returns nulls if the URL doesn't match github.com/{owner}/{repo}.
 *
 * Used in:
 *   - ItemCard avatar fallback (owner avatar via GitHub avatars
 *     API; component name retained for V1 published API stability)
 *   - App detail page (showing owner + repo name in breadcrumb / header)
 *   - Anywhere we need to display "@owner / repo" or link to the owner
 */
export function getOwnerAndRepoFromRepoUrl(repoUrl: string): {
  owner: string | null;
  repo: string | null;
} {
  if (!repoUrl || !repoUrl.includes('github.com/')) {
    return { owner: null, repo: null };
  }
  const m = repoUrl.match(/github\.com\/([^/]+)\/([^/?#]+)/);
  if (!m) return { owner: null, repo: null };
  const owner = m[1] ?? null;
  const repo = m[2]?.replace(/\.git$/, '') ?? null;
  return { owner, repo };
}

/**
 * Build a GitHub avatar URL for a given owner.
 * Returns null if owner is null/empty.
 *
 * Uses `github.com/<owner>.png`, which redirects to the account's real
 * avatar. `avatars.githubusercontent.com/<owner>` serves the grey
 * placeholder for many organizations (for example supabase, Comfy-Org).
 */
export function getOwnerAvatarUrl(owner: string | null, size: number = 80): string | null {
  if (!owner) return null;
  return `https://github.com/${encodeURIComponent(owner)}.png?size=${size}`;
}

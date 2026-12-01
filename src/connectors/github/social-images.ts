// A repo's custom social preview image (Settings → Social preview) — wide
// art its author made to represent it. Used as the card banner. Only the
// GraphQL API exposes it, and that needs a token; the answer is kept in
// generated/.cache so a build without one (or a failed call) reuses the last
// known images. GitHub's auto-generated preview (repo name on grey) is
// skipped: only `usesCustomOpenGraphImage` images count.

import { readJsonCache, writeJsonCache } from '../../lib/json-cache';

const CACHE = 'generated/.cache/github/social-images.json';
type Cache = Record<string, string | null>;

export async function fetchSocialImages(handle: string, repos: string[], token?: string): Promise<Map<string, string>> {
  const cache = readJsonCache<Cache>(CACHE, {});
  if (token && repos.length) {
    try {
      const fresh: Cache = {};
      // One aliased query per batch of repos (GraphQL has no "all my repos'
      // images" field that skips forks/excludes the way the REST list does).
      for (let i = 0; i < repos.length; i += 50) {
        const batch = repos.slice(i, i + 50);
        const fields = batch
          .map((r, j) => `r${j}: repository(owner: ${JSON.stringify(handle)}, name: ${JSON.stringify(r)}) { usesCustomOpenGraphImage openGraphImageUrl }`)
          .join('\n');
        const res = await fetch('https://api.github.com/graphql', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'live-dev-portfolio' },
          body: JSON.stringify({ query: `query { ${fields} }` }),
        });
        if (!res.ok) throw new Error(`GraphQL ${res.status}`);
        const json = (await res.json()) as { data?: Record<string, { usesCustomOpenGraphImage?: boolean; openGraphImageUrl?: string } | null> };
        if (!json.data) throw new Error('GraphQL: no data');
        batch.forEach((r, j) => {
          const node = json.data![`r${j}`];
          fresh[r] = node?.usesCustomOpenGraphImage && node.openGraphImageUrl ? node.openGraphImageUrl : null;
        });
      }
      Object.assign(cache, fresh);
      writeJsonCache(CACHE, cache);
    } catch (err) {
      console.warn('[github] social preview images: using the cached ones —', err instanceof Error ? err.message : err);
    }
  }
  const out = new Map<string, string>();
  for (const r of repos) if (cache[r]) out.set(r, cache[r]!);
  return out;
}

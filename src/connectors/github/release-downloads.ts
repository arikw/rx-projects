// Downloads of a repo's GitHub releases. In each release, only its most
// downloaded file counts: whoever downloads a release wants one of its files
// (the APK, the installer, the zip), the others are checksums, signatures or
// variants, and a file's name or type may change between releases. The
// releases' counts are added up, like npm's downloads of every version.
// One API call per repo; the answer is kept in generated/.cache so a failed
// call (rate limit, network) reuses the last known count.

import { readJsonCache, writeJsonCache } from '../../lib/json-cache';

const CACHE = 'generated/.cache/github/release-downloads.json';
type Cache = Record<string, number>;

type Release = { assets?: Array<{ download_count?: number }> };

async function countFor(handle: string, repo: string, headers: Record<string, string>): Promise<number | null> {
  let total = 0;
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://api.github.com/repos/${handle}/${repo}/releases?per_page=100&page=${page}`, { headers });
    if (!res.ok) return null;
    const releases = (await res.json()) as Release[];
    for (const r of releases) total += Math.max(0, ...(r.assets ?? []).map((a) => a.download_count ?? 0));
    if (releases.length < 100) break;
  }
  return total;
}

export async function fetchReleaseDownloads(handle: string, repos: string[], token?: string): Promise<Map<string, number>> {
  const cache = readJsonCache<Cache>(CACHE, {});
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'live-dev-portfolio' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let failed = 0;
  await Promise.all(
    repos.map(async (repo) => {
      try {
        const n = await countFor(handle, repo, headers);
        if (n == null) failed++;
        else cache[repo] = n;
      } catch {
        failed++;
      }
    }),
  );
  if (failed) console.warn(`[github] release downloads: ${failed} repo(s) unreachable — using their last known counts`);
  writeJsonCache(CACHE, cache);
  const out = new Map<string, number>();
  for (const r of repos) if (cache[r]) out.set(r, cache[r]);
  return out;
}

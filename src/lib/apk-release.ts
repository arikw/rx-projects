// Does a GitHub repo's latest release ship an Android APK? Decides the
// project page's "Install with Obtainium" button for Android projects
// (Obtainium installs and updates apps from a repo's releases). One API call
// per repo per build; the answer is kept in generated/.cache so a failed call
// (rate limit, network) reuses the last known one instead of dropping the
// button.

import { readJsonCache, writeJsonCache } from './json-cache';

const CACHE = 'generated/.cache/github/apk-releases.json';
type Cache = Record<string, { apk: boolean; checkedAt: string }>;

let cache: Cache | null = null;
const inFlight = new Map<string, Promise<boolean>>();

function repoKey(url: string): string | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}` : null;
}

async function check(key: string): Promise<boolean> {
  cache ??= readJsonCache<Cache>(CACHE, {});
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'live-dev-portfolio',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${key}/releases/latest`, { headers });
    let apk: boolean | null = null;
    if (res.status === 404) apk = false; // no release (or no repo)
    else if (res.ok) {
      const rel = (await res.json()) as { assets?: Array<{ name?: string }> };
      apk = (rel.assets ?? []).some((a) => /\.apk$/i.test(a.name ?? ''));
    }
    if (apk !== null) {
      cache[key] = { apk, checkedAt: new Date().toISOString() };
      writeJsonCache(CACHE, cache);
      return apk;
    }
  } catch {
    /* network — fall through to the cache */
  }
  return cache[key]?.apk ?? false;
}

export function hasApkRelease(repoUrl: string): Promise<boolean> {
  const key = repoKey(repoUrl);
  if (!key) return Promise.resolve(false);
  if (!inFlight.has(key)) inFlight.set(key, check(key));
  return inFlight.get(key)!;
}

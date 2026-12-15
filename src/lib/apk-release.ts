// A GitHub repo's latest release: does it ship an Android APK, and how many
// files does it have? Decides the project page's "Install with Obtainium"
// button for Android projects (Obtainium installs and updates apps from a
// repo's releases) and its install options' "latest release". One API call
// per repo per build; the answer is kept in generated/.cache so a failed call
// (rate limit, network) reuses the last known one instead of dropping the
// button.

import { readJsonCache, writeJsonCache } from './json-cache';

const CACHE = 'generated/.cache/github/apk-releases.json';
/** apkUrl: the APK's download address when the release has exactly one
 *  (that release's own file; the site's daily build follows new releases). */
type Release = { apk: boolean; files: number; apkUrl?: string };
type Cache = Record<string, Release & { checkedAt: string }>;
const NONE: Release = { apk: false, files: 0 };

let cache: Cache | null = null;
const inFlight = new Map<string, Promise<Release>>();

function repoKey(url: string): string | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}` : null;
}

async function check(key: string): Promise<Release> {
  cache ??= readJsonCache<Cache>(CACHE, {});
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'live-dev-portfolio',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${key}/releases/latest`, { headers });
    let found: Release | null = null;
    if (res.status === 404) found = NONE; // no release (or no repo)
    else if (res.ok) {
      const assets = ((await res.json()) as { assets?: Array<{ name?: string; browser_download_url?: string }> }).assets ?? [];
      const apks = assets.filter((a) => /\.apk$/i.test(a.name ?? ''));
      found = { apk: apks.length > 0, files: assets.length, ...(apks.length === 1 && apks[0].browser_download_url ? { apkUrl: apks[0].browser_download_url } : {}) };
    }
    if (found) {
      cache[key] = { ...found, checkedAt: new Date().toISOString() };
      writeJsonCache(CACHE, cache);
      return found;
    }
  } catch {
    /* network — fall through to the cache */
  }
  const c = cache[key];
  return c ? { apk: c.apk, files: c.files ?? 0, ...(c.apkUrl ? { apkUrl: c.apkUrl } : {}) } : NONE;
}

export function latestRelease(repoUrl: string): Promise<Release> {
  const key = repoKey(repoUrl);
  if (!key) return Promise.resolve(NONE);
  if (!inFlight.has(key)) inFlight.set(key, check(key));
  return inFlight.get(key)!;
}

export async function hasApkRelease(repoUrl: string): Promise<boolean> {
  return (await latestRelease(repoUrl)).apk;
}

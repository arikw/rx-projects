// A GitHub repo's latest release: does it ship an Android APK, and how many
// files does it have? Decides the project page's "Install with Obtainium"
// button for Android projects (Obtainium installs and updates apps from a
// repo's releases) and its install options' "latest release". One API call
// per repo only after a new release (see latestTag); the answer is kept in
// generated/.cache so a failed call (rate limit, network) reuses the last
// known one instead of dropping the button.

import { readJsonCache, writeJsonCache } from './json-cache';

const CACHE = 'generated/.cache/github/apk-releases.json';
/** apkUrl: the APK's download address when the release has exactly one
 *  (that release's own file; the site's daily build follows new releases). */
type Release = { apk: boolean; files: number; apkUrl?: string };
/** tag: the release the entry describes ('' when the repo has none). */
type Cache = Record<string, Release & { tag?: string; checkedAt: string }>;
const NONE: Release = { apk: false, files: 0 };

let cache: Cache | null = null;
const inFlight = new Map<string, Promise<Release>>();

function repoKey(url: string): string | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}` : null;
}

/** Which release is the latest, without the API: the site's own
 *  …/releases/latest redirects to …/releases/tag/<tag> (or to …/releases when
 *  there is none). A plain page request, so it doesn't count against the
 *  API's hourly limit. undefined when it can't tell (network, an odd answer). */
async function latestTag(key: string): Promise<string | undefined> {
  try {
    const res = await fetch(`https://github.com/${key}/releases/latest`, {
      method: 'HEAD',
      redirect: 'manual',
      headers: { 'User-Agent': 'live-dev-portfolio' },
    });
    const to = res.headers.get('location') ?? '';
    const m = to.match(/\/releases\/tag\/([^?#]+)$/);
    if (m) return decodeURIComponent(m[1]);
    if (/\/releases\/?$/.test(to)) return '';
  } catch {
    /* network — fall through */
  }
  return undefined;
}

async function check(key: string): Promise<Release> {
  cache ??= readJsonCache<Cache>(CACHE, {});
  // The same release as last time: what we read then still holds, so the
  // API isn't asked again. It's asked only after a new release.
  const tag = await latestTag(key);
  const known = cache[key];
  if (tag !== undefined && known && known.tag === tag) {
    return { apk: known.apk, files: known.files ?? 0, ...(known.apkUrl ? { apkUrl: known.apkUrl } : {}) };
  }
  if (tag === '') {
    cache[key] = { ...NONE, tag: '', checkedAt: new Date().toISOString() };
    writeJsonCache(CACHE, cache);
    return NONE;
  }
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
      const rel = (await res.json()) as { tag_name?: string; assets?: Array<{ name?: string; browser_download_url?: string }> };
      const assets = rel.assets ?? [];
      const apks = assets.filter((a) => /\.apk$/i.test(a.name ?? ''));
      found = { apk: apks.length > 0, files: assets.length, ...(apks.length === 1 && apks[0].browser_download_url ? { apkUrl: apks[0].browser_download_url } : {}) };
    }
    if (found) {
      cache[key] = { ...found, ...(tag !== undefined ? { tag } : {}), checkedAt: new Date().toISOString() };
      writeJsonCache(CACHE, cache);
      return found;
    }
  } catch {
    /* network — fall through to the cache */
  }
  // The API couldn't be asked: what we read last time. If that was an older
  // release than the one now out, its APK address is stale, so it's left
  // out: the dialog then links the latest release's page until a build reads
  // the new file.
  const c = cache[key];
  if (!c) return NONE;
  const stale = tag !== undefined && c.tag !== tag;
  return { apk: c.apk, files: c.files ?? 0, ...(c.apkUrl && !stale ? { apkUrl: c.apkUrl } : {}) };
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

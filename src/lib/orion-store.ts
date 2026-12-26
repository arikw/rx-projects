// Orion Store (an open-source Android app store that installs apps from their
// GitHub releases): is a repo listed there? Its whole catalog is one public
// file, read once per build; only the repo → Orion id map is kept, in
// generated/.cache, so a failed fetch reuses the last known list instead of
// dropping the option. An app removed from the store drops out with the next
// list read.

import { readJsonCache, writeJsonCache } from './json-cache';

const SOURCE = 'https://raw.githubusercontent.com/RookieEnough/Orion-Data/main/apps.json';
const CACHE = 'generated/.cache/orion/apps.json';
/** "owner/repo" (lower case) → the app's id in Orion Store. */
type Index = Record<string, string>;

let index: Promise<Index> | null = null;

function repoKey(url: string): string | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}`.toLowerCase() : null;
}

async function load(): Promise<Index> {
  try {
    const res = await fetch(SOURCE, { headers: { 'User-Agent': 'live-dev-portfolio' } });
    if (res.ok) {
      const apps = (await res.json()) as Array<{ id?: string; githubRepo?: string; repoUrl?: string }>;
      const map: Index = {};
      for (const a of Array.isArray(apps) ? apps : []) {
        const key = (a.githubRepo ? a.githubRepo.toLowerCase() : null) ?? (a.repoUrl ? repoKey(a.repoUrl) : null);
        if (key && a.id) map[key] = a.id;
      }
      if (Object.keys(map).length > 0) {
        writeJsonCache(CACHE, map);
        return map;
      }
    }
  } catch {
    /* network — fall through to the cache */
  }
  return readJsonCache<Index>(CACHE, {});
}

/** The page that opens this repo's app in Orion Store, or undefined when the
 *  store doesn't list it. */
export async function orionStoreUrl(repoUrl: string): Promise<string | undefined> {
  const key = repoKey(repoUrl);
  if (!key) return undefined;
  index ??= load();
  const id = (await index)[key];
  return id ? `https://rookieenough.github.io/Orion-Data/redirect.html?id=${encodeURIComponent(id)}` : undefined;
}

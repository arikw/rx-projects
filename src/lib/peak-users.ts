// The highest user count each source has ever reported, with the day it was
// seen — so a listing that's taken down (or a store that stops showing the
// number) doesn't take its history with it. Keyed by `<platform>:<id>`, one
// entry per source (a Chrome Web Store listing, a Thunderbird add-on, …);
// each keeps what that source's number means (weekly active users on
// Chrome, average daily users on Thunderbird). Updated on every build and
// committed with the rest of generated/ by the scheduled run.

import { readJsonCache, writeJsonCache } from './json-cache';
import type { ConnectorResult, Project } from '../types/project';

const FILE = 'generated/peak-users.json';

export type PeakUsers = {
  users: number;
  /** The day (YYYY-MM-DD, UTC) the peak was first seen. */
  at: string;
  platform: string;
  url?: string;
  title?: string;
};

export function recordPeakUsers(results: ConnectorResult[], today = new Date()): Record<string, PeakUsers> {
  const peaks = readJsonCache<Record<string, PeakUsers>>(FILE, {});
  const day = today.toISOString().slice(0, 10);
  let changed = false;
  for (const r of results) {
    for (const rep of [r.origin, r.mirror, r.native]) {
      const users = rep?.stats?.users;
      if (!rep?.id || !users || users <= 0) continue;
      const key = `${rep.platform}:${rep.id}`;
      const prev = peaks[key];
      if (prev && prev.users >= users) continue;
      peaks[key] = { users, at: day, platform: rep.platform, url: rep.url, title: rep.title };
      changed = true;
    }
  }
  if (changed) writeJsonCache(FILE, peaks);
  return peaks;
}

/** The project's highest peak among its sources, matched by URL. */
export function peakForProject(p: Project, peaks: Record<string, PeakUsers>): PeakUsers | undefined {
  const urls = new Set([p.url, ...Object.values(p.sourceUrls ?? {})].filter(Boolean).map((u) => u!.replace(/\/+$/, '')));
  let best: PeakUsers | undefined;
  for (const pk of Object.values(peaks)) {
    if (!pk.url || !urls.has(pk.url.replace(/\/+$/, ''))) continue;
    if (!best || pk.users > best.users) best = pk;
  }
  return best;
}

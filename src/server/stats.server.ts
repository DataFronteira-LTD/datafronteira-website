import { exec } from "./db.server";

// Privacy-friendly visitor statistics: daily counters only. No cookies, no IP addresses or
// personal data are stored, so no consent is needed for these.

export const BOT_UA = /bot|crawl|spider|slurp|preview|monitor|uptime|headless|lighthouse|facebookexternalhit|whatsapp|curl|wget|python|axios|node-fetch|go-http|java\//i;

/** Today's date in Nigeria (YYYY-MM-DD), so "today" matches the team's day. */
export const lagosDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);

export function recordStat(kind: "view" | "referrer" | "download", item: string) {
  exec(
    "INSERT INTO stats_daily (day, kind, item, n) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE n = n + 1",
    [lagosDay(), kind, item.slice(0, 500)],
  ).catch(() => {});
}

export function recordNotFound(path: string, referrer: string | null) {
  exec(
    `INSERT INTO not_found_log (path, hits, referrer) VALUES (?, 1, ?)
     ON DUPLICATE KEY UPDATE hits = hits + 1, last_seen = UTC_TIMESTAMP(), referrer = COALESCE(VALUES(referrer), referrer)`,
    [path.slice(0, 500), referrer?.slice(0, 500) ?? null],
  ).catch(() => {});
}

// Light flood protection per address (kept in memory only, never stored).
const buckets = new Map<string, { start: number; n: number }>();
export function allowTrack(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || now - b.start > 600_000) {
    if (buckets.size > 5000) buckets.clear();
    buckets.set(ip, { start: now, n: 1 });
    return true;
  }
  return ++b.n <= 120;
}

/** Pages that are not part of the public site and are never counted. */
export const PRIVATE_PATH = /^\/(admin|auth|preview-frame|api|_serverFn|uploads|reset-password|forgot-password|unsubscribe|newsletter)(\/|$)/;

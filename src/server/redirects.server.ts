import { exec, query } from "./db.server";

type Redirect = { from_path: string; to_url: string; code: number };

let cache: { at: number; map: Map<string, Redirect> } | null = null;
const TTL = 60_000;

/** "/About-Us/" → "/about-us" so old links match regardless of trailing slash or case. */
export function normalisePath(p: string): string {
  let s = p.split("#")[0].split("?")[0];
  try { s = decodeURIComponent(s); } catch { /* keep raw */ }
  s = "/" + s.replace(/^\/+/, "");
  if (s.length > 1) s = s.replace(/\/+$/, "");
  return s.toLowerCase();
}

export function clearRedirectCache() {
  cache = null;
}

async function load(): Promise<Map<string, Redirect>> {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  const rows = await query<Redirect>("SELECT from_path, to_url, code FROM redirects");
  const map = new Map(rows.map((r) => [r.from_path, r]));
  cache = { at: Date.now(), map };
  return map;
}

/** Looks up a redirect for a path that would otherwise be "page not found". */
export async function findRedirect(pathname: string): Promise<Redirect | null> {
  try {
    const key = normalisePath(pathname);
    const hit = (await load()).get(key);
    if (!hit) return null;
    exec("UPDATE redirects SET hits = hits + 1, last_hit_at = UTC_TIMESTAMP() WHERE from_path = ?", [key]).catch(() => {});
    return hit;
  } catch (e) {
    console.error("[redirects]", (e as Error).message);
    return null;
  }
}

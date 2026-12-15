import { exec, one } from "./db.server";

// Small key/value store for private server state (see system_state in db/schema.sql).
export async function getState<T>(k: string, fallback: T): Promise<T> {
  const row = await one<{ v: string }>("SELECT v FROM system_state WHERE k = ?", [k]);
  if (!row) return fallback;
  try {
    return { ...fallback, ...JSON.parse(row.v) } as T;
  } catch {
    return fallback;
  }
}

export async function setState(k: string, v: unknown) {
  await exec("INSERT INTO system_state (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [k, JSON.stringify(v)]);
}

export async function patchState<T extends object>(k: string, patch: Partial<T>, fallback: T): Promise<T> {
  const next = { ...(await getState<T>(k, fallback)), ...patch };
  await setState(k, next);
  return next;
}

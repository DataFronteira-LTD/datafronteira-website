import { one } from "./db.server";
import { DEFAULT_SETTINGS } from "@/lib/site-settings";

/** Reads one site setting (stored as JSON) on the server, falling back to the built-in default. */
export async function getSetting(k: string): Promise<string> {
  const row = await one<{ v: string }>("SELECT v FROM site_settings WHERE k = ?", [k]);
  const def = (DEFAULT_SETTINGS as Record<string, unknown>)[k];
  if (!row) return def == null ? "" : String(def);
  try { const v = JSON.parse(row.v); return v == null ? "" : String(v); } catch { return row.v ?? ""; }
}

/** Where form notifications go ("Send website form notifications to" in Settings). Empty = no emails. */
export async function notifyAddress(): Promise<string | null> {
  return (await getSetting("notification_email")).trim() || null;
}

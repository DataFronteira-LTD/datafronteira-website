import { exec } from "./db.server";
import { clientIp, type SessionUser } from "./auth.server";

/** Records an admin action. Never throws — logging must not break the action itself. */
export function logActivity(
  user: Pick<SessionUser, "id" | "email" | "display_name"> | null,
  action: string,
  entity: string | null,
  entityId: string | null,
  label?: string | null,
) {
  let ip: string | null = null;
  try {
    ip = clientIp();
  } catch {
    // outside a request (e.g. cron)
  }
  exec(
    "INSERT INTO activity_log (user_id, user_label, action, entity, entity_id, label, ip) VALUES (?,?,?,?,?,?,?)",
    [user?.id ?? null, user ? user.display_name || user.email : null, action, entity, entityId, label ? String(label).slice(0, 400) : null, ip],
  ).catch((e) => console.error("[activity]", (e as Error).message));
  // Keep one year of history.
  if (Math.random() < 0.01) exec("DELETE FROM activity_log WHERE created_at < UTC_TIMESTAMP() - INTERVAL 365 DAY").catch(() => {});
}

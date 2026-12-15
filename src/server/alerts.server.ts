import { one, query } from "./db.server";
import { sendMailOrError } from "./mail.server";
import { getState, setState } from "./state.server";

// Who gets warnings and backup copies. Both default to the first admin account's email.
export type NotifyConfig = { alert_email: string; backup_email: string };
export const NOTIFY_DEFAULT: NotifyConfig = { alert_email: "", backup_email: "" };

async function firstAdminEmail() {
  const row = await one<{ email: string }>("SELECT email FROM users WHERE role = 'admin' AND active = 1 ORDER BY created_at LIMIT 1");
  return row?.email ?? "";
}

export async function notifyConfig(): Promise<NotifyConfig> {
  const cfg = await getState<NotifyConfig>("notify", NOTIFY_DEFAULT);
  const fallback = !cfg.alert_email || !cfg.backup_email ? await firstAdminEmail() : "";
  return { alert_email: cfg.alert_email || fallback, backup_email: cfg.backup_email || fallback };
}

/**
 * Emails a warning to the alert address. The same `key` is sent at most once every `everyHours`,
 * so an ongoing problem doesn't flood the inbox. Returns true when an email went out.
 */
export async function sendAlert(key: string, subject: string, text: string, everyHours = 24): Promise<boolean> {
  const sent = await getState<Record<string, string>>("alerts_sent", {});
  const last = sent[key] ? new Date(sent[key]).getTime() : 0;
  if (Date.now() - last < everyHours * 3_600_000) return false;
  const { alert_email } = await notifyConfig();
  if (!alert_email) return false;
  const err = await sendMailOrError({ to: alert_email, subject, text });
  if (err) return false;
  sent[key] = new Date().toISOString();
  await setState("alerts_sent", sent);
  return true;
}

/** Forget a throttled alert once the problem is fixed, so a new occurrence is reported straight away. */
export async function clearAlert(key: string) {
  const sent = await getState<Record<string, string>>("alerts_sent", {});
  if (!(key in sent)) return;
  delete sent[key];
  await setState("alerts_sent", sent);
}

export async function adminEmails(): Promise<string[]> {
  const rows = await query<{ email: string }>("SELECT email FROM users WHERE role = 'admin' AND active = 1");
  return rows.map((r) => r.email);
}

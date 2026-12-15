import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { forgetPolicyCache, requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { NOTIFY_DEFAULT, notifyConfig, type NotifyConfig } from "@/server/alerts.server";
import { disconnectDrive, driveState, FOLDER_NAME, redirectUri, saveDriveClient } from "@/server/gdrive.server";
import { offsiteStatus, startOffsite } from "@/server/offsite.server";
import { runChecks, type Check } from "@/server/maintenance.server";
import { getState, setState } from "@/server/state.server";
import { SECURITY_DEFAULT, type SecurityPolicy } from "@/server/security-policy.server";

// ---------------------------------------------------------------- off-server backups (Admin → Backups)
export const offsiteInfo = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("admin");
  const d = await driveState();
  const notify = await getState<NotifyConfig>("notify", NOTIFY_DEFAULT);
  return {
    drive: {
      client_id: d.client_id,
      has_secret: !!d.client_secret,
      connected: !!d.refresh_token,
      account_email: d.account_email,
      connected_at: d.connected_at,
      last_error: d.last_error,
      redirect_uri: redirectUri(),
      folder: FOLDER_NAME,
    },
    status: await offsiteStatus(),
    notify,
    effective: await notifyConfig(),
  };
});

export const saveDriveSettings = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      client_id: z.string().trim().max(200).regex(/^$|^[\w.-]+\.apps\.googleusercontent\.com$/, "That doesn't look like a Google OAuth client ID (it ends in .apps.googleusercontent.com)."),
      client_secret: z.string().trim().max(200).nullable(),
    }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    await saveDriveClient(data.client_id, data.client_secret || null);
    logActivity(me, "updated", "backup", null, "Google Drive app details");
    return { ok: true };
  });

export const disconnectGoogleDrive = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("admin");
  await disconnectDrive();
  logActivity(me, "disconnected", "backup", null, "Google Drive");
  return { ok: true };
});

export const saveNotifySettings = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ alert_email: z.union([z.literal(""), z.string().trim().email().max(320)]), backup_email: z.union([z.literal(""), z.string().trim().email().max(320)]) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    await setState("notify", data);
    logActivity(me, "updated", "settings", null, "Alert & backup email");
    return { ok: true };
  });

export const copyOffsiteNow = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("admin");
  const started = await startOffsite();
  if (started) logActivity(me, "started", "backup", null, "Off-server copy");
  return { started };
});

export const offsiteProgress = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("admin");
  return offsiteStatus();
});

// ---------------------------------------------------------------- health (dashboard)
export const siteHealth = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ fresh: z.boolean().default(false) }).parse(input ?? {}))
  .handler(async ({ data }) => {
    await requireUser("editor");
    if (data.fresh) return { at: new Date().toISOString(), checks: await runChecks() };
    const saved = await getState<{ at: string; checks: Check[] }>("health", { at: "", checks: [] });
    return saved.at ? saved : { at: new Date().toISOString(), checks: await runChecks() };
  });

// ---------------------------------------------------------------- sign-in security policy (Admin → Users)
export const getSecurityPolicy = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("admin");
  return getState<SecurityPolicy>("security", SECURITY_DEFAULT);
});

export const saveSecurityPolicy = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ require_2fa: z.enum(["off", "admin", "editor", "all"]), signin_alerts: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    await setState("security", data);
    forgetPolicyCache();
    logActivity(me, "updated", "settings", null, `Sign-in security (2-step: ${data.require_2fa})`);
    return { ok: true };
  });

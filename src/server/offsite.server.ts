import fs from "node:fs";
import path from "node:path";
import { SITE_NAME } from "@/lib/site-origin";
import { db } from "./db.server";
import { BACKUP_NAME, backupsDir } from "./backups.server";
import { clearAlert, notifyConfig, sendAlert } from "./alerts.server";
import { driveState, pruneDrive, uploadToDrive } from "./gdrive.server";
import { sendMailOrError } from "./mail.server";
import { getState, patchState } from "./state.server";

// Copies the newest nightly backup off this server:
//   1. to Google Drive, when an admin has connected it (Admin → Backups), otherwise / if that fails
//   2. by email, as an attachment, to the backup email address.
// Started by the nightly backup script (deploy/df-backup.sh) or the "Copy now" button.

export type OffsiteStatus = {
  running: boolean;
  started_at: string;
  heartbeat: string;
  finished_at: string;
  ok: boolean;
  method: "" | "drive" | "email" | "none";
  detail: string;
  last_success_at: string;
  drive_db: string; // newest database file already in Drive
  drive_uploads: string;
  drive_uploads_at: string;
  email_db: string;
};
export const OFFSITE_EMPTY: OffsiteStatus = {
  running: false, started_at: "", heartbeat: "", finished_at: "", ok: false, method: "", detail: "",
  last_success_at: "", drive_db: "", drive_uploads: "", drive_uploads_at: "", email_db: "",
};

const KEEP_IN_DRIVE = { db: 30, uploads: 4 };
const UPLOADS_EVERY_DAYS = 6.5; // the files archive can be large, so Drive gets it weekly
const EMAIL_LIMIT = 18 * 1024 * 1024; // most mailboxes accept ~20–25 MB per message

export async function offsiteStatus(): Promise<OffsiteStatus> {
  const s = await getState<OffsiteStatus>("offsite", OFFSITE_EMPTY);
  // A job whose process died stops sending heartbeats.
  if (s.running && Date.now() - new Date(s.heartbeat).getTime() > 10 * 60_000) return { ...s, running: false, ok: false, detail: s.detail || "The copy stopped unexpectedly." };
  return s;
}

function newest(kind: "db" | "uploads") {
  const dir = backupsDir();
  let files: { name: string; abs: string; size: number; mtime: number }[] = [];
  try {
    files = fs.readdirSync(dir)
      .filter((n) => BACKUP_NAME.test(n) && n.includes(`-${kind}-`))
      .map((n) => {
        const abs = path.join(dir, n);
        const st = fs.statSync(abs);
        return { name: n, abs, size: st.size, mtime: st.mtimeMs };
      });
  } catch { /* folder missing */ }
  return files.sort((a, b) => b.mtime - a.mtime)[0] ?? null;
}

/** Starts the copy in the background. Returns false when one is already running. */
export async function startOffsite(): Promise<boolean> {
  const conn = await db().getConnection();
  let locked = false;
  try {
    const [rows] = await conn.query("SELECT GET_LOCK(CONCAT('offsite_', DATABASE()), 0) AS ok");
    locked = (rows as { ok: number }[])[0]?.ok === 1;
  } catch { /* fall through */ }
  if (!locked) {
    conn.release();
    return false;
  }
  const now = new Date().toISOString();
  await patchState<OffsiteStatus>("offsite", { running: true, started_at: now, heartbeat: now, detail: "Starting…" }, OFFSITE_EMPTY);
  // The lock stays held on this connection until the job ends.
  void runOffsite()
    .catch((err) => console.error("[offsite]", err))
    .finally(async () => {
      try { await conn.query("SELECT RELEASE_LOCK(CONCAT('offsite_', DATABASE()))"); } catch { /* ignore */ }
      conn.release();
    });
  return true;
}

async function beat(detail: string) {
  await patchState<OffsiteStatus>("offsite", { heartbeat: new Date().toISOString(), detail }, OFFSITE_EMPTY);
}

async function finish(patch: Partial<OffsiteStatus>) {
  const now = new Date().toISOString();
  const s = await patchState<OffsiteStatus>("offsite", { running: false, finished_at: now, heartbeat: now, ...patch, ...(patch.ok ? { last_success_at: now } : {}) }, OFFSITE_EMPTY);
  if (patch.ok) await clearAlert("offsite-failed");
  else {
    await sendAlert(
      "offsite-failed",
      `⚠ ${SITE_NAME} website: the off-server backup copy failed`,
      `The nightly copy of the website backup could not be stored off the server.\n\nWhat happened: ${patch.detail}\n\nThe backup itself is still on the server (Admin → Backups), but please fix this so a copy is kept somewhere safe.\nOpen Admin → Backups to check the Google Drive connection, or click "Copy now" to try again.`,
    );
  }
  return s;
}

export async function runOffsite(): Promise<OffsiteStatus> {
  const dbFile = newest("db");
  const upFile = newest("uploads");
  if (!dbFile) return finish({ ok: false, method: "none", detail: "No backup files were found on the server — the nightly backup job may not be running." });

  const state = await getState<OffsiteStatus>("offsite", OFFSITE_EMPTY);
  const drive = await driveState();
  let driveError = "";

  if (drive.refresh_token) {
    try {
      const sent: string[] = [];
      if (state.drive_db !== dbFile.name) {
        await beat(`Uploading ${dbFile.name} to Google Drive…`);
        await uploadToDrive(dbFile.abs, dbFile.name, () => beat(`Uploading ${dbFile.name} to Google Drive…`));
        sent.push(dbFile.name);
        await patchState<OffsiteStatus>("offsite", { drive_db: dbFile.name }, OFFSITE_EMPTY);
      }
      const uploadsDue = upFile && upFile.name !== state.drive_uploads
        && (!state.drive_uploads_at || Date.now() - new Date(state.drive_uploads_at).getTime() > UPLOADS_EVERY_DAYS * 86_400_000);
      if (upFile && uploadsDue) {
        await beat(`Uploading ${upFile.name} to Google Drive…`);
        await uploadToDrive(upFile.abs, upFile.name, () => beat(`Uploading ${upFile.name} (${Math.round(upFile.size / 1048576)} MB) to Google Drive…`));
        sent.push(upFile.name);
        await patchState<OffsiteStatus>("offsite", { drive_uploads: upFile.name, drive_uploads_at: new Date().toISOString() }, OFFSITE_EMPTY);
      }
      await beat("Removing old copies from Google Drive…");
      const removed = await pruneDrive(KEEP_IN_DRIVE);
      await patchState("gdrive", { last_error: "" }, drive);
      return finish({
        ok: true,
        method: "drive",
        detail: `${sent.length ? `Saved ${sent.join(" and ")}` : "Already up to date"} in Google Drive (${drive.account_email}).${removed ? ` Removed ${removed} old cop${removed === 1 ? "y" : "ies"}.` : ""}`,
      });
    } catch (err) {
      driveError = (err as Error).message;
      await patchState("gdrive", { last_error: driveError.slice(0, 300) }, drive);
    }
  }

  // Email fallback.
  const { backup_email } = await notifyConfig();
  if (!backup_email) return finish({ ok: false, method: "none", detail: `${driveError ? `Google Drive failed (${driveError}). ` : ""}No backup email address is set.` });
  if (dbFile.size > EMAIL_LIMIT) {
    return finish({ ok: false, method: "email", detail: `${driveError ? `Google Drive failed (${driveError}). ` : ""}The database backup (${Math.round(dbFile.size / 1048576)} MB) is too large to email — please connect Google Drive.` });
  }
  const attachments = [{ filename: dbFile.name, path: dbFile.abs, contentType: "application/gzip" }];
  const withUploads = upFile && dbFile.size + upFile.size <= EMAIL_LIMIT;
  if (withUploads) attachments.push({ filename: upFile.name, path: upFile.abs, contentType: "application/gzip" });
  await beat(`Emailing ${dbFile.name} to ${backup_email}…`);
  const when = new Date(dbFile.mtime).toISOString().slice(0, 10);
  const err = await sendMailOrError({
    to: backup_email,
    subject: `${SITE_NAME} website backup – ${when}`,
    text: [
      `Attached is the ${SITE_NAME} website backup made on ${when}.`,
      "",
      `• ${dbFile.name} — the database (all pages, posts, settings, messages, subscribers).`,
      withUploads ? `• ${upFile!.name} — the uploaded files (images, documents, videos).` : upFile ? `• The uploaded-files archive (${Math.round(upFile.size / 1048576)} MB) is too large for email; download it from Admin → Backups, or connect Google Drive there so it is copied automatically.` : "",
      "",
      "Keep this email. To restore, give these files to your developer (see deploy/README.md, \"Restoring a backup\").",
      driveError ? `\nNote: this was sent by email because the Google Drive copy failed: ${driveError}` : "",
    ].join("\n"),
    attachments,
  });
  if (err) return finish({ ok: false, method: "email", detail: `${driveError ? `Google Drive failed (${driveError}). ` : ""}Email failed: ${err}` });
  await patchState<OffsiteStatus>("offsite", { email_db: dbFile.name }, OFFSITE_EMPTY);
  if (driveError) {
    await sendAlert(
      "drive-failed",
      `⚠ ${SITE_NAME} website: Google Drive backup copy failed`,
      `Tonight's backup could not be saved to Google Drive, so it was emailed to ${backup_email} instead.\n\nGoogle said: ${driveError}\n\nOpen Admin → Backups and reconnect Google Drive if needed.`,
    );
  } else await clearAlert("drive-failed");
  return finish({
    ok: true,
    method: "email",
    detail: `${driveError ? `Google Drive failed (${driveError}), so the backup was emailed instead` : "Emailed"} to ${backup_email}${withUploads ? " (database + files)" : " (database only)"}.`,
  });
}

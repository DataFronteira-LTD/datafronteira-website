import fs from "node:fs";
import { SITE_NAME } from "@/lib/site-origin";
import { siteOrigin } from "./newsletter.server";
import { getState, setState } from "./state.server";
import { openSecret, sealSecret } from "./totp.server";

// Google Drive connection for off-server backups.
// Scope `drive.file` only lets this website see the files it created itself — never the rest of the Drive.
export type DriveState = {
  client_id: string;
  client_secret: string; // sealed
  refresh_token: string; // sealed
  account_email: string;
  folder_id: string;
  connected_at: string;
  last_error: string;
};
const EMPTY: DriveState = { client_id: "", client_secret: "", refresh_token: "", account_email: "", folder_id: "", connected_at: "", last_error: "" };

// Tests only: GOOGLE_TEST_BASE=http://127.0.0.1:4599 sends every Google API call to a local mock.
const TEST_BASE = process.env.NODE_ENV !== "production" ? process.env.GOOGLE_TEST_BASE : undefined;
const g = (u: string) => (TEST_BASE ? u.replace(/^https:\/\/[^/]+/, TEST_BASE) : u);

export const DRIVE_SCOPE = "openid email https://www.googleapis.com/auth/drive.file";
export const redirectUri = () => `${siteOrigin()}/api/admin/google/callback`;
export const FOLDER_NAME = `${SITE_NAME} website backups`;

export const driveState = () => getState<DriveState>("gdrive", EMPTY);

export async function saveDriveClient(client_id: string, client_secret: string | null) {
  const cur = await driveState();
  const changed = client_id !== cur.client_id || client_secret !== null;
  await setState("gdrive", {
    ...cur,
    client_id,
    client_secret: client_secret !== null ? sealSecret(client_secret) : cur.client_secret,
    // A different Google app can't use the old connection.
    ...(changed ? { refresh_token: "", account_email: "", connected_at: "", folder_id: "" } : {}),
  });
}

export async function disconnectDrive() {
  const cur = await driveState();
  if (cur.refresh_token) {
    // Best effort: tell Google to revoke the access too.
    try {
      await fetch(g("https://oauth2.googleapis.com/revoke"), {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: openSecret(cur.refresh_token) }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch { /* ignore */ }
  }
  cached = null;
  await setState("gdrive", { ...cur, refresh_token: "", account_email: "", connected_at: "", folder_id: "", last_error: "" });
}

export function authUrl(client_id: string, state: string) {
  const p = new URLSearchParams({
    client_id,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function googleJson(res: Response) {
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) {
    const e = body.error as { message?: string } | string | undefined;
    const msg = (typeof e === "string" ? `${e}${body.error_description ? `: ${body.error_description}` : ""}` : e?.message) || text.slice(0, 200) || res.statusText;
    const err = new Error(`Google: ${msg}`) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = typeof e === "string" ? e : undefined;
    throw err;
  }
  return body;
}

/** Finishes the "Connect Google Drive" sign-in: swaps the code for a long-lived refresh token. */
export async function completeConnect(code: string) {
  const cur = await driveState();
  if (!cur.client_id || !cur.client_secret) throw new Error("Google client ID/secret are not set.");
  const tok = await googleJson(await fetch(g("https://oauth2.googleapis.com/token"), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: cur.client_id, client_secret: openSecret(cur.client_secret), redirect_uri: redirectUri(), grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(20_000),
  }));
  const refresh = tok.refresh_token as string | undefined;
  if (!refresh) throw new Error("Google didn't return offline access. Remove the app's access at myaccount.google.com/permissions and connect again.");
  const scopes = String(tok.scope ?? "");
  if (!scopes.includes("drive.file")) throw new Error("Please tick the Google Drive permission when connecting.");
  const access = tok.access_token as string;
  const info = await googleJson(await fetch(g("https://openidconnect.googleapis.com/v1/userinfo"), { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15_000) }));
  cached = { token: access, exp: Date.now() + (Number(tok.expires_in ?? 3600) - 120) * 1000 };
  const folder_id = await findOrCreateFolder(access);
  await setState("gdrive", {
    ...cur,
    refresh_token: sealSecret(refresh),
    account_email: String(info.email ?? ""),
    folder_id,
    connected_at: new Date().toISOString(),
    last_error: "",
  });
  return String(info.email ?? "");
}

let cached: { token: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now()) return cached.token;
  const cur = await driveState();
  if (!cur.refresh_token) throw new Error("Google Drive is not connected.");
  try {
    const tok = await googleJson(await fetch(g("https://oauth2.googleapis.com/token"), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: cur.client_id, client_secret: openSecret(cur.client_secret), refresh_token: openSecret(cur.refresh_token), grant_type: "refresh_token" }),
      signal: AbortSignal.timeout(20_000),
    }));
    cached = { token: tok.access_token as string, exp: Date.now() + (Number(tok.expires_in ?? 3600) - 120) * 1000 };
    return cached.token;
  } catch (err) {
    if ((err as { code?: string }).code === "invalid_grant") {
      throw new Error("Google Drive access was removed or expired. Open Admin → Backups and click “Connect Google Drive” again.");
    }
    throw err;
  }
}

/** Re-uses the backup folder this app made before (e.g. after a reconnect), otherwise creates it. */
async function findOrCreateFolder(token: string) {
  const q = encodeURIComponent(`name = '${FOLDER_NAME.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const found = await googleJson(await fetch(g(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime&pageSize=1&fields=files(id)`), {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  }));
  const first = (found.files as { id: string }[] | undefined)?.[0];
  return first ? first.id : createFolder(token);
}

async function createFolder(token: string) {
  const f = await googleJson(await fetch(g("https://www.googleapis.com/drive/v3/files?fields=id"), {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    signal: AbortSignal.timeout(20_000),
  }));
  return f.id as string;
}

/** The backup folder, re-created if someone deleted it in Drive. */
async function folderId(token: string) {
  const cur = await driveState();
  if (cur.folder_id) {
    const res = await fetch(g(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cur.folder_id)}?fields=id,trashed`), { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      const f = (await res.json()) as { trashed?: boolean };
      if (!f.trashed) return cur.folder_id;
    } else if (res.status !== 404) {
      await googleJson(res);
    }
  }
  const id = await findOrCreateFolder(token);
  await setState("gdrive", { ...cur, folder_id: id });
  return id;
}

const CHUNK = 16 * 1024 * 1024; // must be a multiple of 256 KiB
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uploads a file in resumable chunks (handles large archives and brief network hiccups). */
export async function uploadToDrive(abs: string, name: string, onProgress?: () => Promise<void>) {
  const token = await accessToken();
  const parent = await folderId(token);
  const size = (await fs.promises.stat(abs)).size;
  const init = await fetch(g("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id"), {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": "application/gzip",
      "x-upload-content-length": String(size),
    },
    body: JSON.stringify({ name, parents: [parent] }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!init.ok) await googleJson(init);
  const session = init.headers.get("location");
  if (!session) throw new Error("Google Drive didn't start the upload.");

  const fh = await fs.promises.open(abs, "r");
  try {
    let offset = 0;
    while (offset < size) {
      const len = Math.min(CHUNK, size - offset);
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, offset);
      let res: Response | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          res = await fetch(session, {
            method: "PUT",
            headers: { "content-length": String(len), "content-range": `bytes ${offset}-${offset + len - 1}/${size}` },
            body: buf,
            signal: AbortSignal.timeout(300_000),
          });
          if (res.status < 500) break;
        } catch { res = null; }
        await sleep(2000 * 2 ** attempt);
      }
      if (!res) throw new Error("Upload to Google Drive kept failing (network).");
      if (res.status === 200 || res.status === 201) return ((await res.json()) as { id: string }).id;
      if (res.status !== 308) await googleJson(res);
      const range = res.headers.get("range"); // e.g. "bytes=0-16777215"
      offset = range ? Number(range.split("-")[1]) + 1 : offset;
      await onProgress?.();
    }
    throw new Error("Upload to Google Drive ended unexpectedly.");
  } finally {
    await fh.close();
  }
}

/** Keeps the newest `keep` copies of each kind of backup in the Drive folder; deletes older ones. */
export async function pruneDrive(keep: { db: number; uploads: number }) {
  const token = await accessToken();
  const parent = await folderId(token);
  const q = encodeURIComponent(`'${parent}' in parents and trashed = false`);
  const list = await googleJson(await fetch(g(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=1000&fields=files(id,name,createdTime)`), {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  }));
  const files = (list.files as { id: string; name: string }[]) ?? [];
  const extra = [
    ...files.filter((f) => /-db-/.test(f.name)).slice(keep.db),
    ...files.filter((f) => /-uploads-/.test(f.name)).slice(keep.uploads),
  ];
  for (const f of extra) {
    await fetch(g(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}`), { method: "DELETE", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  }
  return extra.length;
}

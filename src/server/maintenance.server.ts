import fs from "node:fs";
import tls from "node:tls";
import { execFile } from "node:child_process";
import { SITE_NAME } from "@/lib/site-origin";
import { siteOrigin } from "./newsletter.server";
import { exec, query } from "./db.server";
import { BACKUP_NAME, backupsDir } from "./backups.server";
import { clearAlert, sendAlert } from "./alerts.server";
import { offsiteStatus } from "./offsite.server";
import { setState } from "./state.server";

// Hourly health check (cron → /api/cron/maintenance). Each problem is emailed to the alert address
// at most once a day while it lasts; the result is also shown on the admin dashboard.

export type Check = { key: string; ok: boolean; label: string; detail: string };

function certExpiry(host: string): Promise<Date | null> {
  return new Promise((resolve) => {
    const sock = tls.connect({ host, port: 443, servername: host, timeout: 10_000 }, () => {
      const cert = sock.getPeerCertificate();
      sock.end();
      resolve(cert?.valid_to ? new Date(cert.valid_to) : null);
    });
    sock.on("error", () => resolve(null));
    sock.on("timeout", () => { sock.destroy(); resolve(null); });
  });
}

function cpanelQuota(): Promise<{ inodes_used: number; inode_limit: number; mb_used: number; mb_limit: number } | null> {
  return new Promise((resolve) => {
    execFile("uapi", ["--output=json", "Quota", "get_quota_info"], { timeout: 20_000 }, (err, out) => {
      if (err) return resolve(null);
      try {
        const d = JSON.parse(out).result.data;
        resolve({ inodes_used: Number(d.inodes_used), inode_limit: Number(d.inode_limit), mb_used: Number(d.megabytes_used), mb_limit: Number(d.megabyte_limit) });
      } catch { resolve(null); }
    });
  });
}

export async function runChecks(): Promise<Check[]> {
  const checks: Check[] = [];
  const hours = (iso: string | number) => (Date.now() - new Date(iso).getTime()) / 3_600_000;

  // 1. Security certificate (https padlock)
  const host = new URL(siteOrigin()).hostname;
  if (process.env.NODE_ENV === "production") {
    const exp = await certExpiry(host);
    const days = exp ? Math.floor((exp.getTime() - Date.now()) / 86_400_000) : -1;
    checks.push({
      key: "ssl",
      ok: days > 21,
      label: "Security certificate (https)",
      detail: exp ? `Valid until ${exp.toISOString().slice(0, 10)} (${days} days).` : "Could not read the certificate.",
    });
  }

  // 2. Nightly backup on the server
  let newestDb = 0;
  try {
    for (const n of fs.readdirSync(backupsDir())) {
      if (BACKUP_NAME.test(n) && n.includes("-db-")) newestDb = Math.max(newestDb, fs.statSync(`${backupsDir()}/${n}`).mtimeMs);
    }
  } catch { /* no folder */ }
  checks.push({
    key: "backup",
    ok: newestDb > 0 && hours(newestDb) < 30,
    label: "Nightly backup",
    detail: newestDb ? `Latest: ${new Date(newestDb).toISOString().replace("T", " ").slice(0, 16)} UTC.` : "No backup has been made yet.",
  });

  // 3. Off-server copy
  const off = await offsiteStatus();
  checks.push({
    key: "offsite",
    ok: !!off.last_success_at && hours(off.last_success_at) < 50,
    label: "Off-server backup copy",
    detail: off.last_success_at ? `Last copied ${off.last_success_at.replace("T", " ").slice(0, 16)} UTC (${off.method === "drive" ? "Google Drive" : "email"}). ${off.ok ? "" : off.detail}` : off.detail || "No copy has been made yet — connect Google Drive in Admin → Backups.",
  });

  // 4. Disk / file-count limits of the hosting account
  const q = await cpanelQuota();
  if (q) {
    const inodePct = q.inode_limit ? (q.inodes_used / q.inode_limit) * 100 : 0;
    const mbPct = q.mb_limit ? (q.mb_used / q.mb_limit) * 100 : 0;
    checks.push({
      key: "disk",
      ok: inodePct < 85 && mbPct < 85,
      label: "Hosting storage",
      detail: `${Math.round(q.mb_used / 1024 * 10) / 10} GB used${q.mb_limit ? ` of ${Math.round(q.mb_limit / 1024)} GB` : ""}; ${q.inodes_used.toLocaleString("en")} files${q.inode_limit ? ` of ${q.inode_limit.toLocaleString("en")} allowed (${Math.round(inodePct)}%)` : ""}.`,
    });
  } else {
    try {
      const s = await fs.promises.statfs(process.env.HOME || "/");
      const pct = 100 - (s.bavail / s.blocks) * 100;
      checks.push({ key: "disk", ok: pct < 90, label: "Server disk", detail: `${Math.round(pct)}% full.` });
    } catch { /* not supported */ }
  }

  // 5. Server errors in the last hour
  const errs = await query<{ path: string; n: number }>(
    "SELECT path, COUNT(*) AS n FROM server_errors WHERE at > UTC_TIMESTAMP() - INTERVAL 1 HOUR GROUP BY path ORDER BY n DESC LIMIT 5",
  );
  const total = errs.reduce((a, e) => a + Number(e.n), 0);
  checks.push({
    key: "errors",
    ok: total < 5,
    label: "Website errors (last hour)",
    detail: total ? `${total} error${total === 1 ? "" : "s"}: ${errs.map((e) => `${e.path} (${e.n})`).join(", ")}` : "None.",
  });

  return checks;
}

export async function runMaintenance() {
  const checks = await runChecks();
  await setState("health", { at: new Date().toISOString(), checks });
  const bad = checks.filter((c) => !c.ok);
  for (const c of checks) if (c.ok) await clearAlert(`check-${c.key}`);
  let emailed = 0;
  for (const c of bad) {
    const sent = await sendAlert(
      `check-${c.key}`,
      `⚠ ${SITE_NAME} website needs attention: ${c.label}`,
      `The hourly website check found a problem.\n\n${c.label}: ${c.detail}\n\nAll checks:\n${checks.map((x) => `${x.ok ? "✓" : "✗"} ${x.label} — ${x.detail}`).join("\n")}\n\nYou'll get this email at most once a day while the problem lasts.\n${siteOrigin()}/admin`,
      c.key === "errors" ? 6 : 24,
    );
    if (sent) emailed++;
  }
  // Housekeeping
  await exec("DELETE FROM server_errors WHERE at < UTC_TIMESTAMP() - INTERVAL 30 DAY");
  await exec("DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()");
  return { ok: bad.length === 0, problems: bad.map((c) => c.key), emailed };
}


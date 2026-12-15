import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { exec, fromDb, one, query, uuid } from "@/server/db.server";
import { requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { clearRedirectCache, normalisePath } from "@/server/redirects.server";
import { BACKUP_NAME, backupsDir } from "@/server/backups.server";

// ---------------------------------------------------------------- redirects
export type RedirectRow = { id: string; from_path: string; to_url: string; code: number; hits: number; last_hit_at: string | null; created_at: string };

export const listRedirects = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT * FROM redirects ORDER BY from_path")).map((r) => fromDb(r)) as RedirectRow[];
});

function cleanTarget(to: string) {
  const t = to.trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (/^\/(?![\/\\])/.test(t)) return t;
  throw new Error('The new address must start with "/" (a page on this site) or "https://".');
}

export const saveRedirect = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid().optional(), from_path: z.string().trim().min(1).max(500), to_url: z.string().trim().min(1).max(1000), code: z.union([z.literal(301), z.literal(302)]).default(301) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    let from = data.from_path;
    try { if (/^https?:\/\//i.test(from)) from = new URL(from).pathname; } catch { /* keep */ }
    from = normalisePath(from);
    if (from === "/") throw new Error("The home page can't be redirected.");
    const to = cleanTarget(data.to_url);
    if (normalisePath(to) === from) throw new Error("A redirect can't point to itself.");
    const clash = await one("SELECT id FROM redirects WHERE from_path = ? AND id <> ?", [from, data.id ?? ""]);
    if (clash) throw new Error(`There is already a redirect for "${from}".`);
    if (data.id) {
      await exec("UPDATE redirects SET from_path = ?, to_url = ?, code = ? WHERE id = ?", [from, to, data.code, data.id]);
    } else {
      await exec("INSERT INTO redirects (id, from_path, to_url, code) VALUES (?,?,?,?)", [uuid(), from, to, data.code]);
    }
    clearRedirectCache();
    logActivity(me, data.id ? "updated" : "created", "redirect", data.id ?? null, `${from} → ${to}`);
    return { ok: true };
  });

export const deleteRedirect = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const row = await one<{ from_path: string }>("SELECT from_path FROM redirects WHERE id = ?", [data.id]);
    await exec("DELETE FROM redirects WHERE id = ?", [data.id]);
    clearRedirectCache();
    logActivity(me, "deleted", "redirect", data.id, row?.from_path);
    return { ok: true };
  });

// ---------------------------------------------------------------- activity log
export type ActivityRow = { id: number; user_label: string | null; action: string; entity: string | null; entity_id: string | null; label: string | null; ip: string | null; created_at: string };

export const listActivity = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ q: z.string().max(200).optional(), before: z.number().int().optional() }).parse(input ?? {}))
  .handler(async ({ data }) => {
    await requireUser("admin");
    const where: string[] = [];
    const params: unknown[] = [];
    if (data.q) {
      const like = `%${data.q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
      where.push("(user_label LIKE ? OR action LIKE ? OR entity LIKE ? OR label LIKE ?)");
      params.push(like, like, like, like);
    }
    if (data.before) { where.push("id < ?"); params.push(data.before); }
    const rows = await query(`SELECT * FROM activity_log ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT 100`, params);
    return rows.map((r) => ({ ...fromDb(r), id: Number(r.id) })) as ActivityRow[];
  });

// ---------------------------------------------------------------- backups
export const listBackups = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("admin");
  const dir = backupsDir();
  if (!fs.existsSync(dir)) return { dir, files: [] as { name: string; size: number; modified: string }[] };
  const files = fs.readdirSync(dir)
    .filter((n) => BACKUP_NAME.test(n))
    .map((name) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, size: st.size, modified: st.mtime.toISOString() };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified));
  return { dir, files };
});

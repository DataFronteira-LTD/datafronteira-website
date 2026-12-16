import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, one, query } from "@/server/db.server";
import { requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { purgeRow } from "@/server/purge.server";
import { TABLES, type TableCfg } from "@/lib/admin.functions";

// Items stay in the Trash for this many days, then are deleted for good.
const KEEP_DAYS = 30;

const KINDS = {
  pages: { label: "Page", title: "title" },
  blog_posts: { label: "Blog post", title: "title" },
  team_members: { label: "Team member", title: "name" },
  events: { label: "Event", title: "title" },
  documents: { label: "Resource", title: "title" },
  publications: { label: "Publication", title: "title" },
  partners: { label: "Client", title: "name" },
  case_studies: { label: "Case study", title: "title" },
  jobs: { label: "Job opening", title: "title" },
  press_links: { label: "News coverage", title: "title" },
} as const;
type Kind = keyof typeof KINDS;
const kindEnum = z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]);

async function purge(kind: Kind, id: string) {
  if (kind === "pages") {
    await exec("DELETE FROM pages WHERE id = ? AND slug <> 'home'", [id]);
    await exec("DELETE FROM revisions WHERE entity = 'page' AND entity_id = ?", [id]);
  } else {
    const cfg: TableCfg = TABLES[kind as keyof typeof TABLES];
    await purgeRow(kind, cfg.fileCols, id);
  }
}

async function purgeExpired() {
  for (const kind of Object.keys(KINDS) as Kind[]) {
    const old = await query<{ id: string }>(`SELECT id FROM ${kind} WHERE deleted_at < UTC_TIMESTAMP() - INTERVAL ${KEEP_DAYS} DAY`);
    for (const r of old) await purge(kind, r.id);
  }
}

export const listTrash = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  await purgeExpired();
  const out: { kind: Kind; kindLabel: string; id: string; title: string; deleted_at: string; purge_at: string }[] = [];
  for (const [kind, cfg] of Object.entries(KINDS) as [Kind, (typeof KINDS)[Kind]][]) {
    const rows = await query<{ id: string; t: string; deleted_at: Date }>(`SELECT id, ${cfg.title} AS t, deleted_at FROM ${kind} WHERE deleted_at IS NOT NULL`);
    for (const r of rows) {
      const d = new Date(r.deleted_at);
      out.push({ kind, kindLabel: cfg.label, id: r.id, title: r.t, deleted_at: d.toISOString(), purge_at: new Date(d.getTime() + KEEP_DAYS * 86400_000).toISOString() });
    }
  }
  return out.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
});

export const restoreTrash = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ kind: kindEnum, id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const row = await one<{ t: string }>(`SELECT ${KINDS[data.kind].title} AS t FROM ${data.kind} WHERE id = ?`, [data.id]);
    await exec(`UPDATE ${data.kind} SET deleted_at = NULL WHERE id = ?`, [data.id]);
    logActivity(me, "restored", data.kind, data.id, row?.t);
    return { ok: true };
  });

export const purgeTrash = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ kind: kindEnum, id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    const row = await one<{ t: string; deleted_at: string | null }>(`SELECT ${KINDS[data.kind].title} AS t, deleted_at FROM ${data.kind} WHERE id = ?`, [data.id]);
    if (!row?.deleted_at) throw new Error("Only items in the Trash can be deleted permanently.");
    await purge(data.kind, data.id);
    logActivity(me, "deleted permanently", data.kind, data.id, row.t);
    return { ok: true };
  });

export const emptyTrash = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("admin");
  let n = 0;
  for (const kind of Object.keys(KINDS) as Kind[]) {
    const rows = await query<{ id: string }>(`SELECT id FROM ${kind} WHERE deleted_at IS NOT NULL`);
    for (const r of rows) { await purge(kind, r.id); n++; }
  }
  logActivity(me, "emptied trash", null, null, `${n} item${n === 1 ? "" : "s"}`);
  return { removed: n };
});

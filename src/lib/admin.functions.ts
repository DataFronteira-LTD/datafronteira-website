import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, fromDb, one, query, toDateTime, toDb, uuid, type Row } from "@/server/db.server";
import { createUser, hashPassword, requireUser, validatePasswordStrength, type Role } from "@/server/auth.server";
import { cleanHtml, cleanText } from "@/server/sanitize.server";
import { deleteUploadByUrl } from "@/server/uploads.server";
import { logActivity } from "@/server/activity.server";
import { notifyPublished } from "@/server/review.server";
import { mapRichText, type Block } from "@/blocks/schema";
import { slugify } from "@/lib/slug";

// ---------------------------------------------------------------- generic content tables
type ColType = "text" | "html" | "int" | "bool" | "datetime" | "tags" | "slug";
export type TableCfg = { cols: Record<string, ColType>; order: string; bools?: string[]; json?: string[]; minRole?: Role; fileCols?: string[] };

export const TABLES = {
  blog_posts: {
    cols: { title: "text", slug: "slug", excerpt: "text", content: "html", cover_image: "text", author_name: "text", category: "text", tags: "tags", published: "bool", published_at: "datetime", media_url: "text" },
    order: "COALESCE(published_at, created_at) DESC", bools: ["published"], json: ["tags"],
  },
  events: {
    cols: { title: "text", slug: "slug", description: "text", cover_image: "text", location: "text", starts_at: "datetime", ends_at: "datetime", registration_url: "text", recording_url: "text", slides_url: "text", published: "bool", rsvp: "bool", capacity: "int", join_url: "text", certificates: "bool" },
    order: "starts_at DESC", bools: ["published", "rsvp", "certificates"],
  },
  documents: {
    cols: { title: "text", description: "text", category: "text", file_url: "text", file_size: "int", mime_type: "text", year: "int", tags: "tags", sort_order: "int", published: "bool", gated: "bool" },
    order: "sort_order, created_at DESC", bools: ["published", "gated"], json: ["tags"], fileCols: ["file_url"],
  },
  publications: {
    cols: { title: "text", authors: "text", abstract: "text", year: "int", category: "text", cover_image: "text", file_url: "text", external_url: "text", published: "bool", journal: "text", doi: "text", media_url: "text" },
    order: "year DESC, created_at DESC", bools: ["published"],
  },
  team_members: {
    cols: { name: "text", role: "text", bio: "text", photo: "text", linkedin: "text", sort_order: "int" },
    order: "sort_order, name",
  },
  partners: {
    cols: { name: "text", logo: "text", url: "text", sort_order: "int" },
    order: "sort_order, name",
  },
  case_studies: {
    cols: { title: "text", slug: "slug", client: "text", industry: "text", cover_image: "text", summary: "text", challenge: "html", solution: "html", results: "html", metrics: "text", quote: "text", quote_author: "text", sort_order: "int", published: "bool" },
    order: "sort_order, created_at DESC", bools: ["published"],
  },
  press_links: {
    cols: { title: "text", outlet: "text", url: "text", published_on: "datetime", excerpt: "text", image: "text", published: "bool" },
    order: "COALESCE(published_on, created_at) DESC", bools: ["published"],
  },
  jobs: {
    cols: { title: "text", slug: "slug", department: "text", location: "text", employment_type: "text", summary: "text", description: "html", apply_by: "datetime", sort_order: "int", published: "bool" },
    order: "sort_order, created_at DESC", bools: ["published"],
  },
} satisfies Record<string, TableCfg>;

const tableName = z.enum(Object.keys(TABLES) as [keyof typeof TABLES, ...(keyof typeof TABLES)[]]);
type TableName = z.infer<typeof tableName>;


function coerce(type: ColType, v: unknown): unknown {
  if (v === undefined) return undefined;
  switch (type) {
    case "text": return v == null || v === "" ? null : cleanText(String(v)).slice(0, 20000);
    case "slug": return v == null || v === "" ? null : slugify(String(v));
    case "html": return cleanHtml(String(v ?? ""));
    case "int": return v == null || v === "" ? null : Math.trunc(Number(v));
    case "bool": return v ? 1 : 0;
    case "datetime": return toDateTime(v);
    case "tags": return JSON.stringify(Array.isArray(v) ? v.map((t) => cleanText(String(t)).trim()).filter(Boolean) : String(v ?? "").split(",").map((t) => t.trim()).filter(Boolean));
  }
}

async function uniqueSlug(table: TableName, base: string, id?: string) {
  let slug = base || "item";
  for (let i = 2; ; i++) {
    const hit = await one(`SELECT id FROM ${table} WHERE slug = ? ${id ? "AND id <> ?" : ""}`, id ? [slug, id] : [slug]);
    if (!hit) return slug;
    slug = `${base}-${i}`;
  }
}

export const adminList = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ table: tableName }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    const cfg: TableCfg = TABLES[data.table];
    const rows = await query(`SELECT * FROM ${data.table} WHERE deleted_at IS NULL ORDER BY ${cfg.order}`);
    return rows.map((r) => fromDb(r, cfg.bools, cfg.json));
  });

export const adminGet = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ table: tableName, id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    const cfg: TableCfg = TABLES[data.table];
    const row = await one(`SELECT * FROM ${data.table} WHERE id = ?`, [data.id]);
    return row ? fromDb(row, cfg.bools, cfg.json) : null;
  });

export const adminSave = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ table: tableName, row: z.record(z.string(), z.any()) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author");
    const cfg: TableCfg = TABLES[data.table];
    const id = typeof data.row.id === "string" && data.row.id ? data.row.id : null;

    // Authors may only create and edit their own unpublished blog drafts. Publishing,
    // scheduling, live posts, other people's posts and every other section need an editor.
    if (data.table !== "blog_posts" || data.row.published) await requireUser("editor");
    const isAuthor = me.role === "author";
    if (isAuthor && id) {
      const existing = await one<{ published: number; author_id: string | null }>("SELECT published, author_id FROM blog_posts WHERE id = ?", [id]);
      if (!existing || existing.published || existing.author_id !== me.id) throw new Error("You don't have permission to do that.");
    }

    const values: Record<string, unknown> = {};
    for (const [col, type] of Object.entries(cfg.cols)) {
      if (col in data.row) values[col] = coerce(type, data.row[col]);
    }
    if ("slug" in cfg.cols) {
      const base = (values.slug as string) || slugify(String(data.row.title ?? ""));
      values.slug = await uniqueSlug(data.table, base, id ?? undefined);
    }
    if (data.table === "blog_posts") {
      // Publishing without a date means "now"; a future date schedules the post.
      if (values.published && !values.published_at) values.published_at = toDateTime(new Date());
      if (!id && !values.author_name) values.author_name = me.display_name || null;
      if (!id) values.author_id = me.id;
      if (isAuthor) { delete values.published_at; values.published = false; }
      if (values.content == null) values.content = "";
    }
    if (data.table === "events" && !values.starts_at && !id) throw new Error("Please set a start date.");
    if (data.table === "events" && typeof values.join_url === "string" && !/^https?:\/\//i.test(values.join_url)) throw new Error("The joining link should start with https://");
    for (const c of ["url", "media_url", "external_url"]) {
      const v = values[c];
      if (typeof v !== "string") continue;
      if (/^www\./i.test(v)) values[c] = "https://" + v;
      else if (!/^(https?:\/\/|\/)/i.test(v)) throw new Error(`The link “${v.slice(0, 60)}” should start with https://`);
    }

    const label = String(values.title ?? values.name ?? data.row.title ?? data.row.name ?? "");
    const wasPublished = data.table === "blog_posts" && id ? !!(await one<{ p: number }>("SELECT published AS p FROM blog_posts WHERE id = ?", [id]))?.p : false;
    if (id) {
      const cols = Object.keys(values);
      if (data.table === "blog_posts") await snapshotPost(id, me.id);
      if (cols.length) {
        await exec(`UPDATE ${data.table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [...cols.map((c) => toDb(values[c])), id]);
      }
      logActivity(me, data.table === "blog_posts" && values.published ? "published" : "updated", data.table, id, label);
      if (data.table === "blog_posts" && values.published && !wasPublished) await notifyPublished(id, me.id);
      return { id };
    }
    const newId = uuid();
    const cols = ["id", ...Object.keys(values)];
    await exec(`INSERT INTO ${data.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, [newId, ...Object.keys(values).map((c) => toDb(values[c]))]);
    logActivity(me, "created", data.table, newId, label);
    return { id: newId };
  });

/** "Delete" moves an item to the Trash; it can be restored for 30 days (see trash.functions.ts). */
export const adminDelete = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ table: tableName, id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const row = await one<Row>(`SELECT * FROM ${data.table} WHERE id = ?`, [data.id]);
    await exec(`UPDATE ${data.table} SET deleted_at = UTC_TIMESTAMP() WHERE id = ?`, [data.id]);
    logActivity(me, "trashed", data.table, data.id, String(row?.title ?? row?.name ?? ""));
    return { ok: true };
  });

// ---------------------------------------------------------------- blog post history
async function snapshotPost(id: string, userId: string) {
  const before = await one("SELECT title, slug, excerpt, content, cover_image, author_name, category, tags, published, published_at FROM blog_posts WHERE id = ?", [id]);
  if (!before) return;
  await exec("INSERT INTO revisions (entity, entity_id, data, user_id) VALUES ('post', ?, ?, ?)", [id, JSON.stringify(fromDb(before)), userId]);
  await exec(
    `DELETE FROM revisions WHERE entity = 'post' AND entity_id = ? AND id NOT IN (
       SELECT id FROM (SELECT id FROM revisions WHERE entity = 'post' AND entity_id = ? ORDER BY id DESC LIMIT 30) keep)`,
    [id, id],
  );
}

export const listPostRevisions = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    const rows = await query(
      `SELECT r.id, r.created_at, r.data, u.display_name, u.email FROM revisions r LEFT JOIN users u ON u.id = r.user_id
        WHERE r.entity = 'post' AND r.entity_id = ? ORDER BY r.id DESC LIMIT 30`,
      [data.id],
    );
    return rows.map((r) => {
      const row = fromDb(r) as Row;
      const snap = JSON.parse(String(row.data)) as Row;
      let tags: string[] = [];
      try { tags = Array.isArray(snap.tags) ? snap.tags : JSON.parse(String(snap.tags ?? "[]")); } catch { /* ignore */ }
      return {
        id: Number(row.id),
        created_at: String(row.created_at),
        by: (row.display_name as string) || (row.email as string) || "Unknown",
        post: {
          title: String(snap.title ?? ""), slug: String(snap.slug ?? ""), excerpt: String(snap.excerpt ?? ""), content: String(snap.content ?? ""),
          cover_image: String(snap.cover_image ?? ""), author_name: String(snap.author_name ?? ""), category: String(snap.category ?? ""), tags,
          published: Boolean(Number(snap.published)), published_at: (snap.published_at as string) ?? null,
        },
      };
    });
  });

/** Drag-and-drop ordering for team / clients / resources. */
export const adminReorder = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ table: z.enum(["team_members", "partners", "documents"]), ids: z.array(z.string().uuid()).max(2000) }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    for (const [i, id] of data.ids.entries()) await exec(`UPDATE ${data.table} SET sort_order = ? WHERE id = ?`, [i, id]);
    return { ok: true };
  });

// ---------------------------------------------------------------- pages (block builder)
const blockSchema = z.object({ id: z.string().max(40), type: z.string().max(60), hidden: z.boolean().optional(), props: z.record(z.string(), z.any()) });
const RESERVED = ["admin", "auth", "api", "uploads", "blog", "events", "publications", "resources", "search", "newsletter", "unsubscribe", "sitemap.xml", "reset-password", "forgot-password", "robots.txt",
  "authors", "rss.xml", "case-studies", "careers", "newsletters", "registration", "certificate"];

const stripKeys = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(stripKeys)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "__k").map(([k, x]) => [k, stripKeys(x)]))
  : v;

function cleanBlocks(blocks: Block[]): Block[] {
  return blocks.map((b) => mapRichText({ ...b, props: stripKeys(b.props) as Block["props"] }, cleanHtml));
}

function normaliseSlug(s: string) {
  const slug = s.split("/").map(slugify).filter(Boolean).join("/");
  if (!slug) throw new Error("Please give the page a URL.");
  if (RESERVED.includes(slug.split("/")[0])) throw new Error(`"/${slug}" is reserved by the system. Please choose another URL.`);
  return slug;
}

export const listPages = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("author");
  const rows = await query("SELECT id, slug, title, published, updated_at FROM pages WHERE deleted_at IS NULL ORDER BY slug = 'home' DESC, slug");
  return rows.map((r) => fromDb(r, ["published"])) as { id: string; slug: string; title: string; published: boolean; updated_at: string }[];
});

export const getPageAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    const row = await one("SELECT * FROM pages WHERE id = ?", [data.id]);
    if (!row) throw new Error("Page not found.");
    return fromDb(row, ["published"], ["blocks"]) as {
      id: string; slug: string; title: string; meta_description: string | null; og_image: string | null; blocks: Block[]; published: boolean; updated_at: string;
    };
  });

export const savePage = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().optional(),
      slug: z.string().max(200),
      title: z.string().trim().min(1).max(300),
      meta_description: z.string().max(500).nullable().optional(),
      og_image: z.string().max(1000).nullable().optional(),
      published: z.boolean(),
      blocks: z.array(blockSchema).max(200),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const slug = data.id && data.slug === "home" ? "home" : normaliseSlug(data.slug);
    const clash = await one<{ deleted_at: string | null }>("SELECT id, deleted_at FROM pages WHERE slug = ? AND id <> ?", [slug, data.id ?? ""]);
    if (clash) throw new Error(clash.deleted_at ? `A page in the Trash still uses "/${slug}". Delete it permanently from Trash first, or pick another URL.` : `Another page already uses "/${slug}".`);
    const blocks = JSON.stringify(cleanBlocks(data.blocks as Block[]));
    const params = [slug, cleanText(data.title), data.meta_description ? cleanText(data.meta_description) : null, data.og_image || null, blocks, data.published ? 1 : 0, me.id];
    let id = data.id;
    if (id) {
      const before = await one("SELECT slug, title, meta_description, og_image, blocks, published FROM pages WHERE id = ?", [id]);
      if (before) {
        await exec("INSERT INTO revisions (entity, entity_id, data, user_id) VALUES ('page', ?, ?, ?)", [id, JSON.stringify(before), me.id]);
        // Keep the 30 most recent revisions per page.
        await exec(
          `DELETE FROM revisions WHERE entity = 'page' AND entity_id = ? AND id NOT IN (
             SELECT id FROM (SELECT id FROM revisions WHERE entity = 'page' AND entity_id = ? ORDER BY id DESC LIMIT 30) keep)`,
          [id, id],
        );
      }
      await exec("UPDATE pages SET slug = ?, title = ?, meta_description = ?, og_image = ?, blocks = ?, published = ?, updated_by = ? WHERE id = ?", [...params, id]);
      logActivity(me, data.published ? "published" : "saved draft", "pages", id, data.title);
    } else {
      id = uuid();
      await exec("INSERT INTO pages (slug, title, meta_description, og_image, blocks, published, updated_by, id) VALUES (?,?,?,?,?,?,?,?)", [...params, id]);
      logActivity(me, "created", "pages", id, data.title);
    }
    return { id, slug };
  });

export const deletePage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    const page = await one<{ slug: string; title: string }>("SELECT slug, title FROM pages WHERE id = ?", [data.id]);
    if (page?.slug === "home") throw new Error("The home page can't be deleted.");
    await exec("UPDATE pages SET deleted_at = UTC_TIMESTAMP() WHERE id = ?", [data.id]);
    logActivity(me, "trashed", "pages", data.id, page?.title);
    return { ok: true };
  });

export const listPageRevisions = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    const rows = await query(
      `SELECT r.id, r.created_at, r.data, u.display_name, u.email FROM revisions r LEFT JOIN users u ON u.id = r.user_id
        WHERE r.entity = 'page' AND r.entity_id = ? ORDER BY r.id DESC LIMIT 30`,
      [data.id],
    );
    return rows.map((r) => {
      const row = fromDb(r) as Record<string, unknown>;
      const snap = JSON.parse(String(row.data));
      return {
        id: Number(row.id),
        created_at: String(row.created_at),
        by: (row.display_name as string) || (row.email as string) || "Unknown",
        title: snap.title as string,
        blocks: JSON.parse(snap.blocks) as Block[],
        published: Boolean(snap.published),
      };
    });
  });

// ---------------------------------------------------------------- site settings
export const getSettingsAdmin = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("author");
  const rows = await query<{ k: string; v: string }>("SELECT k, v FROM site_settings");
  const out: Row = {};
  for (const r of rows) {
    try { out[r.k] = JSON.parse(r.v); } catch { out[r.k] = r.v; }
  }
  return out;
});

export const saveSettings = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ values: z.record(z.string().max(100), z.any()) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    for (const [k, v] of Object.entries(data.values)) {
      const clean = typeof v === "string" ? cleanText(v) : v;
      await exec("INSERT INTO site_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [k, JSON.stringify(clean)]);
    }
    const keys = Object.keys(data.values);
    logActivity(me, "updated", "settings", null, keys.includes("nav") || keys.includes("footer_columns") ? "Menus" : `Site settings (${keys.slice(0, 4).join(", ")}${keys.length > 4 ? "…" : ""})`);
    return { ok: true };
  });

// ---------------------------------------------------------------- media library
export const listMedia = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ kind: z.enum(["all", "image", "video", "document"]).default("all"), q: z.string().max(200).optional() }).parse(input ?? {}))
  .handler(async ({ data }) => {
    await requireUser("author");
    const where: string[] = [];
    const params: unknown[] = [];
    if (data.kind === "image") where.push("mime_type LIKE 'image/%'");
    if (data.kind === "video") where.push("mime_type LIKE 'video/%'");
    if (data.kind === "document") where.push("mime_type NOT LIKE 'image/%' AND mime_type NOT LIKE 'video/%'");
    if (data.q) { where.push("(original_name LIKE ? OR alt LIKE ?)"); params.push(`%${data.q}%`, `%${data.q}%`); }
    const rows = await query(`SELECT * FROM media ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 1000`, params);
    return rows.map((r) => fromDb(r)) as { id: string; file_url: string; file_path: string; original_name: string | null; alt: string | null; mime_type: string | null; file_size: number | null; created_at: string }[];
  });

export const updateMedia = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), alt: z.string().max(500) }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    await exec("UPDATE media SET alt = ? WHERE id = ?", [cleanText(data.alt), data.id]);
    return { ok: true };
  });

export type MediaUse = { where: string; label: string; link: string; trashed?: boolean };

/** Every place on the site that uses a given file, so it isn't deleted by accident. */
async function findMediaUses(url: string): Promise<MediaUse[]> {
  const uses: MediaUse[] = [];
  const has = "INSTR(COALESCE(%s, ''), ?) > 0";
  const any = (cols: string[]) => "(" + cols.map((c) => has.replace("%s", c)).join(" OR ") + ")";
  const look = async (table: string, cols: string[], labelCol: string, where: string, link: (r: Row) => string) => {
    const rows = await query<Row>(`SELECT id, ${labelCol} AS label, deleted_at FROM ${table} WHERE ${any(cols)}`, cols.map(() => url));
    for (const r of rows) uses.push({ where, label: String(r.label ?? ""), link: link(r), trashed: !!r.deleted_at });
  };
  await look("pages", ["blocks", "og_image"], "title", "Page", (r) => `/admin/pages/${r.id}`);
  await look("blog_posts", ["content", "cover_image"], "title", "Blog post", (r) => `/admin/posts/${r.id}`);
  await look("team_members", ["photo"], "name", "Team member", () => "/admin/team");
  await look("events", ["cover_image", "slides_url", "recording_url", "description"], "title", "Event", () => "/admin/events");
  await look("documents", ["file_url"], "title", "Resource", () => "/admin/documents");
  await look("publications", ["file_url", "cover_image"], "title", "Publication", () => "/admin/publications");
  await look("partners", ["logo"], "name", "Client", () => "/admin/partners");
  const settings = await query<{ k: string }>("SELECT k FROM site_settings WHERE INSTR(v, ?) > 0", [url]);
  for (const s of settings) uses.push({ where: "Site settings", label: s.k === "nav" || s.k === "footer_columns" ? "Menus" : s.k.replace(/_/g, " "), link: s.k === "nav" || s.k === "footer_columns" ? "/admin/menus" : "/admin/settings" });
  return uses;
}

export const mediaUsage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    const row = await one<{ file_url: string }>("SELECT file_url FROM media WHERE id = ?", [data.id]);
    return row ? findMediaUses(row.file_url) : [];
  });

export const deleteMedia = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), force: z.boolean().optional() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const row = await one<{ file_url: string; original_name: string | null }>("SELECT file_url, original_name FROM media WHERE id = ?", [data.id]);
    if (!row) return { ok: true };
    const uses = await findMediaUses(row.file_url);
    if (uses.length && !data.force) {
      throw new Error(`This file is still used in ${uses.length} place${uses.length > 1 ? "s" : ""}. Replace it there first, or choose "Delete anyway".`);
    }
    // Another media entry may point at the same file (e.g. a duplicate upload); only remove the file when this is the last one.
    const others = await one("SELECT id FROM media WHERE file_url = ? AND id <> ?", [row.file_url, data.id]);
    if (!others) deleteUploadByUrl(row.file_url);
    await exec("DELETE FROM media WHERE id = ?", [data.id]);
    logActivity(me, uses.length ? "deleted (was in use)" : "deleted", "media", data.id, row.original_name);
    return { ok: true };
  });

// ---------------------------------------------------------------- inbox: messages, newsletter
export const listMessages = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 2000")).map((r) => fromDb(r, ["is_read"]));
});
export const markMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), read: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    await exec("UPDATE contact_messages SET is_read = ? WHERE id = ?", [data.read ? 1 : 0, data.id]);
    return { ok: true };
  });
export const deleteMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    await exec("DELETE FROM contact_messages WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "message", data.id, null);
    return { ok: true };
  });

export const listSubscribers = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT id, email, created_at, unsubscribed_at, confirmed_at FROM newsletter_subscribers ORDER BY created_at DESC")).map((r) => fromDb(r));
});
export const deleteSubscriber = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    await exec("DELETE FROM newsletter_subscribers WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "subscriber", data.id, null);
    return { ok: true };
  });

export const adminStats = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("author");
  const count = async (sql: string) => Number((await one<{ n: number }>(sql))?.n ?? 0);
  const [pages, posts, documents, events, unread, subscribers, media] = await Promise.all([
    count("SELECT COUNT(*) n FROM pages WHERE deleted_at IS NULL"),
    count("SELECT COUNT(*) n FROM blog_posts WHERE deleted_at IS NULL"),
    count("SELECT COUNT(*) n FROM documents WHERE deleted_at IS NULL"),
    count("SELECT COUNT(*) n FROM events WHERE deleted_at IS NULL"),
    count("SELECT COUNT(*) n FROM contact_messages WHERE is_read = 0"),
    count("SELECT COUNT(*) n FROM newsletter_subscribers WHERE unsubscribed_at IS NULL AND confirmed_at IS NOT NULL"),
    count("SELECT COUNT(*) n FROM media"),
  ]);
  const recentMessages = (await query("SELECT id, name, subject, created_at, is_read FROM contact_messages ORDER BY created_at DESC LIMIT 5")).map((r) => fromDb(r, ["is_read"]));
  const recentPages = (await query("SELECT id, title, slug, updated_at FROM pages WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 5")).map((r) => fromDb(r));
  return { pages, posts, documents, events, unread, subscribers, media, recentMessages, recentPages };
});

// ---------------------------------------------------------------- users
export const listUsers = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("admin");
  return (await query("SELECT id, email, display_name, role, active, totp_enabled, last_login_at, created_at FROM users ORDER BY created_at")).map((r) => fromDb(r, ["active", "totp_enabled"])) as {
    id: string; email: string; display_name: string | null; role: Role; active: boolean; totp_enabled: boolean; last_login_at: string | null; created_at: string;
  }[];
});

const roleEnum = z.enum(["admin", "editor", "author"]);

export const createUserAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email().max(320), display_name: z.string().trim().max(200).optional(), role: roleEnum, password: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    if (await one("SELECT id FROM users WHERE email = ?", [data.email.toLowerCase()])) throw new Error("A user with that email already exists.");
    const id = await createUser({ email: data.email, password: data.password, display_name: data.display_name || null, role: data.role });
    logActivity(me, "created", "user", id, `${data.email} (${data.role})`);
    return { id };
  });

export const updateUserAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    id: z.string().uuid(), role: roleEnum.optional(), active: z.boolean().optional(), display_name: z.string().trim().max(200).optional(), password: z.string().max(200).optional(),
    reset2fa: z.boolean().optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    if (data.id === me.id && (data.role && data.role !== "admin" || data.active === false)) {
      throw new Error("You can't remove your own admin access. Ask another admin to do it.");
    }
    if (data.role && data.role !== "admin" || data.active === false) {
      const admins = await one<{ n: number }>("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [data.id]);
      const target = await one<{ role: string }>("SELECT role FROM users WHERE id = ?", [data.id]);
      if (target?.role === "admin" && Number(admins?.n ?? 0) === 0) throw new Error("There must always be at least one active admin.");
    }
    if (data.role) await exec("UPDATE users SET role = ? WHERE id = ?", [data.role, data.id]);
    if (data.active !== undefined) {
      await exec("UPDATE users SET active = ? WHERE id = ?", [data.active ? 1 : 0, data.id]);
      if (!data.active) await exec("DELETE FROM sessions WHERE user_id = ?", [data.id]);
    }
    if (data.display_name !== undefined) await exec("UPDATE users SET display_name = ? WHERE id = ?", [data.display_name || null, data.id]);
    if (data.password) {
      validatePasswordStrength(data.password);
      await exec("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(data.password), data.id]);
      await exec("DELETE FROM sessions WHERE user_id = ?", [data.id]);
    }
    if (data.reset2fa) {
      await exec("UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL, recovery_codes = NULL WHERE id = ?", [data.id]);
    }
    const target = await one<{ email: string }>("SELECT email FROM users WHERE id = ?", [data.id]);
    const what = [data.role && `role → ${data.role}`, data.active !== undefined && (data.active ? "enabled" : "disabled"), data.password && "password set", data.reset2fa && "2-step login reset", data.display_name !== undefined && "name"].filter(Boolean).join(", ");
    logActivity(me, "updated", "user", data.id, `${target?.email ?? ""}: ${what}`);
    return { ok: true };
  });

export const deleteUserAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("admin");
    if (data.id === me.id) throw new Error("You can't delete your own account.");
    const target = await one<{ role: string }>("SELECT role FROM users WHERE id = ?", [data.id]);
    if (target?.role === "admin") {
      const admins = await one<{ n: number }>("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [data.id]);
      if (Number(admins?.n ?? 0) === 0) throw new Error("There must always be at least one active admin.");
    }
    const gone = await one<{ email: string }>("SELECT email FROM users WHERE id = ?", [data.id]);
    await exec("DELETE FROM users WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "user", data.id, gone?.email);
    return { ok: true };
  });

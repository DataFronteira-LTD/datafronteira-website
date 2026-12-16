import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { query, one, fromDb, type Row } from "@/server/db.server";
import { getSessionUser, requireUser } from "@/server/auth.server";
import { mergeSettings } from "@/lib/site-settings";
import type { Block } from "@/blocks/schema";
import { slugify } from "@/lib/slug";
import type { CaseStudy, Job } from "@/lib/growth.functions";
import type { PressLink } from "@/lib/media-links.functions";
import { caseStudiesQuery, jobsQuery, pressLinks } from "@/server/public-lists.server";

// ---------------------------------------------------------------- types shared with the UI
export type AuthorProfile = { name: string; slug: string; job_title: string | null; bio: string | null; photo: string | null };

/** Public profile for a byline: the staff account with that display name (or the post's creator). */
async function authorProfile(name: string | null, authorId?: string | null): Promise<AuthorProfile | null> {
  if (!name) return null;
  const u = (await one<{ job_title: string | null; bio: string | null; photo: string | null }>(
    "SELECT job_title, bio, photo FROM users WHERE active = 1 AND display_name = ? LIMIT 1", [name]))
    ?? (authorId ? await one<{ job_title: string | null; bio: string | null; photo: string | null; display_name: string | null }>("SELECT job_title, bio, photo, display_name FROM users WHERE id = ? AND active = 1", [authorId]).then((r) => (r && r.display_name === name ? r : null)) : null);
  return { name, slug: slugify(name), job_title: u?.job_title ?? null, bio: u?.bio ?? null, photo: u?.photo ?? null };
}

export const getAuthor = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const rows = await query(`SELECT ${POST_COLS} FROM blog_posts WHERE ${LIVE_POST} AND author_name IS NOT NULL ORDER BY published_at DESC LIMIT 2000`);
    const posts = rows.map((r) => fromDb(r, ["published"], ["tags"]) as unknown as Post).filter((p) => slugify(p.author_name ?? "") === data.slug);
    if (!posts.length) return null;
    return { author: (await authorProfile(posts[0].author_name))!, posts };
  });

export type Post = {
  id: string; slug: string; title: string; excerpt: string | null; content: string; cover_image: string | null;
  author_name: string | null; category: string | null; tags: string[]; published: boolean; published_at: string | null; updated_at: string; media_url?: string | null;
};
export type EventRow = {
  id: string; slug: string; title: string; description: string | null; cover_image: string | null; location: string | null;
  starts_at: string; ends_at: string | null; registration_url: string | null; recording_url: string | null; slides_url: string | null;
  rsvp?: boolean; capacity?: number | null;
};
export type DocumentRow = {
  id: string; title: string; description: string | null; category: string | null; file_url: string; file_size: number | null;
  mime_type: string | null; year: number | null; tags: string[]; created_at: string;
  /** Gated resources ask for a name + email first; their file address is not sent to the browser. */
  gated?: boolean;
};
export type Publication = {
  id: string; title: string; authors: string | null; abstract: string | null; year: number | null; category: string | null;
  cover_image: string | null; file_url: string | null; external_url: string | null;
  journal?: string | null; doi?: string | null; media_url?: string | null;
};
export type TeamMember = { id: string; name: string; role: string | null; bio: string | null; photo: string | null; linkedin: string | null };
export type Partner = { id: string; name: string; logo: string | null; url: string | null };
export type Page = { id: string; slug: string; title: string; meta_description: string | null; og_image: string | null; blocks: Block[]; published: boolean; updated_at: string };

/** Data that dynamic blocks need, fetched together with the page so everything renders server-side. */
export type BlockData = {
  posts?: Post[];
  upcoming?: EventRow[];
  past?: EventRow[];
  partners?: Partner[];
  team?: TeamMember[];
  documents?: Record<string, DocumentRow[]>;
  caseStudies?: CaseStudy[];
  jobs?: Job[];
  press?: PressLink[];
};

const POST_COLS = "id, slug, title, excerpt, cover_image, author_name, category, tags, published, published_at, updated_at";
/** A post is public once published, not in the Trash, and its publish date has arrived. */
const LIVE_POST = "published = 1 AND deleted_at IS NULL AND (published_at IS NULL OR published_at <= UTC_TIMESTAMP())";

async function loadSettings() {
  const rows = await query<{ k: string; v: string }>("SELECT k, v FROM site_settings");
  const map: Record<string, unknown> = {};
  for (const r of rows) {
    try { map[r.k] = JSON.parse(r.v); } catch { map[r.k] = r.v; }
  }
  return mergeSettings(map);
}

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return await loadSettings();
  } catch (err) {
    console.error("[settings]", (err as Error).message);
    return mergeSettings({});
  }
});

/** Public event: the private joining link (sent only to registrants) is removed. */
function pubEvent(r: Record<string, unknown>): EventRow {
  const { join_url: _j, ...rest } = fromDb(r, ["rsvp", "certificates"]);
  return rest as unknown as EventRow;
}
/** Public document: gated files hide their address until the visitor fills in the form. */
function pubDoc(r: Record<string, unknown>): DocumentRow {
  const d = fromDb(r, ["gated"], ["tags"]) as unknown as DocumentRow;
  return d.gated ? { ...d, file_url: "" } : d;
}

async function latestPosts(limit: number) {
  const rows = await query(`SELECT ${POST_COLS} FROM blog_posts WHERE ${LIVE_POST} ORDER BY published_at DESC LIMIT ?`, [limit]);
  return rows.map((r) => fromDb(r, ["published"], ["tags"]) as unknown as Post);
}

async function eventsSplit(limit: number) {
  const upcoming = await query("SELECT * FROM events WHERE published = 1 AND deleted_at IS NULL AND starts_at >= UTC_TIMESTAMP() ORDER BY starts_at ASC LIMIT ?", [limit]);
  const past = await query("SELECT * FROM events WHERE published = 1 AND deleted_at IS NULL AND starts_at < UTC_TIMESTAMP() ORDER BY starts_at DESC LIMIT ?", [limit]);
  return {
    upcoming: upcoming.map(pubEvent),
    past: past.map(pubEvent),
  };
}

async function resolveBlockData(blocks: Block[]): Promise<BlockData> {
  const data: BlockData = {};
  const visible = blocks.filter((b) => !b.hidden);
  const has = (t: string) => visible.some((b) => b.type === t);
  if (has("latestPosts")) {
    const n = Math.max(...visible.filter((b) => b.type === "latestPosts").map((b) => Number(b.props.count) || 3));
    data.posts = await latestPosts(Math.min(n, 24));
  }
  if (has("eventsBlock")) {
    const n = Math.max(...visible.filter((b) => b.type === "eventsBlock").map((b) => Number(b.props.count) || 3));
    Object.assign(data, await eventsSplit(Math.min(n, 12)));
  }
  if (has("partnersStrip")) {
    data.partners = (await query("SELECT id, name, logo, url FROM partners WHERE deleted_at IS NULL ORDER BY sort_order, name")) as Partner[];
  }
  if (has("teamGrid")) {
    data.team = (await query("SELECT id, name, role, bio, photo, linkedin FROM team_members WHERE deleted_at IS NULL ORDER BY sort_order, name")) as TeamMember[];
  }
  if (has("caseStudies")) data.caseStudies = await caseStudiesQuery();
  if (has("jobsList")) data.jobs = await jobsQuery();
  if (has("pressList")) data.press = await pressLinks(24);
  // At most 10 different document lists per page, so one request can't trigger hundreds of queries.
  for (const b of visible.filter((x) => x.type === "documentsList").slice(0, 10)) {
    const cat = String(b.props.category ?? "").trim();
    const limit = Number(b.props.limit) || 0;
    data.documents ??= {};
    if (data.documents[cat]) continue;
    const rows = await query(
      `SELECT * FROM documents WHERE published = 1 AND deleted_at IS NULL ${cat ? "AND category = ?" : ""} ORDER BY sort_order, created_at DESC ${limit ? "LIMIT " + Math.min(limit, 500) : ""}`,
      cat ? [cat] : [],
    );
    data.documents[cat] = rows.map(pubDoc);
  }
  return data;
}

/** Public page by slug. Staff can also see unpublished pages (for preview). */
export const getPage = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const slug = data.slug.replace(/^\/+|\/+$/g, "") || "home";
    const row = await one("SELECT * FROM pages WHERE slug = ? AND deleted_at IS NULL", [slug]);
    if (!row) return null;
    const page = fromDb(row, ["published"], ["blocks"]) as unknown as Page;
    if (!Array.isArray(page.blocks)) page.blocks = [];
    if (!page.published) {
      const user = await getSessionUser();
      if (!user || user.needs2fa) return null;
    }
    return { page, blockData: await resolveBlockData(page.blocks) };
  });

/** Used by the admin live preview to fetch dynamic data for unsaved blocks. */
export const getBlockData = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ blocks: z.array(z.any()).max(200) }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("author");
    return resolveBlockData(data.blocks as Block[]);
  });

export const listPosts = createServerFn({ method: "GET" }).handler(async () => latestPosts(500));

export const getPost = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().max(250) }).parse(input))
  .handler(async ({ data }) => {
    const row = await one("SELECT * FROM blog_posts WHERE slug = ? AND deleted_at IS NULL", [data.slug]);
    if (!row) return null;
    const post = fromDb(row, ["published"], ["tags"]) as unknown as Post;
    const scheduled = post.published_at && new Date(post.published_at).getTime() > Date.now();
    // Drafts and scheduled posts are only visible to signed-in staff (for previewing).
    if (!post.published || scheduled) {
      const user = await getSessionUser();
      if (!user || user.needs2fa) return null;
    }
    return { ...post, author: await authorProfile(post.author_name, (row as { author_id?: string | null }).author_id) };
  });

export const listEvents = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await query("SELECT * FROM events WHERE published = 1 AND deleted_at IS NULL ORDER BY starts_at DESC");
  return rows.map(pubEvent);
});

export const listDocuments = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await query("SELECT * FROM documents WHERE published = 1 AND deleted_at IS NULL ORDER BY sort_order, year DESC, created_at DESC");
  return rows.map(pubDoc);
});

export const listPublications = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await query("SELECT * FROM publications WHERE published = 1 AND deleted_at IS NULL ORDER BY year DESC, created_at DESC");
  return rows.map((r) => fromDb(r) as unknown as Publication);
});

export const searchSite = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ q: z.string().trim().min(2).max(100) }).parse(input))
  .handler(async ({ data }) => {
    const like = `%${data.q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
    const [posts, pubs, docs, pages, events] = await Promise.all([
      query<Row>(`SELECT id, title, slug, excerpt FROM blog_posts WHERE ${LIVE_POST} AND (title LIKE ? OR excerpt LIKE ? OR content LIKE ?) ORDER BY published_at DESC LIMIT 15`, [like, like, like]),
      query<Row>("SELECT id, title, authors, year, file_url, external_url FROM publications WHERE published = 1 AND deleted_at IS NULL AND (title LIKE ? OR authors LIKE ? OR abstract LIKE ?) LIMIT 15", [like, like, like]),
      query<Row>("SELECT id, title, description, IF(gated = 1, '', file_url) AS file_url, category FROM documents WHERE published = 1 AND deleted_at IS NULL AND (title LIKE ? OR description LIKE ? OR category LIKE ?) LIMIT 25", [like, like, like]),
      query<Row>("SELECT slug, title, meta_description FROM pages WHERE published = 1 AND deleted_at IS NULL AND (title LIKE ? OR blocks LIKE ?) LIMIT 10", [like, like]),
      query<Row>("SELECT id, title, starts_at FROM events WHERE published = 1 AND deleted_at IS NULL AND (title LIKE ? OR description LIKE ?) ORDER BY starts_at DESC LIMIT 10", [like, like]),
    ]);
    return {
      posts: posts.map((r) => fromDb(r)),
      pubs: pubs.map((r) => fromDb(r)),
      docs: docs.map((r) => fromDb(r)),
      pages: pages.map((r) => fromDb(r)),
      events: events.map((r) => fromDb(r)),
    };
  });

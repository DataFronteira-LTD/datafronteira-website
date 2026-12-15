import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { query, one, fromDb, type Row } from "@/server/db.server";
import { getSessionUser, requireUser } from "@/server/auth.server";
import { mergeSettings } from "@/lib/site-settings";
import type { Block } from "@/blocks/schema";

// ---------------------------------------------------------------- types shared with the UI
export type Post = {
  id: string; slug: string; title: string; excerpt: string | null; content: string; cover_image: string | null;
  author_name: string | null; category: string | null; tags: string[]; published: boolean; published_at: string | null; updated_at: string;
};
export type TeamMember = { id: string; name: string; role: string | null; bio: string | null; photo: string | null; linkedin: string | null };
export type Partner = { id: string; name: string; logo: string | null; url: string | null };
export type Page = { id: string; slug: string; title: string; meta_description: string | null; og_image: string | null; blocks: Block[]; published: boolean; updated_at: string };

/** Data that dynamic blocks need, fetched together with the page so everything renders server-side. */
export type BlockData = {
  posts?: Post[];
  partners?: Partner[];
  team?: TeamMember[];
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

async function latestPosts(limit: number) {
  const rows = await query(`SELECT ${POST_COLS} FROM blog_posts WHERE ${LIVE_POST} ORDER BY published_at DESC LIMIT ?`, [limit]);
  return rows.map((r) => fromDb(r, ["published"], ["tags"]) as unknown as Post);
}

async function resolveBlockData(blocks: Block[]): Promise<BlockData> {
  const data: BlockData = {};
  const visible = blocks.filter((b) => !b.hidden);
  const has = (t: string) => visible.some((b) => b.type === t);
  if (has("latestPosts")) {
    const n = Math.max(...visible.filter((b) => b.type === "latestPosts").map((b) => Number(b.props.count) || 3));
    data.posts = await latestPosts(Math.min(n, 24));
  }
  if (has("partnersStrip")) {
    data.partners = (await query("SELECT id, name, logo, url FROM partners WHERE deleted_at IS NULL ORDER BY sort_order, name")) as Partner[];
  }
  if (has("teamGrid")) {
    data.team = (await query("SELECT id, name, role, bio, photo, linkedin FROM team_members WHERE deleted_at IS NULL ORDER BY sort_order, name")) as TeamMember[];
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
      if (!user) return null;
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
    if ((!post.published || scheduled) && !(await getSessionUser())) return null;
    return post;
  });

export const searchSite = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ q: z.string().trim().min(2).max(100) }).parse(input))
  .handler(async ({ data }) => {
    const like = `%${data.q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
    const [posts, pages] = await Promise.all([
      query<Row>(`SELECT id, title, slug, excerpt FROM blog_posts WHERE ${LIVE_POST} AND (title LIKE ? OR excerpt LIKE ? OR content LIKE ?) ORDER BY published_at DESC LIMIT 15`, [like, like, like]),
      query<Row>("SELECT slug, title, meta_description FROM pages WHERE published = 1 AND deleted_at IS NULL AND (title LIKE ? OR blocks LIKE ?) LIMIT 10", [like, like]),
    ]);
    return {
      posts: posts.map((r) => fromDb(r)),
      pages: pages.map((r) => fromDb(r)),
    };
  });

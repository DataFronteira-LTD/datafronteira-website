// Fills a fresh database with the DataFronteira website's starting content.
//
//   bun scripts/seed.ts            # pages, blog posts and the logo (skips anything that already exists)
//
// Page content lives in scripts/seed-data/*.json (converted from the original React site):
//   main-pages.json    home, about, services, industries, contact, privacy, terms
//   detail-pages.json  the 5 service pages and 7 industry pages
//   posts.json         the 20 blog articles (HTML)
// Safe to run again: existing pages/posts (matched by URL) are left alone.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { cleanHtml } from "../src/server/sanitize.server";
import { BLOCK_MAP, mapRichText, type Block } from "../src/blocks/schema";

const ROOT = path.join(import.meta.dir, "..");
const DATA = path.join(import.meta.dir, "seed-data");
const UPLOADS = path.resolve(ROOT, process.env.UPLOADS_DIR || "./uploads");
const env = process.env;

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST || "localhost",
  port: Number(env.DATABASE_PORT || 3306),
  user: env.DATABASE_USER,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  charset: "utf8mb4",
  timezone: "Z",
});
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await conn.query(sql, p))[0] as T[];
const read = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")) as T;

// ------------------------------------------------------------------ logo → media library
{
  const src = path.join(ROOT, "src/assets/logo.png");
  const buf = fs.readFileSync(src);
  const hash = createHash("sha256").update(buf).digest("hex").slice(0, 8);
  const rel = `site/datafronteira-logo-${hash}.png`;
  const url = `/uploads/${rel}`;
  const [have] = await q("SELECT id FROM media WHERE file_url = ?", [url]);
  if (!have) {
    fs.mkdirSync(path.join(UPLOADS, "site"), { recursive: true });
    fs.writeFileSync(path.join(UPLOADS, rel), buf);
    await q("INSERT INTO media (id, file_path, file_url, original_name, alt, mime_type, file_size) VALUES (?,?,?,?,?,?,?)",
      [randomUUID(), rel, url, "datafronteira-logo.png", "DataFronteira logo", "image/png", buf.length]);
    console.log("✓ Logo added to the media library");
  }
}

// ------------------------------------------------------------------ pages
type SeedPage = { slug: string; title: string; meta_description?: string; published?: boolean; blocks: { type: string; props: Record<string, unknown> }[] };
const pages = [...read<SeedPage[]>("main-pages.json"), ...read<SeedPage[]>("detail-pages.json")];
let n = 0;
for (const p of pages) {
  const [exists] = await q("SELECT id FROM pages WHERE slug = ?", [p.slug]);
  if (exists) continue;
  const blocks: Block[] = p.blocks.map((b) => {
    if (!BLOCK_MAP[b.type]) throw new Error(`Unknown block type "${b.type}" on /${p.slug}`);
    // Drop empty values so the editor shows its own defaults instead of "undefined".
    const props = Object.fromEntries(Object.entries(b.props).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    return mapRichText({ id: (++n).toString(36) + Math.random().toString(36).slice(2, 8), type: b.type, props }, cleanHtml);
  });
  await q("INSERT INTO pages (id, slug, title, meta_description, blocks, published) VALUES (?,?,?,?,?,?)",
    [randomUUID(), p.slug, p.title, p.meta_description ?? null, JSON.stringify(blocks), p.published === false ? 0 : 1]);
  console.log(`✓ Page /${p.slug === "home" ? "" : p.slug}`);
}

// ------------------------------------------------------------------ blog posts
type SeedPost = { title: string; slug: string; excerpt: string; content: string; author_name: string; category: string; tags: string[]; published_at: string };
let added = 0;
for (const p of read<SeedPost[]>("posts.json")) {
  const [exists] = await q("SELECT id FROM blog_posts WHERE slug = ?", [p.slug]);
  if (exists) continue;
  await q("INSERT INTO blog_posts (id, slug, title, excerpt, content, author_name, category, tags, published, published_at) VALUES (?,?,?,?,?,?,?,?,1,?)",
    [randomUUID(), p.slug, p.title, p.excerpt, cleanHtml(p.content), p.author_name, p.category, JSON.stringify(p.tags), p.published_at]);
  added++;
}
if (added) console.log(`✓ ${added} blog posts`);

await conn.end();
console.log("Done.");

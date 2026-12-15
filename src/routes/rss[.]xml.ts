import { createFileRoute } from "@tanstack/react-router";
import { query } from "@/server/db.server";
import { siteOrigin } from "@/server/newsletter.server";
import { SITE_NAME } from "@/lib/site-origin";

// RSS feed of the latest blog posts (for feed readers, LinkedIn/Mailchimp automations, etc.).
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (base: string, u: string) => (u.startsWith("/") ? base + u : u);

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async () => {
        const base = siteOrigin();
        let items = "";
        let desc = "";
        try {
          const s = await query<{ k: string; v: string }>("SELECT k, v FROM site_settings WHERE k IN ('description')");
          desc = s[0] ? String(JSON.parse(s[0].v)) : "";
          const posts = await query<{ slug: string; title: string; excerpt: string | null; content: string; cover_image: string | null; author_name: string | null; category: string | null; published_at: Date }>(
            `SELECT slug, title, excerpt, content, cover_image, author_name, category, published_at FROM blog_posts
              WHERE published = 1 AND deleted_at IS NULL AND (published_at IS NULL OR published_at <= UTC_TIMESTAMP())
              ORDER BY published_at DESC LIMIT 30`);
          items = posts.map((p) => {
            const url = `${base}/blog/${p.slug}`;
            const summary = p.excerpt || p.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
            return `    <item>
      <title>${esc(p.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      ${p.published_at ? `<pubDate>${new Date(p.published_at).toUTCString()}</pubDate>` : ""}
      ${p.author_name ? `<dc:creator>${esc(p.author_name)}</dc:creator>` : ""}
      ${p.category ? `<category>${esc(p.category)}</category>` : ""}
      <description>${esc(summary)}</description>
      ${p.cover_image ? `<enclosure url="${esc(abs(base, p.cover_image))}" type="${/\.png$/i.test(p.cover_image) ? "image/png" : /\.webp$/i.test(p.cover_image) ? "image/webp" : "image/jpeg"}" length="0" />` : ""}
    </item>`;
          }).join("\n");
        } catch (e) {
          console.error("[rss]", (e as Error).message);
        }
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${esc(SITE_NAME)} Blog</title>
    <link>${base}/blog</link>
    <atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${esc(desc || `Latest articles from ${SITE_NAME}`)}</description>
    <language>en</language>
${items}
  </channel>
</rss>`;
        return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
      },
    },
  },
});

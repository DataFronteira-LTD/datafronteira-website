import { createFileRoute } from "@tanstack/react-router";
import { sitemapEntries } from "@/server/sitemap.server";

const BASE_URL = process.env.PUBLIC_ORIGIN || "https://datafronteira.com";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        let entries: { path: string; lastmod: Date | null }[] = [{ path: "/", lastmod: null }];
        try {
          entries = await sitemapEntries();
        } catch (e) {
          console.error("[sitemap]", (e as Error).message);
        }
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
          .map((e) => `  <url><loc>${BASE_URL}${e.path}</loc>${e.lastmod ? `<lastmod>${new Date(e.lastmod).toISOString().slice(0, 10)}</lastmod>` : ""}</url>`)
          .join("\n")}\n</urlset>`;
        return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" } });
      },
    },
  },
});

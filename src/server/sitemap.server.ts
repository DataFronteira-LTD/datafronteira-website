import { query } from "./db.server";

export const sitemapEntries = async () => {
  const [pages, posts] = await Promise.all([
    query<{ slug: string; updated_at: Date }>("SELECT slug, updated_at FROM pages WHERE published = 1 AND deleted_at IS NULL"),
    query<{ slug: string; updated_at: Date }>("SELECT slug, updated_at FROM blog_posts WHERE published = 1 AND deleted_at IS NULL AND (published_at IS NULL OR published_at <= UTC_TIMESTAMP())"),
  ]);
  return [
    ...pages.map((p) => ({ path: p.slug === "home" ? "/" : `/${p.slug}`, lastmod: p.updated_at })),
    ...["/blog", "/events", "/publications", "/resources"].map((path) => ({ path, lastmod: null })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })),
  ];
};

import { query } from "./db.server";
import { slugify } from "@/lib/slug";

export const sitemapEntries = async () => {
  const [pages, posts] = await Promise.all([
    query<{ slug: string; updated_at: Date }>("SELECT slug, updated_at FROM pages WHERE published = 1 AND deleted_at IS NULL"),
    query<{ slug: string; updated_at: Date; author_name: string | null }>("SELECT slug, updated_at, author_name FROM blog_posts WHERE published = 1 AND deleted_at IS NULL AND (published_at IS NULL OR published_at <= UTC_TIMESTAMP())"),
  ]);
  const authors = [...new Set(posts.map((p) => (p.author_name ? slugify(p.author_name) : "")).filter(Boolean))];
  const [caseStudies, jobs] = await Promise.all([
    query<{ slug: string; updated_at: Date }>("SELECT slug, updated_at FROM case_studies WHERE published = 1 AND deleted_at IS NULL"),
    query<{ slug: string; updated_at: Date }>("SELECT slug, updated_at FROM jobs WHERE published = 1 AND deleted_at IS NULL AND (apply_by IS NULL OR apply_by >= UTC_TIMESTAMP())"),
  ]);
  return [
    ...pages.map((p) => ({ path: p.slug === "home" ? "/" : `/${p.slug}`, lastmod: p.updated_at })),
    ...["/blog", "/events", "/publications", "/resources", "/case-studies", "/careers", "/in-the-news", "/newsletters"].map((path) => ({ path, lastmod: null })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })),
    ...authors.map((a) => ({ path: `/authors/${a}`, lastmod: null })),
    ...caseStudies.map((c) => ({ path: `/case-studies/${c.slug}`, lastmod: c.updated_at })),
    ...jobs.map((j) => ({ path: `/careers/${j.slug}`, lastmod: j.updated_at })),
  ];
};

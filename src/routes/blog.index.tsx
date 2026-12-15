import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { PostCard } from "@/blocks/render";
import { listPosts } from "@/lib/content.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";

export const Route = createFileRoute("/blog/")({
  loader: () => listPosts(),
  head: () => ({
    meta: [
      { title: `Blog | ${SITE_NAME} — Data Analytics Insights & Resources` },
      { name: "description", content: "Expert insights on data analytics, data management, business intelligence and data strategy from DataFronteira." },
      { property: "og:url", content: `${SITE_ORIGIN}/blog` },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/blog` }],
  }),
  component: Blog,
});

function Blog() {
  const s = useSiteSettings();
  const posts = Route.useLoaderData();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const categories = useMemo(() => ["All", ...Array.from(new Set(posts.map((p) => p.category).filter(Boolean) as string[]))], [posts]);
  const shown = posts.filter((p) => {
    if (cat !== "All" && p.category !== cat) return false;
    const needle = q.trim().toLowerCase();
    return !needle || p.title.toLowerCase().includes(needle) || (p.excerpt ?? "").toLowerCase().includes(needle) || (p.tags ?? []).some((t) => t.toLowerCase().includes(needle));
  });
  return (
    <SiteShell>
      <ListingHeader eyebrow={s.blog_eyebrow} title={s.blog_title} subtitle={s.blog_subtitle} />
      <section className="border-b border-border py-8">
        <div className="container-narrow flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles…" aria-label="Search articles"
              className="h-11 w-full rounded-lg border border-input bg-background pl-10 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" />
          </div>
          {categories.length > 2 && (
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${cat === c ? "bg-accent text-accent-foreground" : "border border-border text-muted-foreground hover:border-accent/50 hover:text-accent"}`}>{c}</button>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="container-narrow py-16">
        {shown.length === 0 && <div className="glass rounded-2xl p-12 text-center text-muted-foreground">{posts.length ? "No articles match your search." : "No articles yet."}</div>}
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => <PostCard key={p.id} p={p} />)}
        </div>
      </section>
    </SiteShell>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileText, Search } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { Input } from "@/components/ui/input";
import { DocumentRowItem } from "@/blocks/render";
import { listDocuments } from "@/lib/content.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";

export const Route = createFileRoute("/resources")({
  loader: () => listDocuments(),
  head: () => ({
    meta: [
      { title: `Resources | ${SITE_NAME}` },
      { name: "description", content: "Free guides, case studies, reports and templates on data analytics, data management and business intelligence." },
      { property: "og:url", content: `${SITE_ORIGIN}/resources` },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/resources` }],
  }),
  component: Resources,
});

function Resources() {
  const s = useSiteSettings();
  const data = Route.useLoaderData();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");

  const categories = useMemo(() => ["all", ...Array.from(new Set(data.map((d) => d.category).filter(Boolean) as string[]))], [data]);
  const filtered = useMemo(() => {
    const ql = q.toLowerCase().trim();
    return data.filter((d) => {
      if (cat !== "all" && d.category !== cat) return false;
      if (!ql) return true;
      return d.title.toLowerCase().includes(ql) || (d.description ?? "").toLowerCase().includes(ql) || (d.tags ?? []).some((t) => t.toLowerCase().includes(ql));
    });
  }, [data, q, cat]);

  return (
    <SiteShell>
      <ListingHeader eyebrow={s.documents_eyebrow} title={s.documents_title} subtitle={s.documents_subtitle} />
      <section className="container-narrow py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search resources…" className="pl-9" />
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button key={c} onClick={() => setCat(c)} className={`rounded-full border px-4 py-1.5 text-sm capitalize transition ${cat === c ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:border-accent/50 hover:text-accent"}`}>{c}</button>
            ))}
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{filtered.length} resource{filtered.length === 1 ? "" : "s"}</p>
        <div className="glass mt-4 divide-y divide-border rounded-2xl">
          {filtered.length === 0 && (
            <div className="p-12 text-center">
              <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 text-muted-foreground">No resources found.</p>
            </div>
          )}
          {filtered.map((d) => <DocumentRowItem key={d.id} d={d} />)}
        </div>
      </section>
    </SiteShell>
  );
}

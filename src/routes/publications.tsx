import { createFileRoute } from "@tanstack/react-router";
import { Download, ExternalLink, FileText } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { listPublications } from "@/lib/content.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME, absUrl } from "@/lib/site-origin";
import { CiteButton } from "@/components/site/Engage";
import { MediaLink } from "@/components/site/EmbedView";

export const Route = createFileRoute("/publications")({
  loader: () => listPublications(),
  head: () => ({
    meta: [
      { title: `Publications | ${SITE_NAME}` },
      { name: "description", content: "Research, white papers and reports from DataFronteira on data analytics, data strategy and business intelligence." },
      { property: "og:url", content: `${SITE_ORIGIN}/publications` },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/publications` }],
  }),
  component: Publications,
});

function Publications() {
  const s = useSiteSettings();
  const data = Route.useLoaderData();
  return (
    <SiteShell>
      <ListingHeader eyebrow={s.publications_eyebrow} title={s.publications_title} subtitle={s.publications_subtitle} />
      <section className="container-narrow py-16">
        {data.length === 0 && (
          <div className="glass rounded-2xl p-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-4 text-muted-foreground">No publications yet. Check back soon.</p>
          </div>
        )}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <article key={p.id} className="glass card-shadow flex flex-col rounded-2xl p-6 transition hover:-translate-y-0.5 hover:border-accent/50">
              {p.cover_image && <img src={p.cover_image} alt="" loading="lazy" className="mb-4 aspect-video w-full rounded-lg object-cover" />}
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-accent">
                <span>{p.category ?? "Research"}</span>
                {p.year && <span>· {p.year}</span>}
              </div>
              <h2 className="mt-3 font-display text-xl font-semibold">{p.title}</h2>
              {p.authors && <p className="mt-1 text-sm text-muted-foreground">{p.authors}</p>}
              {p.abstract && <p className="mt-3 line-clamp-4 text-sm text-muted-foreground">{p.abstract}</p>}
              {p.media_url && <div className="mt-4"><MediaLink url={p.media_url} title={p.title} /></div>}
              <div className="mt-auto flex flex-wrap gap-4 pt-5">
                {p.file_url && <a href={p.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"><Download className="h-4 w-4" /> Download</a>}
                {p.external_url && <a href={p.external_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"><ExternalLink className="h-4 w-4" /> Read online</a>}
                <CiteButton p={{ title: p.title, authors: p.authors, year: p.year, journal: p.journal, doi: p.doi, url: p.external_url || (p.file_url ? absUrl(p.file_url) : `${SITE_ORIGIN}/publications`) }} />
              </div>
            </article>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}

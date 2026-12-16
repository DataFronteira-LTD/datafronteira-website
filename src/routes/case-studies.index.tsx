import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { listCaseStudies, type CaseStudy } from "@/lib/growth.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";

export const Route = createFileRoute("/case-studies/")({
  loader: () => listCaseStudies(),
  head: () => ({
    meta: [{ title: `Case Studies | ${SITE_NAME}` }, { name: "description", content: "Real-world examples of how DataFronteira helps organisations turn their data into better decisions." }, { property: "og:url", content: `${SITE_ORIGIN}/case-studies` }],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/case-studies` }],
  }),
  component: CaseStudiesPage,
});

function CaseStudiesPage() {
  const s = useSiteSettings();
  const data = Route.useLoaderData();
  return (
    <SiteShell>
      <ListingHeader eyebrow={s.case_studies_eyebrow} title={s.case_studies_title} subtitle={s.case_studies_subtitle} />
      <section className="container-narrow py-14">
        {!data.length && <p className="text-center text-muted-foreground">Case studies coming soon.</p>}
        <div className="grid gap-8 md:grid-cols-2">
          {data.map((c) => (
            <Link key={c.id} to="/case-studies/$slug" params={{ slug: c.slug }} className="glass card-shadow group reveal flex flex-col overflow-hidden rounded-2xl transition hover:-translate-y-1 hover:border-accent/50">
              {c.cover_image ? <img src={c.cover_image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] w-full bg-gradient-to-br from-primary/20 to-accent/20" />}
              <div className="flex flex-1 flex-col p-6">
                {(c.industry || c.client) && <p className="text-xs font-semibold uppercase tracking-wider text-accent">{[c.industry, c.client].filter(Boolean).join(" · ")}</p>}
                <h2 className="mt-2 font-display text-xl font-bold leading-snug group-hover:text-accent">{c.title}</h2>
                {c.summary && <p className="mt-3 line-clamp-3 text-muted-foreground">{c.summary}</p>}
                {c.metrics[0] && <p className="mt-4"><span className="font-display text-3xl font-bold text-accent">{c.metrics[0].value}</span> <span className="text-muted-foreground">{c.metrics[0].label}</span></p>}
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-accent">Read case study <ArrowRight className="h-4 w-4" /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}

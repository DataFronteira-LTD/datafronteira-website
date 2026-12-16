import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Quote } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { Rich } from "@/blocks/render";
import { getCaseStudy, type CaseStudy } from "@/lib/growth.functions";
import { SITE_ORIGIN, SITE_NAME, absUrl } from "@/lib/site-origin";
import { ShareButtons } from "@/components/site/ShareButtons";

export const Route = createFileRoute("/case-studies/$slug")({
  loader: async ({ params }) => {
    const data = await getCaseStudy({ data: { slug: params.slug } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ params, loaderData }) => {
    const c = loaderData?.study;
    if (!c) return {};
    const url = `${SITE_ORIGIN}/case-studies/${params.slug}`;
    return {
      meta: [
        { title: `${c.title} | Case Study | ${SITE_NAME}` },
        { name: "description", content: c.summary ?? `How ${c.client ?? "our client"} achieved results with DataFronteira.` },
        { property: "og:title", content: c.title }, { property: "og:url", content: url }, { property: "og:type", content: "article" },
        ...(c.cover_image ? [{ property: "og:image", content: absUrl(c.cover_image) }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CaseStudyPage,
});

function CaseStudyPage() {
  const { study: c, more } = Route.useLoaderData();
  return (
    <SiteShell>
      <section className="bg-mesh pb-16 pt-32">
        <div className="container-narrow">
          <Link to="/case-studies" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-accent"><ArrowLeft className="h-4 w-4" /> All case studies</Link>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-accent">{[c.industry, c.client].filter(Boolean).join(" · ") || "Case Study"}</p>
          <h1 className="max-w-4xl font-display text-4xl font-bold md:text-5xl">{c.title}</h1>
          {c.summary && <p className="mt-6 max-w-3xl text-xl text-muted-foreground">{c.summary}</p>}
          {c.metrics.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-6">
              {c.metrics.map((m, i) => <div key={i} className="rounded-xl border bg-card px-6 py-4 text-center shadow-sm"><p className="font-display text-3xl font-bold text-accent">{m.value}</p><p className="text-sm text-muted-foreground">{m.label}</p></div>)}
            </div>
          )}
        </div>
      </section>
      <article className="container-narrow py-14">
        {c.cover_image && <img src={c.cover_image} alt="" className="mb-14 w-full rounded-2xl object-cover shadow-lg" />}
        <div className="mx-auto max-w-3xl space-y-12">
          {c.challenge && <section><h2 className="mb-4 font-display text-2xl font-bold">The Challenge</h2><Rich html={c.challenge} className="text-lg text-muted-foreground" /></section>}
          {c.solution && <section><h2 className="mb-4 font-display text-2xl font-bold">What We Did</h2><Rich html={c.solution} className="text-lg text-muted-foreground" /></section>}
          {c.results && <section><h2 className="mb-4 font-display text-2xl font-bold">The Results</h2><Rich html={c.results} className="text-lg text-muted-foreground" /></section>}
          {c.quote && (
            <blockquote className="rounded-2xl border-l-4 border-accent bg-accent/5 p-8">
              <Quote className="mb-4 h-8 w-8 text-accent" />
              <p className="text-xl italic text-foreground">{c.quote}</p>
              {c.quote_author && <footer className="mt-4 font-semibold text-muted-foreground">— {c.quote_author}</footer>}
            </blockquote>
          )}
          <ShareButtons url={`${SITE_ORIGIN}/case-studies/${c.slug}`} title={c.title} />
        </div>
      </article>
      {more.length > 0 && (
        <section className="border-t bg-muted/30 py-16">
          <div className="container-narrow">
            <h2 className="mb-8 text-center font-display text-2xl font-bold">More Case Studies</h2>
            <div className="grid gap-6 md:grid-cols-3">
              {more.map((m) => (
                <Link key={m.id} to="/case-studies/$slug" params={{ slug: m.slug }} className="glass group rounded-xl p-5 transition hover:border-accent/50">
                  <p className="text-xs font-semibold uppercase tracking-wider text-accent">{m.industry ?? "Case Study"}</p>
                  <h3 className="mt-2 font-semibold group-hover:text-accent">{m.title}</h3>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm text-accent">Read <ArrowRight className="h-3.5 w-3.5" /></span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </SiteShell>
  );
}

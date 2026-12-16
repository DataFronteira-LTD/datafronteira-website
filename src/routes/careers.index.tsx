import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Briefcase, MapPin, Clock } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { listJobs, type Job } from "@/lib/growth.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";
import { longDate } from "@/lib/dates";

export const Route = createFileRoute("/careers/")({
  loader: () => listJobs(),
  head: () => ({
    meta: [{ title: `Careers | ${SITE_NAME}` }, { name: "description", content: `Join the DataFronteira team. See open positions and apply.` }, { property: "og:url", content: `${SITE_ORIGIN}/careers` }],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/careers` }],
  }),
  component: CareersPage,
});

function CareersPage() {
  const s = useSiteSettings();
  const jobs = Route.useLoaderData();
  return (
    <SiteShell>
      <ListingHeader eyebrow={s.careers_eyebrow} title={s.careers_title} subtitle={s.careers_subtitle} />
      <section className="container-narrow py-14">
        {!jobs.length ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-dashed p-10 text-center">
            <Briefcase className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-4 text-muted-foreground">We don't have any open positions right now, but we're always happy to hear from talented people.</p>
            <a href="/contact" className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground hover:opacity-90">Get in touch</a>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            {jobs.map((j) => (
              <Link key={j.id} to="/careers/$slug" params={{ slug: j.slug }} className="glass card-shadow group flex flex-col gap-4 rounded-2xl p-6 transition hover:-translate-y-0.5 hover:border-accent/50 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold group-hover:text-accent">{j.title}</h2>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    {j.department && <span className="flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" /> {j.department}</span>}
                    {j.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {j.location}</span>}
                    {j.employment_type && <span>{j.employment_type}</span>}
                    {j.apply_by && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Apply by {longDate(j.apply_by)}</span>}
                  </div>
                  {j.summary && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{j.summary}</p>}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-accent">View & apply <ArrowRight className="h-4 w-4" /></span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </SiteShell>
  );
}

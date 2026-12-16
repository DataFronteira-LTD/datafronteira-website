import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Mail } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { newsletterArchive, type ArchiveEntry } from "@/lib/engage.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";
import { shortDate } from "@/lib/dates";

export const Route = createFileRoute("/newsletters/")({
  loader: () => newsletterArchive(),
  head: () => ({
    meta: [{ title: `Newsletter Archive | ${SITE_NAME}` }, { name: "description", content: `Past issues of the ${SITE_NAME} newsletter.` }, { property: "og:url", content: `${SITE_ORIGIN}/newsletters` }],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/newsletters` }],
  }),
  component: ArchivePage,
});

function ArchivePage() {
  const s = useSiteSettings();
  const data = Route.useLoaderData();
  return (
    <SiteShell>
      <ListingHeader eyebrow={s.archive_eyebrow} title={s.archive_title} subtitle={s.archive_subtitle}>
        <form action="/" className="mx-auto mt-8 flex max-w-md gap-2">
          <input type="email" required placeholder="you@example.com" className="h-12 flex-1 rounded-lg border border-input bg-background px-4 text-sm" />
          <button type="submit" className="h-12 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground">Subscribe</button>
        </form>
      </ListingHeader>
      <section className="container-narrow py-14">
        {!data.length && <p className="text-center text-muted-foreground">Past newsletters will appear here once they're sent and added to the archive.</p>}
        <div className="mx-auto max-w-2xl divide-y rounded-2xl border bg-card">
          {data.map((n) => (
            <Link key={n.id} to="/newsletters/$id" params={{ id: n.id }} className="group flex items-start gap-4 p-5 transition hover:bg-muted/30">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold group-hover:text-accent">{n.subject}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.excerpt}</p>
                <p className="mt-2 text-xs text-muted-foreground">{shortDate(n.date)}</p>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-accent" />
            </Link>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}

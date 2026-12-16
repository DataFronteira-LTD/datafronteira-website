import { createFileRoute } from "@tanstack/react-router";
import { SiteShell } from "@/components/site/SiteShell";
import { ListingHeader } from "@/components/site/ListingHeader";
import { listPressLinks, type PressLink } from "@/lib/media-links.functions";
import { EmbedView, LinkCardView } from "@/components/site/EmbedView";
import { embedFor } from "@/lib/embeds";
import { useSiteSettings } from "@/lib/use-site-settings";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";
import { shortDate } from "@/lib/dates";

export const Route = createFileRoute("/in-the-news")({
  loader: () => listPressLinks(),
  head: () => ({
    meta: [{ title: `In the News | ${SITE_NAME}` }, { name: "description", content: `News coverage, interviews and features about ${SITE_NAME}.` }, { property: "og:url", content: `${SITE_ORIGIN}/in-the-news` }],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/in-the-news` }],
  }),
  component: PressPage,
});

function PressPage() {
  const data = Route.useLoaderData();
  return (
    <SiteShell>
      <ListingHeader eyebrow="Media" title="In the News" subtitle={`Newspapers, TV, radio, podcasts and online coverage featuring ${SITE_NAME}.`} />
      <section className="container-narrow py-14">
        {!data.length && <p className="text-center text-muted-foreground">Media coverage will appear here.</p>}
        <div className="grid gap-6 md:grid-cols-2">
          {data.map((p) => {
            const e = embedFor(p.url);
            const site = [p.outlet, p.published_on ? shortDate(p.published_on) : ""].filter(Boolean).join(" · ");
            return (
              <div key={p.id} className="reveal">
                {e && e.kind !== "link" ? (
                  <>
                    <EmbedView embed={e} title={p.title} />
                    <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-accent">{site}</p>
                    <p className="mt-1 font-semibold">{p.title}</p>
                    {p.excerpt && <p className="mt-1 text-sm text-muted-foreground">{p.excerpt}</p>}
                  </>
                ) : (
                  <LinkCardView href={p.url} title={p.title} site={site} image={p.image} description={p.excerpt} />
                )}
              </div>
            );
          })}
        </div>
      </section>
    </SiteShell>
  );
}

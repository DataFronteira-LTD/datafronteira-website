import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Calendar, Download, ExternalLink, FileText, Headphones, MapPin, PlayCircle } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { VideoPlayer } from "@/blocks/render";
import { AddToCalendar, EventRegister } from "@/components/site/Engage";
import { ListingHeader } from "@/components/site/ListingHeader";
import { listEvents } from "@/lib/content.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import type { EventRow } from "@/lib/content.functions";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";
import { longDate } from "@/lib/dates";

export const Route = createFileRoute("/events")({
  loader: () => listEvents(),
  head: () => ({
    meta: [
      { title: `Events & Webinars | ${SITE_NAME}` },
      { name: "description", content: "Webinars, workshops and training sessions on data analytics, data management and business intelligence from DataFronteira." },
      { property: "og:url", content: `${SITE_ORIGIN}/events` },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/events` }],
  }),
  component: EventsPage,
});

const isAudio = (u?: string | null) => !!u && /\.(mp3|m4a|ogg|wav|aac)(\?|$)/i.test(u);

function EventsPage() {
  const s = useSiteSettings();
  const events = Route.useLoaderData();
  const now = Date.now();
  const upcoming = events.filter((e) => new Date(e.starts_at).getTime() >= now).reverse() as (EventRow & { rsvp?: boolean })[];
  const past = events.filter((e) => new Date(e.starts_at).getTime() < now);
  const [tab, setTab] = useState<"upcoming" | "past">(upcoming.length ? "upcoming" : "past");
  const shown = tab === "upcoming" ? upcoming : past;

  return (
    <SiteShell>
      {events.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              events.slice(0, 30).map((e) => ({
                "@context": "https://schema.org",
                "@type": "Event",
                name: e.title,
                startDate: e.starts_at,
                description: e.description ?? undefined,
                location: e.location ? { "@type": "Place", name: e.location } : { "@type": "VirtualLocation", url: e.registration_url ?? `${SITE_ORIGIN}/events` },
                eventAttendanceMode: e.location ? "https://schema.org/OfflineEventAttendanceMode" : "https://schema.org/OnlineEventAttendanceMode",
                organizer: { "@type": "Organization", name: "DataFronteira Ltd", url: SITE_ORIGIN },
              })),
            ).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <ListingHeader eyebrow={s.events_eyebrow} title={s.events_title} subtitle={s.events_subtitle} />

      <section className="container-narrow py-14">
        <div className="glass inline-flex rounded-lg p-1">
          {(["upcoming", "past"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-md px-4 py-2 text-sm font-medium capitalize ${tab === t ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>
              {t} ({t === "upcoming" ? upcoming.length : past.length})
            </button>
          ))}
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {shown.length === 0 && <p className="text-muted-foreground">No {tab} events yet.</p>}
          {shown.map((e) => (
            <article key={e.id} id={e.slug} className="glass card-shadow flex scroll-mt-28 flex-col rounded-2xl p-6 transition hover:-translate-y-0.5 hover:border-accent/50">
              {e.cover_image && <img src={e.cover_image} alt="" loading="lazy" className="mb-4 aspect-square w-full rounded-lg object-cover" />}
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                <Calendar className="mr-1 inline h-3.5 w-3.5" />
                {longDate(e.starts_at)}
              </p>
              <h2 className="mt-3 font-display text-xl font-bold">{e.title}</h2>
              {e.location && <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> {e.location}</p>}
              {e.description && <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{e.description}</p>}
              {isAudio(e.recording_url) && (
                <div className="mt-5">
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><Headphones className="h-3.5 w-3.5" /> Listen to the webinar</p>
                  <audio controls preload="none" src={e.recording_url!} className="w-full" />
                </div>
              )}
              {e.recording_url && !isAudio(e.recording_url) && tab === "past" && (
                <div className="mt-5"><VideoPlayer url={e.recording_url} title={e.title} /></div>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-4 pt-5 text-sm">
                {tab === "upcoming" && e.rsvp && <EventRegister e={{ ...e, ends_at: e.ends_at ?? null }} label="Register" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground hover:opacity-90" />}
                {tab === "upcoming" && !e.rsvp && e.registration_url && (
                  <a href={e.registration_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">Register <ExternalLink className="h-3.5 w-3.5" /></a>
                )}
                {tab === "upcoming" && <AddToCalendar e={{ ...e, ends_at: e.ends_at ?? null }} className="text-xs" />}
                {e.recording_url && (isAudio(e.recording_url) ? (
                  <a href={e.recording_url} download className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"><Download className="h-3.5 w-3.5" /> Download audio</a>
                ) : (
                  <a href={e.recording_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"><PlayCircle className="h-3.5 w-3.5" /> Watch recording</a>
                ))}
                {e.slides_url && (
                  <a href={e.slides_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"><FileText className="h-3.5 w-3.5" /> Presentation</a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}

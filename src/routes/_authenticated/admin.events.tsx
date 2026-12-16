import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users } from "lucide-react";
import { CrudManager } from "@/components/admin/CrudManager";
import { registrationCounts } from "@/lib/engage.functions";

export const Route = createFileRoute("/_authenticated/admin/events")({ component: EventsAdmin });

function EventsAdmin() {
  const counts = useServerFn(registrationCounts);
  const { data: regs } = useQuery({ queryKey: ["registration-counts"], queryFn: () => counts() });
  return (
    <CrudManager
      table="events"
      title="Events & Webinars"
      singular="event"
      description="Upcoming events show on the Events page (and any page with a 'Webinars & events' section). Turn on website registration to collect sign-ups here: people get a confirmation with a calendar invite, reminders the day before and an hour before, and (optionally) a certificate of attendance afterwards."
      defaults={{ published: true, location: "Online (Zoom)", rsvp: true }}
      fields={[
        { name: "title", label: "Title", required: true },
        { name: "starts_at", label: "Starts", type: "datetime", required: true, half: true },
        { name: "ends_at", label: "Ends (optional)", type: "datetime", half: true },
        { name: "location", label: "Location", placeholder: "Online (Zoom) or a venue", half: true },
        { name: "cover_image", label: "Flyer / cover image", type: "image" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "rsvp", label: "Let people register on the website (recommended)", type: "boolean" },
        { name: "capacity", label: "Maximum number of places (leave empty for no limit)", type: "number", half: true },
        { name: "join_url", label: "Joining link (Zoom / Meet / Teams) — only sent to registered people", type: "url", half: true },
        { name: "registration_url", label: "…or an outside registration link instead (Eventbrite, Google Form)", type: "url", help: "Only used when website registration is off." },
        { name: "certificates", label: "Certificates of attendance (send them from Registrations after the event)", type: "boolean" },
        { name: "recording_url", label: "Recording — upload a video/audio file or paste a YouTube, Vimeo, Facebook, Spotify… link (after the event)", type: "file", fileKind: "all", allowUrl: true },
        { name: "slides_url", label: "Presentation / slides", type: "file" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => {
        const n = regs?.[String(r.id)] ?? 0;
        return (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {r.cover_image ? <img src={String(r.cover_image)} alt="" className="h-12 w-12 shrink-0 rounded object-cover" /> : <div className="h-12 w-12 shrink-0 rounded bg-muted" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{String(r.title)}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(String(r.starts_at)).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {new Date(String(r.starts_at)) > new Date() ? <span className="text-emerald-600">Upcoming</span> : "Past"}
                {!r.published && <span className="text-amber-600"> · Hidden</span>}
              </p>
            </div>
            {(r.rsvp || n > 0) && (
              <Link to={"/admin/registrations" as never} search={{ event: String(r.id) } as never} onClick={(e) => e.stopPropagation()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:border-primary">
                <Users className="h-3.5 w-3.5" /> {n} registered
              </Link>
            )}
          </div>
        );
      }}
    />
  );
}

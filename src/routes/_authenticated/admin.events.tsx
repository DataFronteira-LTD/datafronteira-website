import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/events")({
  component: () => (
    <CrudManager
      table="events"
      title="Events & Webinars"
      singular="event"
      description="Upcoming events show on the Events page (and any page with a 'Webinars & events' section). Once the date passes they move to 'Past sessions', where the recording plays right on the page."
      defaults={{ published: true, location: "Online (Zoom)" }}
      fields={[
        { name: "title", label: "Title", required: true },
        { name: "starts_at", label: "Starts", type: "datetime", required: true, half: true },
        { name: "ends_at", label: "Ends (optional)", type: "datetime", half: true },
        { name: "location", label: "Location", placeholder: "Online (Zoom) or a venue", half: true },
        { name: "registration_url", label: "Registration link", type: "url", half: true },
        { name: "cover_image", label: "Flyer / cover image", type: "image" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "recording_url", label: "Recording — upload a video/audio file or paste a YouTube/Vimeo link (after the event)", type: "file", fileKind: "all", allowUrl: true },
        { name: "slides_url", label: "Presentation / slides", type: "file" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <div className="flex items-center gap-3">
          {r.cover_image ? <img src={String(r.cover_image)} alt="" className="h-12 w-12 shrink-0 rounded object-cover" /> : <div className="h-12 w-12 shrink-0 rounded bg-muted" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">{String(r.title)}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(String(r.starts_at)).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {new Date(String(r.starts_at)) > new Date() ? <span className="text-emerald-600">Upcoming</span> : "Past"}
              {!r.published && <span className="text-amber-600"> · Hidden</span>}
            </p>
          </div>
        </div>
      )}
    />
  ),
});

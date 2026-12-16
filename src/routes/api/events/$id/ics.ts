import { createFileRoute } from "@tanstack/react-router";
import { one } from "@/server/db.server";
import { icsFor, type RegEvent } from "@/server/events-reg.server";

// "Add to calendar" file for an event. The private joining link is never included here.
export const Route = createFileRoute("/api/events/$id/ics")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new Response("Not found", { status: 404 });
        const e = await one<RegEvent>("SELECT id, slug, title, description, location, starts_at, ends_at FROM events WHERE id = ? AND published = 1 AND deleted_at IS NULL", [params.id]);
        if (!e) return new Response("Not found", { status: 404 });
        return new Response(icsFor({ ...e, join_url: null }), {
          headers: {
            "content-type": "text/calendar; charset=utf-8",
            "content-disposition": `attachment; filename="${e.slug.replace(/[^a-z0-9-]/gi, "") || "event"}.ics"`,
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});

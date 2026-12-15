import { createFileRoute } from "@tanstack/react-router";
import { cronAuthorized, json } from "@/server/cron.server";
import { offsiteStatus, startOffsite } from "@/server/offsite.server";

// Copies the newest backup off the server (Google Drive or email). Called by deploy/df-backup.sh:
//   POST starts the copy; GET returns its progress ({ running, ok, detail, … }).
export const Route = createFileRoute("/api/cron/offsite")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!cronAuthorized(request)) return new Response("Forbidden", { status: 403 });
        const started = await startOffsite();
        return json({ started, ...(await offsiteStatus()) }, started ? 202 : 200);
      },
      GET: async ({ request }) => {
        if (!cronAuthorized(request)) return new Response("Forbidden", { status: 403 });
        return json(await offsiteStatus());
      },
    },
  },
});

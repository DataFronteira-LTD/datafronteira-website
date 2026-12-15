import { createFileRoute } from "@tanstack/react-router";
import { cronAuthorized, json } from "@/server/cron.server";
import { runMaintenance } from "@/server/maintenance.server";

// Hourly health check (certificate, backups, storage, errors). Emails the admins when something is wrong.
//   curl -s -H "Authorization: Bearer $CRON_SECRET" https://datafronteira.com/api/cron/maintenance
export const Route = createFileRoute("/api/cron/maintenance")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!cronAuthorized(request)) return new Response("Forbidden", { status: 403 });
        return json(await runMaintenance());
      },
    },
  },
});

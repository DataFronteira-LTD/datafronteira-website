import { createFileRoute } from "@tanstack/react-router";
import { one } from "@/server/db.server";
import { json } from "@/server/cron.server";

// For uptime monitors (e.g. UptimeRobot): 200 when the site and its database are working, 503 otherwise.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await one("SELECT 1 AS ok");
          return json({ ok: true });
        } catch {
          return json({ ok: false }, 503);
        }
      },
    },
  },
});

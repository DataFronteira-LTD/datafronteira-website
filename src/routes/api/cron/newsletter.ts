import { createFileRoute } from "@tanstack/react-router";
import { processNewsletterQueue } from "@/server/newsletter.server";
import { cronAuthorized, json } from "@/server/cron.server";
import { processEventReminders } from "@/server/events-reg.server";

// Called every few minutes by the cPanel cron job to send queued newsletter emails.
//   curl -s -H "Authorization: Bearer $CRON_SECRET" https://datafronteira.com/api/cron/newsletter
export const Route = createFileRoute("/api/cron/newsletter")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!cronAuthorized(request)) return new Response("Forbidden", { status: 403 });
        const newsletter = await processNewsletterQueue();
        // Event reminders ride on the same every-5-minutes job.
        const reminders = await processEventReminders().catch((e) => ({ error: (e as Error).message }));
        return json({ ...newsletter, reminders });
      },
    },
  },
});

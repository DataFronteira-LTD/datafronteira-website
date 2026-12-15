import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { processNewsletterQueue } from "@/server/newsletter.server";

// Called every few minutes by the cPanel cron job to send queued newsletter emails.
//   curl -s -H "Authorization: Bearer $CRON_SECRET" https://datafronteira.com/api/cron/newsletter
export const Route = createFileRoute("/api/cron/newsletter")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET ?? "";
        const auth = request.headers.get("authorization") ?? "";
        const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : new URL(request.url).searchParams.get("key") ?? "";
        const ok = secret.length >= 16 && key.length === secret.length && timingSafeEqual(Buffer.from(key), Buffer.from(secret));
        if (!ok) return new Response("Forbidden", { status: 403 });
        const res = await processNewsletterQueue();
        return new Response(JSON.stringify(res), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      },
    },
  },
});

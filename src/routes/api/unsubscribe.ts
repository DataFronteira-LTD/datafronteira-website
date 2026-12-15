import { createFileRoute } from "@tanstack/react-router";
import { exec } from "@/server/db.server";

// One-click unsubscribe used by Gmail / Outlook ("List-Unsubscribe-Post" header).
export const Route = createFileRoute("/api/unsubscribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("token") ?? "";
        if (/^[a-f0-9]{32}$/.test(token)) {
          await exec("UPDATE newsletter_subscribers SET unsubscribed_at = UTC_TIMESTAMP() WHERE unsub_token = ? AND unsubscribed_at IS NULL", [token]);
        }
        return new Response("Unsubscribed", { status: 200 });
      },
    },
  },
});

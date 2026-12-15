import { createFileRoute } from "@tanstack/react-router";
import { randomBytes } from "node:crypto";
import { requireUser } from "@/server/auth.server";
import { authUrl, driveState } from "@/server/gdrive.server";

// "Connect Google Drive" (Admin → Backups): sends the admin to Google's consent screen.
export const Route = createFileRoute("/api/admin/google/start")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await requireUser("admin");
        } catch {
          return new Response("Not allowed", { status: 403 });
        }
        const cur = await driveState();
        if (!cur.client_id || !cur.client_secret) {
          return new Response(null, { status: 302, headers: { location: "/admin/backups?drive_error=" + encodeURIComponent("Enter the Google client ID and secret first.") } });
        }
        const state = randomBytes(24).toString("base64url");
        const secure = process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false" ? "; Secure" : "";
        return new Response(null, {
          status: 302,
          headers: {
            location: authUrl(cur.client_id, state),
            "set-cookie": `gdrive_state=${state}; Path=/api/admin/google; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
          },
        });
      },
    },
  },
});

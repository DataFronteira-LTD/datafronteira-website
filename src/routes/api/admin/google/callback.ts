import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { completeConnect } from "@/server/gdrive.server";

// Google sends the admin back here after they allow access to Drive.
export const Route = createFileRoute("/api/admin/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const back = (q: string) =>
          new Response(null, { status: 302, headers: { location: `/admin/backups?${q}`, "set-cookie": "gdrive_state=; Path=/api/admin/google; HttpOnly; SameSite=Lax; Max-Age=0" } });
        let me;
        try {
          me = await requireUser("admin");
        } catch {
          return new Response("Not allowed", { status: 403 });
        }
        const url = new URL(request.url);
        const cookie = /(?:^|;\s*)gdrive_state=([\w-]+)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? "";
        const state = url.searchParams.get("state") ?? "";
        if (!cookie || cookie.length !== state.length || !timingSafeEqual(Buffer.from(cookie), Buffer.from(state))) {
          return back("drive_error=" + encodeURIComponent("The connection request expired. Please click Connect again."));
        }
        const err = url.searchParams.get("error");
        if (err) return back("drive_error=" + encodeURIComponent(err === "access_denied" ? "Access was not allowed." : `Google said: ${err}`));
        const code = url.searchParams.get("code");
        if (!code) return back("drive_error=" + encodeURIComponent("Google didn't send a code."));
        try {
          const email = await completeConnect(code);
          logActivity(me, "connected", "backup", null, `Google Drive (${email})`);
          return back("drive=connected");
        } catch (e) {
          return back("drive_error=" + encodeURIComponent((e as Error).message.slice(0, 300)));
        }
      },
    },
  },
});

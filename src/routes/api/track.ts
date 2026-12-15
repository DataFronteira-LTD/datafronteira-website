import { createFileRoute } from "@tanstack/react-router";
import { allowTrack, BOT_UA, PRIVATE_PATH, recordNotFound, recordStat } from "@/server/stats.server";
import { siteOrigin } from "@/server/newsletter.server";

// Page-view beacon sent by the public site (see SiteTracker in __root.tsx).
// Body: {"p": "/about", "r": "https://www.google.com/", "nf": false}
export const Route = createFileRoute("/api/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const done = new Response(null, { status: 204 });
        const ua = request.headers.get("user-agent") ?? "";
        if (!ua || BOT_UA.test(ua)) return done;
        const xff = request.headers.get("x-forwarded-for")?.split(",").map((x) => x.trim()).filter(Boolean) ?? [];
        if (!allowTrack(xff[xff.length - 1] || "local")) return done;
        let body: { p?: unknown; r?: unknown; nf?: unknown };
        try {
          const text = await request.text();
          if (text.length > 2000) return done;
          body = JSON.parse(text);
        } catch {
          return done;
        }
        const path = typeof body.p === "string" ? body.p.split(/[?#]/)[0] : "";
        if (!/^\/[\w\-./%~@:+]*$/.test(path) || path.length > 300 || PRIVATE_PATH.test(path)) return done;
        const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;

        let refHost: string | null = null;
        if (typeof body.r === "string" && body.r) {
          try {
            const own = new URL(siteOrigin()).hostname.replace(/^www\./, "");
            const h = new URL(body.r).hostname.toLowerCase().replace(/^www\./, "");
            if (h && h !== own && !h.endsWith("." + own) && h !== "localhost") refHost = h.slice(0, 200);
          } catch { /* not a URL */ }
        }

        if (body.nf === true) {
          recordNotFound(clean, typeof body.r === "string" ? body.r.slice(0, 500) : null);
          return done;
        }
        recordStat("view", clean);
        if (refHost) recordStat("referrer", refHost);
        return done;
      },
    },
  },
});

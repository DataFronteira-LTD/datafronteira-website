import { createFileRoute } from "@tanstack/react-router";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { BACKUP_NAME, backupsDir } from "@/server/backups.server";

// Lets an admin download one of the nightly backup files.
export const Route = createFileRoute("/api/admin/backup/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        let me;
        try {
          me = await requireUser("admin");
        } catch {
          return new Response("Not allowed", { status: 403 });
        }
        const name = String((params as { name?: string }).name ?? "");
        if (!BACKUP_NAME.test(name)) return new Response("Not found", { status: 404 });
        const abs = path.join(backupsDir(), name);
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(abs);
        } catch {
          return new Response("Not found", { status: 404 });
        }
        logActivity(me, "downloaded", "backup", null, name);
        return new Response(Readable.toWeb(fs.createReadStream(abs)) as ReadableStream, {
          headers: {
            "Content-Type": "application/gzip",
            "Content-Length": String(stat.size),
            "Content-Disposition": `attachment; filename="${name}"`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});

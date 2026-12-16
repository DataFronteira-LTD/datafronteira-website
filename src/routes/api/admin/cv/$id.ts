import { createFileRoute } from "@tanstack/react-router";
import fs from "node:fs";
import path from "node:path";
import { requireUser } from "@/server/auth.server";
import { one } from "@/server/db.server";
import { resolvePrivate } from "@/server/private-files.server";
import { logActivity } from "@/server/activity.server";

const TYPES: Record<string, string> = { ".pdf": "application/pdf", ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

// Signed-in editors can download an applicant's CV. Nothing else can reach the private folder.
export const Route = createFileRoute("/api/admin/cv/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        let me;
        try { me = await requireUser("editor"); } catch { return new Response("Please sign in.", { status: 401 }); }
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new Response("Not found", { status: 404 });
        const a = await one<{ cv_file: string | null; cv_name: string | null; name: string }>("SELECT cv_file, cv_name, name FROM job_applications WHERE id = ?", [params.id]);
        const abs = a?.cv_file ? resolvePrivate(a.cv_file) : null;
        if (!abs || !fs.existsSync(abs)) return new Response("Not found", { status: 404 });
        const ext = path.extname(abs);
        const nice = `${(a!.name || "cv").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "cv"}-CV${ext}`;
        logActivity(me, "downloaded CV of", "job_applications", params.id, a!.name);
        return new Response(fs.readFileSync(abs), {
          headers: {
            "content-type": TYPES[ext] ?? "application/octet-stream",
            "content-disposition": `attachment; filename="${nice}"`,
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});

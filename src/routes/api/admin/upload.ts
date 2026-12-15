import { createFileRoute } from "@tanstack/react-router";
import Busboy from "busboy";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { requireUser } from "@/server/auth.server";
import { exec, query, uuid } from "@/server/db.server";
import { ALLOWED_EXTS, maxBytesFor, mimeFor, newRelativePath, uploadsDir, UPLOADS_URL } from "@/server/uploads.server";

type Saved = { id: string; file_url: string; mime_type: string; file_size: number; original_name: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const Route = createFileRoute("/api/admin/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Block cross-site form posts.
        const origin = request.headers.get("origin");
        let originHost: string | null = null;
        try { originHost = origin ? new URL(origin).host : null; } catch { originHost = "invalid"; }
        if (origin && originHost !== new URL(request.url).host && origin !== process.env.PUBLIC_ORIGIN) {
          return json({ error: "Bad origin" }, 403);
        }
        let user;
        try {
          user = await requireUser("author");
        } catch (e) {
          return json({ error: (e as Error).message }, 401);
        }
        const ct = request.headers.get("content-type") ?? "";
        if (!ct.startsWith("multipart/form-data") || !request.body) return json({ error: "Expected a file upload." }, 400);

        // Daily upload allowance per person, so a compromised account can't fill the disk.
        const DAILY = Number(process.env.UPLOAD_DAILY_MB || 3072) * 1024 * 1024;
        const used = Number((await query<{ n: number | null }>(
          "SELECT SUM(file_size) n FROM media WHERE uploaded_by = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 1 DAY", [user.id],
        ))[0]?.n ?? 0);
        let allowance = DAILY - used;
        if (allowance <= 0) return json({ error: "You've reached today's upload limit. Please try again tomorrow." }, 429);

        const root = uploadsDir();
        const saved: Saved[] = [];
        const pending: Promise<void>[] = [];
        let alt = "";
        let failure: string | null = null;

        await new Promise<void>((resolve) => {
          const bb = Busboy({ headers: { "content-type": ct }, limits: { files: 20, fileSize: 200 * 1024 * 1024 } });
          bb.on("field", (name, val) => {
            if (name === "alt") alt = val.slice(0, 500);
          });
          bb.on("file", (_field, stream, info) => {
            const original = info.filename || "file";
            const ext = path.extname(original).toLowerCase();
            if (!ALLOWED_EXTS.includes(ext)) {
              failure = `"${original}" isn't an allowed file type.`;
              stream.resume();
              return;
            }
            const limit = maxBytesFor(ext);
            const rel = newRelativePath(original);
            const abs = path.join(root, rel);
            fs.mkdirSync(path.dirname(abs), { recursive: true });
            const out = fs.createWriteStream(abs);
            let size = 0;
            let tooBig = false;
            stream.on("data", (chunk: Buffer) => {
              size += chunk.length;
              allowance -= chunk.length;
              if ((size > limit || allowance < 0) && !tooBig) {
                tooBig = true;
                failure = allowance < 0
                  ? `"${original}" would go over today's upload limit.`
                  : `"${original}" is too large (max ${Math.round(limit / 1024 / 1024)} MB).`;
                stream.unpipe(out);
                out.destroy();
                stream.resume();
              }
            });
            stream.on("limit", () => {
              tooBig = true;
              failure = `"${original}" is too large.`;
            });
            stream.pipe(out);
            pending.push(
              new Promise<void>((done) => {
                const finish = async () => {
                  if (tooBig) {
                    fs.promises.unlink(abs).catch(() => {});
                    return done();
                  }
                  const row: Saved = { id: uuid(), file_url: `${UPLOADS_URL}/${rel}`, mime_type: mimeFor(original), file_size: size, original_name: original.slice(0, 400) };
                  try {
                    await exec(
                      "INSERT INTO media (id, file_path, file_url, original_name, alt, mime_type, file_size, uploaded_by) VALUES (?,?,?,?,?,?,?,?)",
                      [row.id, rel, row.file_url, row.original_name, alt || null, row.mime_type, size, user.id],
                    );
                    saved.push(row);
                  } catch (e) {
                    console.error(e);
                    failure = `Could not save "${original}".`;
                  }
                  done();
                };
                out.on("close", finish);
                out.on("error", () => {
                  failure = `Could not save "${original}".`;
                  done();
                });
              }),
            );
          });
          bb.on("close", resolve);
          bb.on("error", (e) => {
            failure = (e as Error).message;
            resolve();
          });
          Readable.fromWeb(request.body as never).pipe(bb);
        });
        await Promise.all(pending);

        if (!saved.length) return json({ error: failure ?? "No file received." }, 400);
        return json({ files: saved, warning: failure });
      },
    },
  },
});

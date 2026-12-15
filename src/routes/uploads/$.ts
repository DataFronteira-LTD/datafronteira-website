import { createFileRoute } from "@tanstack/react-router";
import fs from "node:fs";
import { Readable } from "node:stream";
import { mimeFor, resolveUpload } from "@/server/uploads.server";
import { BOT_UA, recordStat } from "@/server/stats.server";

// Serves files from the uploads folder, with HTTP range support so videos can be seeked.
export const Route = createFileRoute("/uploads/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const rel = decodeURIComponent((params as { _splat?: string })._splat ?? "");
        const abs = rel ? resolveUpload(rel) : null;
        if (!abs) return new Response("Not found", { status: 404 });
        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(abs);
          if (!stat.isFile()) throw new Error();
        } catch {
          return new Response("Not found", { status: 404 });
        }
        const mime = mimeFor(abs);
        const etag = `"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
        const base: Record<string, string> = {
          "Content-Type": mime,
          "Cache-Control": "public, max-age=604800",
          "Accept-Ranges": "bytes",
          ETag: etag,
          "Last-Modified": stat.mtime.toUTCString(),
          "X-Content-Type-Options": "nosniff",
        };
        // Office files download; PDFs/images/video show in the browser.
        if (!/^(image\/(?!svg)|video\/|audio\/)|^application\/pdf$/.test(mime)) {
          base["Content-Disposition"] = `attachment; filename="${abs.split(/[\\/]/).pop()!.replace(/"/g, "")}"`;
        }
        if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: base });
        // Count document downloads (PDFs, Office files, archives) for Admin → Statistics.
        const firstByte = !request.headers.get("range") || /^bytes=0-/.test(request.headers.get("range") ?? "");
        if (!/^(image|video|audio)\//.test(mime) && firstByte && !BOT_UA.test(request.headers.get("user-agent") ?? "")) recordStat("download", "/uploads/" + rel);

        const range = request.headers.get("range");
        const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
        if (m) {
          let start = m[1] ? Number(m[1]) : NaN;
          let end = m[2] ? Number(m[2]) : stat.size - 1;
          if (Number.isNaN(start)) {
            start = Math.max(0, stat.size - end);
            end = stat.size - 1;
          }
          end = Math.min(end, stat.size - 1);
          if (start > end || start >= stat.size) {
            return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${stat.size}` } });
          }
          const stream = Readable.toWeb(fs.createReadStream(abs, { start, end })) as ReadableStream;
          return new Response(stream, {
            status: 206,
            headers: { ...base, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": String(end - start + 1) },
          });
        }
        const stream = Readable.toWeb(fs.createReadStream(abs)) as ReadableStream;
        return new Response(stream, { status: 200, headers: { ...base, "Content-Length": String(stat.size) } });
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import Busboy from "busboy";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { z } from "zod";
import { exec, one, uuid } from "@/server/db.server";
import { clientIp, rateLimit } from "@/server/auth.server";
import { sendMail } from "@/server/mail.server";
import { cleanText } from "@/server/sanitize.server";
import { notifyAddress } from "@/server/settings.server";
import { siteOrigin } from "@/server/newsletter.server";
import { privateDir } from "@/server/private-files.server";
import { SITE_NAME } from "@/lib/site-origin";

const MAX_CV = 5 * 1024 * 1024;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Checks the first bytes so a renamed program can't be uploaded as a "CV". */
function cvKind(buf: Buffer, name: string): ".pdf" | ".doc" | ".docx" | null {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".pdf" && buf.subarray(0, 5).toString("latin1") === "%PDF-") return ".pdf";
  if (ext === ".docx" && buf[0] === 0x50 && buf[1] === 0x4b) return ".docx";
  if (ext === ".doc" && buf.subarray(0, 4).toString("hex") === "d0cf11e0") return ".doc";
  return null;
}

const fieldsSchema = z.object({
  job_id: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40).optional().default(""),
  linkedin: z.string().trim().max(500).optional().default(""),
  cover_letter: z.string().trim().max(8000).optional().default(""),
  consent: z.literal("yes", { errorMap: () => ({ message: "Please agree to us keeping your application." }) }),
  website: z.string().max(0).optional().default(""),
});

// Public job application form (multipart: fields + optional CV file). CVs go to a private folder.
export const Route = createFileRoute("/api/apply")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        try { if (origin && new URL(origin).host !== new URL(request.url).host && origin !== process.env.PUBLIC_ORIGIN) return json({ error: "Bad origin" }, 403); } catch { return json({ error: "Bad origin" }, 403); }
        const ct = request.headers.get("content-type") ?? "";
        if (!ct.startsWith("multipart/form-data") || !request.body) return json({ error: "Please use the application form." }, 400);
        try {
          await rateLimit([{ key: `form:apply:${clientIp()}`, max: 5, minutes: 60 }], "You've sent several applications already. Please wait an hour and try again.");
        } catch (e) { return json({ error: (e as Error).message }, 429); }

        const fields: Record<string, string> = {};
        let file: { name: string; buf: Buffer } | null = null;
        let failure: string | null = null;
        await new Promise<void>((resolve) => {
          const bb = Busboy({ headers: { "content-type": ct }, limits: { files: 1, fileSize: MAX_CV + 1, fields: 20, fieldSize: 10_000 } });
          bb.on("field", (k, v) => { fields[k] = v; });
          bb.on("file", (_f, stream, info) => {
            const chunks: Buffer[] = [];
            let size = 0;
            stream.on("data", (c: Buffer) => { size += c.length; if (size <= MAX_CV) chunks.push(c); });
            stream.on("limit", () => { failure = "Your CV is too large (max 5 MB)."; });
            stream.on("end", () => { if (size && size <= MAX_CV) file = { name: info.filename || "cv", buf: Buffer.concat(chunks) }; });
          });
          bb.on("close", resolve);
          bb.on("error", (e) => { failure = (e as Error).message; resolve(); });
          Readable.fromWeb(request.body as never).pipe(bb);
        });
        if (failure) return json({ error: failure }, 400);
        const parsed = fieldsSchema.safeParse(fields);
        if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, 400);
        const d = parsed.data;
        if (d.linkedin && !/^https?:\/\//i.test(d.linkedin)) return json({ error: "The LinkedIn / portfolio link should start with https://" }, 400);
        const job = await one<{ id: string; title: string }>("SELECT id, title FROM jobs WHERE id = ? AND published = 1 AND deleted_at IS NULL AND (apply_by IS NULL OR apply_by >= UTC_TIMESTAMP())", [d.job_id]);
        if (!job) return json({ error: "Sorry — this position is no longer open." }, 400);

        let cvFile: string | null = null;
        let cvName: string | null = null;
        const f = file as { name: string; buf: Buffer } | null;
        if (f) {
          const ext = cvKind(f.buf, f.name);
          if (!ext) return json({ error: "Please upload your CV as a PDF or Word document (.pdf, .doc, .docx)." }, 400);
          const now = new Date();
          cvFile = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(16).toString("hex")}${ext}`;
          const abs = path.join(privateDir(), cvFile);
          fs.mkdirSync(path.dirname(abs), { recursive: true, mode: 0o700 });
          fs.writeFileSync(abs, f.buf, { mode: 0o600 });
          cvName = cleanText(path.basename(f.name)).slice(0, 300);
        }
        const id = uuid();
        const email = d.email.toLowerCase();
        await exec("INSERT INTO job_applications (id, job_id, name, email, phone, linkedin, cover_letter, cv_file, cv_name) VALUES (?,?,?,?,?,?,?,?,?)",
          [id, job.id, cleanText(d.name), email, cleanText(d.phone) || null, d.linkedin || null, cleanText(d.cover_letter) || null, cvFile, cvName]);

        await sendMail({ to: email, subject: `We received your application: ${job.title}`,
          text: `Hi ${cleanText(d.name)},\n\nThank you for applying for the ${job.title} role at ${SITE_NAME}. We've received your application and will be in touch if your profile matches what we're looking for.\n\n— ${SITE_NAME}\n${siteOrigin()}` });
        const to = await notifyAddress();
        if (to) {
          try {
            await rateLimit([{ key: "notify:apply", max: 40, minutes: 60 }]);
            await sendMail({ to, replyTo: email, subject: `New application: ${job.title} — ${cleanText(d.name)}`,
              text: `${cleanText(d.name)} <${email}> applied for ${job.title}.${cvFile ? " A CV is attached in the admin." : ""}\n\nReview it here: ${siteOrigin()}/admin/careers` });
          } catch { /* notification limit reached; the application is saved */ }
        }
        return json({ ok: true });
      },
    },
  },
});

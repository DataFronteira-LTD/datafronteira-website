import path from "node:path";
import fs from "node:fs";

/** Absolute directory where uploaded files live. Kept OUTSIDE the app build so deploys never wipe it. */
export function uploadsDir(): string {
  const dir = path.resolve(process.env.UPLOADS_DIR || "./uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Public URL prefix for uploaded files. */
export const UPLOADS_URL = "/uploads";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".avif": "image/avif", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/mp4",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".csv": "text/csv", ".txt": "text/plain", ".zip": "application/zip",
};

export const ALLOWED_EXTS = Object.keys(MIME).filter((e) => e !== ".svg"); // SVG can carry scripts; block uploads.

export function mimeFor(file: string): string {
  return MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

export function maxBytesFor(ext: string): number {
  const mime = MIME[ext] ?? "";
  if (mime.startsWith("video/")) return 200 * 1024 * 1024;
  if (mime.startsWith("audio/")) return 50 * 1024 * 1024;
  if (mime.startsWith("image/")) return 15 * 1024 * 1024;
  return 60 * 1024 * 1024;
}

export function safeName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  const base = path
    .basename(name, path.extname(name))
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .toLowerCase();
  return `${base || "file"}${ext}`;
}

/** Relative path like "2026/12/1734212345-my-file.pdf" that doesn't collide. */
export function newRelativePath(originalName: string): string {
  const d = new Date();
  const sub = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${sub}/${Date.now().toString(36)}-${safeName(originalName)}`;
}

/** Resolve a public "/uploads/..." path to an absolute file path, refusing anything outside the uploads dir. */
export function resolveUpload(rel: string): string | null {
  const root = uploadsDir();
  const abs = path.resolve(root, rel.replace(/^\/+/, ""));
  if (!abs.startsWith(root + path.sep)) return null;
  return abs;
}

export function deleteUploadByUrl(url: string | null | undefined) {
  if (!url || !url.startsWith(UPLOADS_URL + "/")) return;
  const abs = resolveUpload(url.slice(UPLOADS_URL.length + 1));
  if (abs) fs.promises.unlink(abs).catch(() => {});
}

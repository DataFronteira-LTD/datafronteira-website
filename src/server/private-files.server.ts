import path from "node:path";
import fs from "node:fs";
import { uploadsDir } from "./uploads.server";

/**
 * Folder for files that must NOT be public (job applicants' CVs). It sits next to the uploads
 * folder (e.g. ~/df-uploads-private) and is only reachable through signed-in admin downloads.
 */
export function privateDir(): string {
  const up = uploadsDir();
  const dir = path.resolve(process.env.PRIVATE_DIR || path.join(path.dirname(up), path.basename(up) + "-private"));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

/** Resolves a stored relative name to an absolute path inside the private folder (or null if it escapes). */
export function resolvePrivate(rel: string): string | null {
  const root = privateDir();
  const abs = path.resolve(root, rel);
  return abs.startsWith(root + path.sep) ? abs : null;
}

export type UploadedFile = { id: string; file_url: string; mime_type: string; file_size: number; original_name: string };

// Photos straight from a phone or camera are often 3–8 MB and 4000+ pixels wide, which makes pages slow.
// Before uploading we scale them down to at most MAX_SIDE pixels and re-compress them in the browser.
const MAX_SIDE = 2400;
const SHRINK_ABOVE_BYTES = 600 * 1024;

async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== "function") return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= SHRINK_ABOVE_BYTES) { bmp.close(); return file; }
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) { bmp.close(); return file; }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  // JPEG for photos; WebP for PNG/WebP so transparent logos keep their transparency.
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, type, 0.85));
  if (!blob || blob.size >= file.size) return file;
  const ext = type === "image/jpeg" ? ".jpg" : ".webp";
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ext, { type, lastModified: Date.now() });
}

/** Uploads files to the server with progress reporting. Large photos are shrunk first. */
export async function uploadFiles(files: File[], opts: { alt?: string; onProgress?: (pct: number) => void } = {}): Promise<UploadedFile[]> {
  const prepared = await Promise.all(files.map((f) => shrinkImage(f).catch(() => f)));
  return sendFiles(prepared, opts);
}

function sendFiles(files: File[], opts: { alt?: string; onProgress?: (pct: number) => void }): Promise<UploadedFile[]> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    if (opts.alt) fd.append("alt", opts.alt);
    for (const f of files) fd.append("file", f, f.name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { files?: UploadedFile[]; error?: string; warning?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        return reject(new Error(xhr.status === 413 ? "That file is too large for the server." : `Upload failed (${xhr.status}).`));
      }
      if (xhr.status >= 400 || !body.files) return reject(new Error(body.error || `Upload failed (${xhr.status}).`));
      if (body.warning) console.warn(body.warning);
      resolve(body.files);
    };
    xhr.onerror = () => reject(new Error("Network error while uploading. Please try again."));
    xhr.send(fd);
  });
}

export const isImage = (mime?: string | null, url?: string) => (mime ? mime.startsWith("image/") : /\.(jpe?g|png|gif|webp|avif)$/i.test(url ?? ""));
export const isVideo = (mime?: string | null, url?: string) => (mime ? mime.startsWith("video/") : /\.(mp4|webm|mov|m4v)$/i.test(url ?? ""));

export function fmtBytes(n?: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

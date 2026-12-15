import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, FileText, Film, Loader2, Search, Trash2, UploadCloud } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteMedia, listMedia, mediaUsage, updateMedia } from "@/lib/admin.functions";
import { fmtBytes, isImage, isVideo, uploadFiles } from "@/components/admin/upload";

export const Route = createFileRoute("/_authenticated/admin/media")({ component: MediaPage });

type M = Awaited<ReturnType<typeof listMedia>>[number];

function MediaPage() {
  const list = useServerFn(listMedia);
  const remove = useServerFn(deleteMedia);
  const update = useServerFn(updateMedia);
  const usage = useServerFn(mediaUsage);
  const qc = useQueryClient();
  const [kind, setKind] = useState<"all" | "image" | "video" | "document">("all");
  const [q, setQ] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [detail, setDetail] = useState<M | null>(null);
  const [alt, setAlt] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, isLoading } = useQuery({ queryKey: ["media", kind, q], queryFn: () => list({ data: { kind, q: q || undefined } }) });
  const { data: uses, isLoading: usesLoading } = useQuery({ queryKey: ["media-usage", detail?.id], queryFn: () => usage({ data: { id: detail!.id } }), enabled: !!detail });

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setProgress(0);
    try {
      const up = await uploadFiles(Array.from(files), { onProgress: setProgress });
      toast.success(`${up.length} file${up.length > 1 ? "s" : ""} uploaded`);
      qc.invalidateQueries({ queryKey: ["media"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  async function del(m: M) {
    const n = uses?.length ?? 0;
    const msg = n
      ? `This file is still used in ${n} place${n > 1 ? "s" : ""} (listed above). Deleting it will leave a broken image or link there.\n\nDelete anyway?`
      : "Delete this file permanently? It isn't used anywhere on the website.";
    if (!confirm(msg)) return;
    try {
      await remove({ data: { id: m.id, force: n > 0 } });
      setDetail(null);
      qc.invalidateQueries({ queryKey: ["media"] });
      toast.success("Deleted");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <AdminPage title="Media Library" description="All uploaded images, videos and files. Anything you upload while editing a page also appears here.">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }}
        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-card p-8 text-center ${drag ? "border-accent bg-accent/5" : ""}`}
      >
        {progress !== null ? (
          <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Uploading… {progress}%</p>
        ) : (
          <>
            <UploadCloud className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Drag & drop files here, or</p>
            <Button onClick={() => fileRef.current?.click()} className="bg-accent text-accent-foreground">Choose files</Button>
            <p className="text-xs text-muted-foreground">Images (JPG, PNG, WebP) up to 15 MB · Videos (MP4) up to 200 MB · PDF, Word, PowerPoint, Excel up to 60 MB</p>
          </>
        )}
        <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { handle(e.target.files); e.target.value = ""; }} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border bg-card p-1 text-sm">
          {(["all", "image", "video", "document"] as const).map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`rounded-md px-3 py-1.5 capitalize ${kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{k === "all" ? "All" : `${k}s`}</button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…" className="pl-9" />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {isLoading && <p className="col-span-full text-sm text-muted-foreground">Loading…</p>}
        {data?.map((m) => (
          <button key={m.id} onClick={() => { setDetail(m); setAlt(m.alt ?? ""); }} className="group overflow-hidden rounded-xl border bg-card text-left hover:border-accent">
            <div className="aspect-square bg-muted">
              {isImage(m.mime_type) ? <img src={m.file_url} alt={m.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />
                : <div className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground">{isVideo(m.mime_type) ? <Film className="h-8 w-8" /> : <FileText className="h-8 w-8" />}<span className="text-[10px] uppercase">{m.file_url.split(".").pop()}</span></div>}
            </div>
            <p className="truncate px-2 py-1.5 text-xs text-muted-foreground">{m.original_name}</p>
          </button>
        ))}
        {!isLoading && !data?.length && <p className="col-span-full text-sm text-muted-foreground">No files yet.</p>}
      </div>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="truncate pr-6">{detail?.original_name}</DialogTitle></DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="flex max-h-[50vh] items-center justify-center overflow-hidden rounded-lg bg-muted">
                {isImage(detail.mime_type) ? <img src={detail.file_url} alt="" className="max-h-[50vh] w-auto" />
                  : isVideo(detail.mime_type) ? <video src={detail.file_url} controls className="max-h-[50vh] w-full" />
                  : <FileText className="m-10 h-16 w-16 text-muted-foreground" />}
              </div>
              <p className="text-xs text-muted-foreground">{detail.mime_type} · {fmtBytes(detail.file_size)} · uploaded {new Date(detail.created_at).toLocaleString()}</p>
              {isImage(detail.mime_type) && (
                <div>
                  <Label>Description (alt text — helps blind visitors and Google)</Label>
                  <div className="mt-1 flex gap-2">
                    <Input value={alt} onChange={(e) => setAlt(e.target.value)} />
                    <Button variant="outline" onClick={async () => { await update({ data: { id: detail.id, alt } }); qc.invalidateQueries({ queryKey: ["media"] }); toast.success("Saved"); }}>Save</Button>
                  </div>
                </div>
              )}
              <div className="rounded-lg border p-3 text-sm">
                {usesLoading ? <p className="text-muted-foreground"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Checking where this file is used…</p>
                  : uses?.length ? (
                    <>
                      <p className="flex items-center gap-1.5 font-medium text-amber-700"><AlertTriangle className="h-4 w-4" /> Used in {uses.length} place{uses.length > 1 ? "s" : ""}:</p>
                      <ul className="mt-2 space-y-1">
                        {uses.map((u, i) => <li key={i}><span className="text-muted-foreground">{u.where}:</span> <Link to={u.link as never} className="text-accent hover:underline">{u.label || "(untitled)"}</Link>{u.trashed && <span className="text-xs text-muted-foreground"> (in Trash)</span>}</li>)}
                      </ul>
                    </>
                  ) : <p className="flex items-center gap-1.5 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Not used anywhere on the website — safe to delete.</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => { navigator.clipboard.writeText(window.location.origin + detail.file_url); toast.success("Link copied"); }}><Copy className="mr-2 h-4 w-4" /> Copy link</Button>
                <Button asChild variant="outline"><a href={detail.file_url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> Open</a></Button>
                <Button variant="outline" className="ml-auto text-destructive" onClick={() => del(detail)}><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

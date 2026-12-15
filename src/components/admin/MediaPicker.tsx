import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Check, FileText, Film, ImageIcon, Link2, Loader2, Search, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { listMedia } from "@/lib/admin.functions";
import { fmtBytes, isImage, isVideo, uploadFiles } from "./upload";

type Kind = "image" | "video" | "document" | "all";

const ACCEPT: Record<Kind, string> = {
  image: "image/jpeg,image/png,image/gif,image/webp,image/avif",
  video: "video/mp4,video/webm,video/quicktime",
  document: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip",
  all: "image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.mp3,.m4a,.wav",
};

export type PickedMedia = { url: string; mime: string | null; name: string | null; size: number | null; alt?: string | null };

/** WordPress-style "choose from library or upload" dialog. */
export function MediaPickerDialog({ open, onOpenChange, kind = "image", onPick }: {
  open: boolean; onOpenChange: (o: boolean) => void; kind?: Kind; onPick: (m: PickedMedia) => void;
}) {
  const fetchList = useServerFn(listMedia);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [selected, setSelected] = useState<PickedMedia | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, isLoading } = useQuery({ queryKey: ["media", kind, q], queryFn: () => fetchList({ data: { kind, q: q || undefined } }), enabled: open });

  async function handleFiles(files: FileList | File[] | null) {
    if (!files || !files.length) return;
    setBusy(0);
    try {
      const up = await uploadFiles(Array.from(files), { onProgress: setBusy });
      qc.invalidateQueries({ queryKey: ["media"] });
      toast.success(up.length > 1 ? `${up.length} files uploaded` : "Uploaded");
      if (up.length === 1) {
        const m = up[0];
        onPick({ url: m.file_url, mime: m.mime_type, name: m.original_name, size: m.file_size });
        onOpenChange(false);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col">
        <DialogHeader><DialogTitle>{kind === "image" ? "Choose an image" : kind === "video" ? "Choose a video" : kind === "document" ? "Choose a file" : "Media library"}</DialogTitle></DialogHeader>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition ${drag ? "border-accent bg-accent/5" : "border-border"}`}
        >
          {busy !== null ? (
            <div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Uploading… {busy}%</div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Drag files here, or</p>
              <Button type="button" onClick={() => fileRef.current?.click()} className="bg-accent text-accent-foreground"><Upload className="mr-2 h-4 w-4" /> Upload from your computer</Button>
              <p className="text-xs text-muted-foreground">Images up to 15 MB · videos up to 200 MB · documents up to 60 MB</p>
            </>
          )}
          <input ref={fileRef} type="file" multiple accept={ACCEPT[kind]} className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
        </div>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the library…" className="pl-9" />
        </div>
        <div className="mt-3 min-h-[200px] flex-1 overflow-y-auto">
          {isLoading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
          {!isLoading && !data?.length && <p className="p-6 text-sm text-muted-foreground">Nothing here yet — upload something above.</p>}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {data?.map((m) => {
              const sel = selected?.url === m.file_url;
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setSelected({ url: m.file_url, mime: m.mime_type, name: m.original_name, size: m.file_size, alt: m.alt })}
                  onDoubleClick={() => { onPick({ url: m.file_url, mime: m.mime_type, name: m.original_name, size: m.file_size, alt: m.alt }); onOpenChange(false); }}
                  className={`group relative overflow-hidden rounded-lg border bg-muted text-left ${sel ? "ring-2 ring-accent ring-offset-2" : ""}`}
                  title={m.original_name ?? ""}
                >
                  <div className="aspect-square">
                    {isImage(m.mime_type) ? <img src={m.file_url} alt={m.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />
                      : isVideo(m.mime_type) ? <div className="flex h-full items-center justify-center"><Film className="h-8 w-8 text-muted-foreground" /></div>
                      : <div className="flex h-full items-center justify-center"><FileText className="h-8 w-8 text-muted-foreground" /></div>}
                  </div>
                  <p className="truncate bg-card px-1.5 py-1 text-[11px] text-muted-foreground">{m.original_name}</p>
                  {sel && <span className="absolute right-1 top-1 rounded-full bg-accent p-0.5 text-white"><Check className="h-3 w-3" /></span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center justify-between border-t pt-3">
          <p className="truncate text-xs text-muted-foreground">{selected ? `${selected.name ?? ""} ${fmtBytes(selected.size)}` : "Click to select, double-click to insert."}</p>
          <div className="flex gap-2">
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="button" disabled={!selected} onClick={() => { if (selected) { onPick(selected); onOpenChange(false); } }}>Use selected</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** An image field: preview + "Choose image" + remove. */
export function ImageField({ value, onChange, label = "Choose image" }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  return (
    <div>
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => setOpen(true)} className="flex h-24 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted hover:border-accent">
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-muted-foreground" />}
        </button>
        <div className="flex flex-col gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{value ? "Change image" : label}</Button>
          {value && <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => onChange("")}><X className="mr-1 h-3.5 w-3.5" /> Remove</Button>}
          <button type="button" className="text-left text-xs text-muted-foreground hover:text-foreground" onClick={() => setShowUrl(!showUrl)}><Link2 className="mr-1 inline h-3 w-3" />Use a web address instead</button>
        </div>
      </div>
      {showUrl && <Input className="mt-2" placeholder="https://…" value={value} onChange={(e) => onChange(e.target.value)} />}
      <MediaPickerDialog open={open} onOpenChange={setOpen} kind="image" onPick={(m) => onChange(m.url)} />
    </div>
  );
}

/** A file field (PDF, slides…): shows the current file + "Choose / upload file". */
export function FileField({ value, onChange, onPicked, kind = "document" }: { value: string; onChange: (v: string) => void; onPicked?: (m: PickedMedia) => void; kind?: Kind }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {value ? (
        <a href={value} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-2 truncate rounded-md border bg-muted px-3 py-2 text-sm hover:border-accent">
          <FileText className="h-4 w-4 shrink-0 text-accent" /> <span className="truncate">{decodeURIComponent(value.split("/").pop() ?? value)}</span>
        </a>
      ) : <span className="text-sm text-muted-foreground">No file chosen</span>}
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Upload className="mr-1 h-3.5 w-3.5" /> {value ? "Replace" : "Choose / upload file"}</Button>
      {value && <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => onChange("")}>Remove</Button>}
      <MediaPickerDialog open={open} onOpenChange={setOpen} kind={kind} onPick={(m) => { onChange(m.url); onPicked?.(m); }} />
    </div>
  );
}

/** Video: paste a YouTube/Vimeo link, or upload / pick a video file. */
export function VideoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <Input placeholder="Paste a YouTube or Vimeo link…" value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        or <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Film className="mr-1 h-3.5 w-3.5" /> Upload / choose a video file</Button>
      </div>
      <p className="text-xs text-muted-foreground">Tip: for videos longer than a few minutes, upload to YouTube and paste the link — it loads faster for visitors.</p>
      <MediaPickerDialog open={open} onOpenChange={setOpen} kind="video" onPick={(m) => onChange(m.url)} />
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { downloadCounts } from "@/lib/engage.functions";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, UploadCloud } from "lucide-react";
import { CrudManager } from "@/components/admin/CrudManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { adminSave } from "@/lib/admin.functions";
import { fmtBytes, uploadFiles } from "@/components/admin/upload";

export const Route = createFileRoute("/_authenticated/admin/documents")({ component: DocumentsAdmin });

function BulkUpload() {
  const save = useServerFn(adminSave);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [year, setYear] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function go(files: FileList | null) {
    if (!files?.length) return;
    setProgress(0);
    try {
      const up = await uploadFiles(Array.from(files), { onProgress: setProgress });
      for (const f of up) {
        await save({
          data: {
            table: "documents",
            row: {
              title: f.original_name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim(),
              file_url: f.file_url, file_size: f.file_size, mime_type: f.mime_type,
              category: category || null, year: year ? Number(year) : null, published: true,
            },
          },
        });
      }
      toast.success(`${up.length} document${up.length > 1 ? "s" : ""} added. You can rename them below.`);
      qc.invalidateQueries({ queryKey: ["admin", "documents"] });
      setOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><UploadCloud className="mr-2 h-4 w-4" /> Upload many at once</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Upload several documents</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Category for all</Label><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Newspaper Articles" /></div>
              <div><Label>Year (optional)</Label><Input type="number" value={year} onChange={(e) => setYear(e.target.value)} /></div>
            </div>
            <button type="button" disabled={progress !== null} onClick={() => ref.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-sm text-muted-foreground hover:border-accent">
              {progress !== null ? <><Loader2 className="h-6 w-6 animate-spin" /> Uploading… {progress}%</> : <><FileText className="h-6 w-6" /> Click to choose PDFs, Word or PowerPoint files</>}
            </button>
            <input ref={ref} type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.zip" className="hidden" onChange={(e) => { go(e.target.files); e.target.value = ""; }} />
            <p className="text-xs text-muted-foreground">Titles are taken from the file names — you can edit them afterwards.</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DocumentsAdmin() {
  const [cat, setCat] = useState("all");
  const countsFn = useServerFn(downloadCounts);
  const { data: dl } = useQuery({ queryKey: ["download-counts"], queryFn: () => countsFn() });
  return (
    <CrudManager
      table="documents"
      title="Resources"
      singular="resource"
      description="Downloadable files shown on the Resources page (/resources). Use a category (e.g. Case Studies, Guides, Templates) to group them; any page can show one category with the 'Resource downloads' section."
      defaults={{ published: true }}
      headerExtra={<BulkUpload />}
      searchKeys={["title", "category", "description"]}
      filter={cat === "all" ? undefined : (r) => String(r.category ?? "") === cat}
      fields={[
        { name: "file_url", label: "File", type: "file", required: true, sizeField: "file_size", mimeField: "mime_type" },
        { name: "title", label: "Title", required: true },
        { name: "category", label: "Category", half: true, placeholder: "e.g. Case Studies" },
        { name: "year", label: "Year", type: "number", half: true },
        { name: "description", label: "Short description", type: "textarea" },
        { name: "tags", label: "Keywords (help people find it in search)", type: "tags" },
        { name: "gated", label: "Ask for name and email before download (collects leads — see Leads → Resource downloads)", type: "boolean" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <div className="min-w-0">
          <a href={String(r.file_url)} target="_blank" rel="noreferrer" className="block truncate font-semibold hover:text-accent">{String(r.title)}</a>
          <p className="text-xs text-muted-foreground">
            <button type="button" className="hover:text-accent hover:underline" onClick={() => setCat(String(r.category ?? ""))}>{String(r.category ?? "Uncategorised")}</button>
            {r.year ? ` · ${r.year}` : ""} {r.file_size ? `· ${fmtBytes(Number(r.file_size))}` : ""}
            {` · ${dl?.[String(r.file_url)] ?? 0} download${dl?.[String(r.file_url)] === 1 ? "" : "s"}`}
            {Boolean(r.gated) && <span className="text-sky-700"> · Asks for email</span>}
            {!r.published && <span className="text-amber-600"> · Hidden</span>}
            {cat !== "all" && <> · <button type="button" className="text-accent hover:underline" onClick={() => setCat("all")}>show all categories</button></>}
          </p>
        </div>
      )}
    />
  );
}

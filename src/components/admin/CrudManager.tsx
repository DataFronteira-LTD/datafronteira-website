import { useMemo, useState, useId } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminDelete, adminList, adminReorder, adminSave } from "@/lib/admin.functions";
import { AdminPage } from "./AdminSidebar";
import { FileField, ImageField, type PickedMedia } from "./MediaPicker";
import { RichTextEditor } from "./RichTextEditor";
import { linkPreview } from "@/lib/media-links.functions";
import { MediaLink } from "@/components/site/EmbedView";

export type CrudField = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "richtext" | "number" | "url" | "boolean" | "tags" | "image" | "file" | "datetime";
  required?: boolean;
  help?: string;
  placeholder?: string;
  /** For "file": also copy size/mime from the picked file into these columns. */
  sizeField?: string;
  mimeField?: string;
  /** For "file": which files the picker offers, and whether a web link can be pasted instead. */
  fileKind?: "image" | "video" | "document" | "all";
  allowUrl?: boolean;
  half?: boolean;
  /** For "url": a "Fill in from link" button that copies the page's title/summary/picture/site/date into these fields. */
  fill?: Partial<Record<"title" | "description" | "image" | "site" | "published", string>>;
  /** For "url": show how the link will appear (player or link card). */
  showPreview?: boolean;
};

function LinkTools({ f, value, onChange }: { f: CrudField; value: Row; onChange: (r: Row) => void }) {
  const preview = useServerFn(linkPreview);
  const [busy, setBusy] = useState(false);
  const url = String(value[f.name] ?? "").trim();
  async function fill() {
    setBusy(true);
    try {
      const p = await preview({ data: { url } });
      const next: Row = { ...value };
      const map = f.fill ?? {};
      const put = (key: keyof NonNullable<CrudField["fill"]>, v: string | null) => { const col = map[key]; if (col && v) next[col] = v; };
      put("title", p.title); put("description", p.description); put("image", p.image); put("site", p.site); put("published", p.published);
      onChange(next);
      toast.success("Details filled in from the page — check them before saving.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  }
  return (
    <div className="mt-2 space-y-2">
      {f.fill && <Button type="button" size="sm" variant="outline" disabled={busy || !/^https?:\/\//.test(url)} onClick={fill}>{busy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}Fill in details from the link</Button>}
      {f.showPreview && url && /^(https?:\/\/|\/uploads\/)/.test(url) && <div className="max-w-xl"><MediaLink url={url} title={String(value.title ?? "")} /></div>}
    </div>
  );
}

type Row = Record<string, unknown>;
type Table = "blog_posts" | "events" | "documents" | "publications" | "team_members" | "partners" | "case_studies" | "jobs" | "press_links";

function toLocalInput(v: unknown): string {
  if (!v) return "";
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CrudForm({ fields, value, onChange }: { fields: CrudField[]; value: Row; onChange: (r: Row) => void }) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {fields.map((f) => {
        const val = value[f.name];
        const str = val == null ? "" : String(val);
        const wrap = (child: React.ReactNode) => (
          <div key={f.name} className={f.half ? "" : "md:col-span-2"}>
            <Label>{f.label}{f.required ? " *" : ""}</Label>
            <div className="mt-1.5">{child}</div>
            {f.help && <p className="mt-1 text-xs text-muted-foreground">{f.help}</p>}
          </div>
        );
        switch (f.type) {
          case "boolean":
            return (
              <div key={f.name} className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5 md:col-span-2">
                <Label className="font-normal">{f.label}</Label>
                <Switch checked={Boolean(val)} onCheckedChange={(v) => set(f.name, v)} />
              </div>
            );
          case "textarea": return wrap(<Textarea rows={4} value={str} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />);
          case "richtext": return wrap(<RichTextEditor value={str} onChange={(v) => set(f.name, v)} />);
          case "image": return wrap(<ImageField value={str} onChange={(v) => set(f.name, v)} />);
          case "file":
            return wrap(
              <div className="space-y-2">
              <FileField
                kind={f.fileKind}
                value={str}
                onChange={(v) => set(f.name, v)}
                onPicked={(m: PickedMedia) => onChange({
                  ...value,
                  [f.name]: m.url,
                  ...(f.sizeField ? { [f.sizeField]: m.size } : {}),
                  ...(f.mimeField ? { [f.mimeField]: m.mime } : {}),
                  ...(!value.title && m.name ? { title: m.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") } : {}),
                })}
              />
              {f.allowUrl && <Input value={str} placeholder="…or paste a link (https://youtube.com/…)" onChange={(e) => set(f.name, e.target.value)} />}
              </div>,
            );
          case "datetime": return wrap(<Input type="datetime-local" value={toLocalInput(val)} onChange={(e) => set(f.name, e.target.value ? new Date(e.target.value).toISOString() : null)} />);
          case "number": return wrap(<Input type="number" value={str} onChange={(e) => set(f.name, e.target.value === "" ? null : Number(e.target.value))} />);
          case "tags": return wrap(<Input value={Array.isArray(val) ? (val as string[]).join(", ") : str} placeholder="tag one, tag two" onChange={(e) => set(f.name, e.target.value.split(",").map((t) => t.trim()).filter(Boolean))} />);
          default: return wrap(<>
            <Input type="text" value={str} placeholder={f.placeholder ?? (f.type === "url" ? "https://…" : undefined)} onChange={(e) => set(f.name, e.target.value)} />
            {(f.fill || f.showPreview) && <LinkTools f={f} value={value} onChange={onChange} />}
          </>);
        }
      })}
    </div>
  );
}

function SortRow({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-center gap-2 bg-card p-4 ${isDragging ? "relative z-10 shadow-lg" : ""}`}>
      <button className="cursor-grab touch-none text-muted-foreground" aria-label="Drag to reorder" {...attributes} {...listeners}><GripVertical className="h-4 w-4" /></button>
      {children}
    </div>
  );
}

export function CrudManager({ table, title, singular, description, fields, display, defaults = {}, sortable, searchKeys = ["title", "name"], headerExtra, filter }: {
  table: Table;
  title: string;
  singular: string;
  description?: React.ReactNode;
  fields: CrudField[];
  display: (row: Row) => React.ReactNode;
  defaults?: Row;
  sortable?: boolean;
  searchKeys?: string[];
  headerExtra?: React.ReactNode;
  filter?: (row: Row) => boolean;
}) {
  const list = useServerFn(adminList);
  const save = useServerFn(adminSave);
  const del = useServerFn(adminDelete);
  const reorder = useServerFn(adminReorder);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["admin", table], queryFn: () => list({ data: { table } }) });
  const [editing, setEditing] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const dndId = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const rows = useMemo(() => {
    const ql = q.toLowerCase().trim();
    return (data ?? []).filter((r) => (!filter || filter(r)) && (!ql || searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(ql))));
  }, [data, q, searchKeys, filter]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    for (const f of fields) if (f.required && (editing[f.name] == null || editing[f.name] === "")) return toast.error(`Please fill in "${f.label}".`);
    setBusy(true);
    try {
      const row: Row = {};
      for (const f of fields) if (f.name in editing) row[f.name] = editing[f.name];
      for (const k of ["file_size", "mime_type"]) if (k in editing) row[k] = editing[k];
      if (editing.id) row.id = editing.id;
      await save({ data: { table, row } });
      toast.success("Saved");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin", table] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: Row) {
    if (!confirm(`Move "${String(row.title ?? row.name ?? "this item")}" to the Trash? You can restore it from Trash within 30 days.`)) return;
    try {
      await del({ data: { table, id: String(row.id) } });
      toast.success("Moved to Trash");
      qc.invalidateQueries({ queryKey: ["admin", table] });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id || !data) return;
    const ids = data.map((r) => String(r.id));
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    qc.setQueryData(["admin", table], next.map((id) => data.find((r) => String(r.id) === id)));
    try {
      await reorder({ data: { table: table as "team_members", ids: next } });
    } catch (err) {
      toast.error((err as Error).message);
      qc.invalidateQueries({ queryKey: ["admin", table] });
    }
  }

  const actions = (row: Row) => (
    <div className="flex shrink-0 gap-2">
      <Button variant="outline" size="sm" onClick={() => setEditing({ ...row })}><Pencil className="h-4 w-4" /></Button>
      <Button variant="outline" size="sm" onClick={() => remove(row)}><Trash2 className="h-4 w-4" /></Button>
    </div>
  );

  return (
    <AdminPage
      title={title}
      description={description}
      actions={<><Button onClick={() => setEditing({ ...defaults })} className="bg-accent text-accent-foreground"><Plus className="mr-2 h-4 w-4" /> Add {singular}</Button>{headerExtra}</>}
    >
      {(data?.length ?? 0) > 8 && !sortable && (
        <div className="relative mb-4 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${title.toLowerCase()}…`} className="pl-9" />
        </div>
      )}
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading…</p>}
        {!isLoading && rows.length === 0 && <p className="p-6 text-muted-foreground">Nothing here yet. Click "Add {singular}" to create one.</p>}
        {sortable ? (
          <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={rows.map((r) => String(r.id))} strategy={verticalListSortingStrategy}>
              {rows.map((row) => (
                <SortRow key={String(row.id)} id={String(row.id)}>
                  <div className="min-w-0 flex-1">{display(row)}</div>
                  {actions(row)}
                </SortRow>
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          rows.map((row) => (
            <div key={String(row.id)} className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">{display(row)}</div>
              {actions(row)}
            </div>
          ))
        )}
      </div>
      {sortable && (data?.length ?? 0) > 1 && <p className="mt-2 text-xs text-muted-foreground">Drag <GripVertical className="inline h-3 w-3" /> to change the order shown on the website.</p>}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? `Edit ${singular}` : `Add ${singular}`}</DialogTitle></DialogHeader>
          {editing && (
            <form onSubmit={submit} className="space-y-6">
              <CrudForm fields={fields} value={editing} onChange={setEditing} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={busy} className="bg-primary text-primary-foreground">{busy ? "Saving…" : "Save"}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

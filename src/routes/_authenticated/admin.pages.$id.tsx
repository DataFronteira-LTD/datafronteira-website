import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState, useId } from "react";
import { toast } from "sonner";
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown, ArrowLeft, ArrowUp, ChevronLeft, Copy, ExternalLink, Eye, EyeOff, GripVertical, History, Laptop, Loader2, Monitor, Plus,
  Save, Settings2, Smartphone, Tablet, Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldsForm } from "@/components/admin/FieldEditor";
import { ImageField } from "@/components/admin/MediaPicker";
import { BLOCKS, BLOCK_MAP, newBlock, type Block } from "@/blocks/schema";
import { getPageAdmin, listPageRevisions, savePage } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/pages/$id")({ component: PageEditor });

type Meta = { title: string; slug: string; meta_description: string; og_image: string; published: boolean };
const DEVICES = { desktop: { w: "100%", icon: Monitor }, laptop: { w: "1100px", icon: Laptop }, tablet: { w: "780px", icon: Tablet }, mobile: { w: "390px", icon: Smartphone } } as const;

function blockSummary(b: Block): string {
  const p = b.props ?? {};
  for (const k of ["title", "eyebrow", "label", "quote", "leftTitle", "html", "body"]) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) return v.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  }
  return "";
}

function SortableBlockRow({ b, index, total, selected, onSelect, onMove, onToggle, onDuplicate, onDelete }: {
  b: Block; index: number; total: number; selected: boolean; onSelect: () => void; onMove: (d: -1 | 1) => void; onToggle: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: b.id });
  const def = BLOCK_MAP[b.type];
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-center gap-1 rounded-lg border bg-card px-1.5 py-2 ${selected ? "border-accent ring-1 ring-accent" : ""} ${isDragging ? "z-10 shadow-xl" : ""} ${b.hidden ? "opacity-50" : ""}`}
    >
      <button type="button" className="cursor-grab touch-none p-1 text-muted-foreground" aria-label="Drag to move" {...attributes} {...listeners}><GripVertical className="h-4 w-4" /></button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium">{def?.label ?? b.type}</span>
        <span className="block truncate text-xs text-muted-foreground">{blockSummary(b) || "—"}</span>
      </button>
      <div className="flex shrink-0 items-center opacity-70 group-hover:opacity-100">
        <button type="button" title="Move up" disabled={index === 0} onClick={() => onMove(-1)} className="rounded p-1 hover:bg-muted disabled:opacity-20"><ArrowUp className="h-3.5 w-3.5" /></button>
        <button type="button" title="Move down" disabled={index === total - 1} onClick={() => onMove(1)} className="rounded p-1 hover:bg-muted disabled:opacity-20"><ArrowDown className="h-3.5 w-3.5" /></button>
        <button type="button" title={b.hidden ? "Show on website" : "Hide from website"} onClick={onToggle} className="rounded p-1 hover:bg-muted">{b.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
        <button type="button" title="Duplicate" onClick={onDuplicate} className="rounded p-1 hover:bg-muted"><Copy className="h-3.5 w-3.5" /></button>
        <button type="button" title="Delete" onClick={onDelete} className="rounded p-1 hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

function AddBlockDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (type: string) => void }) {
  const cats = ["Headers", "Content", "Media", "Dynamic", "Forms"] as const;
  const catLabel: Record<string, string> = { Dynamic: "Automatic (pulls from other sections)" };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Add a section</DialogTitle></DialogHeader>
        {cats.map((c) => (
          <div key={c}>
            <p className="mb-2 mt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{catLabel[c] ?? c}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {BLOCKS.filter((b) => b.category === c).map((b) => (
                <button key={b.type} type="button" onClick={() => { onAdd(b.type); onOpenChange(false); }} className="rounded-lg border p-3 text-left transition hover:border-accent hover:bg-accent/5">
                  <span className="block text-sm font-semibold">{b.label}</span>
                  <span className="block text-xs text-muted-foreground">{b.description}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}

function PageEditor() {
  const { id } = Route.useParams();
  const fetchPage = useServerFn(getPageAdmin);
  const save = useServerFn(savePage);
  const fetchRevs = useServerFn(listPageRevisions);
  const qc = useQueryClient();
  const { data: page, isLoading, error } = useQuery({ queryKey: ["admin-page", id], queryFn: () => fetchPage({ data: { id } }), refetchOnMount: "always" });

  const [blocks, setBlocks] = useState<Block[]>([]);
  const [meta, setMeta] = useState<Meta>({ title: "", slug: "", meta_description: "", og_image: "", published: true });
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [revsOpen, setRevsOpen] = useState(false);
  const [device, setDevice] = useState<keyof typeof DEVICES>("desktop");
  const frame = useRef<HTMLIFrameElement>(null);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (page && loadedFor.current !== page.id) {
      loadedFor.current = page.id;
      setBlocks(page.blocks);
      setMeta({ title: page.title, slug: page.slug, meta_description: page.meta_description ?? "", og_image: page.og_image ?? "", published: page.published });
      setDirty(false);
    }
  }, [page]);

  // --- live preview wiring
  const post = useCallback((msg: unknown) => frame.current?.contentWindow?.postMessage(msg, window.location.origin), []);
  useEffect(() => { post({ type: "blocks", blocks }); }, [blocks, post]);
  useEffect(() => { post({ type: "select", selected }); }, [selected, post]);
  useEffect(() => {
    function onMsg(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === "ready") { post({ type: "blocks", blocks }); post({ type: "select", selected }); }
      if (e.data?.type === "selected") setSelected(e.data.id);
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [blocks, selected, post]);

  // --- unsaved-changes protection
  useBlocker({ shouldBlockFn: () => dirty && !confirm("You have unsaved changes. Leave without saving?"), enableBeforeUnload: () => dirty });

  const update = (next: Block[]) => { setBlocks(next); setDirty(true); };
  const updateMeta = (m: Partial<Meta>) => { setMeta((x) => ({ ...x, ...m })); setDirty(true); };
  const selectedBlock = useMemo(() => blocks.find((b) => b.id === selected) ?? null, [blocks, selected]);
  const dndId = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = blocks.findIndex((b) => b.id === e.active.id);
    const to = blocks.findIndex((b) => b.id === e.over!.id);
    update(arrayMove(blocks, from, to));
  }
  function addBlock(type: string) {
    const b = newBlock(type);
    const idx = selected ? blocks.findIndex((x) => x.id === selected) + 1 : blocks.length;
    const next = [...blocks];
    next.splice(idx, 0, b);
    update(next);
    setSelected(b.id);
  }
  function move(i: number, d: -1 | 1) { update(arrayMove(blocks, i, i + d)); }

  async function doSave(publish?: boolean) {
    setSaving(true);
    try {
      const published = publish ?? meta.published;
      const res = await save({ data: { id, slug: meta.slug, title: meta.title, meta_description: meta.meta_description || null, og_image: meta.og_image || null, published, blocks } });
      setMeta((m) => ({ ...m, published, slug: res.slug }));
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["admin-pages"] });
      toast.success(published ? "Saved — your changes are live." : "Saved as draft.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Ctrl/Cmd+S to save.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (!saving) doSave(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const revs = useQuery({ queryKey: ["page-revs", id], queryFn: () => fetchRevs({ data: { id } }), enabled: revsOpen });

  if (isLoading) return <div className="flex h-screen items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading page…</div>;
  if (error || !page) return <div className="p-8">Couldn't load this page. <Link to="/admin/pages" className="text-accent">Back to pages</Link></div>;

  const url = meta.slug === "home" ? "/" : `/${meta.slug}`;

  return (
    <div className="flex h-screen flex-col">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Button asChild variant="ghost" size="sm"><Link to="/admin/pages"><ArrowLeft className="mr-1 h-4 w-4" /> Pages</Link></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{meta.title || "Untitled"}</p>
          <p className="truncate text-xs text-muted-foreground">{url} · {meta.published ? <span className="text-emerald-600">Published</span> : <span className="text-amber-600">Draft</span>}{dirty && <span className="ml-1 text-accent">· unsaved changes</span>}</p>
        </div>
        <div className="hidden items-center rounded-md border p-0.5 md:flex">
          {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => {
            const I = DEVICES[d].icon;
            return <button key={d} title={d} onClick={() => setDevice(d)} className={`rounded p-1.5 ${device === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}><I className="h-4 w-4" /></button>;
          })}
        </div>
        <Button variant="outline" size="sm" onClick={() => setRevsOpen(true)}><History className="mr-1 h-4 w-4" /> History</Button>
        <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}><Settings2 className="mr-1 h-4 w-4" /> Page settings</Button>
        <Button asChild variant="outline" size="sm"><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" /> View</a></Button>
        {meta.published ? (
          <>
            <Button variant="outline" size="sm" disabled={saving} onClick={() => doSave(false)}>Unpublish</Button>
            <Button size="sm" disabled={saving} onClick={() => doSave(true)} className="bg-accent text-accent-foreground">{saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Save & publish</Button>
          </>
        ) : (
          <>
            <Button variant="outline" size="sm" disabled={saving} onClick={() => doSave(false)}><Save className="mr-1 h-4 w-4" /> Save draft</Button>
            <Button size="sm" disabled={saving} onClick={() => doSave(true)} className="bg-accent text-accent-foreground">{saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null} Publish</Button>
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Left panel: sections list or selected section form */}
        <div className="flex w-full shrink-0 flex-col border-r bg-muted/30 md:w-[400px]">
          {selectedBlock ? (
            <>
              <div className="flex items-center gap-2 border-b bg-card px-3 py-2.5">
                <Button variant="ghost" size="sm" onClick={() => setSelected(null)}><ChevronLeft className="mr-1 h-4 w-4" /> All sections</Button>
                <span className="truncate text-sm font-semibold">{BLOCK_MAP[selectedBlock.type]?.label}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <p className="mb-4 text-xs text-muted-foreground">{BLOCK_MAP[selectedBlock.type]?.description} Changes appear in the preview instantly — click <strong>Save</strong> when you're done.</p>
                <FieldsForm
                  fields={BLOCK_MAP[selectedBlock.type]?.fields ?? []}
                  value={selectedBlock.props}
                  onChange={(props) => update(blocks.map((b) => (b.id === selectedBlock.id ? { ...b, props } : b)))}
                />
                <div className="mt-6 flex items-center justify-between rounded-lg border bg-card px-3 py-2.5">
                  <Label className="font-normal">Show this section on the website</Label>
                  <Switch checked={!selectedBlock.hidden} onCheckedChange={(v) => update(blocks.map((b) => (b.id === selectedBlock.id ? { ...b, hidden: !v } : b)))} />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between border-b bg-card px-4 py-3">
                <p className="text-sm font-semibold">Sections ({blocks.length})</p>
                <Button size="sm" onClick={() => setAdding(true)} className="bg-accent text-accent-foreground"><Plus className="mr-1 h-4 w-4" /> Add section</Button>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                <p className="px-1 text-xs text-muted-foreground">Click a section to edit it. Drag <GripVertical className="inline h-3 w-3" /> to reorder.</p>
                <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                  <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                    {blocks.map((b, i) => (
                      <SortableBlockRow
                        key={b.id}
                        b={b}
                        index={i}
                        total={blocks.length}
                        selected={selected === b.id}
                        onSelect={() => setSelected(b.id)}
                        onMove={(d) => move(i, d)}
                        onToggle={() => update(blocks.map((x) => (x.id === b.id ? { ...x, hidden: !x.hidden } : x)))}
                        onDuplicate={() => { const copy = { ...JSON.parse(JSON.stringify(b)), id: Math.random().toString(36).slice(2, 10) }; const next = [...blocks]; next.splice(i + 1, 0, copy); update(next); }}
                        onDelete={() => { if (confirm(`Delete the "${BLOCK_MAP[b.type]?.label}" section?`)) { update(blocks.filter((x) => x.id !== b.id)); if (selected === b.id) setSelected(null); } }}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
                {blocks.length === 0 && <button onClick={() => setAdding(true)} className="w-full rounded-lg border-2 border-dashed p-8 text-sm text-muted-foreground hover:border-accent">+ Add your first section</button>}
              </div>
            </>
          )}
        </div>

        {/* Live preview */}
        <div className="hidden min-w-0 flex-1 justify-center overflow-hidden bg-neutral-200 md:flex">
          <iframe
            ref={frame}
            title="Live preview"
            src="/preview-frame"
            className="h-full border-0 bg-white shadow-xl transition-[width] duration-300"
            style={{ width: DEVICES[device].w }}
          />
        </div>
      </div>

      <AddBlockDialog open={adding} onOpenChange={setAdding} onAdd={addBlock} />

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Page settings</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Page title</Label><Input value={meta.title} onChange={(e) => updateMeta({ title: e.target.value })} /><p className="mt-1 text-xs text-muted-foreground">Shown in the browser tab and Google results.</p></div>
            <div>
              <Label>Web address</Label>
              <div className="flex items-center rounded-md border bg-muted/40 pl-3 text-sm text-muted-foreground">
                /<Input disabled={page.slug === "home"} className="border-0 bg-transparent pl-0.5 shadow-none focus-visible:ring-0" value={meta.slug} onChange={(e) => updateMeta({ slug: e.target.value })} />
              </div>
              {page.slug === "home" ? <p className="mt-1 text-xs text-muted-foreground">The home page address can't change.</p> : <p className="mt-1 text-xs text-amber-700">Changing this breaks old links to the page — update the menu too.</p>}
            </div>
            <div><Label>Description for Google & social sharing</Label><Textarea rows={3} maxLength={300} value={meta.meta_description} onChange={(e) => updateMeta({ meta_description: e.target.value })} /><p className="mt-1 text-xs text-muted-foreground">{meta.meta_description.length}/160 characters recommended.</p></div>
            <div><Label>Share image (when posted on WhatsApp, LinkedIn…)</Label><ImageField value={meta.og_image} onChange={(v) => updateMeta({ og_image: v })} /></div>
            <Button className="w-full" onClick={() => setSettingsOpen(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={revsOpen} onOpenChange={setRevsOpen}>
        <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>Page history</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Each save keeps a copy of how the page looked before. Restore one to load it into the editor, then click Save.</p>
          <div className="mt-2 divide-y rounded-lg border">
            {revs.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
            {revs.data?.length === 0 && <p className="p-4 text-sm text-muted-foreground">No earlier versions yet.</p>}
            {revs.data?.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{new Date(r.created_at).toLocaleString()}</p>
                  <p className="truncate text-xs text-muted-foreground">by {r.by} · {r.blocks.length} sections · {r.published ? "published" : "draft"}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => { setBlocks(r.blocks); setMeta((m) => ({ ...m, title: r.title })); setDirty(true); setSelected(null); setRevsOpen(false); toast.info("Older version loaded — click Save to keep it."); }}>Restore</Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

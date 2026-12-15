import { useState, useId } from "react";
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ICONS, type Field } from "@/blocks/schema";
import { ICON_COMPONENTS } from "@/blocks/icons";
import { ImageField, VideoField } from "./MediaPicker";
import { RichTextEditor } from "./RichTextEditor";

type Obj = Record<string, unknown>;

export function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const Current = ICON_COMPONENTS[value] ?? ICON_COMPONENTS.Circle;
  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(!open)}><Current className="mr-2 h-4 w-4" /> {value || "Choose icon"}</Button>
      {open && (
        <div className="mt-2 grid grid-cols-8 gap-1 rounded-lg border bg-card p-2">
          {ICONS.map((name) => {
            const I = ICON_COMPONENTS[name];
            return (
              <button key={name} type="button" title={name} onClick={() => { onChange(name); setOpen(false); }} className={`flex h-9 items-center justify-center rounded hover:bg-muted ${value === name ? "bg-accent text-accent-foreground hover:bg-accent" : ""}`}>
                <I className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FieldInput({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const str = value == null ? "" : String(value);
  switch (field.type) {
    case "text":
    case "url":
      return <Input value={str} placeholder={field.type === "url" ? "/page or https://…" : undefined} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return <Input type="number" value={str} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} className="w-32" />;
    case "textarea":
      return <Textarea rows={3} value={str} onChange={(e) => onChange(e.target.value)} />;
    case "richtext":
      return <RichTextEditor value={str} onChange={onChange} minHeight={120} />;
    case "image":
      return <ImageField value={str} onChange={onChange} />;
    case "video":
      return <VideoField value={str} onChange={onChange} />;
    case "boolean":
      return <Switch checked={Boolean(value)} onCheckedChange={onChange} />;
    case "icon":
      return <IconPicker value={str} onChange={onChange} />;
    case "select":
      return (
        <Select value={str || field.options?.[0]?.value} onValueChange={onChange}>
          <SelectTrigger className="w-60"><SelectValue /></SelectTrigger>
          <SelectContent>{field.options?.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
      );
    case "list":
      return <ListEditor field={field} value={Array.isArray(value) ? (value as Obj[]) : []} onChange={onChange} />;
  }
}

export function FieldRow({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  if (field.type === "boolean") {
    return (
      <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 px-3 py-2.5">
        <Label className="font-normal">{field.label}</Label>
        <FieldInput field={field} value={value} onChange={onChange} />
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label>{field.label}</Label>
      <FieldInput field={field} value={value} onChange={onChange} />
      {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
    </div>
  );
}

export function FieldsForm({ fields, value, onChange }: { fields: Field[]; value: Obj; onChange: (v: Obj) => void }) {
  return (
    <div className="space-y-4">
      {fields.map((f) => <FieldRow key={f.name} field={f} value={value[f.name]} onChange={(v) => onChange({ ...value, [f.name]: v })} />)}
    </div>
  );
}

// ---------------------------------------------------------------- repeatable lists (cards, stats…)
type Keyed = Obj & { __k: string };
const withKeys = (items: Obj[]): Keyed[] => items.map((it, i) => ({ ...it, __k: String(it.__k ?? `${i}-${Math.random().toString(36).slice(2, 7)}`) }));

function SortableItem({ id, title, open, onToggle, onDelete, onDuplicate, children }: {
  id: string; title: string; open: boolean; onToggle: () => void; onDelete: () => void; onDuplicate: () => void; children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`rounded-lg border bg-card ${isDragging ? "z-10 shadow-lg" : ""}`}>
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button type="button" className="cursor-grab touch-none p-1 text-muted-foreground" aria-label="Drag to reorder" {...attributes} {...listeners}><GripVertical className="h-4 w-4" /></button>
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-1 text-left text-sm">
          {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          <span className="truncate">{title}</span>
        </button>
        <button type="button" title="Duplicate" onClick={onDuplicate} className="rounded p-1 text-muted-foreground hover:bg-muted"><Copy className="h-3.5 w-3.5" /></button>
        <button type="button" title="Delete" onClick={onDelete} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      {open && <div className="border-t p-3">{children}</div>}
    </div>
  );
}

function ListEditor({ field, value, onChange }: { field: Field; value: Obj[]; onChange: (v: Obj[]) => void }) {
  const items = withKeys(value);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const dndId = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const sub = field.fields ?? [];
  const emit = (next: Keyed[]) => onChange(next);
  const titleOf = (it: Obj, i: number) => {
    for (const k of ["title", "label", "text", "value", "year", "caption", "tag", "name"]) if (it[k]) return String(it[k]).replace(/<[^>]+>/g, "").slice(0, 60);
    return `${field.itemLabel ?? "Item"} ${i + 1}`;
  };
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((x) => x.__k === e.active.id);
    const to = items.findIndex((x) => x.__k === e.over!.id);
    emit(arrayMove(items, from, to));
  }
  function add() {
    const blank: Keyed = { __k: Math.random().toString(36).slice(2, 9) };
    for (const f of sub) blank[f.name] = f.type === "boolean" ? false : "";
    emit([...items, blank]);
    setOpenKey(blank.__k);
  }
  return (
    <div className="space-y-2">
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((x) => x.__k)} strategy={verticalListSortingStrategy}>
          {items.map((it, i) => (
            <SortableItem
              key={it.__k}
              id={it.__k}
              title={titleOf(it, i)}
              open={openKey === it.__k}
              onToggle={() => setOpenKey(openKey === it.__k ? null : it.__k)}
              onDelete={() => { if (confirm(`Remove this ${field.itemLabel ?? "item"}?`)) emit(items.filter((x) => x.__k !== it.__k)); }}
              onDuplicate={() => { const copy = { ...it, __k: Math.random().toString(36).slice(2, 9) }; const next = [...items]; next.splice(i + 1, 0, copy); emit(next); }}
            >
              <FieldsForm fields={sub} value={it} onChange={(v) => emit(items.map((x) => (x.__k === it.__k ? (v as Keyed) : x)))} />
            </SortableItem>
          ))}
        </SortableContext>
      </DndContext>
      <Button type="button" variant="outline" size="sm" onClick={add}><Plus className="mr-1 h-3.5 w-3.5" /> Add {field.itemLabel ?? "item"}</Button>
    </div>
  );
}

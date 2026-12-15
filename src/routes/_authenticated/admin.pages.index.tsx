import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, FileText, Home, Pencil, Plus, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deletePage, getPageAdmin, listPages, savePage } from "@/lib/admin.functions";
import { slugify } from "@/lib/slug";
import { newBlock } from "@/blocks/schema";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/pages/")({ component: PagesList });

const TEMPLATES = [
  { key: "standard", label: "Standard page", desc: "Navy header + a text section." },
  { key: "landing", label: "Landing page", desc: "Header, intro, icon cards and a call to action." },
  { key: "blank", label: "Blank page", desc: "Start with nothing and add sections yourself." },
] as const;

function PagesList() {
  const list = useServerFn(listPages);
  const save = useServerFn(savePage);
  const get = useServerFn(getPageAdmin);
  const del = useServerFn(deletePage);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["admin-pages"], queryFn: () => list() });
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tpl, setTpl] = useState<string>("standard");
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const header = { ...newBlock("pageHeader"), props: { ...newBlock("pageHeader").props, title, eyebrow: "" } };
      const blocks =
        tpl === "blank" ? [] :
        tpl === "standard" ? [header, newBlock("richText")] :
        [header, newBlock("introSplit"), newBlock("featureCards"), newBlock("cta")];
      const res = await save({ data: { title, slug: slug || slugify(title), published: false, blocks } });
      toast.success("Page created as a draft");
      qc.invalidateQueries({ queryKey: ["admin-pages"] });
      navigate({ to: "/admin/pages/$id", params: { id: res.id } });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function duplicate(id: string) {
    try {
      const p = await get({ data: { id } });
      const res = await save({ data: { title: `${p.title} (copy)`, slug: `${p.slug === "home" ? "home" : p.slug}-copy`, published: false, blocks: p.blocks, meta_description: p.meta_description } });
      toast.success("Copied — the copy is a draft");
      qc.invalidateQueries({ queryKey: ["admin-pages"] });
      navigate({ to: "/admin/pages/$id", params: { id: res.id } });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function remove(id: string, t: string) {
    if (!confirm(`Move the page "${t}" to the Trash? It disappears from the website, and you can restore it from Trash within 30 days.`)) return;
    try {
      await del({ data: { id } });
      toast.success("Moved to Trash");
      qc.invalidateQueries({ queryKey: ["admin-pages"] });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <AdminPage
      title="Pages"
      description="Every page on the website. Click a page to edit its text, images and layout."
      actions={<Button onClick={() => { setTitle(""); setSlug(""); setSlugTouched(false); setTpl("standard"); setOpen(true); }} className="bg-accent text-accent-foreground"><Plus className="mr-2 h-4 w-4" /> New page</Button>}
    >
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {data?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
            <Link to="/admin/pages/$id" params={{ id: p.id }} className="flex min-w-0 items-center gap-3">
              <span className="rounded-lg bg-accent/10 p-2.5 text-accent">{p.slug === "home" ? <Home className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold hover:text-accent">{p.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {p.slug === "home" ? "/" : `/${p.slug}`} · {p.published ? <span className="text-emerald-600">Published</span> : <span className="text-amber-600">Draft</span>} · edited {new Date(p.updated_at).toLocaleDateString()}
                </span>
              </span>
            </Link>
            <div className="flex shrink-0 gap-2">
              <Button asChild size="sm" className="bg-primary text-primary-foreground"><Link to="/admin/pages/$id" params={{ id: p.id }}><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Link></Button>
              <Button asChild size="sm" variant="outline" title="View"><a href={p.slug === "home" ? "/" : `/${p.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a></Button>
              <Button size="sm" variant="outline" title="Duplicate" onClick={() => duplicate(p.id)}><Copy className="h-3.5 w-3.5" /></Button>
              {isAdmin && p.slug !== "home" && <Button size="sm" variant="outline" title="Delete" onClick={() => remove(p.id, p.title)}><Trash2 className="h-3.5 w-3.5" /></Button>}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New page</DialogTitle></DialogHeader>
          <form onSubmit={create} className="space-y-4">
            <div><Label>Page title</Label><Input required value={title} onChange={(e) => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} placeholder="e.g. Consultancy Services" /></div>
            <div>
              <Label>Web address</Label>
              <div className="flex items-center rounded-md border bg-muted/40 pl-3 text-sm text-muted-foreground">
                datafronteira.com/<Input className="border-0 bg-transparent pl-0.5 shadow-none focus-visible:ring-0" value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} placeholder="consultancy-services" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Use a slash for sub-pages, e.g. <code>what-we-do/training</code>.</p>
            </div>
            <div className="space-y-2">
              <Label>Start from</Label>
              {TEMPLATES.map((t) => (
                <label key={t.key} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${tpl === t.key ? "border-accent bg-accent/5" : ""}`}>
                  <input type="radio" name="tpl" checked={tpl === t.key} onChange={() => setTpl(t.key)} className="mt-1" />
                  <span><span className="block text-sm font-semibold">{t.label}</span><span className="block text-xs text-muted-foreground">{t.desc}</span></span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">New pages start as drafts. To show a page in the top menu, add it under <strong>Menus</strong>.</p>
            <Button type="submit" disabled={busy || !title} className="w-full">{busy ? "Creating…" : "Create page"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

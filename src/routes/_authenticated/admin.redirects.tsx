import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteRedirect, listRedirects, saveRedirect, type RedirectRow } from "@/lib/system.functions";
import { ignoreNotFound, listNotFound } from "@/lib/insights.functions";

export const Route = createFileRoute("/_authenticated/admin/redirects")({ component: Redirects });

type Form = { id?: string; from_path: string; to_url: string; code: 301 | 302 };

function Redirects() {
  const list = useServerFn(listRedirects);
  const save = useServerFn(saveRedirect);
  const del = useServerFn(deleteRedirect);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["redirects"], queryFn: () => list() });
  const [form, setForm] = useState<Form | null>(null);
  const [q, setQ] = useState("");
  const rows = useMemo(() => (data ?? []).filter((r) => !q || (r.from_path + " " + r.to_url).toLowerCase().includes(q.toLowerCase())), [data, q]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    try {
      await save({ data: form });
      toast.success("Saved");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["redirects"] });
      qc.invalidateQueries({ queryKey: ["not-found"] });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function remove(r: RedirectRow) {
    if (!confirm(`Remove the redirect for "${r.from_path}"? Visitors using that old link will see "page not found".`)) return;
    try {
      await del({ data: { id: r.id } });
      qc.invalidateQueries({ queryKey: ["redirects"] });
      toast.success("Removed");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <AdminPage
      title="Redirects"
      description="Forward old web addresses (for example links to the previous website that are still on Google or in old emails) to the right page. A redirect only applies when nothing else exists at that address."
      actions={<Button className="bg-accent text-accent-foreground" onClick={() => setForm({ from_path: "", to_url: "", code: 301 })}><Plus className="mr-2 h-4 w-4" /> Add redirect</Button>}
    >
      <MissingPages onCreate={(path) => setForm({ from_path: path, to_url: "", code: 301 })} />
      {(data?.length ?? 0) > 8 && (
        <div className="relative mb-4 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search redirects…" className="pl-9" />
        </div>
      )}
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !rows.length && <p className="p-6 text-muted-foreground">No redirects yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-mono">
                <span className="break-all">{r.from_path}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="break-all text-accent">{r.to_url}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.code === 302 ? "Temporary" : "Permanent"} · used {r.hits} time{r.hits === 1 ? "" : "s"}{r.last_hit_at ? `, last ${new Date(r.last_hit_at).toLocaleDateString()}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" aria-label={`Edit redirect ${r.from_path}`} title="Edit" onClick={() => setForm({ id: r.id, from_path: r.from_path, to_url: r.to_url, code: r.code === 302 ? 302 : 301 })}><Pencil className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" aria-label={`Remove redirect ${r.from_path}`} title="Remove" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form?.id ? "Edit redirect" : "Add redirect"}</DialogTitle></DialogHeader>
          {form && (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label>Old address</Label>
                <Input value={form.from_path} onChange={(e) => setForm({ ...form, from_path: e.target.value })} placeholder="/about-us" required />
                <p className="mt-1 text-xs text-muted-foreground">The part after the domain, e.g. <code>/about-us</code>. You can also paste the full old link.</p>
              </div>
              <div>
                <Label>Send visitors to</Label>
                <Input value={form.to_url} onChange={(e) => setForm({ ...form, to_url: e.target.value })} placeholder="/about" required />
                <p className="mt-1 text-xs text-muted-foreground">A page on this site (<code>/about</code>) or a full link (<code>https://…</code>).</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.code === 302} onChange={(e) => setForm({ ...form, code: e.target.checked ? 302 : 301 })} />
                Temporary (leave unticked for a permanent move — better for Google)
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancel</Button>
                <Button type="submit">Save</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function MissingPages({ onCreate }: { onCreate: (path: string) => void }) {
  const list = useServerFn(listNotFound);
  const ignore = useServerFn(ignoreNotFound);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["not-found"], queryFn: () => list() });
  if (!data?.length) return null;
  return (
    <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
      <h2 className="font-semibold">Missing pages visitors tried to open</h2>
      <p className="mt-1 text-sm text-muted-foreground">These addresses show “page not found”. Usually they're old links or typos — create a redirect to send visitors to the right page, or ignore the ones that don't matter.</p>
      <div className="mt-3 divide-y rounded-xl border bg-card">
        {data.slice(0, 50).map((r) => (
          <div key={r.path} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-mono">{r.path}</p>
              <p className="text-xs text-muted-foreground">{r.hits} visit{r.hits === 1 ? "" : "s"} · last {new Date(r.last_seen).toLocaleDateString()}{r.referrer ? ` · from ${r.referrer.slice(0, 80)}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => onCreate(r.path)}>Create redirect</Button>
              <Button size="sm" variant="ghost" onClick={async () => { await ignore({ data: { path: r.path } }); qc.invalidateQueries({ queryKey: ["not-found"] }); }}>Ignore</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

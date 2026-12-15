import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminDelete, adminList } from "@/lib/admin.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/posts/")({ component: PostsList });

function PostsList() {
  const list = useServerFn(adminList);
  const del = useServerFn(adminDelete);
  const qc = useQueryClient();
  const { isEditor } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["admin", "blog_posts"], queryFn: () => list({ data: { table: "blog_posts" } }) });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "published" | "draft">("all");
  const rows = useMemo(() => (data ?? []).filter((r) => {
    if (status === "published" && !r.published) return false;
    if (status === "draft" && r.published) return false;
    return !q || String(r.title).toLowerCase().includes(q.toLowerCase());
  }), [data, q, status]);

  async function remove(id: string, title: string) {
    if (!confirm(`Move "${title}" to the Trash? You can restore it from Trash within 30 days.`)) return;
    try {
      await del({ data: { table: "blog_posts", id } });
      toast.success("Moved to Trash");
      qc.invalidateQueries({ queryKey: ["admin", "blog_posts"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <AdminPage title="Blog Posts" description="News, insights and articles." actions={<Button asChild className="bg-accent text-accent-foreground"><Link to="/admin/posts/$id" params={{ id: "new" }}><Plus className="mr-2 h-4 w-4" /> Write a new post</Link></Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts…" className="pl-9" />
        </div>
        <div className="inline-flex rounded-lg border bg-card p-1 text-sm">
          {(["all", "published", "draft"] as const).map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`rounded-md px-3 py-1.5 capitalize ${status === s ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{s === "draft" ? "Drafts" : s}</button>
          ))}
        </div>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && rows.length === 0 && <p className="p-6 text-muted-foreground">No posts here yet.</p>}
        {rows.map((r) => (
          <div key={String(r.id)} className="flex items-center justify-between gap-4 p-4">
            <Link to="/admin/posts/$id" params={{ id: String(r.id) }} className="flex min-w-0 items-center gap-3">
              {r.cover_image ? <img src={String(r.cover_image)} alt="" className="h-12 w-16 shrink-0 rounded object-cover" /> : <div className="h-12 w-16 shrink-0 rounded bg-muted" />}
              <div className="min-w-0">
                <p className="truncate font-semibold hover:text-accent">{String(r.title)}</p>
                <p className="text-xs text-muted-foreground">{r.published && r.published_at && new Date(String(r.published_at)).getTime() > Date.now() ? <span className="text-sky-700">Scheduled</span> : r.published ? <span className="text-emerald-600">Published</span> : <span className="text-amber-600">Draft</span>} · {new Date(String(r.published_at ?? r.created_at)).toLocaleDateString()}{r.author_name ? ` · ${r.author_name}` : ""}</p>
              </div>
            </Link>
            <div className="flex shrink-0 gap-2">
              <Button asChild size="sm" variant="outline"><Link to="/admin/posts/$id" params={{ id: String(r.id) }}><Pencil className="h-4 w-4" /></Link></Button>
              <Button asChild size="sm" variant="outline"><a href={`/blog/${r.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
              {isEditor && <Button size="sm" variant="outline" onClick={() => remove(String(r.id), String(r.title))}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}

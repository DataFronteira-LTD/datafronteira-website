import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { emptyTrash, listTrash, purgeTrash, restoreTrash } from "@/lib/trash.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/trash")({ component: TrashPage });

function TrashPage() {
  const list = useServerFn(listTrash);
  const restore = useServerFn(restoreTrash);
  const purge = useServerFn(purgeTrash);
  const empty = useServerFn(emptyTrash);
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["trash"], queryFn: () => list() });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["trash"] });
    qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["admin-pages"] });
  };
  const run = async (p: Promise<unknown>, ok: string) => {
    try { await p; toast.success(ok); refresh(); } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <AdminPage
      title="Trash"
      description="Deleted pages, posts, events, documents, publications, team members and partners. Restore anything within 30 days — after that it is removed for good."
      actions={isAdmin && (data?.length ?? 0) > 0 ? (
        <Button variant="outline" className="text-destructive" onClick={() => { if (confirm(`Permanently delete all ${data!.length} items in the Trash? This can't be undone.`)) run(empty(), "Trash emptied"); }}>
          <Trash2 className="mr-2 h-4 w-4" /> Empty Trash
        </Button>
      ) : undefined}
    >
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !data?.length && <p className="p-6 text-muted-foreground">The Trash is empty.</p>}
        {data?.map((r) => (
          <div key={`${r.kind}:${r.id}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate font-semibold">{r.title || "(untitled)"}</p>
              <p className="text-xs text-muted-foreground">
                <span className="mr-2 rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/70">{r.kindLabel}</span>
                Deleted {new Date(r.deleted_at).toLocaleString()} · removed for good on {new Date(r.purge_at).toLocaleDateString()}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => run(restore({ data: { kind: r.kind, id: r.id } }), "Restored")}><RotateCcw className="mr-1 h-4 w-4" /> Restore</Button>
              {isAdmin && (
                <Button size="sm" variant="outline" className="text-destructive" onClick={() => { if (confirm(`Permanently delete "${r.title}"? This can't be undone.`)) run(purge({ data: { kind: r.kind, id: r.id } }), "Deleted permanently"); }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}

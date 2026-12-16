import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { saveCsv } from "@/components/admin/csv";
import { deleteSignup, exportSignupsCsv, signupEntries, signupLists } from "@/lib/engage.functions";

export const Route = createFileRoute("/_authenticated/admin/signups")({ component: Signups });

function Signups() {
  const lists = useServerFn(signupLists);
  const entries = useServerFn(signupEntries);
  const del = useServerFn(deleteSignup);
  const exportCsv = useServerFn(exportSignupsCsv);
  const qc = useQueryClient();
  const { data: all, isLoading } = useQuery({ queryKey: ["signup-lists"], queryFn: () => lists() });
  const [list, setList] = useState<string | null>(null);
  useEffect(() => { if (!list && all?.length) setList(all[0].list); }, [all, list]);
  const { data: rows } = useQuery({ queryKey: ["signups", list], queryFn: () => entries({ data: { list: list! } }), enabled: !!list });

  return (
    <AdminPage title="Sign-up lists" description="Waitlists and interest lists collected by “Sign-up list / waitlist” sections on your pages. Add that section to any page (Pages → Add section → Forms) and give the list a name."
      actions={list ? <Button variant="outline" onClick={async () => { try { saveCsv(await exportCsv({ data: { list } }), `signups-${list.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`); } catch (e) { toast.error((e as Error).message); } }}><Download className="mr-2 h-4 w-4" /> Export (CSV)</Button> : undefined}>
      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {!isLoading && !all?.length && <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">No sign-ups yet.</div>}
      {!!all?.length && (
        <div className="grid gap-6 md:grid-cols-[240px_1fr]">
          <nav className="space-y-1" aria-label="Lists">
            {all.map((l) => (
              <button key={l.list} onClick={() => setList(l.list)} aria-pressed={list === l.list} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${list === l.list ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                <span className="truncate">{l.list}</span><span className="ml-2 shrink-0 text-xs opacity-80">{l.n}</span>
              </button>
            ))}
          </nav>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Signed up</th><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Organisation</th><th className="p-3" /></tr></thead>
              <tbody className="divide-y">
                {(rows ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap p-3">{new Date(r.created_at).toLocaleDateString()}</td>
                    <td className="p-3">{r.name}</td>
                    <td className="p-3"><a className="text-accent underline" href={`mailto:${r.email}`}>{r.email}</a></td>
                    <td className="p-3">{r.organization}</td>
                    <td className="p-3 text-right"><button aria-label={`Remove ${r.name}`} onClick={async () => { if (!confirm(`Remove ${r.email} from this list?`)) return; await del({ data: { id: r.id } }); qc.invalidateQueries({ queryKey: ["signups"] }); qc.invalidateQueries({ queryKey: ["signup-lists"] }); }}><Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminPage>
  );
}

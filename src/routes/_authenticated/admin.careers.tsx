import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Briefcase, Download, FileText, Search, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveCsv } from "@/components/admin/csv";
import { APP_STATUSES, deleteApplication, exportApplicationsCsv, listApplications, updateApplication, type Application } from "@/lib/growth.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/careers")({ component: Careers });

const LABEL: Record<Application["status"], { l: string; cls: string }> = {
  new: { l: "New", cls: "bg-accent/10 text-accent" },
  shortlisted: { l: "Shortlisted", cls: "bg-sky-100 text-sky-800" },
  interview: { l: "Interview", cls: "bg-violet-100 text-violet-800" },
  offer: { l: "Offer made", cls: "bg-amber-100 text-amber-800" },
  hired: { l: "Hired", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { l: "Not selected", cls: "bg-muted text-muted-foreground" },
};

function Careers() {
  const list = useServerFn(listApplications);
  const exportCsv = useServerFn(exportApplicationsCsv);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["applications"], queryFn: () => list() });
  const [status, setStatus] = useState<Application["status"] | "all" | "active">("active");
  const [job, setJob] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const apps = data ?? [];
  const jobs = useMemo(() => Array.from(new Map(apps.map((a) => [a.job_id, a.job_title ?? "(deleted job)"])).entries()), [apps]);
  const rows = apps.filter((a) => (status === "all" || (status === "active" ? !["hired", "rejected"].includes(a.status) : a.status === status))
    && (job === "all" || a.job_id === job) && (!q || `${a.name} ${a.email} ${a.cover_letter ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const refresh = () => { qc.invalidateQueries({ queryKey: ["applications"] }); qc.invalidateQueries({ queryKey: ["dashboard-insights"] }); };

  return (
    <AdminPage title="Careers" description="Applications sent through the job pages on the website. CVs are stored privately — only signed-in editors and admins can download them."
      actions={<>
        <Button asChild className="bg-accent text-accent-foreground"><Link to={"/admin/jobs" as never}><Briefcase className="mr-2 h-4 w-4" /> Job openings</Link></Button>
        <Button variant="outline" onClick={async () => { try { saveCsv(await exportCsv(), "applications"); } catch (e) { toast.error((e as Error).message); } }}><Download className="mr-2 h-4 w-4" /> Export (CSV)</Button>
      </>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([["active", "In progress"], ["all", "All"], ...APP_STATUSES.map((s) => [s, LABEL[s].l])] as [string, string][]).map(([v, l]) => (
          <button key={v} onClick={() => setStatus(v as typeof status)} aria-pressed={status === v} className={`rounded-full border px-3 py-1 text-sm ${status === v ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"}`}>{l}</button>
        ))}
        {jobs.length > 1 && (
          <select value={job} onChange={(e) => setJob(e.target.value)} className="h-9 rounded-md border bg-card px-2 text-sm" aria-label="Job">
            <option value="all">All jobs</option>{jobs.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
          </select>
        )}
        <div className="relative ml-auto w-full max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search applicants" className="pl-9" /></div>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !rows.length && <p className="p-6 text-muted-foreground">{apps.length ? "No applications match." : <>No applications yet. Add an opening under <Link to={"/admin/jobs" as never} className="text-accent underline">Job openings</Link> — it appears on the /careers page.</>}</p>}
        {rows.map((a) => <AppRow key={a.id} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} refresh={refresh} />)}
      </div>
    </AdminPage>
  );
}

function AppRow({ a, open, onToggle, refresh }: { a: Application; open: boolean; onToggle: () => void; refresh: () => void }) {
  const update = useServerFn(updateApplication);
  const del = useServerFn(deleteApplication);
  const { isAdmin } = useAuth();
  const [notes, setNotes] = useState(a.notes ?? "");
  useEffect(() => setNotes(a.notes ?? ""), [a.notes]);
  return (
    <div>
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{a.name} <span className="font-normal text-muted-foreground">— {a.job_title ?? "(deleted job)"}</span></p>
          <p className="truncate text-sm text-muted-foreground">{a.email}{a.phone ? ` · ${a.phone}` : ""}</p>
        </div>
        {a.has_cv && <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Has CV" />}
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${LABEL[a.status].cls}`}>{LABEL[a.status].l}</span>
        <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{new Date(a.created_at).toLocaleDateString()}</span>
      </button>
      {open && (
        <div className="grid gap-6 border-t bg-background p-4 lg:grid-cols-[1fr_280px]">
          <div className="space-y-3 text-sm">
            <p><a href={`mailto:${a.email}`} className="text-accent underline">{a.email}</a>{a.phone && <> · <a href={`tel:${a.phone}`} className="underline">{a.phone}</a></>}{a.linkedin && <> · <a href={a.linkedin} target="_blank" rel="noreferrer" className="text-accent underline">LinkedIn / portfolio</a></>}</p>
            {a.cover_letter ? <p className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3">{a.cover_letter}</p> : <p className="text-muted-foreground">No cover letter.</p>}
            {a.has_cv ? <Button asChild size="sm" variant="outline"><a href={`/api/admin/cv/${a.id}`}><Download className="mr-1 h-4 w-4" /> Download CV{a.cv_name ? ` (${a.cv_name})` : ""}</a></Button> : <p className="text-muted-foreground">No CV attached.</p>}
          </div>
          <aside className="space-y-4">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Status</p>
              <div className="flex flex-wrap gap-1.5">
                {APP_STATUSES.map((s) => <button key={s} aria-pressed={a.status === s} onClick={async () => { await update({ data: { id: a.id, status: s } }); refresh(); }} className={`rounded-full border px-2.5 py-1 text-xs ${a.status === s ? `${LABEL[s].cls} border-transparent font-semibold` : "hover:border-primary"}`}>{LABEL[s].l}</button>)}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Private notes</p>
              <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={async () => { if (notes !== (a.notes ?? "")) { await update({ data: { id: a.id, notes } }); toast.success("Notes saved"); refresh(); } }} placeholder="Interview feedback, next steps…" />
            </div>
            {isAdmin && <Button size="sm" variant="outline" onClick={async () => { if (!confirm(`Delete ${a.name}'s application and CV for good?`)) return; await del({ data: { id: a.id } }); toast.success("Deleted"); refresh(); }}><Trash2 className="mr-1 h-4 w-4" /> Delete application</Button>}
          </aside>
        </div>
      )}
    </div>
  );
}

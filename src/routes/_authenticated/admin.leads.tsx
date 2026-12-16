import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Download, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveCsv } from "@/components/admin/csv";
import { deleteResourceLead, exportLeadsCsv, exportResourceLeadsCsv, LEAD_STAGES, listLeads, listResourceLeads, updateLead, type Lead } from "@/lib/growth.functions";

export const Route = createFileRoute("/_authenticated/admin/leads")({ component: Leads });

const STAGE: Record<Lead["lead_stage"], { l: string; cls: string }> = {
  new: { l: "New", cls: "border-t-accent" },
  contacted: { l: "Contacted", cls: "border-t-sky-500" },
  proposal: { l: "Proposal sent", cls: "border-t-amber-500" },
  won: { l: "Won", cls: "border-t-emerald-500" },
  lost: { l: "Lost", cls: "border-t-muted-foreground" },
};
const today = () => new Date().toISOString().slice(0, 10);

function Leads() {
  const [tab, setTab] = useState<"pipeline" | "downloads">("pipeline");
  const exportLeads = useServerFn(exportLeadsCsv);
  const exportDl = useServerFn(exportResourceLeadsCsv);
  return (
    <AdminPage wide title="Leads"
      description="Potential clients. Turn a website message into a lead from Messages (“Track as a sales lead”), then move it along as the conversation progresses. People who downloaded a resource are listed under Resource downloads."
      actions={<Button variant="outline" onClick={async () => { try { saveCsv(tab === "pipeline" ? await exportLeads() : await exportDl(), tab === "pipeline" ? "leads" : "resource-downloads"); } catch (e) { toast.error((e as Error).message); } }}><Download className="mr-2 h-4 w-4" /> Export (CSV)</Button>}>
      <div className="mb-5 inline-flex rounded-lg border bg-card p-1">
        {([["pipeline", "Pipeline"], ["downloads", "Resource downloads"]] as const).map(([v, l]) => (
          <button key={v} onClick={() => setTab(v)} aria-pressed={tab === v} className={`rounded-md px-4 py-1.5 text-sm ${tab === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      {tab === "pipeline" ? <Pipeline /> : <Downloads />}
    </AdminPage>
  );
}

function Pipeline() {
  const list = useServerFn(listLeads);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["leads"], queryFn: () => list() });
  const [editing, setEditing] = useState<Lead | null>(null);
  const leads = data ?? [];
  const due = leads.filter((l) => l.follow_up_on && l.follow_up_on <= today() && l.lead_stage !== "won" && l.lead_stage !== "lost");
  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!leads.length) return (
    <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
      No leads yet. Open a message in <Link to={"/admin/messages" as never} className="text-accent underline">Messages</Link> and click “Track as a sales lead”.
    </div>
  );
  return (
    <>
      {due.length > 0 && <p className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><CalendarClock className="h-4 w-4" /> {due.length} follow-up{due.length === 1 ? " is" : "s are"} due today or overdue.</p>}
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {LEAD_STAGES.map((s) => {
          const col = leads.filter((l) => l.lead_stage === s);
          return (
            <section key={s} className={`rounded-xl border border-t-4 bg-muted/30 p-2 ${STAGE[s].cls}`} aria-label={STAGE[s].l}>
              <h2 className="px-2 py-1.5 text-sm font-semibold">{STAGE[s].l} <span className="font-normal text-muted-foreground">({col.length})</span></h2>
              <div className="space-y-2">
                {col.map((l) => {
                  const late = l.follow_up_on && l.follow_up_on <= today() && s !== "won" && s !== "lost";
                  return (
                    <button key={l.id} onClick={() => setEditing(l)} className="block w-full rounded-lg border bg-card p-3 text-left text-sm shadow-sm transition hover:border-primary">
                      <p className="font-semibold">{l.name}</p>
                      {l.company && <p className="text-xs text-muted-foreground">{l.company}</p>}
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{l.subject || l.message}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {l.lead_value && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">{l.lead_value}</span>}
                        {l.follow_up_on && <span className={`rounded px-1.5 py-0.5 ${late ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground"}`}>Follow up {new Date(l.follow_up_on + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {editing && <EditLead lead={editing} onClose={() => setEditing(null)} onSaved={() => { qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["dashboard-insights"] }); }} />}
    </>
  );
}

function EditLead({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: () => void }) {
  const save = useServerFn(updateLead);
  const [f, setF] = useState({ lead_stage: lead.lead_stage, company: lead.company ?? "", lead_value: lead.lead_value ?? "", follow_up_on: lead.follow_up_on ?? "" });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await save({ data: { id: lead.id, ...f } }); toast.success("Saved"); onSaved(); onClose(); } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{lead.name}</DialogTitle></DialogHeader>
        <p className="text-sm"><a className="text-accent underline" href={`mailto:${lead.email}`}>{lead.email}</a> · {new Date(lead.created_at).toLocaleDateString()}</p>
        <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{lead.message}</p>
        {lead.notes && <p className="text-sm text-muted-foreground">Notes: {lead.notes}</p>}
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>Stage</Label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {LEAD_STAGES.map((s) => <button type="button" key={s} aria-pressed={f.lead_stage === s} onClick={() => setF({ ...f, lead_stage: s })} className={`rounded-full border px-3 py-1 text-xs ${f.lead_stage === s ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}>{STAGE[s].l}</button>)}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Company</Label><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></div>
            <div><Label>Estimated value</Label><Input value={f.lead_value} placeholder="e.g. ₦2,500,000" onChange={(e) => setF({ ...f, lead_value: e.target.value })} /></div>
            <div><Label>Follow up on</Label><Input type="date" value={f.follow_up_on} onChange={(e) => setF({ ...f, follow_up_on: e.target.value })} /></div>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={async () => { if (!confirm("Stop tracking this as a lead? The message stays in Messages.")) return; await save({ data: { id: lead.id, lead_stage: null } }); onSaved(); onClose(); }}>Remove from leads</Button>
            <div className="flex gap-2">
              <Button asChild variant="outline"><Link to={"/admin/messages" as never}>Reply in Messages</Link></Button>
              <Button type="submit" disabled={busy}>Save</Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Downloads() {
  const list = useServerFn(listResourceLeads);
  const del = useServerFn(deleteResourceLead);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["resource-leads"], queryFn: () => list() });
  const [q, setQ] = useState("");
  const rows = useMemo(() => (data ?? []).filter((r) => !q || `${r.name} ${r.email} ${r.company ?? ""} ${r.document ?? ""}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Resources marked “Ask for name and email before download” (Admin → Resources) collect these details. Ticking the newsletter box sends them a confirmation email first.</p>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="max-w-xs" />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Date</th><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Company</th><th className="p-3">Resource</th><th className="p-3">Newsletter</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y">
            {isLoading && <tr><td className="p-3 text-muted-foreground" colSpan={7}>Loading…</td></tr>}
            {!isLoading && !rows.length && <tr><td className="p-3 text-muted-foreground" colSpan={7}>Nobody yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap p-3">{new Date(r.created_at).toLocaleDateString()}</td>
                <td className="p-3">{r.name}</td>
                <td className="p-3"><a href={`mailto:${r.email}`} className="text-accent underline">{r.email}</a></td>
                <td className="p-3">{r.company}</td>
                <td className="p-3">{r.document ?? "(deleted)"}</td>
                <td className="p-3">{r.subscribed ? "Asked" : ""}</td>
                <td className="p-3 text-right"><button aria-label="Delete" onClick={async () => { if (!confirm("Delete this entry?")) return; await del({ data: { id: r.id } }); qc.invalidateQueries({ queryKey: ["resource-leads"] }); }}><Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

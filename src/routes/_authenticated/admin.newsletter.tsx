import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Archive, Copy, Download, Loader2, Mail, Pencil, Plus, Send, Square, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { deleteSubscriber, listSubscribers } from "@/lib/admin.functions";
import {
  cancelCampaign, deleteCampaign, listCampaigns, pumpNewsletter, saveCampaign, sendTestNewsletter, startCampaign, type Campaign,
} from "@/lib/newsletter.functions";
import { downloadCsv } from "@/components/admin/csv";
import { setCampaignArchive } from "@/lib/engage.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/newsletter")({ component: Newsletter });

function Newsletter() {
  const list = useServerFn(listSubscribers);
  const { data } = useQuery({ queryKey: ["subscribers"], queryFn: () => list() });
  const active = (data ?? []).filter((s) => !s.unsubscribed_at && s.confirmed_at);
  return (
    <AdminPage title="Newsletter" description={`${active.length} active subscriber${active.length === 1 ? "" : "s"}.`}>
      <Tabs defaultValue="send">
        <TabsList>
          <TabsTrigger value="send"><Send className="mr-1.5 h-4 w-4" /> Send a newsletter</TabsTrigger>
          <TabsTrigger value="subscribers"><Mail className="mr-1.5 h-4 w-4" /> Subscribers</TabsTrigger>
        </TabsList>
        <TabsContent value="send" className="mt-4"><Campaigns activeCount={active.length} /></TabsContent>
        <TabsContent value="subscribers" className="mt-4"><Subscribers rows={data ?? []} /></TabsContent>
      </Tabs>
    </AdminPage>
  );
}

// ---------------------------------------------------------------- campaigns
function Campaigns({ activeCount }: { activeCount: number }) {
  const list = useServerFn(listCampaigns);
  const pump = useServerFn(pumpNewsletter);
  const cancel = useServerFn(cancelCampaign);
  const del = useServerFn(deleteCampaign);
  const archive = useServerFn(setCampaignArchive);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["campaigns"], queryFn: () => list() });
  const [editing, setEditing] = useState<Partial<Campaign> | null>(null);
  const sending = (data ?? []).some((c) => c.status === "sending");

  // While a newsletter is going out and this page is open, keep sending batches (the server cron job also does this).
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(async () => {
      try { await pump(); } catch { /* the cron job will carry on */ }
      qc.invalidateQueries({ queryKey: ["campaigns"] });
    }, 20_000);
    return () => clearInterval(t);
  }, [sending, pump, qc]);

  if (editing) return <Composer initial={editing} activeCount={activeCount} onClose={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["campaigns"] }); }} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Write an email and send it to everyone on your list. Each email includes an unsubscribe link.</p>
        <Button className="bg-accent text-accent-foreground" onClick={() => setEditing({ subject: "", html: "" })}><Plus className="mr-2 h-4 w-4" /> New newsletter</Button>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !data?.length && <p className="p-6 text-muted-foreground">No newsletters yet.</p>}
        {data?.map((c) => (
          <div key={c.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="truncate font-semibold">{c.subject}</p>
              <p className="text-xs text-muted-foreground">
                {c.status === "draft" && <span className="text-amber-600">Draft</span>}
                {c.status === "sending" && <span className="text-sky-700"><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />Sending… {c.sent} of {c.total}</span>}
                {c.status === "sent" && <span className="text-emerald-700">Sent to {c.sent} of {c.total}</span>}
                {c.status === "cancelled" && <span>Stopped after {c.sent} of {c.total}</span>}
                {c.failed > 0 && <span className="text-destructive"> · {c.failed} failed</span>}
                {" · "}{new Date(c.started_at ?? c.created_at).toLocaleString()}
              </p>
              {c.status === "sending" && (
                <div className="mt-2 h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-accent transition-all" style={{ width: `${c.total ? Math.round(((c.sent + c.failed) / c.total) * 100) : 0}%` }} />
                </div>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {c.status === "draft" && <Button size="sm" variant="outline" onClick={() => setEditing(c)}><Pencil className="mr-1 h-4 w-4" /> Edit</Button>}
              {c.status === "sent" && <Button size="sm" variant="outline" title="Show this issue on the public /newsletters page" onClick={async () => { await archive({ data: { id: c.id, on: !c.in_archive } }); qc.invalidateQueries({ queryKey: ["campaigns"] }); toast.success(c.in_archive ? "Removed from the public archive" : "Now shown on /newsletters"); }}><Archive className="mr-1 h-4 w-4" /> {c.in_archive ? "In archive ✓" : "Add to archive"}</Button>}
              {c.status !== "draft" && <Button size="sm" variant="outline" onClick={() => setEditing({ subject: c.subject, html: c.html })} title="Start a new draft from this one"><Copy className="mr-1 h-4 w-4" /> Duplicate</Button>}
              {c.status === "sending" && <Button size="sm" variant="outline" onClick={async () => { if (!confirm("Stop sending? People who haven't received it yet won't get it.")) return; await cancel({ data: { id: c.id } }); qc.invalidateQueries({ queryKey: ["campaigns"] }); }}><Square className="mr-1 h-4 w-4" /> Stop</Button>}
              {c.status !== "sending" && <Button size="sm" variant="outline" onClick={async () => { if (!confirm(`Delete "${c.subject}"?`)) return; try { await del({ data: { id: c.id } }); qc.invalidateQueries({ queryKey: ["campaigns"] }); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          </div>
        ))}
      </div>
      {sending && <p className="text-xs text-muted-foreground">Emails go out in small batches (a few hundred per hour) to stay within the hosting provider's limits. You can close this page — sending continues in the background.</p>}
    </div>
  );
}

function Composer({ initial, activeCount, onClose }: { initial: Partial<Campaign>; activeCount: number; onClose: () => void }) {
  const save = useServerFn(saveCampaign);
  const test = useServerFn(sendTestNewsletter);
  const start = useServerFn(startCampaign);
  const { user } = useAuth();
  const [id, setId] = useState(initial.id);
  const [subject, setSubject] = useState(initial.subject ?? "");
  const [html, setHtml] = useState(initial.html ?? "");
  const [testTo, setTestTo] = useState(user?.email ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  async function persist() {
    if (!subject.trim()) throw new Error("Please add a subject.");
    const r = await save({ data: { id, subject, html } });
    setId(r.id);
    return r.id;
  }
  const act = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <div><Label>Subject</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. DataFronteira Insights — March 2027" className="mt-1.5 text-lg" /></div>
      <div>
        <Label>Message</Label>
        <div className="mt-1.5"><RichTextEditor value={html} onChange={setHtml} minHeight={360} placeholder="Write your newsletter. Add headings, links and images with the toolbar." /></div>
        <p className="mt-1 text-xs text-muted-foreground">Your logo is added at the top and an unsubscribe link at the bottom automatically. Videos can't play inside emails — link to them instead.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
        <div className="min-w-[240px] flex-1"><Label>Send a test to</Label><Input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} className="mt-1.5" /></div>
        <Button variant="outline" disabled={!!busy} onClick={() => act("test", async () => { const r = await test({ data: { subject, html, to: testTo } }); toast.success(`Test sent to ${r.to}. Check your inbox (and spam folder).`); })}>{busy === "test" ? "Sending…" : "Send test"}</Button>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" onClick={onClose}>← Back</Button>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!!busy} onClick={() => act("save", async () => { await persist(); toast.success("Draft saved"); })}>{busy === "save" ? "Saving…" : "Save draft"}</Button>
          <Button className="bg-accent text-accent-foreground" disabled={!!busy || activeCount === 0} onClick={() => act("send", async () => {
            if (!confirm(`Send "${subject}" to ${activeCount === 1 ? "your 1 subscriber" : `all ${activeCount} subscribers`} now? This can't be undone.`)) return;
            const cid = await persist();
            const r = await start({ data: { id: cid } });
            toast.success(`Sending to ${r.total} ${r.total === 1 ? "subscriber" : "subscribers"}…`);
            onClose();
          })}><Send className="mr-2 h-4 w-4" />{busy === "send" ? "Starting…" : `Send to ${activeCount} ${activeCount === 1 ? "subscriber" : "subscribers"}`}</Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- subscribers
function Subscribers({ rows }: { rows: Record<string, unknown>[] }) {
  const del = useServerFn(deleteSubscriber);
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const active = rows.filter((s) => !s.unsubscribed_at && s.confirmed_at);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => { navigator.clipboard.writeText(active.map((s) => String(s.email)).join(", ")); toast.success("Active emails copied"); }}><Copy className="mr-2 h-4 w-4" /> Copy active emails</Button>
        <Button variant="outline" onClick={() => downloadCsv("datafronteira-newsletter.csv", rows, ["email", "created_at", "confirmed_at", "unsubscribed_at"])}><Download className="mr-2 h-4 w-4" /> Export CSV</Button>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {!rows.length && <p className="p-6 text-muted-foreground">No subscribers yet.</p>}
        {rows.map((s) => (
          <div key={String(s.id)} className="flex items-center justify-between p-3 px-4 text-sm">
            <span className={s.unsubscribed_at ? "text-muted-foreground line-through" : ""}>{String(s.email)}</span>
            <span className="flex items-center gap-3 text-xs text-muted-foreground">
              {s.unsubscribed_at ? `Unsubscribed ${new Date(String(s.unsubscribed_at)).toLocaleDateString()}` : !s.confirmed_at ? "Waiting for email confirmation" : new Date(String(s.created_at)).toLocaleDateString()}
              {isAdmin && <button title="Remove" onClick={async () => { if (!confirm(`Remove ${s.email}?`)) return; await del({ data: { id: String(s.id) } }); qc.invalidateQueries({ queryKey: ["subscribers"] }); }} className="rounded p-1 hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

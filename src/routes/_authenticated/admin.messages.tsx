import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Mail, MailOpen, Reply, Search, Send, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteMessage, listMessages, markMessage } from "@/lib/admin.functions";
import { exportMessagesCsv, messageReplies, replyToMessage, saveMessageNotes, setMessageStatus } from "@/lib/insights.functions";
import { useAuth } from "@/lib/use-auth";
import { updateLead } from "@/lib/growth.functions";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/messages")({ component: Messages });

type Status = "new" | "in_progress" | "replied" | "closed";
const STATUSES: { v: Status; l: string; cls: string }[] = [
  { v: "new", l: "New", cls: "bg-accent/10 text-accent" },
  { v: "in_progress", l: "In progress", cls: "bg-amber-100 text-amber-800" },
  { v: "replied", l: "Replied", cls: "bg-emerald-100 text-emerald-800" },
  { v: "closed", l: "Closed", cls: "bg-muted text-muted-foreground" },
];
type Msg = { id: string; name: string; email: string; subject: string | null; message: string; is_read: boolean; status: Status; notes: string | null; created_at: string; company?: string | null; lead_stage?: string | null };

function Messages() {
  const list = useServerFn(listMessages);
  const exportCsv = useServerFn(exportMessagesCsv);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["messages"], queryFn: () => list() });
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "all" | "open">("open");
  const [q, setQ] = useState("");
  const msgs = (data ?? []) as unknown as Msg[];
  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s.v, msgs.filter((m) => (m.status ?? "new") === s.v).length])), [msgs]);
  const rows = msgs.filter((m) => {
    const st = m.status ?? "new";
    if (filter === "open" ? st === "closed" : filter !== "all" && st !== filter) return false;
    return !q || `${m.name} ${m.email} ${m.subject ?? ""} ${m.message}`.toLowerCase().includes(q.toLowerCase());
  });

  return (
    <AdminPage
      title="Messages"
      description="Sent through the website's forms. Keep track of each one: reply from here, add private notes, and close it when it's dealt with."
      actions={
        <Button variant="outline" onClick={async () => {
          try {
            const csv = await exportCsv();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
            a.download = `messages-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(a.href);
          } catch (e) { toast.error((e as Error).message); }
        }}><Download className="mr-2 h-4 w-4" /> Export (CSV)</Button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([["open", "Open"], ["all", "All"], ...STATUSES.map((s) => [s.v, s.l])] as [string, string][]).map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v as typeof filter)} aria-pressed={filter === v} className={`rounded-full border px-3 py-1 text-sm ${filter === v ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"}`}>
            {l}{v in counts ? ` (${counts[v]})` : ""}
          </button>
        ))}
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages" className="pl-9" />
        </div>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !rows.length && <p className="p-6 text-muted-foreground">{msgs.length ? "No messages match." : "No messages yet."}</p>}
        {rows.map((m) => <MessageRow key={m.id} m={m} open={open === m.id} onToggle={() => setOpen(open === m.id ? null : m.id)} refresh={() => { qc.invalidateQueries({ queryKey: ["messages"] }); qc.invalidateQueries({ queryKey: ["admin-stats"] }); qc.invalidateQueries({ queryKey: ["dashboard-insights"] }); }} />)}
      </div>
    </AdminPage>
  );
}

function MessageRow({ m, open, onToggle, refresh }: { m: Msg; open: boolean; onToggle: () => void; refresh: () => void }) {
  const mark = useServerFn(markMessage);
  const del = useServerFn(deleteMessage);
  const setStatus = useServerFn(setMessageStatus);
  const saveNotes = useServerFn(saveMessageNotes);
  const reply = useServerFn(replyToMessage);
  const repliesFn = useServerFn(messageReplies);
  const trackLead = useServerFn(updateLead);
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const { data: replies } = useQuery({ queryKey: ["replies", m.id], queryFn: () => repliesFn({ data: { id: m.id } }), enabled: open });
  const [notes, setNotes] = useState(m.notes ?? "");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => setNotes(m.notes ?? ""), [m.notes]);
  const st = STATUSES.find((s) => s.v === (m.status ?? "new"))!;

  return (
    <div className={m.status === "new" ? "bg-accent/5" : ""}>
      <button onClick={async () => { onToggle(); if (!m.is_read) { await mark({ data: { id: m.id, read: true } }); refresh(); } }} className="flex w-full items-center gap-3 p-4 text-left">
        {m.is_read ? <MailOpen className="h-4 w-4 shrink-0 text-muted-foreground" /> : <Mail className="h-4 w-4 shrink-0 text-accent" />}
        <div className="min-w-0 flex-1">
          <p className={`truncate ${m.is_read ? "" : "font-semibold"}`}>{m.name} <span className="font-normal text-muted-foreground">&lt;{m.email}&gt;</span></p>
          <p className="truncate text-sm text-muted-foreground">{m.company ? `${m.company} · ` : ""}{m.subject ?? "(no subject)"} — {m.message.slice(0, 120)}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.l}</span>
        <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{new Date(m.created_at).toLocaleString()}</span>
      </button>
      {open && (
        <div className="grid gap-6 border-t bg-background px-4 pb-5 pt-4 md:pl-11 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0 space-y-4">
            <p className="whitespace-pre-wrap text-sm">{m.message}</p>
            {(replies ?? []).map((r) => (
              <div key={r.id} className="rounded-xl border-l-4 border-emerald-400 bg-emerald-50/60 p-3 text-sm">
                <p className="mb-1 text-xs text-muted-foreground">Reply from {r.user_name} · {new Date(r.created_at).toLocaleString()}</p>
                <p className="whitespace-pre-wrap">{r.body}</p>
              </div>
            ))}
            <form className="space-y-2" onSubmit={async (e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              setSending(true);
              try {
                await reply({ data: { id: m.id, body: draft } });
                setDraft("");
                toast.success(`Reply sent to ${m.email}`);
                qc.invalidateQueries({ queryKey: ["replies", m.id] });
                refresh();
              } catch (x) { toast.error((x as Error).message); } finally { setSending(false); }
            }}>
              <Textarea rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Write a reply to ${m.name}…`} aria-label="Reply" />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" disabled={sending || !draft.trim()}><Send className="mr-1 h-4 w-4" /> {sending ? "Sending…" : "Send reply"}</Button>
                <Button asChild size="sm" variant="ghost"><a href={`mailto:${m.email}?subject=${encodeURIComponent("Re: " + (m.subject ?? "Your message"))}`}><Reply className="mr-1 h-4 w-4" /> Open in my email app</a></Button>
              </div>
              <p className="text-xs text-muted-foreground">Sent from the website's address; when they answer, it goes to the main public email in Site Settings. The original message is quoted below your reply.</p>
            </form>
          </div>
          <aside className="space-y-4">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Status</p>
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => (
                  <button key={s.v} aria-pressed={m.status === s.v} onClick={async () => { await setStatus({ data: { id: m.id, status: s.v } }); refresh(); }} className={`rounded-full border px-2.5 py-1 text-xs ${m.status === s.v ? `${s.cls} border-transparent font-semibold` : "hover:border-primary"}`}>{s.l}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Private notes (only staff see these)</p>
              <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={async () => { if (notes !== (m.notes ?? "")) { await saveNotes({ data: { id: m.id, notes } }); toast.success("Notes saved"); refresh(); } }} placeholder="e.g. Called back on Monday, sending a proposal" />
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Sales lead</p>
              {m.lead_stage ? (
                <p className="text-sm">Tracked as a lead (<b>{m.lead_stage}</b>) — <Link to={"/admin/leads" as never} className="text-accent underline">open Leads</Link></p>
              ) : (
                <Button size="sm" variant="outline" onClick={async () => { await trackLead({ data: { id: m.id, lead_stage: "new" } }); toast.success("Added to Leads"); refresh(); }}>Track as a sales lead</Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={async () => { await mark({ data: { id: m.id, read: false } }); await setStatus({ data: { id: m.id, status: "new" } }); refresh(); }}>Mark as unread</Button>
              {isAdmin && <Button size="sm" variant="outline" onClick={async () => { if (!confirm("Delete this message?")) return; await del({ data: { id: m.id } }); refresh(); toast.success("Deleted"); }}><Trash2 className="mr-1 h-4 w-4" /> Delete</Button>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

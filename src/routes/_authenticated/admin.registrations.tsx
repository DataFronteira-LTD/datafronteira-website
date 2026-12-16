import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Award, Download, Mail, Trash2 } from "lucide-react";
import { z } from "zod";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveCsv } from "@/components/admin/csv";
import { deleteRegistration, emailRegistrants, eventRegistrations, exportRegistrationsCsv, sendCertificates, setAttendance } from "@/lib/engage.functions";

export const Route = createFileRoute("/_authenticated/admin/registrations")({
  validateSearch: (s) => z.object({ event: z.string().uuid().optional() }).parse(s),
  component: Registrations,
});

function Registrations() {
  const { event } = Route.useSearch();
  const load = useServerFn(eventRegistrations);
  const attend = useServerFn(setAttendance);
  const del = useServerFn(deleteRegistration);
  const certs = useServerFn(sendCertificates);
  const exportCsv = useServerFn(exportRegistrationsCsv);
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["registrations", event], queryFn: () => load({ data: { eventId: event! } }), enabled: !!event });
  const [emailOpen, setEmailOpen] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["registrations", event] });
  if (!event) return <AdminPage title="Registrations"><p>Open an event from <Link to={"/admin/events" as never} className="text-accent underline">Events & Webinars</Link> and click its “Registrations” button.</p></AdminPage>;
  const active = (data?.rows ?? []).filter((r) => !r.cancelled_at);
  const attended = active.filter((r) => r.attended).length;
  const past = data ? new Date(data.event.starts_at) < new Date() : false;

  return (
    <AdminPage wide title={data ? `Registrations: ${data.event.title}` : "Registrations"}
      description={data && <>{new Date(data.event.starts_at).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })} · {active.length} registered{data.event.capacity ? ` of ${data.event.capacity} places` : ""}{past ? ` · ${attended} attended` : ""}</>}
      actions={<>
        <Button asChild variant="outline"><Link to={"/admin/events" as never}><ArrowLeft className="mr-2 h-4 w-4" /> Events</Link></Button>
        <Button variant="outline" onClick={() => setEmailOpen(true)} disabled={!active.length}><Mail className="mr-2 h-4 w-4" /> Email everyone</Button>
        <Button variant="outline" onClick={async () => { try { saveCsv(await exportCsv({ data: { eventId: event } }), "registrations"); } catch (e) { toast.error((e as Error).message); } }}><Download className="mr-2 h-4 w-4" /> Export (CSV)</Button>
      </>}>
      {error && <p className="text-destructive">{(error as Error).message}</p>}
      {data && !data.event.rsvp && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Website registration is turned off for this event, so no new people can sign up. Turn on “Let people register on the website” when editing the event.</p>}
      {data && !data.event.join_url && !past && data.event.rsvp && <p className="mb-4 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">Tip: add the Zoom / Google Meet / Teams joining link to the event (Edit → “Joining link”). It's included in the reminder emails and only registered people see it.</p>}
      {data && past && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm">
          <Award className="h-5 w-5 text-accent" />
          <span className="flex-1">Tick who attended{data.event.certificates ? ", then send them their certificate of attendance by email." : ". To send certificates of attendance, edit the event and turn on “Certificates of attendance”."}</span>
          <Button size="sm" variant="outline" onClick={async () => { await attend({ data: { ids: active.map((r) => r.id), attended: true } }); refresh(); }} disabled={!active.length}>Mark everyone as attended</Button>
          {data.event.certificates && <Button size="sm" onClick={async () => {
            try { const r = await certs({ data: { eventId: event } }); toast.success(r.total ? `Sent ${r.sent} certificate${r.sent === 1 ? "" : "s"}` : "Everyone who attended already has their certificate."); refresh(); } catch (e) { toast.error((e as Error).message); }
          }} disabled={!attended}>Send certificates</Button>}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Attended</th><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Organisation</th><th className="p-3">Registered</th><th className="p-3">Certificate</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y">
            {isLoading && <tr><td className="p-3 text-muted-foreground" colSpan={7}>Loading…</td></tr>}
            {data && !data.rows.length && <tr><td className="p-3 text-muted-foreground" colSpan={7}>Nobody has registered yet.</td></tr>}
            {data?.rows.map((r) => (
              <tr key={r.id} className={r.cancelled_at ? "text-muted-foreground line-through" : ""}>
                <td className="p-3">{!r.cancelled_at && <input type="checkbox" aria-label={`${r.name} attended`} checked={r.attended} onChange={async (e) => { await attend({ data: { ids: [r.id], attended: e.target.checked } }); refresh(); }} />}</td>
                <td className="p-3">{r.name}</td>
                <td className="p-3"><a className="text-accent underline" href={`mailto:${r.email}`}>{r.email}</a></td>
                <td className="p-3">{r.organization}</td>
                <td className="whitespace-nowrap p-3">{new Date(r.created_at).toLocaleDateString()}{r.cancelled_at ? " (cancelled)" : ""}</td>
                <td className="whitespace-nowrap p-3">{r.certificate_sent_at ? `Sent ${new Date(r.certificate_sent_at).toLocaleDateString()}` : ""}</td>
                <td className="p-3 text-right"><button aria-label={`Delete ${r.name}`} onClick={async () => { if (!confirm(`Delete ${r.name}'s registration?`)) return; await del({ data: { id: r.id } }); refresh(); }}><Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <EmailDialog open={emailOpen} onOpenChange={setEmailOpen} eventId={event} title={data.event.title} past={past} />}
    </AdminPage>
  );
}

function EmailDialog({ open, onOpenChange, eventId, title, past }: { open: boolean; onOpenChange: (o: boolean) => void; eventId: string; title: string; past: boolean }) {
  const send = useServerFn(emailRegistrants);
  const [subject, setSubject] = useState(past ? `Thank you for joining: ${title}` : `Update: ${title}`);
  const [body, setBody] = useState("Hi {name},\n\n");
  const [attendedOnly, setAttendedOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Email everyone registered</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          if (!confirm("Send this email now?")) return;
          setBusy(true);
          try { const r = await send({ data: { eventId, subject, body, attendedOnly } }); toast.success(`Sent to ${r.sent}${r.failed ? ` (${r.failed} failed)` : ""}`); onOpenChange(false); } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
        }}>
          <div><Label>Subject</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} required /></div>
          <div><Label>Message — {"{name}"} is replaced with each person's name</Label><Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} required /></div>
          {past && <label className="flex items-center gap-2 text-sm"><Switch checked={attendedOnly} onCheckedChange={setAttendedOnly} /> Only people marked as attended</label>}
          <p className="text-xs text-muted-foreground">Each person also gets a link to their registration page. Replies go to the main public email.</p>
          <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

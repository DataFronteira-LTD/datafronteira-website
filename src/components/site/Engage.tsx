// Visitor-facing widgets: gated downloads, event registration, add-to-calendar,
// sign-up lists, WhatsApp button and the "Cite" button on publications.
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarPlus, CheckCircle2, Copy, Download, Loader2, MessageCircle, Quote, Ticket } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requestGatedDownload } from "@/lib/growth.functions";
import { eventRegistrationInfo, registerForEvent, submitSignup } from "@/lib/engage.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { whatsappLink } from "@/lib/site-settings";
import { gcalUrl } from "@/lib/calendar";
import { SITE_NAME, SITE_ORIGIN } from "@/lib/site-origin";

export const FIELD = "h-11 w-full rounded-lg border border-input bg-background px-3.5 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20";
const BTN = "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-60";
const Hp = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={value} onChange={(e) => onChange(e.target.value)} />
);
const remembered = () => {
  try { return JSON.parse(localStorage.getItem("visitor-details") || "{}") as { name?: string; email?: string; company?: string }; } catch { return {}; }
};
const remember = (v: { name: string; email: string; company?: string }) => {
  try { localStorage.setItem("visitor-details", JSON.stringify(v)); } catch { /* private mode */ }
};

// ---------------------------------------------------------------- gated download
export function GatedDownload({ id, title, className }: { id: string; title: string; className?: string }) {
  const go = useServerFn(requestGatedDownload);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", company: "", subscribe: false, website: "" });
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (open) { const r = remembered(); setF((x) => ({ ...x, name: x.name || r.name || "", email: x.email || r.email || "", company: x.company || r.company || "" })); } }, [open]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await go({ data: { documentId: id, ...f } });
      remember(f);
      setUrl(r.url);
      window.open(r.url, "_blank", "noopener");
    } catch (err) {
      toast.error((err as Error).message);
    } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" onClick={() => { setUrl(null); setOpen(true); }} className={className ?? "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground hover:opacity-90"}>
        <Download className="h-4 w-4" /> Download
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{url ? "Your download is ready" : "Get this free resource"}</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          {url ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <p className="text-sm text-muted-foreground">Your download should have started. If it didn't, use the button below.</p>
              <a href={url} target="_blank" rel="noreferrer" className={BTN}><Download className="h-4 w-4" /> Download now</a>
              {f.subscribe && <p className="text-xs text-muted-foreground">We've also sent you an email to confirm your newsletter subscription.</p>}
            </div>
          ) : (
            <form onSubmit={submit} className="relative space-y-3">
              <Hp value={f.website} onChange={(v) => setF({ ...f, website: v })} />
              <input required maxLength={200} placeholder="Your name *" aria-label="Your name" className={FIELD} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
              <input required type="email" maxLength={320} placeholder="Work email *" aria-label="Email" className={FIELD} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              <input maxLength={200} placeholder="Company (optional)" aria-label="Company" className={FIELD} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
              <label className="flex items-start gap-2 text-sm text-muted-foreground">
                <input type="checkbox" className="mt-1" checked={f.subscribe} onChange={(e) => setF({ ...f, subscribe: e.target.checked })} />
                Also send me the {SITE_NAME} newsletter (you can unsubscribe at any time)
              </label>
              <button type="submit" disabled={busy} className={`${BTN} w-full`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Get the download</button>
              <p className="text-xs text-muted-foreground">We'll only use your details to follow up about this resource.</p>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------- add to calendar
type CalEv = { id: string; slug: string; title: string; description: string | null; location: string | null; starts_at: string; ends_at: string | null };
export function AddToCalendar({ e, className = "" }: { e: CalEv; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${className}`}>
      <CalendarPlus className="h-3.5 w-3.5 text-muted-foreground" />
      <a href={gcalUrl(e, { pageUrl: `${SITE_ORIGIN}/events#${e.slug}` })} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Google Calendar</a>
      <a href={`/api/events/${e.id}/ics`} className="font-medium text-accent hover:underline">Outlook / Apple (.ics)</a>
    </span>
  );
}

// ---------------------------------------------------------------- event registration
export function EventRegister({ e, label = "Register", className }: { e: CalEv; label?: string; className?: string }) {
  const reg = useServerFn(registerForEvent);
  const info = useServerFn(eventRegistrationInfo);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", organization: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { already: boolean }>(null);
  const [status, setStatus] = useState<{ open: boolean; full: boolean; spotsLeft: number | null } | null>(null);
  useEffect(() => {
    if (!open) return;
    const r = remembered();
    setF((x) => ({ ...x, name: x.name || r.name || "", email: x.email || r.email || "", organization: x.organization || r.company || "" }));
    info({ data: { id: e.id } }).then(setStatus).catch(() => setStatus(null));
  }, [open, e.id, info]);
  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    try {
      const r = await reg({ data: { eventId: e.id, ...f } });
      remember({ name: f.name, email: f.email, company: f.organization });
      setDone({ already: r.already });
    } catch (err) {
      toast.error((err as Error).message);
    } finally { setBusy(false); }
  }
  const closed = status && (!status.open || status.full);
  return (
    <>
      <button type="button" onClick={() => { setDone(null); setOpen(true); }} className={className ?? BTN}><Ticket className="h-4 w-4" /> {label}</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{done ? "You're registered!" : "Register for this event"}</DialogTitle>
            <DialogDescription>{e.title}</DialogDescription>
          </DialogHeader>
          {done ? (
            <div className="space-y-4">
              <p className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                {done.already ? "You were already registered — we've sent your confirmation email again." : "We've emailed you a confirmation with the details. We'll also remind you the day before and just before it starts."}</p>
              <div className="rounded-lg border border-border p-3"><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Add it to your calendar</p><AddToCalendar e={e} /></div>
            </div>
          ) : closed ? (
            <p className="text-sm text-muted-foreground">{status!.full ? "Sorry — this event is fully booked." : "Registration for this event has closed."}</p>
          ) : (
            <form onSubmit={submit} className="relative space-y-3">
              <Hp value={f.website} onChange={(v) => setF({ ...f, website: v })} />
              <input required maxLength={200} placeholder="Full name * (as it should appear on your certificate)" aria-label="Full name" className={FIELD} value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} />
              <input required type="email" maxLength={320} placeholder="Email *" aria-label="Email" className={FIELD} value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} />
              <input maxLength={200} placeholder="Organisation (optional)" aria-label="Organisation" className={FIELD} value={f.organization} onChange={(x) => setF({ ...f, organization: x.target.value })} />
              {status?.spotsLeft != null && <p className="text-xs text-muted-foreground">{status.spotsLeft} place{status.spotsLeft === 1 ? "" : "s"} left</p>}
              <button type="submit" disabled={busy} className={`${BTN} w-full`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ticket className="h-4 w-4" />} Register</button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------- sign-up list (waitlist)
export function SignupForm({ list, buttonLabel, askOrganization, successText, preview }: { list: string; buttonLabel?: string; askOrganization?: boolean; successText?: string; preview?: boolean }) {
  const send = useServerFn(submitSignup);
  const [f, setF] = useState({ name: "", email: "", organization: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) return toast.info("Forms are disabled in the editor preview.");
    if (!list.trim()) return toast.error("This sign-up form has no list name yet.");
    setBusy(true);
    try {
      await send({ data: { list, ...f } });
      setDone(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally { setBusy(false); }
  }
  if (done) return <p className="flex items-center justify-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 p-4 text-sm font-medium"><CheckCircle2 className="h-5 w-5 text-emerald-600" /> {successText || "Thank you — you're on the list! We've sent you a confirmation email."}</p>;
  return (
    <form onSubmit={submit} className="relative mx-auto grid max-w-2xl gap-3 sm:grid-cols-2">
      <Hp value={f.website} onChange={(v) => setF({ ...f, website: v })} />
      <input required maxLength={200} placeholder="Your name *" aria-label="Your name" className={FIELD} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input required type="email" maxLength={320} placeholder="Email *" aria-label="Email" className={FIELD} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      {askOrganization && <input maxLength={200} placeholder="Organisation (optional)" aria-label="Organisation" className={`${FIELD} sm:col-span-2`} value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} />}
      <button type="submit" disabled={busy} className={`${BTN} sm:col-span-2`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{buttonLabel || "Join the list"}</button>
    </form>
  );
}

// ---------------------------------------------------------------- WhatsApp
export function WhatsAppButton() {
  const s = useSiteSettings();
  const href = whatsappLink(s.whatsapp_number, s.whatsapp_message);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp" title="Chat with us on WhatsApp"
      className="fixed bottom-5 left-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 print:hidden">
      <MessageCircle className="h-7 w-7" />
    </a>
  );
}

// ---------------------------------------------------------------- citations
type Citable = { title: string; authors: string | null; year: number | null; journal?: string | null; doi?: string | null; url?: string | null };
const authorList = (a: string | null) => (a ?? "").split(/;|,(?![^()]*\))| and |&/).map((x) => x.trim()).filter(Boolean);

export function citations(p: Citable) {
  const authors = authorList(p.authors);
  const who = authors.length ? authors.join(", ") : SITE_NAME;
  const year = p.year ?? "n.d.";
  const pub = p.journal || SITE_NAME;
  const link = p.doi ? `https://doi.org/${p.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "")}` : p.url || "";
  const key = `${(authors[0] ?? SITE_NAME).split(/\s+/).pop()!.replace(/[^A-Za-z]/g, "").toLowerCase()}${p.year ?? ""}`;
  return {
    APA: `${who} (${year}). ${p.title}. ${pub}.${link ? ` ${link}` : ""}`,
    Harvard: `${who} (${year}) ${p.title}. ${pub}.${link ? ` Available at: ${link}` : ""}`,
    BibTeX: `@misc{${key || "ref"},\n  title  = {${p.title}},\n  author = {${authors.join(" and ") || SITE_NAME}},\n  year   = {${p.year ?? ""}},\n  publisher = {${pub}},${p.doi ? `\n  doi    = {${p.doi}},` : ""}${link ? `\n  url    = {${link}},` : ""}\n}`,
  };
}

export function CiteButton({ p }: { p: Citable }) {
  const [open, setOpen] = useState(false);
  const c = citations(p);
  const copy = async (k: keyof typeof c) => {
    try { await navigator.clipboard.writeText(c[k]); toast.success(`${k} citation copied`); } catch { toast.error("Couldn't copy — please select the text and copy it."); }
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"><Quote className="h-3.5 w-3.5" /> Cite</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Cite this publication</DialogTitle><DialogDescription>{p.title}</DialogDescription></DialogHeader>
          <div className="space-y-4">
            {(Object.keys(c) as (keyof typeof c)[]).map((k) => (
              <div key={k}>
                <div className="mb-1 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{k}</p>
                  <button type="button" onClick={() => copy(k)} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"><Copy className="h-3 w-3" /> Copy</button></div>
                <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 font-sans text-sm">{c[k]}</pre>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

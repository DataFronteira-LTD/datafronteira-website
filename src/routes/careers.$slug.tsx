import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Briefcase, Calendar, CheckCircle2, Loader2, MapPin, Send, Upload } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { Rich } from "@/blocks/render";
import { getJob, type Job } from "@/lib/growth.functions";
import { SITE_ORIGIN, SITE_NAME, absUrl } from "@/lib/site-origin";
import { longDate, eventWhen } from "@/lib/dates";
import { ShareButtons } from "@/components/site/ShareButtons";
import { FIELD } from "@/components/site/Engage";

export const Route = createFileRoute("/careers/$slug")({
  loader: async ({ params }) => {
    const job = await getJob({ data: { slug: params.slug } });
    if (!job) throw notFound();
    return job;
  },
  head: ({ params, loaderData }) => {
    const j = loaderData;
    if (!j) return {};
    const url = `${SITE_ORIGIN}/careers/${params.slug}`;
    return {
      meta: [
        { title: `${j.title} | Careers | ${SITE_NAME}` },
        { name: "description", content: j.summary ?? `Apply for the ${j.title} role at ${SITE_NAME}.` },
        { property: "og:title", content: `${j.title} — ${SITE_NAME}` }, { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [{
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org", "@type": "JobPosting", title: j.title, description: j.summary ?? j.description ?? "",
          datePosted: j.created_at, validThrough: j.apply_by ?? undefined,
          employmentType: j.employment_type?.toUpperCase().replace(/[- ]/g, "_") ?? "FULL_TIME",
          hiringOrganization: { "@type": "Organization", name: SITE_NAME, sameAs: SITE_ORIGIN },
          jobLocation: j.location ? { "@type": "Place", address: j.location } : undefined,
        }).replace(/</g, "\\u003c"),
      }],
    };
  },
  component: JobPage,
});

function JobPage() {
  const j = Route.useLoaderData();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", phone: "", linkedin: "", cover_letter: "", consent: false });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.consent) return toast.error("Please agree to us keeping your application.");
    setBusy(true);
    const fd = new FormData();
    fd.append("job_id", j.id);
    fd.append("name", form.name);
    fd.append("email", form.email);
    fd.append("phone", form.phone);
    fd.append("linkedin", form.linkedin);
    fd.append("cover_letter", form.cover_letter);
    fd.append("consent", "yes");
    fd.append("website", "");
    if (file) fd.append("cv", file);
    try {
      const r = await fetch("/api/apply", { method: "POST", body: fd });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "Something went wrong.");
      setDone(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SiteShell>
      <section className="bg-mesh pb-16 pt-32">
        <div className="container-narrow">
          <Link to="/careers" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-accent"><ArrowLeft className="h-4 w-4" /> All openings</Link>
          <h1 className="max-w-3xl font-display text-4xl font-bold md:text-5xl">{j.title}</h1>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground">
            {j.department && <span className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" /> {j.department}</span>}
            {j.location && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {j.location}</span>}
            {j.employment_type && <span>{j.employment_type}</span>}
            {j.apply_by && <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /> Apply by {longDate(j.apply_by)}</span>}
          </div>
        </div>
      </section>
      <article className="container-narrow grid gap-12 py-14 lg:grid-cols-[1fr_380px]">
        <div>
          {j.summary && <p className="mb-8 text-lg text-muted-foreground">{j.summary}</p>}
          {j.description && <Rich html={j.description} className="text-lg" />}
          <div className="mt-10"><ShareButtons url={`${SITE_ORIGIN}/careers/${j.slug}`} title={`${j.title} at ${SITE_NAME}`} /></div>
        </div>
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="glass card-shadow rounded-2xl p-6">
            {done ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h2 className="mt-4 font-display text-xl font-bold">Application sent</h2>
                <p className="mt-2 text-sm text-muted-foreground">Thank you for applying! We've sent you a confirmation email and will be in touch if your profile matches what we're looking for.</p>
                <button type="button" onClick={() => navigate({ to: "/careers" })} className="mt-6 text-sm font-semibold text-accent hover:underline">Back to openings</button>
              </div>
            ) : !j.open ? (
              <div className="py-6 text-center text-muted-foreground">
                <p className="font-semibold">This position is no longer accepting applications.</p>
                <Link to="/careers" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">See other openings</Link>
              </div>
            ) : (
              <>
                <h2 className="mb-4 font-display text-lg font-bold">Apply for this role</h2>
                <form onSubmit={submit} className="space-y-3">
                  <input tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                  <input required maxLength={200} placeholder="Full name *" aria-label="Full name" className={FIELD} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  <input required type="email" maxLength={320} placeholder="Email *" aria-label="Email" className={FIELD} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  <input type="tel" maxLength={40} placeholder="Phone (optional)" aria-label="Phone" className={FIELD} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  <input type="url" maxLength={500} placeholder="LinkedIn / portfolio link (optional)" aria-label="LinkedIn" className={FIELD} value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} />
                  <div>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/30 px-4 py-3 text-sm text-muted-foreground hover:border-accent">
                      <Upload className="h-4 w-4" /> {file ? file.name : "Upload your CV (PDF or Word)"}
                      <input type="file" accept=".pdf,.doc,.docx" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                    </label>
                  </div>
                  <textarea rows={4} maxLength={8000} placeholder="Cover letter (optional) — tell us why you're a great fit" aria-label="Cover letter" className={`${FIELD} h-auto py-3`} value={form.cover_letter} onChange={(e) => setForm({ ...form, cover_letter: e.target.value })} />
                  <label className="flex items-start gap-2 text-sm text-muted-foreground">
                    <input type="checkbox" className="mt-1" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                    I agree that {SITE_NAME} may keep my application and CV to consider me for this and future roles. *
                  </label>
                  <button type="submit" disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-60">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Submit application
                  </button>
                </form>
              </>
            )}
          </div>
        </aside>
      </article>
    </SiteShell>
  );
}

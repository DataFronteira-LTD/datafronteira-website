import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Calendar, CalendarX, CheckCircle2, ExternalLink, MapPin } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { cancelRegistration, getRegistration, type RegDetails } from "@/lib/engage.functions";
import { AddToCalendar } from "@/components/site/Engage";
import { SITE_NAME } from "@/lib/site-origin";
import { eventWhen } from "@/lib/dates";
import { useServerFn } from "@tanstack/react-start";

export const Route = createFileRoute("/registration/$token")({
  loader: async ({ params }) => {
    if (!/^[a-f0-9]{32}$/.test(params.token)) throw notFound();
    const r = await getRegistration({ data: { token: params.token } });
    if (!r) throw notFound();
    return r;
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `Your registration: ${loaderData.event.title} | ${SITE_NAME}` : "Registration" }] }),
  component: RegistrationPage,
});

function RegistrationPage() {
  const data = Route.useLoaderData();
  const { token } = Route.useParams();
  const cancel = useServerFn(cancelRegistration);
  const [cancelled, setCancelled] = useState(data.cancelled);
  const e = data.event;
  const past = new Date(e.starts_at) < new Date();

  async function doCancel() {
    if (!confirm("Are you sure you want to cancel your registration?")) return;
    try {
      await cancel({ data: { token } });
      setCancelled(true);
      toast.success("Your registration has been cancelled.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <SiteShell>
      <div className="container-narrow py-20">
        <div className="mx-auto max-w-xl rounded-2xl border bg-card p-8 shadow-lg md:p-10">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-accent">{cancelled ? "Cancelled" : past ? "Past event" : "Your registration"}</p>
          <h1 className="font-display text-2xl font-bold">{e.title}</h1>
          <div className="mt-4 space-y-2 text-muted-foreground">
            <p className="flex items-center gap-2"><Calendar className="h-4 w-4 shrink-0" /> {eventWhen(e.starts_at)}</p>
            {e.location && <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0" /> {e.location}</p>}
          </div>
          {!cancelled && !past && data.joinUrl && (
            <a href={data.joinUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground hover:opacity-90">
              <ExternalLink className="h-4 w-4" /> Join the event
            </a>
          )}
          {!cancelled && !past && (
            <div className="mt-6 rounded-lg border bg-muted/30 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Add to your calendar</p>
              <AddToCalendar e={{ ...e, ends_at: null }} />
            </div>
          )}
          {data.certificate && (
            <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <CheckCircle2 className="mb-1 inline h-4 w-4 text-emerald-600" /> Your certificate of attendance is ready — <Link to="/certificate/$token" params={{ token }} className="font-semibold text-emerald-700 underline">view it here</Link>.
            </div>
          )}
          {!cancelled && !past && (
            <div className="mt-8 border-t pt-6">
              <p className="mb-3 text-sm text-muted-foreground">Can't make it after all?</p>
              <button type="button" onClick={doCancel} className="inline-flex items-center gap-1 text-sm font-semibold text-destructive hover:underline">
                <CalendarX className="h-4 w-4" /> Cancel my registration
              </button>
            </div>
          )}
          {cancelled && (
            <p className="mt-6 text-sm text-muted-foreground">Your registration has been cancelled. You can register again from the <Link to={`/events#${e.slug}` as never} className="text-accent underline">event page</Link>.</p>
          )}
        </div>
      </div>
    </SiteShell>
  );
}

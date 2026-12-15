import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Download, ExternalLink, Globe, MousePointerClick } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { getMe } from "@/lib/auth.functions";
import { getStats } from "@/lib/insights.functions";

export const Route = createFileRoute("/_authenticated/admin/stats")({
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.role === "author") throw redirect({ to: "/admin" });
  },
  component: Stats,
});

const PERIODS = [7, 30, 90, 365] as const;
type Period = (typeof PERIODS)[number];
const fmt = (n: number) => n.toLocaleString("en");
const dayLabel = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });

function Stats() {
  const fn = useServerFn(getStats);
  const [days, setDays] = useState<Period>(30);
  const { data, isLoading } = useQuery({ queryKey: ["stats", days], queryFn: () => fn({ data: { days } }) });
  const change = data && data.previous > 0 ? Math.round(((data.total - data.previous) / data.previous) * 100) : null;
  const downloads = data?.downloads.reduce((a, d) => a + d.n, 0) ?? 0;

  return (
    <AdminPage
      title="Statistics"
      description="How many people visit the website, what they read, where they come from and what they download. Counted without cookies or personal data."
      actions={
        <div className="flex rounded-lg border bg-card p-1" role="group" aria-label="Time period">
          {PERIODS.map((p) => (
            <button key={p} onClick={() => setDays(p)} aria-pressed={days === p} className={`rounded-md px-3 py-1.5 text-sm ${days === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {p === 365 ? "12 months" : `${p} days`}
            </button>
          ))}
        </div>
      }
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Tile label="Page views" value={data ? fmt(data.total) : "—"} sub={change === null ? "No earlier period to compare" : (
          <span className={`inline-flex items-center gap-0.5 ${change >= 0 ? "text-emerald-700" : "text-red-700"}`}>
            {change >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{Math.abs(change)}% vs the previous {days === 365 ? "12 months" : `${days} days`}
          </span>
        )} />
        <Tile label="Most read" value={data?.pages[0] ? (data.pages[0].title ?? data.pages[0].path) : "—"} sub={data?.pages[0] ? `${fmt(data.pages[0].n)} views` : ""} small />
        <Tile label="Downloads" value={data ? fmt(downloads) : "—"} sub="PDFs and documents" />
      </div>

      <div className="mb-6 rounded-2xl border bg-card p-5">
        <h2 className="mb-4 font-semibold">Page views per {days === 365 ? "week" : "day"}</h2>
        {isLoading || !data ? <div className="h-56 animate-pulse rounded-lg bg-muted" /> : <ViewsChart series={data.series} weekly={days === 365} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <List title="Most visited pages" icon={MousePointerClick} empty="No visits recorded yet." rows={(data?.pages ?? []).map((p) => ({
          key: p.path, n: p.n,
          label: <a href={p.path} target="_blank" rel="noreferrer" className="hover:text-accent">{p.title ?? p.path}{p.title && <span className="ml-1 text-xs text-muted-foreground">{p.path}</span>}</a>,
        }))} />
        <List title="Where visitors come from" icon={Globe} empty="No visits from other websites yet. Visitors who type the address or use a bookmark aren't listed." rows={(data?.referrers ?? []).map((r) => ({ key: r.host, n: r.n, label: r.host }))} />
        <List title="Downloads" icon={Download} empty="No downloads yet." rows={(data?.downloads ?? []).map((d) => ({
          key: d.path, n: d.n,
          label: <a href={d.path} target="_blank" rel="noreferrer" className="hover:text-accent">{d.title} <ExternalLink className="inline h-3 w-3" /></a>,
        }))} />
        <div className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
          <h2 className="mb-2 font-semibold text-foreground">About these numbers</h2>
          <p>Every page opened on the public site counts once. Staff pages, search engines and other robots are left out. No cookies are used and no visitor is identified, so no consent is needed.</p>
          <p className="mt-2">For deeper analysis (countries, devices, campaigns), add a Google Analytics ID under <Link to="/admin/settings" className="text-accent underline">Site Settings</Link>. Visitors who decline cookies are still counted here.</p>
        </div>
      </div>
    </AdminPage>
  );
}

function Tile({ label, value, sub, small }: { label: string; value: React.ReactNode; sub: React.ReactNode; small?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 font-bold ${small ? "truncate text-lg" : "text-3xl"}`} title={typeof value === "string" ? value : undefined}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function List({ title, icon: Icon, rows, empty }: { title: string; icon: React.ComponentType<{ className?: string }>; rows: { key: string; label: React.ReactNode; n: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="rounded-2xl border bg-card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><Icon className="h-4 w-4 text-muted-foreground" /> {title}</h2>
      {!rows.length && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md px-2 py-1.5 text-sm">
            <span className="absolute inset-y-0 left-0 rounded-md bg-primary/[0.07]" style={{ width: `${(r.n / max) * 100}%` }} aria-hidden />
            <span className="relative min-w-0 truncate">{r.label}</span>
            <span className="relative shrink-0 tabular-nums text-muted-foreground">{fmt(r.n)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Column chart: one series (page views), thin bars with rounded tops, hover tooltip, table view. */
function ViewsChart({ series, weekly }: { series: { day: string; n: number }[]; weekly: boolean }) {
  const bars = useMemo(() => {
    if (!weekly) return series.map((s) => ({ key: s.day, label: dayLabel(s.day, { weekday: "short", day: "numeric", month: "short" }), short: dayLabel(s.day, { day: "numeric", month: "short" }), n: s.n }));
    const out: { key: string; label: string; short: string; n: number }[] = [];
    for (let i = 0; i < series.length; i += 7) {
      const chunk = series.slice(i, i + 7);
      out.push({ key: chunk[0].day, label: `Week of ${dayLabel(chunk[0].day, { day: "numeric", month: "short", year: "numeric" })}`, short: dayLabel(chunk[0].day, { month: "short" }), n: chunk.reduce((a, c) => a + c.n, 0) });
    }
    return out;
  }, [series, weekly]);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.n));
  const top = max <= 4 ? 4 : Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max)))) * Math.pow(10, Math.floor(Math.log10(max)));
  const ticks = [0, top / 2, top];
  const every = Math.ceil(bars.length / 8);

  if (max === 0) return <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">No visits recorded in this period yet.</p>;
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground" style={{ height: 224 }}>
          {ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t / top) * 100}%` }}>{fmt(t)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: 224 }} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-border/60" style={{ top: `${(1 - t / top) * 100}%` }} aria-hidden />)}
          <div className="absolute inset-0 flex items-end" style={{ gap: 2 }} role="img" aria-label={`Page views per ${weekly ? "week" : "day"}, highest ${fmt(max)}`}>
            {bars.map((b, i) => (
              <div key={b.key} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${b.label}: ${fmt(b.n)} views`}>
                <div className={`w-full rounded-t-[4px] ${hover === i ? "bg-primary" : "bg-primary/80"}`} style={{ height: `${(b.n / top) * 100}%`, minHeight: b.n ? 2 : 0 }} />
              </div>
            ))}
          </div>
          {hover !== null && (
            <div className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg" style={{ left: `${((hover + 0.5) / bars.length) * 100}%`, bottom: `${Math.min(85, (bars[hover].n / top) * 100) + 4}%` }}>
              <p className="text-muted-foreground">{bars[hover].label}</p>
              <p className="font-semibold text-foreground">{fmt(bars[hover].n)} views</p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-12 mt-2 flex text-xs text-muted-foreground" style={{ gap: 2 }}>
        {bars.map((b, i) => <span key={b.key} className="flex-1 truncate text-center">{i % every === 0 ? b.short : ""}</span>)}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <thead><tr className="text-muted-foreground"><th className="py-1 font-medium">{weekly ? "Week" : "Day"}</th><th className="py-1 text-right font-medium">Views</th></tr></thead>
          <tbody>{bars.map((b) => <tr key={b.key} className="border-t"><td className="py-1">{b.label}</td><td className="py-1 text-right tabular-nums">{fmt(b.n)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

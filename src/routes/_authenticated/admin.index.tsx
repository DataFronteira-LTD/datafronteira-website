import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BarChart3, Calendar, CheckCircle2, Circle, FileText, FolderOpen, Image as ImageIcon, Info, Mail, Pencil, Plus, Send, TriangleAlert, X } from "lucide-react";
import { dashboardInsights, dismissChecklist } from "@/lib/insights.functions";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { adminStats } from "@/lib/admin.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/")({ component: Dashboard });

function Dashboard() {
  const stats = useServerFn(adminStats);
  const { user, isEditor } = useAuth();
  const { data } = useQuery({ queryKey: ["admin-stats"], queryFn: () => stats() });
  const cards = [
    { label: "Pages", n: data?.pages, icon: FileText, to: "/admin/pages" },
    { label: "Blog posts", n: data?.posts, icon: Pencil, to: "/admin/posts" },
    { label: "Resources", n: data?.documents, icon: FolderOpen, to: "/admin/documents" },
    { label: "Events", n: data?.events, icon: Calendar, to: "/admin/events" },
    { label: "Unread messages", n: data?.unread, icon: Mail, to: "/admin/messages", hot: (data?.unread ?? 0) > 0 },
    { label: "Newsletter subscribers", n: data?.subscribers, icon: Send, to: "/admin/newsletter" },
    { label: "Media files", n: data?.media, icon: ImageIcon, to: "/admin/media" },
  ];
  const insightsFn = useServerFn(dashboardInsights);
  const { data: ins } = useQuery({ queryKey: ["dashboard-insights"], queryFn: () => insightsFn() });
  return (
    <AdminPage title={`Welcome${user?.display_name ? `, ${user.display_name.split(" ")[0]}` : ""}`} description="Here's a snapshot of your website.">
      {isEditor && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link to="/admin/posts/$id" params={{ id: "new" }} className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:opacity-90"><Plus className="h-4 w-4" /> New blog post</Link>
          <Link to="/admin/events" className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-semibold hover:border-accent"><Calendar className="h-4 w-4" /> Add an event</Link>
          <Link to="/admin/documents" className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-semibold hover:border-accent"><FolderOpen className="h-4 w-4" /> Upload resources</Link>
          <Link to="/admin/pages" className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-semibold hover:border-accent"><FileText className="h-4 w-4" /> Edit pages</Link>
        </div>
      )}
      {ins && <Insights data={ins} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} to={c.to as never} className={`group rounded-2xl border bg-card p-5 transition hover:border-accent ${c.hot ? "border-accent/60" : ""}`}>
            <div className="flex items-center justify-between">
              <c.icon className="h-5 w-5 text-accent" />
              <span className="text-xs text-muted-foreground group-hover:text-accent">Open →</span>
            </div>
            <div className="mt-3 text-3xl font-bold">{c.n ?? "—"}</div>
            <div className="mt-1 text-sm text-muted-foreground">{c.label}</div>
          </Link>
        ))}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Latest messages</h2>
          <ul className="mt-3 divide-y text-sm">
            {(data?.recentMessages ?? []).map((m) => (
              <li key={String(m.id)} className="flex items-center justify-between gap-4 py-2.5">
                <span className="min-w-0 truncate">{!m.is_read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent" />}<strong>{String(m.name)}</strong> — {String(m.subject ?? "(no subject)")}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(String(m.created_at)).toLocaleDateString()}</span>
              </li>
            ))}
            {!data?.recentMessages?.length && <li className="py-3 text-muted-foreground">No messages yet.</li>}
          </ul>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Recently edited pages</h2>
          <ul className="mt-3 divide-y text-sm">
            {(data?.recentPages ?? []).map((p) => (
              <li key={String(p.id)} className="flex items-center justify-between gap-4 py-2.5">
                <Link to="/admin/pages/$id" params={{ id: String(p.id) }} className="truncate font-medium hover:text-accent">{String(p.title)}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(String(p.updated_at)).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AdminPage>
  );
}

type InsightsData = Awaited<ReturnType<typeof dashboardInsights>>;

function Insights({ data }: { data: InsightsData }) {
  const dismiss = useServerFn(dismissChecklist);
  const qc = useQueryClient();
  // Items the site can't check by itself are ticked once they've been opened (remembered in this browser).
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const out: Record<string, boolean> = {};
    for (const c of data.checklist) if ("manual" in c && c.manual) out[c.key] = localStorage.getItem(`admin-check-${c.key}`) === "1";
    setSeen(out);
  }, [data.checklist]);
  const checklist = data.checklist.map((c) => ("manual" in c && c.manual ? { ...c, done: !!seen[c.key] } : c));
  const markSeen = (key: string) => { try { localStorage.setItem(`admin-check-${key}`, "1"); } catch { /* ignore */ } };
  const left = checklist.filter((c) => !c.done).length;
  const change = data.viewsPrev7 ? Math.round(((data.views7 - data.viewsPrev7) / data.viewsPrev7) * 100) : null;
  return (
    <div className="mb-8 grid gap-6 lg:grid-cols-3">
      <div className="rounded-2xl border bg-card p-5 lg:col-span-2">
        <h2 className="font-semibold">Needs attention</h2>
        {data.items.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> All caught up — nothing needs your attention right now.</p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {data.items.map((it) => (
              <li key={it.key}>
                <Link to={it.to as never} className="flex items-start gap-3 py-2.5 hover:text-accent">
                  {it.tone === "warn" ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" />}
                  <span>{it.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-6">
        {data.canSeeStats && (
          <Link to="/admin/stats" className="block rounded-2xl border bg-card p-5 hover:border-accent">
            <div className="flex items-center justify-between"><BarChart3 className="h-5 w-5 text-accent" /><span className="text-xs text-muted-foreground">Statistics →</span></div>
            <div className="mt-3 text-3xl font-bold">{data.views7.toLocaleString("en")}</div>
            <div className="mt-1 text-sm text-muted-foreground">page views in the last 7 days{change !== null && <> · <span className={change >= 0 ? "text-emerald-700" : "text-red-700"}>{change >= 0 ? "+" : ""}{change}%</span></>}</div>
          </Link>
        )}
        {!data.checklistDismissed && left > 0 && (
          <div className="rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Getting started</h2>
              <button type="button" aria-label="Hide checklist" title="Hide checklist" className="text-muted-foreground hover:text-foreground" onClick={async () => { await dismiss({ data: { dismissed: true } }); qc.invalidateQueries({ queryKey: ["dashboard-insights"] }); }}><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{checklist.length - left} of {checklist.length} done</p>
            <ul className="mt-3 space-y-2 text-sm">
              {checklist.map((c) => (
                <li key={c.key}>
                  <Link to={c.to as never} onClick={() => markSeen(c.key)} className={`flex items-start gap-2 ${c.done ? "text-muted-foreground line-through" : "hover:text-accent"}`}>
                    {c.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

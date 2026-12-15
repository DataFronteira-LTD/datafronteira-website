import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Calendar, FileText, FolderOpen, Image as ImageIcon, Mail, Pencil, Plus, Send } from "lucide-react";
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

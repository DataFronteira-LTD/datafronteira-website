import { createFileRoute, redirect } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getMe } from "@/lib/auth.functions";
import { listActivity } from "@/lib/system.functions";

export const Route = createFileRoute("/_authenticated/admin/activity")({
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.role !== "admin") throw redirect({ to: "/admin" });
  },
  component: Activity,
});

const ENTITY: Record<string, string> = {
  pages: "page", blog_posts: "blog post", events: "event", documents: "document", publications: "publication",
  team_members: "team member", partners: "partner", media: "file", settings: "", user: "user", redirect: "redirect",
  newsletter: "newsletter", message: "message", member: "member", subscriber: "subscriber", backup: "backup",
};

function Activity() {
  const list = useServerFn(listActivity);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, fetchNextPage, hasNextPage, isFetching } = useInfiniteQuery({
    queryKey: ["activity", debounced],
    queryFn: ({ pageParam }) => list({ data: { q: debounced || undefined, before: pageParam } }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length === 100 ? last[last.length - 1].id : undefined),
  });
  const rows = data?.pages.flat() ?? [];

  return (
    <AdminPage title="Activity log" description="Who changed what on the website, and when. Kept for one year.">
      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by person, action or item…" className="pl-9" />
      </div>
      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">What</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap p-3 text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
                <td className="p-3">{r.user_label ?? "System"}</td>
                <td className="p-3">
                  <span className="font-medium">{r.action}</span>
                  {r.entity && ENTITY[r.entity] !== "" && <span className="text-muted-foreground"> {ENTITY[r.entity] ?? r.entity}</span>}
                  {r.label && <span> — {r.label}</span>}
                </td>
              </tr>
            ))}
            {!isFetching && !rows.length && <tr><td colSpan={3} className="p-6 text-muted-foreground">Nothing recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {hasNextPage && <Button variant="outline" className="mt-4" disabled={isFetching} onClick={() => fetchNextPage()}>{isFetching ? "Loading…" : "Show older"}</Button>}
    </AdminPage>
  );
}

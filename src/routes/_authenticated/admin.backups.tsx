import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Database, Download, FolderArchive } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { fmtBytes } from "@/components/admin/upload";
import { getMe } from "@/lib/auth.functions";
import { listBackups } from "@/lib/system.functions";

export const Route = createFileRoute("/_authenticated/admin/backups")({
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.role !== "admin") throw redirect({ to: "/admin" });
  },
  component: Backups,
});

function Backups() {
  const list = useServerFn(listBackups);
  const { data, isLoading } = useQuery({ queryKey: ["backups"], queryFn: () => list() });
  const files = data?.files ?? [];
  const latest = files[0];
  const ageHours = latest ? (Date.now() - new Date(latest.modified).getTime()) / 3_600_000 : Infinity;

  return (
    <AdminPage title="Backups" description="A copy of the website's database and uploaded files is made automatically every night and kept for 14 days.">
      <div className={`mb-6 rounded-2xl border p-5 ${ageHours < 30 ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
        {isLoading ? <p className="text-sm">Checking…</p>
          : latest ? (
            <p className="text-sm">
              {ageHours < 30 ? "✓ Backups are running." : "⚠ The newest backup is more than a day old — the nightly job may have stopped. Ask your developer to check the cPanel cron job."}
              {" "}Latest: <strong>{new Date(latest.modified).toLocaleString()}</strong>.
            </p>
          ) : <p className="text-sm">⚠ No backups found yet. The first one runs tonight.</p>}
        <p className="mt-2 text-xs text-muted-foreground">Tip: download a copy once a month and keep it somewhere other than this server (e.g. Google Drive), so you're covered even if the hosting account has a problem.</p>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {files.map((f) => (
          <div key={f.name} className="flex items-center justify-between gap-4 p-4">
            <div className="flex min-w-0 items-center gap-3">
              {f.name.includes("-db-") ? <Database className="h-5 w-5 shrink-0 text-muted-foreground" /> : <FolderArchive className="h-5 w-5 shrink-0 text-muted-foreground" />}
              <div className="min-w-0">
                <p className="truncate font-medium">{f.name.includes("-db-") ? "Database (all text, pages, settings)" : "Uploaded files (images, videos, documents)"}</p>
                <p className="text-xs text-muted-foreground">{new Date(f.modified).toLocaleString()} · {fmtBytes(f.size)}</p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline"><a href={`/api/admin/backup/${encodeURIComponent(f.name)}`}><Download className="mr-1 h-4 w-4" /> Download</a></Button>
          </div>
        ))}
        {!isLoading && !files.length && <p className="p-6 text-sm text-muted-foreground">Nothing here yet.</p>}
      </div>
    </AdminPage>
  );
}

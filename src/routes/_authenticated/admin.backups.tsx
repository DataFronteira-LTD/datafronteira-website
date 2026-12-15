import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, CloudUpload, Copy, Database, Download, FolderArchive, Mail, TriangleAlert } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtBytes } from "@/components/admin/upload";
import { getMe } from "@/lib/auth.functions";
import { listBackups } from "@/lib/system.functions";
import { copyOffsiteNow, disconnectGoogleDrive, offsiteInfo, offsiteProgress, saveDriveSettings, saveNotifySettings } from "@/lib/safety.functions";

export const Route = createFileRoute("/_authenticated/admin/backups")({
  beforeLoad: async () => {
    const me = await getMe();
    if (me?.role !== "admin") throw redirect({ to: "/admin" });
  },
  validateSearch: (s: Record<string, unknown>) => ({
    drive: typeof s.drive === "string" ? s.drive : undefined,
    drive_error: typeof s.drive_error === "string" ? s.drive_error : undefined,
  }),
  component: Backups,
});

const when = (iso: string) => (iso ? new Date(iso).toLocaleString() : "never");

function Backups() {
  const list = useServerFn(listBackups);
  const { data, isLoading } = useQuery({ queryKey: ["backups"], queryFn: () => list() });
  const files = data?.files ?? [];
  const latest = files[0];
  const ageHours = latest ? (Date.now() - new Date(latest.modified).getTime()) / 3_600_000 : Infinity;

  return (
    <AdminPage title="Backups" description="A copy of the website's database and uploaded files is made automatically every night, kept on the server for 14 days, and copied off the server.">
      <div className={`mb-6 rounded-2xl border p-5 ${ageHours < 30 ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
        {isLoading ? <p className="text-sm">Checking…</p>
          : latest ? (
            <p className="text-sm">
              {ageHours < 30 ? "✓ Nightly backups are running." : "⚠ The newest backup is more than a day old — the nightly job may have stopped. Ask your developer to check the cPanel cron job."}
              {" "}Latest: <strong>{new Date(latest.modified).toLocaleString()}</strong>.
            </p>
          ) : <p className="text-sm">⚠ No backups found yet. The first one runs tonight.</p>}
      </div>

      <OffServer />

      <h2 className="mb-3 mt-8 font-semibold">On this server (last 14 days)</h2>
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

function OffServer() {
  const info = useServerFn(offsiteInfo);
  const saveDrive = useServerFn(saveDriveSettings);
  const disconnect = useServerFn(disconnectGoogleDrive);
  const saveNotify = useServerFn(saveNotifySettings);
  const copyNow = useServerFn(copyOffsiteNow);
  const progress = useServerFn(offsiteProgress);
  const qc = useQueryClient();
  const search = Route.useSearch();
  const { data } = useQuery({ queryKey: ["offsite"], queryFn: () => info() });
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [emails, setEmails] = useState({ alert_email: "", backup_email: "" });
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<string>("");

  useEffect(() => {
    if (!data) return;
    setClientId(data.drive.client_id);
    setEmails(data.notify);
    setRunning(data.status.running);
  }, [data]);

  useEffect(() => {
    if (search.drive === "connected") toast.success("Google Drive is connected");
    if (search.drive_error) toast.error(search.drive_error);
  }, [search.drive, search.drive_error]);

  // Follow a running copy until it finishes.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      try {
        const s = await progress();
        setLive(s.detail);
        if (!s.running) {
          setRunning(false);
          qc.invalidateQueries({ queryKey: ["offsite"] });
          if (s.ok) toast.success(s.detail);
          else toast.error(s.detail);
        }
      } catch { /* keep trying */ }
    }, 2500);
    return () => clearInterval(t);
  }, [running, progress, qc]);

  if (!data) return <div className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">Loading…</div>;
  const { drive, status, effective } = data;
  const err = (e: unknown) => toast.error((e as Error).message);
  const refresh = () => qc.invalidateQueries({ queryKey: ["offsite"] });

  return (
    <div className="space-y-6">
      {/* Status */}
      <div className={`flex gap-3 rounded-2xl border p-5 ${status.last_success_at && status.ok ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
        {status.last_success_at && status.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /> : <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />}
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">Off-server copy</p>
          <p className="mt-1">
            {running ? (live || status.detail || "Working…")
              : status.finished_at ? <>{status.detail} <span className="text-muted-foreground">({when(status.finished_at)})</span></>
              : "No copy has been made yet."}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Each night the newest backup is saved to {drive.connected ? <>Google Drive (<strong>{drive.account_email}</strong>)</> : "Google Drive once you connect it below"}; if that isn't possible it is emailed to <strong>{effective.backup_email || "—"}</strong> instead.
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={running} onClick={async () => {
          try { const r = await copyNow(); setRunning(true); setLive("Starting…"); if (!r.started) toast.message("A copy is already running"); } catch (e) { err(e); }
        }}><CloudUpload className="mr-1 h-4 w-4" /> {running ? "Copying…" : "Copy now"}</Button>
      </div>

      {/* Google Drive */}
      <div className="space-y-4 rounded-2xl border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Google Drive</h2>
          {drive.connected
            ? <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Connected · {drive.account_email}</span>
            : <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Not connected</span>}
        </div>
        {drive.last_error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Last problem: {drive.last_error}</p>}

        {drive.connected ? (
          <div className="space-y-3 text-sm">
            <p>Backups go to the folder <strong>“{drive.folder}”</strong> in that Google account. The newest 30 database copies and 4 weekly copies of the uploaded files are kept; older ones are removed automatically.</p>
            <p className="text-muted-foreground">The website can only see the files it creates itself — it has no access to anything else in the Drive.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm"><a href="/api/admin/google/start">Reconnect / switch account</a></Button>
              <Button variant="outline" size="sm" onClick={async () => {
                if (!confirm("Disconnect Google Drive? Backups will be emailed instead until you connect again.")) return;
                try { await disconnect(); toast.success("Disconnected"); refresh(); } catch (e) { err(e); }
              }}>Disconnect</Button>
            </div>
          </div>
        ) : (
          <>
            <details className="rounded-xl border bg-muted/40 p-4 text-sm" open={!drive.client_id}>
              <summary className="cursor-pointer font-medium">One-time setup in Google (about 5 minutes)</summary>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>Open <a className="text-accent underline" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud Console</a> while signed in to the Google account that should hold the backups, and create a project (any name, e.g. “Website backups”).</li>
                <li>Go to <em>APIs &amp; Services → Library</em>, search for <strong>Google Drive API</strong> and click <em>Enable</em>.</li>
                <li>Go to <em>Google Auth Platform</em> (or <em>OAuth consent screen</em>) → <em>Get started</em>. App name: your organisation’s name; audience: <strong>External</strong>; your email as contact.</li>
                <li>Under <em>Audience</em>, click <strong>Publish app</strong> (status “In production”). Otherwise Google disconnects the backup every 7 days.</li>
                <li>Under <em>Clients</em>, click <em>Create client</em> → type <strong>Web application</strong>. Under <em>Authorised redirect URIs</em> add exactly:
                  <div className="mt-1 flex items-center gap-2">
                    <code className="break-all rounded bg-background px-2 py-1 font-mono text-xs">{drive.redirect_uri}</code>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => { navigator.clipboard.writeText(drive.redirect_uri); toast.success("Copied"); }}><Copy className="h-3.5 w-3.5" /></Button>
                  </div>
                </li>
                <li>Copy the <strong>Client ID</strong> and <strong>Client secret</strong> into the boxes below and click Save, then <em>Connect Google Drive</em>.</li>
                <li>Google may warn that the app “isn’t verified” — that’s expected for your own private app. Click <em>Advanced → Go to … (unsafe)</em> and allow access.</li>
              </ol>
            </details>
            <form className="grid gap-3 md:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault();
              try { await saveDrive({ data: { client_id: clientId.trim(), client_secret: secret.trim() || null } }); setSecret(""); toast.success("Saved"); refresh(); } catch (x) { err(x); }
            }}>
              <div><Label>Client ID</Label><Input value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="1234-abc.apps.googleusercontent.com" /></div>
              <div><Label>Client secret</Label><Input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={drive.has_secret ? "•••••••• (saved — leave empty to keep)" : "GOCSPX-…"} /></div>
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <Button type="submit" variant="outline">Save</Button>
                <Button asChild disabled={!drive.client_id || !drive.has_secret}>
                  <a href={drive.client_id && drive.has_secret ? "/api/admin/google/start" : undefined} aria-disabled={!drive.client_id || !drive.has_secret}>Connect Google Drive</a>
                </Button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Email */}
      <form className="space-y-4 rounded-2xl border bg-card p-6" onSubmit={async (e) => {
        e.preventDefault();
        try { await saveNotify({ data: emails }); toast.success("Saved"); refresh(); } catch (x) { err(x); }
      }}>
        <h2 className="flex items-center gap-2 font-semibold"><Mail className="h-5 w-5 text-accent" /> Emails</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Send backups here when Google Drive isn’t available</Label>
            <Input type="email" value={emails.backup_email} onChange={(e) => setEmails({ ...emails, backup_email: e.target.value })} placeholder={effective.backup_email} />
            <p className="mt-1 text-xs text-muted-foreground">The database (and the uploaded files, when small enough) arrive as attachments. Keep these emails.</p>
          </div>
          <div>
            <Label>Send warnings here</Label>
            <Input type="email" value={emails.alert_email} onChange={(e) => setEmails({ ...emails, alert_email: e.target.value })} placeholder={effective.alert_email} />
            <p className="mt-1 text-xs text-muted-foreground">Failed backups, an expiring https certificate, storage running out, or website errors. At most one email a day per problem.</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Leave empty to use the first admin’s email ({effective.alert_email || "—"}).</p>
        <Button type="submit">Save</Button>
      </form>
    </div>
  );
}

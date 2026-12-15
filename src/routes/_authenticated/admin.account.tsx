import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageField } from "@/components/admin/MediaPicker";
import { changeMyPassword, getMyProfile, mySessions, signOutOtherDevices, twoFactorBegin, twoFactorDisable, twoFactorEnable, twoFactorStatus, updateMyProfile } from "@/lib/auth.functions";
import { LogOut, Monitor, ShieldAlert, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/account")({ component: Account });

function Account() {
  const { user } = useAuth();
  const changePw = useServerFn(changeMyPassword);
  const saveProfile = useServerFn(updateMyProfile);
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const profileFn = useServerFn(getMyProfile);
  const { data: profile } = useQuery({ queryKey: ["my-profile"], queryFn: () => profileFn() });
  const [extra, setExtra] = useState({ job_title: "", bio: "", photo: "" });
  useEffect(() => { if (profile) setExtra({ job_title: profile.job_title, bio: profile.bio, photo: profile.photo }); }, [profile]);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  useEffect(() => setName(user?.display_name ?? ""), [user]);

  return (
    <AdminPage title="My Account" description={`Signed in as ${user?.email ?? ""} (${user?.role ?? ""})`}>
      {user?.needs2fa && (
        <div className="mb-6 flex max-w-3xl gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 text-amber-950">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Please turn on two-step login to continue</p>
            <p className="mt-1 text-sm">This website requires it for your account. Set it up below — it takes about a minute — and the rest of the admin will unlock.</p>
          </div>
        </div>
      )}
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <form className="space-y-4 rounded-2xl border bg-card p-6" onSubmit={async (e) => { e.preventDefault(); try { await saveProfile({ data: { display_name: name, ...extra } }); qc.invalidateQueries({ queryKey: ["me"] }); toast.success("Saved"); } catch (err) { toast.error((err as Error).message); } }}>
          <h2 className="font-semibold">Your profile</h2>
          <div><Label>Display name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /><p className="mt-1 text-xs text-muted-foreground">Used as the default author on blog posts.</p></div>
          <div><Label>Job title</Label><Input value={extra.job_title} onChange={(e) => setExtra({ ...extra, job_title: e.target.value })} placeholder="Data Analyst" /></div>
          <div><Label>Short bio</Label><Textarea rows={3} value={extra.bio} onChange={(e) => setExtra({ ...extra, bio: e.target.value })} placeholder="Two or three sentences about you." /><p className="mt-1 text-xs text-muted-foreground">Shown under your blog posts and on your author page.</p></div>
          <div><Label>Photo</Label><ImageField value={extra.photo} onChange={(v) => setExtra({ ...extra, photo: v })} /></div>
          <Button type="submit">Save</Button>
        </form>
        <form className="space-y-4 rounded-2xl border bg-card p-6" onSubmit={async (e) => {
          e.preventDefault();
          if (pw.next !== pw.again) return toast.error("The new passwords don't match.");
          try { await changePw({ data: { current: pw.current, next: pw.next } }); setPw({ current: "", next: "", again: "" }); toast.success("Password changed"); } catch (err) { toast.error((err as Error).message); }
        }}>
          <h2 className="font-semibold">Change password</h2>
          <div><Label>Current password</Label><Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></div>
          <div><Label>New password</Label><Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={10} /></div>
          <div><Label>Repeat new password</Label><Input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required /></div>
          <p className="text-xs text-muted-foreground">At least 10 characters, with letters and numbers.</p>
          <Button type="submit">Change password</Button>
        </form>
        <TwoStep />
        <Sessions />
      </div>
    </AdminPage>
  );
}

function TwoStep() {
  const status = useServerFn(twoFactorStatus);
  const begin = useServerFn(twoFactorBegin);
  const enable = useServerFn(twoFactorEnable);
  const disable = useServerFn(twoFactorDisable);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["2fa"], queryFn: () => status() });
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pw, setPw] = useState("");
  const [offCode, setOffCode] = useState("");
  const err = (e: unknown) => toast.error((e as Error).message);

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 md:col-span-2">
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-accent" /> Two-step login {data?.enabled && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">On</span>}</h2>
      <p className="text-sm text-muted-foreground">Adds a 6-digit code from your phone when you sign in, so a stolen password alone isn't enough. Use a free app such as Google Authenticator, Microsoft Authenticator or Authy.</p>

      {codes && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">Save these recovery codes now</p>
          <p className="mt-1 text-sm text-amber-900">If you lose your phone, each code lets you sign in once. They won't be shown again — print them or store them in a password manager.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">{codes.map((c) => <span key={c} className="rounded bg-white px-2 py-1 text-center">{c}</span>)}</div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(codes.join("\n")); toast.success("Copied"); }}>Copy codes</Button>
            <Button size="sm" onClick={() => setCodes(null)}>I've saved them</Button>
          </div>
        </div>
      )}

      {!data?.enabled && !setup && (
        <Button onClick={async () => { try { setSetup(await begin()); setCode(""); } catch (e) { err(e); } }}>Set up two-step login</Button>
      )}

      {!data?.enabled && setup && (
        <form className="grid gap-4 md:grid-cols-[220px_1fr]" onSubmit={async (e) => {
          e.preventDefault();
          try { const r = await enable({ data: { code } }); setCodes(r.recoveryCodes); setSetup(null); qc.invalidateQueries({ queryKey: ["2fa"] }); qc.invalidateQueries({ queryKey: ["me"] }); toast.success("Two-step login is on"); } catch (x) { err(x); }
        }}>
          <img src={setup.qr} alt="QR code to scan with your authenticator app" className="h-[220px] w-[220px] rounded-lg border bg-white p-2" />
          <div className="space-y-3 text-sm">
            <p><strong>1.</strong> In your authenticator app, tap <em>Add</em> and scan this QR code.</p>
            <p className="text-muted-foreground">Can't scan? Enter this key instead: <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{setup.secret}</code></p>
            <p><strong>2.</strong> Type the 6-digit code the app shows:</p>
            <Input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className="max-w-[180px] text-center tracking-widest" required />
            <div className="flex gap-2"><Button type="submit">Turn on</Button><Button type="button" variant="outline" onClick={() => setSetup(null)}>Cancel</Button></div>
          </div>
        </form>
      )}

      {data?.enabled && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
          e.preventDefault();
          if (!confirm("Turn off two-step login? Your account will only be protected by your password.")) return;
          try { await disable({ data: { password: pw, code: offCode } }); setPw(""); setOffCode(""); qc.invalidateQueries({ queryKey: ["2fa"] }); toast.success("Two-step login is off"); } catch (x) { err(x); }
        }}>
          <p className="w-full text-sm text-muted-foreground">Recovery codes left: <strong>{data.recoveryLeft}</strong>. To get new codes, turn two-step login off and on again.</p>
          <div><Label>Your password (to turn it off)</Label><Input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
          <div><Label>Current 6-digit code (or a recovery code)</Label><Input inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={offCode} onChange={(e) => setOffCode(e.target.value)} required className="w-48" /></div>
          <Button type="submit" variant="outline">Turn off</Button>
        </form>
      )}
    </div>
  );
}

function Sessions() {
  const list = useServerFn(mySessions);
  const signOutOthers = useServerFn(signOutOtherDevices);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["my-sessions"], queryFn: () => list() });
  const others = (data ?? []).filter((s) => !s.current).length;
  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 md:col-span-2">
      <h2 className="flex items-center gap-2 font-semibold"><Monitor className="h-5 w-5 text-accent" /> Where you're signed in</h2>
      <div className="divide-y rounded-xl border">
        {(data ?? []).map((s, i) => (
          <div key={i} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <span>{s.device}{s.current && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">This browser</span>}</span>
            <span className="text-muted-foreground">since {new Date(s.since).toLocaleString()} · {s.ip}</span>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">You get an email whenever your account signs in from a new browser. If you see something you don't recognise, sign out the other devices and change your password.</p>
      <Button variant="outline" disabled={!others} onClick={async () => {
        if (!confirm("Sign out of every other browser and device? You'll stay signed in here.")) return;
        try { await signOutOthers(); qc.invalidateQueries({ queryKey: ["my-sessions"] }); toast.success("Signed out everywhere else"); } catch (e) { toast.error((e as Error).message); }
      }}><LogOut className="mr-1 h-4 w-4" /> Sign out all other devices{others ? ` (${others})` : ""}</Button>
    </div>
  );
}

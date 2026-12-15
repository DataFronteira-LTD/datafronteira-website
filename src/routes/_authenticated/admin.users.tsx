import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, Plus, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createUserAdmin, deleteUserAdmin, listUsers, updateUserAdmin } from "@/lib/admin.functions";
import { getSecurityPolicy, saveSecurityPolicy } from "@/lib/safety.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/users")({ component: Users });

const ROLES = [
  { v: "admin", l: "Admin", d: "Everything, including users, settings, menus and deleting." },
  { v: "editor", l: "Editor", d: "Edit and publish pages, posts, events, documents; read messages." },
  { v: "author", l: "Author", d: "Write blog post drafts and upload media. Can't publish." },
] as const;

function genPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const a = new Uint32Array(14);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join("") + "7";
}

function Users() {
  const list = useServerFn(listUsers);
  const create = useServerFn(createUserAdmin);
  const update = useServerFn(updateUserAdmin);
  const del = useServerFn(deleteUserAdmin);
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const { data } = useQuery({ queryKey: ["users"], queryFn: () => list() });
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ email: "", display_name: "", role: "editor", password: "" });
  const [reset, setReset] = useState<{ id: string; email: string; password: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });

  async function run(p: Promise<unknown>, ok: string) {
    try { await p; toast.success(ok); refresh(); return true; } catch (e) { toast.error((e as Error).message); return false; }
  }

  return (
    <AdminPage title="Users & Roles" description="People who can sign in to this dashboard." actions={<Button className="bg-accent text-accent-foreground" onClick={() => { setForm({ email: "", display_name: "", role: "editor", password: genPassword() }); setAdding(true); }}><Plus className="mr-2 h-4 w-4" /> Add user</Button>}>
      <div className="mb-4 grid gap-2 text-xs text-muted-foreground md:grid-cols-3">
        {ROLES.map((r) => <div key={r.v} className="rounded-lg border bg-card p-3"><strong className="text-foreground">{r.l}:</strong> {r.d}</div>)}
      </div>
      <SignInSecurity />
      <div className="divide-y rounded-2xl border bg-card">
        {data?.map((u) => (
          <div key={u.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="font-semibold">{u.display_name || u.email} {u.id === me?.id && <span className="text-xs font-normal text-muted-foreground">(you)</span>}</p>
              <p className="text-sm text-muted-foreground">{u.email} · last sign-in {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "never"}</p>
              <p className="mt-1 text-xs">{u.totp_enabled ? <span className="inline-flex items-center gap-1 text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" /> Two-step login on</span> : <span className="text-muted-foreground">Two-step login off</span>}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Select value={u.role} onValueChange={(v) => run(update({ data: { id: u.id, role: v as "admin" } }), "Role updated")}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>)}</SelectContent>
              </Select>
              <label className="flex items-center gap-2 text-sm"><Switch checked={u.active} onCheckedChange={(v) => run(update({ data: { id: u.id, active: v } }), v ? "Account enabled" : "Account disabled")} /> Active</label>
              <Button size="sm" variant="outline" onClick={() => setReset({ id: u.id, email: u.email, password: genPassword() })}><KeyRound className="mr-1 h-4 w-4" /> Set password</Button>
              {u.totp_enabled && <Button size="sm" variant="outline" title="Use if they lost their phone and their recovery codes" onClick={() => { if (confirm(`Turn off two-step login for ${u.email}? Do this only if they lost their phone. They can set it up again under My Account.`)) run(update({ data: { id: u.id, reset2fa: true } }), "Two-step login reset"); }}><ShieldOff className="mr-1 h-4 w-4" /> Reset 2-step</Button>}
              {u.id !== me?.id && <Button size="sm" variant="outline" onClick={() => { if (confirm(`Delete ${u.email}? They will no longer be able to sign in.`)) run(del({ data: { id: u.id } }), "User deleted"); }}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add a user</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(create({ data: form as never }), "User created")) setAdding(false); }}>
            <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Name</Label><Input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></div>
            <div><Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ROLES.map((r) => <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>)}</SelectContent></Select>
            </div>
            <div><Label>Temporary password</Label><Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="font-mono" /><p className="mt-1 text-xs text-muted-foreground">Send this to them privately; they can change it under My Account.</p></div>
            <Button type="submit" className="w-full">Create user</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reset} onOpenChange={(o) => !o && setReset(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Set a new password</DialogTitle></DialogHeader>
          {reset && (
            <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(update({ data: { id: reset.id, password: reset.password } }), "Password changed")) setReset(null); }}>
              <p className="text-sm text-muted-foreground">For <strong>{reset.email}</strong>. They'll be signed out everywhere.</p>
              <Input value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} className="font-mono" />
              <Button type="submit" className="w-full">Save password</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

const POLICY = [
  { v: "off", l: "Optional for everyone" },
  { v: "admin", l: "Required for Admins" },
  { v: "editor", l: "Required for Admins and Editors" },
  { v: "all", l: "Required for everyone" },
] as const;

function SignInSecurity() {
  const get = useServerFn(getSecurityPolicy);
  const save = useServerFn(saveSecurityPolicy);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["security-policy"], queryFn: () => get() });
  if (!data) return null;
  const update = async (next: typeof data) => {
    try {
      await save({ data: next });
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["security-policy"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="mb-6 grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-2">
      <div>
        <Label>Two-step login (code from a phone app)</Label>
        <Select value={data.require_2fa} onValueChange={(v) => update({ ...data, require_2fa: v as typeof data.require_2fa })}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>{POLICY.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">When required, people without it are sent to My Account to set it up before they can use the dashboard.</p>
      </div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Label>Email people when they sign in from a new browser</Label>
          <p className="mt-1 text-xs text-muted-foreground">Helps everyone notice if their password is being used by someone else.</p>
        </div>
        <Switch checked={data.signin_alerts} onCheckedChange={(v) => update({ ...data, signin_alerts: v })} />
      </div>
    </div>
  );
}

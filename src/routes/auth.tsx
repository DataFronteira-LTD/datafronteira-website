import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import logo from "@/assets/logo.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMe, login, loginSecondStep } from "@/lib/auth.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({ next: typeof s.next === "string" && s.next.startsWith("/admin") ? s.next : undefined }),
  beforeLoad: async () => {
    if (await getMe()) throw redirect({ to: "/admin" });
  },
  head: () => ({ meta: [{ title: "Sign in | DataFronteira" }, { name: "robots", content: "noindex" }] }),
  component: AuthPage,
});

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-hero-gradient p-4">
      <div className="w-full max-w-md rounded-2xl bg-background p-8 shadow-2xl">
        <Link to="/" className="mb-6 flex justify-center"><img src={logo} alt="DataFronteira" className="h-12" /></Link>
        <h1 className="mb-6 text-center text-2xl font-semibold">{title}</h1>
        {children}
        <Link to="/" className="mt-6 block text-center text-sm text-muted-foreground hover:text-accent">← Back to site</Link>
      </div>
    </div>
  );
}

function AuthPage() {
  const { next } = Route.useSearch();
  const doLogin = useServerFn(login);
  const doSecond = useServerFn(loginSecondStep);
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const router = useRouter();
  const qc = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (ticket) {
        await doSecond({ data: { ticket, code } });
      } else {
        const res = await doLogin({ data: { email, password } });
        if (res.twoFactor && res.ticket) {
          setTicket(res.ticket);
          setPassword("");
          return;
        }
      }
      await qc.invalidateQueries({ queryKey: ["me"] });
      await router.invalidate();
      router.navigate({ to: (next ?? "/admin") as never });
    } catch (err) {
      if (/expired/i.test((err as Error).message)) { setTicket(null); setCode(""); }
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title={ticket ? "Enter your code" : "Staff sign in"}>
      {ticket ? (
        <form onSubmit={signIn} className="space-y-4">
          <p className="text-sm text-muted-foreground">Open your authenticator app and type the 6-digit code for <strong>DataFronteira</strong>. Lost your phone? Type one of your recovery codes instead.</p>
          <div><Label>Code</Label><Input autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" required className="text-center text-lg tracking-widest" /></div>
          <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground">{loading ? "Checking…" : "Verify"}</Button>
          <button type="button" onClick={() => { setTicket(null); setCode(""); }} className="block w-full text-center text-sm text-muted-foreground hover:text-accent">Use a different account</button>
        </form>
      ) : (
      <form onSubmit={signIn} className="space-y-4">
        <div><Label>Email</Label><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div><Label>Password</Label><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground">{loading ? "Signing in…" : "Sign in"}</Button>
      </form>
      )}
      <Link to="/forgot-password" className="mt-4 block text-center text-sm text-accent hover:underline">Forgot your password?</Link>
    </AuthCard>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPassword } from "@/lib/auth.functions";
import { AuthCard } from "./auth";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({ token: typeof s.token === "string" ? s.token : undefined }),
  head: () => ({ meta: [{ title: "Choose a new password | DataFronteira" }, { name: "robots", content: "noindex" }] }),
  component: Reset,
});

function Reset() {
  const { token } = Route.useSearch();
  const reset = useServerFn(resetPassword);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return toast.error("The two passwords don't match.");
    setBusy(true);
    try {
      await reset({ data: { token: token ?? "", password: pw } });
      setDone(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthCard title="Choose a new password">
      {done ? (
        <div className="text-center">
          <p className="text-sm text-muted-foreground">Your password has been changed.</p>
          <Link to="/auth" className="mt-4 inline-block font-semibold text-accent hover:underline">Sign in →</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div><Label>New password</Label><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={10} /></div>
          <div><Label>Repeat new password</Label><Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></div>
          <p className="text-xs text-muted-foreground">At least 10 characters, with letters and numbers.</p>
          <Button type="submit" disabled={busy || !token} className="w-full">{busy ? "Saving…" : "Save new password"}</Button>
        </form>
      )}
    </AuthCard>
  );
}

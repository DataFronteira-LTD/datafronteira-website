import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AuthCard } from "./auth";
import { confirmNewsletter } from "@/lib/newsletter.functions";

export const Route = createFileRoute("/newsletter/confirm")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({ token: typeof s.token === "string" ? s.token : undefined }),
  head: () => ({ meta: [{ title: "Confirm subscription | DataFronteira" }, { name: "robots", content: "noindex" }] }),
  component: Confirm,
});

// A button (rather than confirming on page load) so email security scanners that open links can't confirm for someone.
function Confirm() {
  const { token } = Route.useSearch();
  const run = useServerFn(confirmNewsletter);
  const [state, setState] = useState<"ask" | "busy" | "done" | "bad">(token && /^[a-f0-9]{32}$/.test(token) ? "ask" : "bad");
  const [email, setEmail] = useState("");

  return (
    <AuthCard title="Newsletter">
      {state === "bad" && <p className="text-center text-muted-foreground">This confirmation link isn't valid or has already been used. You can sign up again at the bottom of any page on our website.</p>}
      {(state === "ask" || state === "busy") && (
        <div className="space-y-4 text-center">
          <p className="text-muted-foreground">Confirm that you want to receive the DataFronteira newsletter.</p>
          <Button className="w-full" disabled={state === "busy"} onClick={async () => {
            setState("busy");
            try {
              const r = await run({ data: { token: token! } });
              if (r.ok) { setEmail(r.email ?? ""); setState("done"); } else setState("bad");
            } catch { setState("bad"); }
          }}>{state === "busy" ? "Please wait…" : "Yes, subscribe me"}</Button>
        </div>
      )}
      {state === "done" && <p className="text-center">Thank you — you're subscribed{email ? ` (${email})` : ""}. Every newsletter has an unsubscribe link at the bottom.</p>}
    </AuthCard>
  );
}

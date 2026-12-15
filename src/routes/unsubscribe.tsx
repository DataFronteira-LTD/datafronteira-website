import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AuthCard } from "./auth";
import { unsubscribe } from "@/lib/newsletter.functions";

export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({ token: typeof s.token === "string" ? s.token : undefined }),
  head: () => ({ meta: [{ title: "Unsubscribe | DataFronteira" }, { name: "robots", content: "noindex" }] }),
  component: Unsubscribe,
});

function Unsubscribe() {
  const { token } = Route.useSearch();
  const run = useServerFn(unsubscribe);
  const [state, setState] = useState<"ask" | "busy" | "done" | "bad">(token && /^[a-f0-9]{32}$/.test(token) ? "ask" : "bad");
  const [email, setEmail] = useState("");

  return (
    <AuthCard title="Newsletter">
      {state === "bad" && <p className="text-center text-muted-foreground">This unsubscribe link isn't valid. Please use the link from the bottom of the newsletter email.</p>}
      {(state === "ask" || state === "busy") && (
        <div className="space-y-4 text-center">
          <p className="text-muted-foreground">Stop receiving newsletter emails from DataFronteira?</p>
          <Button className="w-full" disabled={state === "busy"} onClick={async () => {
            setState("busy");
            try {
              const r = await run({ data: { token: token! } });
              if (r.ok) { setEmail(r.email ?? ""); setState("done"); } else setState("bad");
            } catch { setState("bad"); }
          }}>{state === "busy" ? "Please wait…" : "Unsubscribe"}</Button>
        </div>
      )}
      {state === "done" && <p className="text-center">You've been unsubscribed{email ? ` (${email})` : ""}. You won't receive further newsletters. You can sign up again any time on our website.</p>}
    </AuthCard>
  );
}

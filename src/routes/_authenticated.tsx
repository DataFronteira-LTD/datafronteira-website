import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getMe } from "@/lib/auth.functions";

// Everything under /admin requires a signed-in staff account. Checked on the server before render.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    const user = await getMe();
    if (!user) throw redirect({ to: "/auth", search: { next: location.href } });
    return { user };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: () => <Outlet />,
});

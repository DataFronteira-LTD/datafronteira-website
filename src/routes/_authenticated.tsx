import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getMe } from "@/lib/auth.functions";

// Everything under /admin requires a signed-in staff account. Checked on the server before render.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    const user = await getMe();
    if (!user) throw redirect({ to: "/auth", search: { next: location.href } });
    // The site requires 2-step login for this role and it isn't set up yet: only My Account is available.
    if (user.needs2fa && location.pathname !== "/admin/account") throw redirect({ to: "/admin/account" });
    return { user };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: () => <Outlet />,
});

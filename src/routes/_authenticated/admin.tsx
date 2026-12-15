import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin | DataFronteira" }] }),
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <div className="min-h-screen w-full bg-muted/40 lg:flex">
      <AdminSidebar />
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMe, logout } from "./auth.functions";

export type AppRole = "admin" | "editor" | "author";

export function useAuth() {
  const me = useServerFn(getMe);
  const out = useServerFn(logout);
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery({ queryKey: ["me"], queryFn: () => me(), staleTime: 60_000 });
  const role = user?.role;
  return {
    user: user ?? null,
    loading: isLoading,
    role,
    isAdmin: role === "admin",
    isEditor: role === "admin" || role === "editor",
    isStaff: Boolean(role),
    signOut: async () => {
      await out();
      qc.clear();
      window.location.href = "/auth";
    },
  };
}

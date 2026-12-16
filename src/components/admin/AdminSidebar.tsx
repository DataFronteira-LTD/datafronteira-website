import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpen, Briefcase, Calendar, ClipboardList, ExternalLink, FileText, FolderOpen, Handshake, Image as ImageIcon, LayoutDashboard, LogOut, Mail, Menu as MenuIcon, Newspaper,
  Palette, Pencil, Send, TrendingUp, UserCog, Users, UserSquare, X, ListTree, Trash2, Waypoints, History, DatabaseBackup, BarChart3, LifeBuoy, Award } from "lucide-react";
import { useState } from "react";
import logo from "@/assets/logo.png";
import { useAuth, type AppRole } from "@/lib/use-auth";

type Item = { to: string; icon: React.ComponentType<{ className?: string }>; label: string; exact?: boolean; min?: AppRole };
const groups: { title: string; items: Item[] }[] = [
  { title: "", items: [{ to: "/admin", icon: LayoutDashboard, label: "Dashboard", exact: true }, { to: "/admin/stats", icon: BarChart3, label: "Statistics", min: "editor" }] },
  {
    title: "Website",
    items: [
      { to: "/admin/pages", icon: FileText, label: "Pages", min: "editor" },
      { to: "/admin/menus", icon: ListTree, label: "Menus", min: "admin" },
      { to: "/admin/media", icon: ImageIcon, label: "Media Library" },
      { to: "/admin/settings", icon: Palette, label: "Site Settings", min: "admin" },
      { to: "/admin/redirects", icon: Waypoints, label: "Redirects", min: "editor" },
    ],
  },
  {
    title: "Content",
    items: [
      { to: "/admin/posts", icon: Pencil, label: "Blog Posts" },
      { to: "/admin/events", icon: Calendar, label: "Events & Webinars", min: "editor" },
      { to: "/admin/documents", icon: FolderOpen, label: "Resources", min: "editor" },
      { to: "/admin/publications", icon: BookOpen, label: "Publications", min: "editor" },
      { to: "/admin/team", icon: UserSquare, label: "Team", min: "editor" },
      { to: "/admin/partners", icon: Handshake, label: "Clients & Partners", min: "editor" },
      { to: "/admin/case-studies", icon: Award, label: "Case Studies", min: "editor" },
      { to: "/admin/press", icon: Newspaper, label: "In the news", min: "editor" },
      { to: "/admin/jobs", icon: Briefcase, label: "Careers", min: "editor" },
      { to: "/admin/trash", icon: Trash2, label: "Trash", min: "editor" },
    ],
  },
  {
    title: "Inbox",
    items: [
      { to: "/admin/messages", icon: Mail, label: "Messages", min: "editor" },
      { to: "/admin/leads", icon: TrendingUp, label: "Leads", min: "editor" },
      { to: "/admin/signups", icon: ClipboardList, label: "Sign-up lists", min: "editor" },
      { to: "/admin/newsletter", icon: Send, label: "Newsletter", min: "editor" },
    ],
  },
  {
    title: "Account",
    items: [
      { to: "/admin/users", icon: Users, label: "Users & Roles", min: "admin" },
      { to: "/admin/activity", icon: History, label: "Activity log", min: "admin" },
      { to: "/admin/backups", icon: DatabaseBackup, label: "Backups", min: "admin" },
      { to: "/admin/account", icon: UserCog, label: "My Account" },
      { to: "/admin/careers", icon: Briefcase, label: "Applications", min: "editor" },
      { to: "/admin/help", icon: LifeBuoy, label: "Help & guides" },
    ],
  },
];

const RANK: Record<AppRole, number> = { author: 1, editor: 2, admin: 3 };

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { role, signOut, user } = useAuth();
  const r = role ? RANK[role] : 0;
  return (
    <>
      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {groups.map((g) => {
          const items = g.items.filter((it) => !it.min || r >= RANK[it.min]);
          if (!items.length) return null;
          return (
            <div key={g.title || "main"}>
              {g.title && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">{g.title}</p>}
              <div className="space-y-0.5">
                {items.map((it) => {
                  const active = it.exact ? path === it.to : path === it.to || path.startsWith(it.to + "/");
                  return (
                    <Link key={it.to} to={it.to as never} onClick={onNavigate} className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${active ? "bg-sidebar-primary text-sidebar-primary-foreground" : "hover:bg-sidebar-accent"}`}>
                      <it.icon className="h-4 w-4" /> {it.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="space-y-1 border-t border-sidebar-border p-3">
        <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent"><ExternalLink className="h-4 w-4" /> View website</a>
        <div className="truncate px-3 pt-2 text-xs text-sidebar-foreground/60">{user?.display_name || user?.email} · {role}</div>
        <button onClick={() => signOut()} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent"><LogOut className="h-4 w-4" /> Sign out</button>
      </div>
    </>
  );
}

export function AdminSidebar() {
  const [open, setOpen] = useState(false);
  const brand = (
    <div className="flex items-center gap-2 border-b border-sidebar-border px-5 py-4">
      <img src={logo} alt="DataFronteira" className="h-8 w-auto rounded bg-white/95 p-1" />
      <span className="font-semibold">DataFronteira Admin</span>
    </div>
  );
  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between bg-sidebar px-4 py-3 text-sidebar-foreground lg:hidden">
        <div className="flex items-center gap-2"><img src={logo} alt="DataFronteira" className="h-7 rounded bg-white/95 p-0.5" /><span className="font-semibold">DataFronteira Admin</span></div>
        <button onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar text-sidebar-foreground">
            <button className="absolute right-3 top-4" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            {brand}
            <Nav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        {brand}
        <Nav />
      </aside>
    </>
  );
}

export function AdminPage({ title, description, actions, children, wide }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`p-4 md:p-8 ${wide ? "" : "max-w-6xl"}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}

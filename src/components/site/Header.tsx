import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Menu, Search, X } from "lucide-react";
import defaultLogo from "@/assets/logo.png";
import { useSiteSettings } from "@/lib/use-site-settings";
import { safeUrl } from "@/blocks/render";
import { ThemeToggle } from "./ThemeToggle";

function NavLink({ url: raw, className, children, onClick, active }: { url: string; className: string; children: React.ReactNode; onClick?: () => void; active?: boolean }) {
  const url = safeUrl(raw) || "/";
  if (/^https?:/.test(url)) return <a href={url} target="_blank" rel="noreferrer" className={className} onClick={onClick}>{children}</a>;
  return <Link to={url as never} className={className} onClick={onClick} data-active={active}>{children}</Link>;
}

export function Header() {
  const s = useSiteSettings();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const isActive = (url: string) => (url === "/" ? pathname === "/" : pathname === url || pathname.startsWith(url + "/"));
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled || open ? "glass py-3" : "py-5"}`}>
      <div className="container-narrow flex items-center justify-between gap-6">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <img src={s.logo || defaultLogo} alt={s.site_name} className="h-10 w-auto" />
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {s.nav.map((n) =>
            n.children?.length ? (
              <div key={n.label} className="group relative">
                <NavLink url={n.url} active={isActive(n.url)} className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-accent ${isActive(n.url) ? "text-accent" : "text-muted-foreground"}`}>
                  {n.label} <ChevronDown className="h-3.5 w-3.5 transition-transform group-hover:rotate-180" />
                </NavLink>
                <div className="invisible absolute left-0 top-full z-50 min-w-60 pt-2 opacity-0 transition group-hover:visible group-hover:opacity-100">
                  <div className="glass card-shadow rounded-xl p-2">
                    {n.children.map((c) => (
                      <NavLink key={c.url + c.label} url={c.url} active={isActive(c.url)} className={`block rounded-lg px-4 py-2.5 text-sm transition-colors hover:bg-accent/10 hover:text-accent ${isActive(c.url) ? "text-accent" : "text-muted-foreground"}`}>{c.label}</NavLink>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <NavLink key={n.label} url={n.url} active={isActive(n.url)} className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-accent ${isActive(n.url) ? "text-accent" : "text-muted-foreground"}`}>{n.label}</NavLink>
            ),
          )}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <Link to="/search" aria-label="Search" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:text-accent"><Search className="h-[18px] w-[18px]" /></Link>
          <ThemeToggle />
          {s.nav_button_label && (
            <NavLink url={s.nav_button_url || "/contact"} className="glow group inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground transition hover:opacity-90">
              {s.nav_button_label} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </NavLink>
          )}
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button onClick={() => setOpen(!open)} className="p-2" aria-label="Menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden">
          <nav className="container-narrow flex max-h-[75vh] flex-col overflow-y-auto py-4">
            {s.nav.map((n) => (
              <div key={n.label}>
                <NavLink url={n.url} className={`block py-2.5 font-medium ${isActive(n.url) ? "text-accent" : "text-foreground"}`}>{n.label}</NavLink>
                {n.children?.map((c) => (
                  <NavLink key={c.url + c.label} url={c.url} className="block py-1.5 pl-4 text-sm text-muted-foreground hover:text-accent">{c.label}</NavLink>
                ))}
              </div>
            ))}
            <Link to="/search" className="py-2.5 font-medium">Search</Link>
            {s.nav_button_label && (
              <NavLink url={s.nav_button_url || "/contact"} className="mt-3 inline-flex h-11 items-center justify-center rounded-lg bg-accent font-semibold text-accent-foreground">{s.nav_button_label}</NavLink>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Choice = "light" | "dark" | "system";
const KEY = "df-theme";
const isAdminPath = (p: string) => /^\/(admin|auth|preview-frame)/.test(p);

function readChoice(): Choice {
  try { return (localStorage.getItem(KEY) as Choice) || "system"; } catch { return "system"; }
}

/** Applies the visitor's light/dark choice to <html>. The admin always stays light. */
export function applyTheme(choice: Choice = readChoice()) {
  if (typeof document === "undefined") return;
  const dark = !isAdminPath(location.pathname) &&
    (choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  return (
    <button
      type="button"
      onClick={() => {
        const next: Choice = dark ? "light" : "dark";
        try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
        applyTheme(next);
        setDark(!dark);
      }}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border text-foreground/80 transition hover:border-accent/50 hover:text-accent ${className}`}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

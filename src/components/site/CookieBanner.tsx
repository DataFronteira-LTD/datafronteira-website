import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { useSiteSettings } from "@/lib/use-site-settings";
import { validGaId, validTawkUrl, type SiteSettings } from "@/lib/site-settings";

// Cookie notice: Google Analytics and the live chat only load after the visitor clicks "Accept"
// (the loader script in __root.tsx checks the same "df-consent" value on every page load).
export const CONSENT_KEY = "df-consent";
export const OPEN_EVENT = "df-cookie-settings";

export function needsConsent(s: SiteSettings) {
  return s.cookie_banner !== "off" && Boolean(validGaId(s.ga_id) || validTawkUrl(s.tawk_url));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CookieBanner() {
  const s = useSiteSettings();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const active = needsConsent(s) && !/^\/(admin|auth|preview-frame)/.test(pathname);

  useEffect(() => {
    if (!active) return;
    let choice: string | null = null;
    try { choice = localStorage.getItem(CONSENT_KEY); } catch { /* private mode */ }
    if (!choice) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, [active]);

  if (!active || !open) return null;

  const choose = (v: "all" | "essential") => {
    let before: string | null = null;
    try { before = localStorage.getItem(CONSENT_KEY); localStorage.setItem(CONSENT_KEY, v); } catch { /* ignore */ }
    setOpen(false);
    const w = window as unknown as { __dfTrackers?: () => void };
    if (v === "all") w.__dfTrackers?.();
    // Scripts that already ran can't be unloaded — reload so they're gone.
    else if (before === "all") window.location.reload();
  };

  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie notice" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-3xl rounded-2xl border bg-background/95 p-4 shadow-2xl backdrop-blur md:inset-x-6 md:bottom-6 md:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-sm text-foreground">
          {s.cookie_text} <a href="/privacy-policy" className="underline underline-offset-2">Privacy Policy</a>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => choose("essential")} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">Only necessary</button>
          <button type="button" onClick={() => choose("all")} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:opacity-90">Accept</button>
        </div>
      </div>
    </div>
  );
}

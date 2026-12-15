import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";

// Counts page views (and visits to missing pages) for Admin → Statistics.
// Sends only the page address and, on the first page of a visit, the referring site.
const PRIVATE = /^\/(admin|auth|preview-frame|reset-password|forgot-password|unsubscribe|newsletter)(\/|$)/;
let first = true;

export function markNotFound() {
  (window as unknown as { __nf?: string }).__nf = location.pathname;
}

export function SiteTracker() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (PRIVATE.test(pathname) || navigator.webdriver && !(window as unknown as { __trackInTests?: boolean }).__trackInTests) return;
    const t = setTimeout(() => {
      const nf = (window as unknown as { __nf?: string }).__nf === pathname;
      const body = JSON.stringify({ p: pathname, r: first ? document.referrer : "", nf });
      first = false;
      try {
        if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "text/plain" }))) {
          fetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
        }
      } catch { /* ignore */ }
    }, 400);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
}

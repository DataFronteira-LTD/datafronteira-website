import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter, HeadContent, Scripts } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { getSiteSettings } from "@/lib/content.functions";
import { themeCss, DEFAULT_SETTINGS, validGaId, validTawkUrl, type SiteSettings } from "@/lib/site-settings";
import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { applyTheme } from "@/components/site/ThemeToggle";
import { CONSENT_KEY, CookieBanner, needsConsent } from "@/components/site/CookieBanner";
import { markNotFound, SiteTracker } from "@/components/site/SiteTracker";

// Runs before the page paints: marks JS as available (for scroll animations) and applies the
// visitor's light/dark choice on public pages, so there's no flash of the wrong theme.
const THEME_BOOT = `(function(){var d=document.documentElement;d.classList.add('js');try{if(/^\\/(admin|auth|preview-frame)/.test(location.pathname))return;var t=localStorage.getItem('df-theme')||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark')}catch(e){}})();`;

import appCss from "../styles.css?url";

function NotFoundComponent() {
  useEffect(() => { markNotFound(); }, []);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">The page you're looking for doesn't exist or has been moved.</p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">Go home</Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">{/sql|ER_|ECONN|column|table|syntax|stack|at \w+ \(/i.test(error.message) ? "Please try again in a moment." : error.message}</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Try again</button>
          <a href="/" className="rounded-md border px-4 py-2 text-sm font-medium">Go home</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => ({ settings: await getSiteSettings() }),
  // Settings change rarely; re-fetch at most every 60s during client navigation.
  staleTime: 60_000,
  head: ({ loaderData }) => {
    const s: SiteSettings = loaderData?.settings ?? DEFAULT_SETTINGS;
    const ga = validGaId(s.ga_id);
    const tawk = validTawkUrl(s.tawk_url);
    const origin = (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) || "https://datafronteira.com";
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: `${s.site_name} — ${s.tagline}` },
        { name: "description", content: s.description },
        { property: "og:site_name", content: s.site_name },
        { property: "og:type", content: "website" },
        ...(s.og_image ? [{ property: "og:image", content: s.og_image }] : []),
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "icon", href: s.favicon || "/favicon.png" },
        { rel: "apple-touch-icon", href: s.favicon || "/favicon.png" },
        { rel: "alternate", type: "application/rss+xml", title: `${s.site_name} Blog`, href: "/rss.xml" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap" },
      ],
      styles: [{ children: themeCss(s) }],
      scripts: [
        { children: THEME_BOOT },
        ...(tawk || ga ? [{ children: trackersScript(ga, tawk, needsConsent(s)) }] : []),
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "DataFronteira Ltd",
            url: origin,
            logo: `${origin}/favicon.png`,
            description: s.description,
            email: s.contact_email || undefined,
            telephone: s.contact_phone || undefined,
            address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Abuja", addressCountry: "NG" } : undefined,
            sameAs: [s.social_linkedin, s.social_twitter, s.social_instagram, s.social_facebook, s.social_youtube, s.social_medium, s.social_tiktok].filter(Boolean),
          }),
        },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/**
 * Defines window.__dfTrackers() (loads Google Analytics and the Tawk.to chat) and runs it straight away
 * unless the cookie notice is on and the visitor hasn't clicked "Accept" yet.
 */
function trackersScript(ga: string | null, tawk: string | null, askFirst: boolean) {
  const staffPages = "/^\\/(admin|auth|preview-frame|reset-password|forgot-password|unsubscribe)/";
  return `(function(){window.__dfTrackers=function(){if(window.__dfOn)return;window.__dfOn=1;var p=location.pathname;${
    tawk ? `if(!/^\\/(admin|auth|preview-frame)/.test(p)){window.Tawk_API=window.Tawk_API||{};window.Tawk_LoadStart=new Date();var s1=document.createElement('script');s1.async=true;s1.src=${JSON.stringify(tawk)};s1.charset='UTF-8';s1.setAttribute('crossorigin','*');document.head.appendChild(s1)}` : ""
  }${
    ga ? `if(!${staffPages}.test(p)){var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id=${ga}';document.head.appendChild(g);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${ga}',{page_location:location.origin+p})}` : ""
  }};var c=null;try{c=localStorage.getItem('${CONSENT_KEY}')}catch(e){}if(!${askFirst ? 1 : 0}||c==='all')window.__dfTrackers()})();`;
}

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname } = useLocation();
  // The admin always uses the light theme; public pages follow the visitor's choice.
  useEffect(() => { applyTheme(); }, [pathname]);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <CookieBanner />
      <SiteTracker />
      <Toaster />
    </QueryClientProvider>
  );
}

import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Facebook, Instagram, Linkedin, Mail, MapPin, Phone, Twitter, Youtube } from "lucide-react";
import defaultLogo from "@/assets/logo.png";
import { subscribeNewsletter } from "@/lib/forms.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import { validMailchimpUrl } from "@/lib/site-settings";
import { safeUrl } from "@/blocks/render";
import { needsConsent, openCookieSettings } from "@/components/site/CookieBanner";

// lucide has no Medium / TikTok icons.
const MediumIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d="M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0c0 3.54-1.51 6.42-3.38 6.42-1.87 0-3.39-2.88-3.39-6.42s1.52-6.42 3.39-6.42 3.38 2.88 3.38 6.42M24 12c0 3.17-.53 5.75-1.19 5.75-.66 0-1.19-2.58-1.19-5.75s.53-5.75 1.19-5.75C23.47 6.25 24 8.83 24 12z" /></svg>
);
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" /></svg>
);

function FLink({ url: raw, children }: { url: string; children: React.ReactNode }) {
  const url = safeUrl(raw) || "/";
  const cls = "text-sm text-muted-foreground transition-colors hover:text-accent";
  if (/^(https?:|mailto:|tel:)/.test(url)) return <a href={url} className={cls} target={url.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{children}</a>;
  return <Link to={url as never} className={cls}>{children}</Link>;
}

function Newsletter() {
  const s = useSiteSettings();
  const subscribe = useServerFn(subscribeNewsletter);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const mailchimp = validMailchimpUrl(s.mailchimp_url);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    if (mailchimp) {
      // Mailchimp's embedded form: post in a new tab, as Mailchimp expects.
      const form = document.createElement("form");
      form.method = "POST"; form.action = mailchimp; form.target = "_blank"; form.style.display = "none";
      const input = document.createElement("input"); input.name = "EMAIL"; input.value = email; form.appendChild(input);
      document.body.appendChild(form); form.submit(); form.remove();
      toast.success("Almost done — please confirm in the Mailchimp window.");
      setEmail("");
      return;
    }
    setBusy(true);
    try {
      await subscribe({ data: { email } });
      toast.success("Almost done — check your inbox and click the link to confirm.");
      setEmail("");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h4 className="mb-4 font-display font-semibold text-foreground">{s.newsletter_title}</h4>
      <p className="mb-4 text-sm text-muted-foreground">{s.newsletter_text}</p>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email address"
          className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" />
        <button disabled={busy} aria-label="Subscribe" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground transition hover:opacity-90 disabled:opacity-60">
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

export function Footer() {
  const s = useSiteSettings();
  const socials: [string, React.ComponentType<{ className?: string }>, string][] = [
    [s.social_linkedin, Linkedin, "LinkedIn"],
    [s.social_twitter, Twitter, "X / Twitter"],
    [s.social_instagram, Instagram, "Instagram"],
    [s.social_facebook, Facebook, "Facebook"],
    [s.social_youtube, Youtube, "YouTube"],
    [s.social_medium, MediumIcon, "Medium"],
    [s.social_tiktok, TikTokIcon, "TikTok"],
  ];
  const tel = s.contact_phone.replace(/[^\d+]/g, "");
  return (
    <footer className="border-t border-border bg-card/50">
      <div className="container-narrow py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link to="/" className="mb-6 inline-flex items-center gap-3">
              <img src={s.logo || defaultLogo} alt={s.site_name} className="h-10 w-auto" />
            </Link>
            <p className="mb-6 max-w-sm text-muted-foreground">{s.footer_blurb}</p>
            <div className="flex flex-col gap-3 text-sm text-muted-foreground">
              {s.contact_email && <a href={`mailto:${s.contact_email}`} className="flex items-center gap-2 hover:text-accent"><Mail className="h-4 w-4 shrink-0" />{s.contact_email}</a>}
              {s.contact_email_2 && <a href={`mailto:${s.contact_email_2}`} className="flex items-center gap-2 hover:text-accent"><Mail className="h-4 w-4 shrink-0" />{s.contact_email_2}</a>}
              {s.contact_phone && <a href={`tel:${tel}`} className="flex items-center gap-2 hover:text-accent"><Phone className="h-4 w-4 shrink-0" />{s.contact_phone}</a>}
              {s.address && <span className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{s.address}</span>}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {socials.filter(([url]) => safeUrl(url).startsWith("http")).map(([url, Icon, label]) => (
                <a key={label} href={safeUrl(url)} target="_blank" rel="noreferrer" aria-label={label} title={label}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:border-accent/50 hover:text-accent">
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
          <div className="grid gap-10 sm:grid-cols-3 lg:col-span-5">
            {s.footer_columns.map((col) => (
              <div key={col.title}>
                <h4 className="mb-4 font-display font-semibold text-foreground">{col.title}</h4>
                <ul className="space-y-3">
                  {col.links.map((l) => <li key={l.label + l.url}><FLink url={l.url}>{l.label}</FLink></li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="lg:col-span-3"><Newsletter /></div>
        </div>
        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-border pt-8 md:flex-row">
          <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} DataFronteira Ltd. All rights reserved.</p>
          <div className="flex gap-6 text-sm text-muted-foreground">
            <Link to={"/privacy-policy" as never} className="hover:text-foreground">Privacy Policy</Link>
            <Link to={"/terms-of-service" as never} className="hover:text-foreground">Terms of Service</Link>
            {needsConsent(s) && <button type="button" onClick={openCookieSettings} className="hover:text-foreground">Cookie settings</button>}
          </div>
        </div>
      </div>
    </footer>
  );
}

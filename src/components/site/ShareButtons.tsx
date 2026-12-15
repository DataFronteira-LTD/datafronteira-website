import { useState } from "react";
import { Check, Facebook, Link2, Linkedin, Mail, MessageCircle, Twitter } from "lucide-react";

/** Plain share links (no third-party scripts or tracking). */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const links = [
    { label: "Share on LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, icon: Linkedin },
    { label: "Share on X", href: `https://twitter.com/intent/tweet?url=${u}&text=${t}`, icon: Twitter },
    { label: "Share on Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, icon: Facebook },
    { label: "Share on WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: MessageCircle },
    { label: "Share by email", href: `mailto:?subject=${t}&body=${u}`, icon: Mail },
  ];
  const btn = "inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:border-accent hover:text-accent";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Share this article">
      <span className="mr-1 text-sm font-medium text-foreground">Share:</span>
      {links.map((l) => (
        <a key={l.label} href={l.href} target={l.href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener noreferrer" className={btn} aria-label={l.label} title={l.label}><l.icon className="h-4 w-4" /></a>
      ))}
      <button type="button" className={btn} aria-label="Copy link" title="Copy link" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }}>
        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Byline card under an article. */
export function AuthorBox({ a }: { a: { name: string; slug: string; job_title: string | null; bio: string | null; photo: string | null } }) {
  return (
    <div className="mt-12 flex gap-5 rounded-2xl border border-border p-6">
      {a.photo ? <img src={a.photo} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" /> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent/10 font-display text-xl font-bold text-accent">{a.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</div>}
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Written by</p>
        <a href={`/authors/${a.slug}`} className="font-display text-lg font-semibold hover:text-accent">{a.name}</a>
        {a.job_title && <p className="text-sm text-muted-foreground">{a.job_title}</p>}
        {a.bio && <p className="mt-2 text-sm text-foreground/80">{a.bio}</p>}
        <a href={`/authors/${a.slug}`} className="mt-2 inline-block text-sm font-medium text-accent hover:underline">More articles →</a>
      </div>
    </div>
  );
}

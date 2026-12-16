import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createContext, useContext, useState } from "react";
import { toast } from "sonner";
import { ICON_COMPONENTS } from "./icons";
import { ArrowRight, Calendar, CheckCircle2, ChevronDown, Clock, Download, FileText, Mail, MapPin, Phone, Quote, Send, Star, Video } from "lucide-react";
import { submitContactMessage, subscribeNewsletter } from "@/lib/forms.functions";
import { useSiteSettings } from "@/lib/use-site-settings";
import type { Block } from "./schema";
import type { BlockData, DocumentRow, EventRow, Post } from "@/lib/content.functions";
import { embedFor } from "@/lib/embeds";
import { validBookingUrl } from "@/lib/site-settings";
import { EmbedView, LinkCardView } from "@/components/site/EmbedView";
import { GatedDownload, SignupForm } from "@/components/site/Engage";
import { dayOfMonth, monthShort, shortDate } from "@/lib/dates";

// ---------------------------------------------------------------- helpers
type P = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));
const list = <T = P,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
const lines = (v: unknown) => s(v).split("\n").map((x) => x.trim()).filter(Boolean);
const BlockCtx = createContext<{ data: BlockData; preview: boolean }>({ data: {}, preview: false });

/** Only allow http(s), mailto, tel, in-site paths and anchors — never javascript: etc. */
export function safeUrl(u: string): string {
  const v = (u ?? "").trim();
  if (!v) return "";
  if (/^(https?:|mailto:|tel:)/i.test(v) || v.startsWith("/") || v.startsWith("#")) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return "";
  return "/" + v.replace(/^\.?\/*/, "");
}

function SmartLink({ to: raw, className, children }: { to: string; className?: string; children: React.ReactNode }) {
  const to = safeUrl(raw);
  if (!to) return <span className={className}>{children}</span>;
  if (/^(https?:|mailto:|tel:|#)/.test(to) || to.startsWith("/uploads/")) {
    const external = /^https?:/.test(to);
    return <a href={to} className={className} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{children}</a>;
  }
  return <Link to={to as never} className={className}>{children}</Link>;
}

function Icon({ name, className, size }: { name: unknown; className?: string; size?: number }) {
  const C = ICON_COMPONENTS[s(name)] ?? ICON_COMPONENTS.Circle;
  return <C className={className} size={size} />;
}

export function Rich({ html, className = "" }: { html: unknown; className?: string }) {
  if (typeof html !== "string" || !html) return null;
  return <div className={`rich-text ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

const BTN_MAIN = "glow group inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-accent px-7 text-sm font-semibold text-accent-foreground transition hover:opacity-90";
const BTN_ALT = "inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-border bg-background/60 px-7 text-sm font-semibold text-foreground transition hover:border-accent/50 hover:text-accent";

function Buttons({ p, prefix = ["primary", "secondary"], center }: { p: P; prefix?: string[]; center?: boolean }) {
  const [a, b] = prefix;
  if (!s(p[`${a}Label`]) && !s(p[`${b}Label`])) return null;
  return (
    <div className={`flex flex-wrap gap-4 ${center ? "justify-center" : ""}`}>
      {s(p[`${a}Label`]) && (
        <SmartLink to={s(p[`${a}Url`]) || "/contact"} className={BTN_MAIN}>
          {s(p[`${a}Label`])} <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" />
        </SmartLink>
      )}
      {b && s(p[`${b}Label`]) && <SmartLink to={s(p[`${b}Url`]) || "/"} className={BTN_ALT}>{s(p[`${b}Label`])}</SmartLink>}
    </div>
  );
}

const bgClass = (v: unknown) =>
  v === "tint" ? "bg-card/40" : v === "mesh" ? "bg-mesh" : v === "navy" ? "bg-brand-deep text-white [&_.text-muted-foreground]:text-white/70" : "";

function Section({ p, className = "", children }: { p: P; className?: string; children: React.ReactNode }) {
  return <section className={`relative py-20 md:py-24 ${bgClass(p.background)} ${className}`}><div className="container-narrow">{children}</div></section>;
}

/** Title with the highlighted words in the brand gradient. */
function Title({ p, as: H = "h2", className = "" }: { p: P; as?: "h1" | "h2"; className?: string }) {
  if (!s(p.title) && !s(p.highlight)) return null;
  return (
    <H className={`font-display font-bold ${H === "h1" ? "text-4xl leading-tight md:text-5xl lg:text-6xl" : "text-3xl md:text-4xl lg:text-5xl"} ${className}`}>
      {s(p.title)}{s(p.title) && s(p.highlight) ? " " : ""}{s(p.highlight) && <span className="text-gradient">{s(p.highlight)}</span>}
    </H>
  );
}

function Heading({ p, center = true }: { p: P; center?: boolean }) {
  if (!s(p.eyebrow) && !s(p.title) && !s(p.highlight) && !s(p.intro)) return null;
  return (
    <div className={`reveal mb-14 ${center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}`}>
      {s(p.eyebrow) && <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-accent">{s(p.eyebrow)}</span>}
      <Title p={p} className="mb-6" />
      {s(p.intro) && <p className="text-lg text-muted-foreground">{s(p.intro)}</p>}
    </div>
  );
}

export function videoEmbed(url: string): { kind: "iframe" | "file"; src: string } | null {
  if (!url) return null;
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  if (yt) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vimeo) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeo[1]}` };
  return { kind: "file", src: url };
}

const fmtDate = (d: string) => shortDate(d);

// ---------------------------------------------------------------- forms (shared)
function useFormSubmit<T extends Record<string, string>>(fn: (args: { data: T }) => Promise<unknown>, initial: T, okMsg: string) {
  const { preview } = useContext(BlockCtx);
  const [form, setForm] = useState<T>(initial);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) return toast.info("Forms are disabled in the editor preview.");
    setBusy(true);
    try {
      await fn({ data: form });
      toast.success(okMsg);
      setForm(initial);
      setDone(true);
    } catch (err) {
      toast.error((err as Error).message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
  const bind = (k: keyof T) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }) });
  return { form, setForm, busy, done, setDone, submit, bind };
}

const Honeypot = ({ bind }: { bind: ReturnType<typeof useFormSubmit>["bind"] }) => (
  <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" {...bind("website")} />
);
const FIELD = "h-12 w-full rounded-lg border border-input bg-background px-4 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20";

// ---------------------------------------------------------------- Headers
function HeroSplit({ p }: { p: P }) {
  const stats = list(p.stats);
  const metrics = list(p.metrics);
  const visual = s(p.visual) || "dashboard";
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden pb-16 pt-32">
      <div className="pointer-events-none absolute inset-0">
        <div className="animate-float absolute left-1/4 top-1/4 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
        <div className="animate-float-slow absolute bottom-1/4 right-1/4 h-96 w-96 rounded-full bg-gold/10 blur-3xl" />
      </div>
      <div className="container-narrow relative z-10">
        <div className="grid items-center gap-16 lg:grid-cols-2">
          <div>
            {s(p.badge) && (
              <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-2 text-sm font-medium text-accent">
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" /> {s(p.badge)}
              </div>
            )}
            <h1 className="mb-6 font-display text-5xl font-bold leading-tight md:text-6xl lg:text-7xl">
              {s(p.title)} {s(p.highlight) && <span className="text-gradient">{s(p.highlight)}</span>}
            </h1>
            {s(p.text) && <p className="mb-10 max-w-lg text-lg text-muted-foreground">{s(p.text)}</p>}
            <Buttons p={p} />
            {stats.length > 0 && (
              <div className="mt-16 grid grid-cols-3 gap-8 border-t border-border pt-8">
                {stats.map((x, i) => (
                  <div key={i}>
                    <div className="font-display text-3xl font-bold text-accent">{s(x.value)}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{s(x.label)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {visual === "image" && s(p.image) && (
            <img src={s(p.image)} alt="" className="card-shadow hidden w-full rounded-2xl object-cover lg:block" />
          )}
          {visual === "dashboard" && (
            <div className="relative hidden lg:block" aria-hidden="true">
              <div className="glass card-shadow rounded-2xl p-6">
                <div className="mb-6 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/20"><Icon name="BarChart3" className="text-accent" size={20} /></div>
                    <div>
                      <div className="font-semibold text-foreground">{s(p.dashTitle)}</div>
                      <div className="text-xs text-muted-foreground">{s(p.dashSubtitle)}</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-accent/10 px-2 py-1 text-xs text-accent">Live</span>
                </div>
                <div className="mb-6 flex h-48 items-end gap-2">
                  {[40, 65, 45, 80, 55, 90, 70, 85, 60, 95, 75, 88].map((h, i) => (
                    <div key={i} className="animate-grow flex-1 rounded-t-md bg-gradient-to-t from-accent/30 to-accent" style={{ height: `${h}%`, animationDelay: `${0.3 + i * 0.08}s` }} />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {metrics.slice(0, 2).map((m, i) => (
                    <div key={i} className="rounded-lg bg-muted/70 p-4">
                      <div className="mb-1 flex items-center gap-2 text-sm text-muted-foreground"><Icon name={m.icon} size={14} className={i ? "text-gold" : "text-accent"} />{s(m.label)}</div>
                      <div className="font-display text-2xl font-bold text-foreground">{s(m.value)}</div>
                    </div>
                  ))}
                </div>
              </div>
              {s(p.floatLabel) && (
                <div className="glass card-shadow animate-float absolute -right-8 -top-8 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gold/20"><Icon name="TrendingUp" className="text-gold" size={16} /></div>
                    <div>
                      <div className="text-xs text-muted-foreground">{s(p.floatLabel)}</div>
                      <div className="font-semibold text-foreground">{s(p.floatValue)}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PageHero({ p }: { p: P }) {
  const center = p.align === "center";
  const img = s(p.image);
  return (
    <section className="bg-mesh flex min-h-[55vh] items-center pb-20 pt-36">
      <div className={`container-narrow w-full ${img ? "grid items-center gap-12 lg:grid-cols-2" : ""}`}>
        <div className={center && !img ? "mx-auto max-w-4xl text-center" : "max-w-4xl"}>
          {s(p.badge) && (
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2">
              {s(p.badgeIcon) && <Icon name={p.badgeIcon} className="h-4 w-4 text-accent" />}
              <span className="text-sm font-medium text-accent">{s(p.badge)}</span>
            </div>
          )}
          <Title p={p} as="h1" className="mb-6" />
          {s(p.text) && <p className={`mb-8 max-w-2xl text-xl text-muted-foreground ${center && !img ? "mx-auto" : ""}`}>{s(p.text)}</p>}
          <Buttons p={p} center={center && !img} />
        </div>
        {img && <img src={img} alt="" className="card-shadow w-full rounded-2xl object-cover" />}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Content
function IconCards({ p }: { p: P }) {
  const cols = s(p.columns) === "2" ? "md:grid-cols-2" : s(p.columns) === "4" ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-2 lg:grid-cols-3";
  const style = s(p.style) || "card";
  return (
    <Section p={p}>
      <Heading p={p} center={p.align !== "left"} />
      <div className={`grid gap-8 ${cols}`}>
        {list(p.items).map((it, i) => {
          const points = lines(it.points);
          const inner = (
            <>
              <div className={`mb-6 flex h-14 w-14 items-center justify-center rounded-xl bg-accent/10 transition-colors group-hover:bg-accent/20 ${style === "centered" ? "mx-auto" : ""}`}>
                <Icon name={it.icon} className="text-accent" size={28} />
              </div>
              <h3 className="mb-3 font-display text-xl font-semibold text-foreground">{s(it.title)}</h3>
              {s(it.text) && <p className="leading-relaxed text-muted-foreground">{s(it.text)}</p>}
              {points.length > 0 && (
                <ul className={`mt-5 space-y-2 ${style === "centered" ? "inline-block text-left" : ""}`}>
                  {points.map((pt, j) => <li key={j} className="flex items-start gap-2 text-sm text-muted-foreground"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{pt}</li>)}
                </ul>
              )}
              {s(it.url) && <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">Learn more <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>}
            </>
          );
          const box = style === "plain" ? "group" : `group glass card-shadow rounded-2xl p-8 transition-all duration-500 hover:-translate-y-1 hover:border-accent/50 ${style === "centered" ? "text-center" : ""}`;
          return (
            <div key={i} className="reveal" style={{ transitionDelay: `${(i % 3) * 0.1}s` }}>
              {s(it.url) ? <SmartLink to={s(it.url)} className={`block h-full ${box}`}>{inner}</SmartLink> : <div className={`h-full ${box}`}>{inner}</div>}
            </div>
          );
        })}
      </div>
      {s(p.buttonLabel) && (
        <div className="mt-12 text-center">
          <SmartLink to={s(p.buttonUrl) || "/services"} className={BTN_ALT}>{s(p.buttonLabel)} <ArrowRight className="h-4 w-4" /></SmartLink>
        </div>
      )}
    </Section>
  );
}

function ChecklistSplit({ p }: { p: P }) {
  const side = s(p.side) || "steps";
  const items = list(p.items);
  const steps = list(p.steps);
  const hasSide = side !== "none" && (side === "image" ? !!s(p.image) : side === "card" ? !!(s(p.cardTitle) || s(p.cardText)) : steps.length > 0);
  const sideEl = !hasSide ? null : side === "image" ? (
    <img src={s(p.image)} alt="" className="card-shadow w-full rounded-2xl object-cover" loading="lazy" />
  ) : side === "card" ? (
    <div className="glass card-shadow rounded-3xl p-10">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-xl bg-accent/10"><Icon name={p.cardIcon || "Target"} className="text-accent" size={28} /></div>
      <h3 className="mb-4 font-display text-2xl font-bold">{s(p.cardTitle)}</h3>
      <p className="text-lg leading-relaxed text-muted-foreground">{s(p.cardText)}</p>
    </div>
  ) : side === "stats" ? (
    <div className="grid grid-cols-2 gap-6">
      {steps.map((st, i) => (
        <div key={i} className="glass card-shadow rounded-2xl p-6 text-center">
          <div className="font-display text-4xl font-bold text-accent">{s(st.title)}</div>
          <div className="mt-2 text-sm text-muted-foreground">{s(st.text)}</div>
        </div>
      ))}
    </div>
  ) : (
    <div className="glass card-shadow space-y-8 rounded-3xl p-8 md:p-10">
      {steps.map((st, i) => (
        <div key={i} className="flex gap-6">
          <div className="font-display text-3xl font-bold text-accent/30">{String(i + 1).padStart(2, "0")}</div>
          <div>
            <div className="mb-1 font-display text-lg font-semibold text-foreground">{s(st.title)}</div>
            <div className="text-sm text-muted-foreground">{s(st.text)}</div>
          </div>
        </div>
      ))}
    </div>
  );
  return (
    <Section p={p}>
      <div className={`grid items-center gap-16 ${hasSide ? "lg:grid-cols-2" : ""}`}>
        <div className={`reveal ${p.reverse ? "lg:order-2" : ""}`}>
          {s(p.eyebrow) && <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-accent">{s(p.eyebrow)}</span>}
          <Title p={p} className="mb-6" />
          <Rich html={p.text} className="mb-8 text-lg leading-relaxed text-muted-foreground" />
          {items.length > 0 && (
            <div className={`mb-10 grid gap-5 ${s(p.listColumns) === "1" ? "" : "sm:grid-cols-2"}`}>
              {items.map((it, i) => (
                <div key={i} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-1 shrink-0 text-accent" size={20} />
                  <div>
                    <div className="font-semibold text-foreground">{s(it.title)}</div>
                    {s(it.text) && <div className="text-sm text-muted-foreground">{s(it.text)}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {s(p.buttonLabel) && <SmartLink to={s(p.buttonUrl) || "/about"} className={BTN_MAIN}>{s(p.buttonLabel)} <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" /></SmartLink>}
        </div>
        {sideEl && <div className={`reveal ${p.reverse ? "lg:order-1" : ""}`}>{sideEl}</div>}
      </div>
    </Section>
  );
}

function Steps({ p }: { p: P }) {
  const items = list(p.items);
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className={`grid gap-8 md:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {items.map((it, i) => (
          <div key={i} className="reveal relative" style={{ transitionDelay: `${i * 0.1}s` }}>
            <div className="mb-4 font-display text-6xl font-bold text-accent/20">{String(i + 1).padStart(2, "0")}</div>
            <h3 className="mb-3 font-display text-xl font-semibold text-foreground">{s(it.title)}</h3>
            <p className="text-muted-foreground">{s(it.text)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Stats({ p }: { p: P }) {
  const items = list(p.items);
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className={`grid gap-8 sm:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {items.map((it, i) => (
          <div key={i} className="reveal glass card-shadow rounded-2xl p-8 text-center">
            <div className="font-display text-4xl font-bold text-gradient md:text-5xl">{s(it.value)}</div>
            <div className="mt-2 text-muted-foreground">{s(it.label)}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Testimonials({ p }: { p: P }) {
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-8 md:grid-cols-3">
        {list(p.items).map((t, i) => {
          const rating = Math.max(0, Math.min(5, Number(t.rating) || 5));
          const initials = s(t.author).split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
          return (
            <figure key={i} className="reveal glass card-shadow relative rounded-2xl p-8" style={{ transitionDelay: `${i * 0.1}s` }}>
              <Quote className="absolute right-6 top-6 text-accent/20" size={40} />
              <div className="mb-6 flex gap-1">{Array.from({ length: rating }).map((_, j) => <Star key={j} className="fill-gold text-gold" size={16} />)}</div>
              <blockquote className="mb-8 leading-relaxed text-foreground">"{s(t.quote)}"</blockquote>
              <figcaption className="flex items-center gap-4">
                {s(t.photo) ? <img src={s(t.photo)} alt="" className="h-12 w-12 rounded-full object-cover" /> : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 font-display font-bold text-accent">{initials}</span>
                )}
                <div>
                  <div className="font-semibold text-foreground">{s(t.author)}</div>
                  <div className="text-sm text-muted-foreground">{[s(t.role), s(t.company)].filter(Boolean).join(", ")}</div>
                </div>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </Section>
  );
}

function Faq({ p }: { p: P }) {
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="mx-auto max-w-3xl space-y-4">
        {list(p.items).map((q, i) => (
          <details key={i} className="glass group rounded-xl p-6 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-semibold">
              {s(q.question)} <ChevronDown className="h-5 w-5 shrink-0 text-accent transition-transform group-open:rotate-180" />
            </summary>
            <Rich html={q.answer} className="mt-4 text-muted-foreground" />
          </details>
        ))}
      </div>
    </Section>
  );
}

function RichTextBlock({ p }: { p: P }) {
  return (
    <Section p={p}>
      <div className={p.width === "wide" ? "" : "mx-auto max-w-3xl"}>
        {(s(p.eyebrow) || s(p.title)) && (
          <div className="mb-8">
            {s(p.eyebrow) && <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-accent">{s(p.eyebrow)}</span>}
            <Title p={p} />
          </div>
        )}
        <Rich html={p.html} className="text-lg text-muted-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_strong]:text-foreground" />
      </div>
    </Section>
  );
}

function ImageText({ p }: { p: P }) {
  return (
    <Section p={p}>
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className={`reveal ${p.reverse ? "lg:order-2" : ""}`}>
          {s(p.image) ? <img src={s(p.image)} alt={s(p.alt)} loading="lazy" className="card-shadow w-full rounded-2xl object-cover" /> : <div className="aspect-[4/3] rounded-2xl bg-muted" />}
        </div>
        <div className="reveal">
          {s(p.eyebrow) && <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-accent">{s(p.eyebrow)}</span>}
          <Title p={p} className="mb-6" />
          <Rich html={p.html} className="mb-8 text-lg text-muted-foreground" />
          {s(p.buttonLabel) && <SmartLink to={s(p.buttonUrl) || "/contact"} className={BTN_MAIN}>{s(p.buttonLabel)} <ArrowRight className="h-[18px] w-[18px]" /></SmartLink>}
        </div>
      </div>
    </Section>
  );
}

function Cta({ p }: { p: P }) {
  return (
    <section className="relative overflow-hidden py-24">
      <div className="container-narrow">
        <div className="reveal glass relative overflow-hidden rounded-3xl p-12 text-center md:p-16">
          <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-gold/10 blur-3xl" />
          <div className="relative">
            {s(p.icon) && <div className="mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10"><Icon name={p.icon} className="text-accent" size={32} /></div>}
            <Title p={p} className="mx-auto mb-6 max-w-3xl" />
            {s(p.text) && <p className="mx-auto mb-10 max-w-2xl text-lg text-muted-foreground">{s(p.text)}</p>}
            <Buttons p={p} center />
            {s(p.note) && <p className="mt-8 text-sm text-muted-foreground">{s(p.note)}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Media
/** Video / podcast / social player for any supported link (YouTube, Vimeo, Facebook, Spotify…), or a link card. */
export function VideoPlayer({ url, title }: { url: string; title?: string }) {
  const e = embedFor(url);
  if (!e) return <div className="flex aspect-video items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Video className="h-8 w-8" /></div>;
  if (e.kind === "link") return <LinkCardView href={e.src} title={title || e.src} site={e.provider} />;
  if (e.kind === "video") return <video src={e.src} controls preload="metadata" className="aspect-video w-full rounded-2xl bg-black" />;
  return <EmbedView embed={e} title={title} />;
}

function VideoBlock({ p }: { p: P }) {
  return (
    <Section p={p}>
      <div className="mx-auto max-w-4xl">
        <Title p={p} className="mb-8 text-center" />
        <VideoPlayer url={s(p.url)} title={s(p.title)} />
        {s(p.caption) && <p className="mt-3 text-center text-sm text-muted-foreground">{s(p.caption)}</p>}
      </div>
    </Section>
  );
}

function SingleImage({ p }: { p: P }) {
  if (!s(p.image)) return null;
  const full = p.width === "full";
  return (
    <section className={full ? "" : "container-narrow py-12"}>
      <figure>
        <img src={s(p.image)} alt={s(p.alt)} loading="lazy" className={`w-full object-cover ${full ? "max-h-[600px]" : "card-shadow rounded-2xl"}`} />
        {s(p.caption) && <figcaption className="mt-3 text-center text-sm text-muted-foreground">{s(p.caption)}</figcaption>}
      </figure>
    </section>
  );
}

// ---------------------------------------------------------------- Dynamic
export function PostCard({ p }: { p: Post }) {
  const minutes = Math.max(1, Math.round((p.excerpt?.length ?? 0) / 40));
  return (
    <Link to="/blog/$slug" params={{ slug: p.slug }} className="group glass card-shadow flex h-full flex-col overflow-hidden rounded-2xl transition-all duration-500 hover:-translate-y-1 hover:border-accent/50">
      <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-accent/20 via-primary/10 to-gold/20">
        {p.cover_image ? <img src={p.cover_image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : (
          <div className="flex h-full items-center justify-center"><Icon name="BarChart3" className="text-accent/40" size={56} /></div>
        )}
        {p.category && <span className="absolute left-4 top-4 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">{p.category}</span>}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground">
          {p.published_at && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{fmtDate(p.published_at)}</span>}
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{minutes < 3 ? "Quick read" : `${minutes} min read`}</span>
        </div>
        <h3 className="mb-3 font-display text-xl font-semibold transition-colors group-hover:text-accent">{p.title}</h3>
        {p.excerpt && <p className="mb-4 line-clamp-3 flex-1 text-sm text-muted-foreground">{p.excerpt}</p>}
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent">Read more <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
      </div>
    </Link>
  );
}

function LatestPosts({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const posts = (data.posts ?? []).slice(0, Number(p.count) || 3);
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {posts.map((post) => <div key={post.id} className="reveal"><PostCard p={post} /></div>)}
        {posts.length === 0 && <p className="text-muted-foreground">Articles will appear here.</p>}
      </div>
      <div className="mt-12 text-center"><Link to="/blog" className={BTN_ALT}>View all articles <ArrowRight className="h-4 w-4" /></Link></div>
    </Section>
  );
}

export function EventItem({ e, past }: { e: EventRow; past?: boolean }) {
  const href = past ? (e.recording_url ? `/events#${e.slug}` : e.slides_url || "/events") : e.rsvp ? `/events#${e.slug}` : e.registration_url || "/events";
  return (
    <SmartLink to={href} className="glass group flex gap-5 rounded-2xl p-5 transition hover:border-accent/50">
      {past ? (
        e.cover_image ? <img src={e.cover_image} alt="" loading="lazy" className="h-20 w-28 shrink-0 rounded-xl object-cover" /> : <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><Video className="h-6 w-6" /></div>
      ) : (
        <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-accent/10 text-accent">
          <span className="text-xs font-semibold uppercase">{monthShort(e.starts_at)}</span>
          <span className="font-display text-2xl font-bold">{dayOfMonth(e.starts_at)}</span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-lg font-semibold leading-snug group-hover:text-accent">{e.title}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{fmtDate(e.starts_at)}</span>
          {e.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{e.location}</span>}
        </p>
        {e.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{e.description}</p>}
        {past && e.recording_url && <span className="mt-2 inline-block text-xs font-semibold text-accent">Watch the recording →</span>}
        {!past && (e.rsvp || e.registration_url) && <span className="mt-2 inline-block text-xs font-semibold text-accent">Register →</span>}
      </div>
    </SmartLink>
  );
}

function EventsBlock({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const n = Number(p.count) || 3;
  const upcoming = (data.upcoming ?? []).slice(0, n);
  const past = (data.past ?? []).slice(0, n);
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="reveal">
          <div className="mb-5 flex items-center gap-3"><span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-accent" /><p className="text-sm font-semibold uppercase tracking-wider">Upcoming</p></div>
          <div className="space-y-4">
            {upcoming.map((e) => <EventItem key={e.id} e={e} />)}
            {upcoming.length === 0 && <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No upcoming events right now — check back soon.</div>}
          </div>
        </div>
        <div className="reveal">
          <div className="mb-5 flex items-center gap-3"><Video className="h-4 w-4 text-muted-foreground" /><p className="text-sm font-semibold uppercase tracking-wider">Past sessions</p></div>
          <div className="space-y-4">
            {past.map((e) => <EventItem key={e.id} e={e} past />)}
            {past.length === 0 && <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Recordings of past webinars will appear here.</div>}
          </div>
        </div>
      </div>
      <div className="mt-12 text-center"><Link to={"/events" as never} className={BTN_ALT}>All events <ArrowRight className="h-4 w-4" /></Link></div>
    </Section>
  );
}

export function bytes(n?: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export function DocumentRowItem({ d }: { d: DocumentRow }) {
  return (
    <div className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
      <div className="flex items-start gap-4">
        <div className="rounded-xl bg-accent/10 p-3 text-accent"><FileText className="h-5 w-5" /></div>
        <div>
          <h3 className="font-display font-semibold">{d.title}</h3>
          {d.description && <p className="mt-1 text-sm text-muted-foreground">{d.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {d.category && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">{d.category}</span>}
            {d.year && <span>{d.year}</span>}
            {d.file_size ? <span>· {bytes(d.file_size)}</span> : null}
          </div>
        </div>
      </div>
      {d.gated ? <GatedDownload id={d.id} title={d.title} /> : (
        <a href={d.file_url} target="_blank" rel="noreferrer" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground hover:opacity-90">
          <Download className="h-4 w-4" /> Download
        </a>
      )}
    </div>
  );
}

function DocumentsList({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const docs = data.documents?.[s(p.category).trim()] ?? [];
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="glass reveal divide-y divide-border rounded-2xl">
        {docs.map((d) => <DocumentRowItem key={d.id} d={d} />)}
        {docs.length === 0 && <p className="p-8 text-center text-muted-foreground">Resources will appear here.</p>}
      </div>
    </Section>
  );
}

function PartnersStrip({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const partners = data.partners ?? [];
  if (!partners.length) return null;
  return (
    <section className={`border-y border-border py-12 ${bgClass(p.background)}`}>
      <div className="container-narrow">
        {s(p.label) && <p className="text-center text-sm font-medium uppercase tracking-wider text-muted-foreground">{s(p.label)}</p>}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-14 gap-y-6 opacity-80">
          {partners.map((pt) => (
            <SmartLink key={pt.id} to={pt.url || ""} className="grayscale transition hover:grayscale-0">
              {pt.logo ? <img src={pt.logo} alt={pt.name} className="h-10 w-auto" loading="lazy" /> : <span className="font-display text-base font-bold tracking-tight">{pt.name}</span>}
            </SmartLink>
          ))}
        </div>
      </div>
    </section>
  );
}

function TeamGrid({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const team = data.team ?? [];
  if (!team.length) return null;
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {team.map((m) => (
          <article key={m.id} className="reveal glass card-shadow rounded-2xl p-6 text-center">
            {m.photo ? <img src={m.photo} alt={m.name} className="mx-auto h-28 w-28 rounded-full object-cover" /> : <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-accent/10 font-display text-3xl font-bold text-accent">{m.name.slice(0, 1)}</div>}
            <h3 className="mt-5 font-display text-lg font-semibold">{m.name}</h3>
            {m.role && <p className="mt-1 text-sm text-accent">{m.role}</p>}
            {m.bio && <p className="mt-3 line-clamp-4 text-sm text-muted-foreground">{m.bio}</p>}
            {m.linkedin && <a href={safeUrl(m.linkedin)} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-accent hover:underline">LinkedIn</a>}
          </article>
        ))}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- Forms
function ContactSection({ p }: { p: P }) {
  const st = useSiteSettings();
  const submit = useServerFn(submitContactMessage);
  const subjects = lines(p.subjects);
  const f = useFormSubmit(submit as never, { name: "", email: "", phone: "", company: "", subject: "", message: "", website: "" }, "Message sent. We'll get back to you shortly.");
  const info = [
    st.contact_email && { icon: Mail, title: "Email Us", value: st.contact_email, link: `mailto:${st.contact_email}`, note: "We typically respond within 24 hours" },
    st.contact_email_2 && { icon: Mail, title: "Email Us", value: st.contact_email_2, link: `mailto:${st.contact_email_2}`, note: "Alternative contact email" },
    st.contact_phone && { icon: Phone, title: "Call Us", value: st.contact_phone, link: `tel:${st.contact_phone.replace(/[^\d+]/g, "")}`, note: "Available during business hours" },
    st.address && { icon: MapPin, title: "Visit Us", value: st.address, link: st.map_url || null, note: st.map_url ? "Click for directions" : "" },
    s(p.hours) && { icon: Clock, title: "Business Hours", value: s(p.hours), link: null, note: "Closed on weekends and holidays" },
  ].filter(Boolean) as { icon: typeof Mail; title: string; value: string; link: string | null; note: string }[];

  return (
    <section className="py-20">
      <div className="container-narrow grid gap-12 lg:grid-cols-5">
        <div className="glass card-shadow rounded-2xl p-8 md:p-10 lg:col-span-3">
          {s(p.formTitle) && <h2 className="mb-2 font-display text-2xl font-bold">{s(p.formTitle)}</h2>}
          {s(p.formText) && <p className="mb-8 text-muted-foreground">{s(p.formText)}</p>}
          {f.done ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent/10"><CheckCircle2 className="text-accent" size={32} /></div>
              <h3 className="mb-2 font-display text-xl font-semibold">Message sent!</h3>
              <p className="mb-6 text-muted-foreground">Thank you for reaching out. We'll get back to you within 24 hours.</p>
              <button type="button" onClick={() => f.setDone(false)} className={BTN_ALT}>Send another message</button>
            </div>
          ) : (
            <form onSubmit={f.submit} className="relative space-y-5">
              <Honeypot bind={f.bind as never} />
              <div className="grid gap-5 md:grid-cols-2">
                <label className="block"><span className="mb-2 block text-sm font-medium">Full name *</span><input required maxLength={200} className={FIELD} name="name" autoComplete="name" placeholder="John Doe" {...f.bind("name")} /></label>
                <label className="block"><span className="mb-2 block text-sm font-medium">Email *</span><input required type="email" maxLength={320} className={FIELD} name="email" autoComplete="email" placeholder="john@example.com" {...f.bind("email")} /></label>
                <label className="block"><span className="mb-2 block text-sm font-medium">Phone</span><input type="tel" maxLength={40} className={FIELD} name="phone" autoComplete="tel" placeholder="+234 700 000 0000" {...f.bind("phone")} /></label>
                <label className="block"><span className="mb-2 block text-sm font-medium">Enquiry type</span>
                  {subjects.length ? (
                    <select className={FIELD} {...f.bind("subject")}><option value="">Select enquiry type</option>{subjects.map((x) => <option key={x} value={x}>{x}</option>)}</select>
                  ) : <input maxLength={300} className={FIELD} placeholder="Subject" {...f.bind("subject")} />}
                </label>
              </div>
              {!!p.askCompany && <label className="block"><span className="mb-2 block text-sm font-medium">Company / organisation</span><input maxLength={200} className={FIELD} name="organization" autoComplete="organization" {...f.bind("company")} /></label>}
              <label className="block"><span className="mb-2 block text-sm font-medium">Message *</span>
                <textarea required rows={6} maxLength={5000} className={`${FIELD} h-auto py-3`} placeholder="Tell us about your project or enquiry..." {...f.bind("message")} />
              </label>
              <button type="submit" disabled={f.busy} className={`${BTN_MAIN} w-full disabled:opacity-60`}>
                {f.busy ? "Sending…" : <>Send Message <Send className="h-4 w-4" /></>}
              </button>
            </form>
          )}
        </div>
        <div className="space-y-4 lg:col-span-2">
          {s(p.infoTitle) && <h2 className="mb-2 font-display text-2xl font-bold">{s(p.infoTitle)}</h2>}
          {s(p.infoText) && <p className="mb-6 text-muted-foreground">{s(p.infoText)}</p>}
          {info.map((it, i) => {
            const body = (
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent/10"><it.icon className="text-accent" size={22} /></div>
                <div>
                  <div className="font-semibold text-foreground">{it.title}</div>
                  <div className="whitespace-pre-line text-foreground/90">{it.value}</div>
                  {it.note && <div className="mt-1 text-xs text-muted-foreground">{it.note}</div>}
                </div>
              </div>
            );
            return it.link ? <SmartLink key={i} to={it.link} className="glass block rounded-xl p-5 transition hover:border-accent/50">{body}</SmartLink> : <div key={i} className="glass rounded-xl p-5">{body}</div>;
          })}
        </div>
      </div>
    </section>
  );
}

function NewsletterSignup({ p }: { p: P }) {
  const subscribe = useServerFn(subscribeNewsletter);
  const f = useFormSubmit(subscribe as never, { email: "", website: "" }, "Almost done — please check your inbox and click the link to confirm.");
  return (
    <Section p={p}>
      <div className="glass card-shadow mx-auto max-w-3xl rounded-3xl p-10 text-center md:p-14">
        <Title p={p} />
        {s(p.text) && <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{s(p.text)}</p>}
        <form onSubmit={f.submit} className="relative mx-auto mt-8 flex max-w-md gap-2">
          <Honeypot bind={f.bind as never} />
          <input type="email" required placeholder="you@example.com" aria-label="Email address" className={FIELD} {...f.bind("email")} />
          <button type="submit" disabled={f.busy} className="h-12 shrink-0 rounded-lg bg-accent px-6 text-sm font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-60">{f.busy ? "…" : "Subscribe"}</button>
        </form>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- growth & media blocks
function Booking({ p }: { p: P }) {
  const st = useSiteSettings();
  const { preview } = useContext(BlockCtx);
  const url = validBookingUrl(s(p.url) || st.booking_url);
  const height = Math.min(Math.max(Number(p.height) || 720, 400), 1400);
  return (
    <Section p={p}>
      {(s(p.title) || s(p.text)) && <div className="mb-8 text-center"><Title p={p} />{s(p.text) && <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">{s(p.text)}</p>}</div>}
      {url ? (
        <div className="glass card-shadow mx-auto max-w-4xl overflow-hidden rounded-2xl">
          <iframe src={url} title="Book a time" loading="lazy" className="w-full" style={{ height }} />
        </div>
      ) : (
        <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-border p-10 text-center">
          <Calendar className="mx-auto h-8 w-8 text-accent" />
          <p className="mt-3 text-muted-foreground">{preview ? "Add your Calendly / Google Calendar booking link in Site Settings → Contact (or in this section) and the calendar appears here." : "Online booking is coming soon — please get in touch and we'll find a time."}</p>
          {!preview && <Link to={"/contact" as never} className={`${BTN_MAIN} mt-6`}>Contact us <ArrowRight className="h-4 w-4" /></Link>}
        </div>
      )}
    </Section>
  );
}

function SignupList({ p }: { p: P }) {
  const { preview } = useContext(BlockCtx);
  return (
    <Section p={p}>
      <div className="glass card-shadow mx-auto max-w-3xl rounded-3xl p-8 text-center md:p-12">
        {s(p.eyebrow) && <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-accent">{s(p.eyebrow)}</p>}
        <Title p={p} />
        {s(p.text) && <p className="mx-auto mb-8 mt-4 max-w-xl text-muted-foreground">{s(p.text)}</p>}
        <SignupForm list={s(p.list) || s(p.title)} buttonLabel={s(p.buttonLabel)} askOrganization={!!p.askOrganization} successText={s(p.successText)} preview={preview} />
      </div>
    </Section>
  );
}

function CaseStudiesBlock({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const items = (data.caseStudies ?? []).slice(0, Number(p.count) || 3);
  if (!items.length) return null;
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <Link key={c.id} to={"/case-studies/$slug" as never} params={{ slug: c.slug } as never} className="glass card-shadow group reveal flex flex-col overflow-hidden rounded-2xl transition hover:-translate-y-0.5 hover:border-accent/50">
            {c.cover_image ? <img src={c.cover_image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] w-full bg-gradient-to-br from-primary/20 to-accent/20" />}
            <div className="flex flex-1 flex-col p-6">
              {(c.industry || c.client) && <p className="text-xs font-semibold uppercase tracking-wider text-accent">{[c.industry, c.client].filter(Boolean).join(" · ")}</p>}
              <h3 className="mt-2 font-display text-lg font-semibold leading-snug group-hover:text-accent">{c.title}</h3>
              {c.summary && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{c.summary}</p>}
              {c.metrics[0] && <p className="mt-4 text-sm"><span className="font-display text-2xl font-bold text-accent">{c.metrics[0].value}</span> <span className="text-muted-foreground">{c.metrics[0].label}</span></p>}
            </div>
          </Link>
        ))}
      </div>
      <div className="mt-10 text-center"><Link to={"/case-studies" as never} className={BTN_ALT}>All case studies <ArrowRight className="h-4 w-4" /></Link></div>
    </Section>
  );
}

function JobsBlock({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const jobs = data.jobs ?? [];
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="mx-auto max-w-3xl space-y-3">
        {jobs.map((j) => (
          <Link key={j.id} to={"/careers/$slug" as never} params={{ slug: j.slug } as never} className="glass flex items-center justify-between gap-4 rounded-xl p-5 transition hover:border-accent/50">
            <div><p className="font-semibold">{j.title}</p><p className="text-sm text-muted-foreground">{[j.department, j.location, j.employment_type].filter(Boolean).join(" · ")}</p></div>
            <ArrowRight className="h-4 w-4 shrink-0 text-accent" />
          </Link>
        ))}
        {!jobs.length && <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">{s(p.emptyText) || "There are no open positions right now — but we're always happy to hear from talented people."}</p>}
      </div>
    </Section>
  );
}

function PressBlock({ p }: { p: P }) {
  const { data } = useContext(BlockCtx);
  const items = (data.press ?? []).slice(0, Number(p.count) || 6);
  if (!items.length) return null;
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className="grid gap-5 md:grid-cols-2">
        {items.map((x) => <LinkCardView key={x.id} href={x.url} title={x.title} site={[x.outlet, x.published_on ? fmtDate(x.published_on) : ""].filter(Boolean).join(" · ")} image={x.image} description={x.excerpt} />)}
      </div>
      <div className="mt-6 text-center"><Link to={"/in-the-news" as never} className={BTN_ALT}>All media coverage <ArrowRight className="h-4 w-4" /></Link></div>
    </Section>
  );
}

function LinksBlock({ p }: { p: P }) {
  const items = list(p.items).filter((it) => s(it.url));
  return (
    <Section p={p}>
      <Heading p={p} />
      <div className={`grid gap-6 ${p.columns === "1" ? "mx-auto max-w-3xl" : "md:grid-cols-2"}`}>
        {items.map((it, i) => {
          const e = embedFor(s(it.url));
          return (
            <div key={i} className="reveal">
              {e && e.kind !== "link" ? <EmbedView embed={e} title={s(it.title)} /> : (
                <LinkCardView href={s(it.url)} title={s(it.title) || s(it.url)} site={s(it.outlet) || (e?.provider ?? "")} image={s(it.image)} description={s(it.text)} />
              )}
              {e && e.kind !== "link" && (s(it.title) || s(it.text)) && <div className="mt-3"><p className="font-semibold">{s(it.title)}</p>{s(it.text) && <p className="text-sm text-muted-foreground">{s(it.text)}</p>}</div>}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- registry
const RENDERERS: Record<string, React.ComponentType<{ p: P }>> = {
  heroSplit: HeroSplit, pageHero: PageHero, iconCards: IconCards, checklistSplit: ChecklistSplit, steps: Steps, stats: Stats,
  testimonials: Testimonials, faq: Faq, richText: RichTextBlock, imageText: ImageText, cta: Cta, video: VideoBlock, image: SingleImage,
  latestPosts: LatestPosts, eventsBlock: EventsBlock, documentsList: DocumentsList, partnersStrip: PartnersStrip, teamGrid: TeamGrid, contactSection: ContactSection, newsletterSignup: NewsletterSignup,
  booking: Booking, signupList: SignupList, caseStudies: CaseStudiesBlock, jobsList: JobsBlock, pressList: PressBlock, mediaLinks: LinksBlock,
};

export function BlockRenderer({ blocks, data, preview = false, selectedId, onSelect }: {
  blocks: Block[]; data: BlockData; preview?: boolean; selectedId?: string | null; onSelect?: (id: string) => void;
}) {
  return (
    <BlockCtx.Provider value={{ data, preview }}>
      {blocks.filter((b) => !b.hidden).map((b) => {
        const C = RENDERERS[b.type];
        if (!C) return null;
        if (!preview) return <C key={b.id} p={b.props ?? {}} />;
        return (
          <div
            key={b.id}
            id={`preview-${b.id}`}
            onClickCapture={(e) => {
              // In the editor, clicking a section selects it instead of following links.
              e.preventDefault();
              e.stopPropagation();
              onSelect?.(b.id);
            }}
            className={`relative cursor-pointer outline-offset-[-3px] transition ${selectedId === b.id ? "outline outline-[3px] outline-accent" : "hover:outline hover:outline-2 hover:outline-accent/50"}`}
          >
            <C p={b.props ?? {}} />
          </div>
        );
      })}
    </BlockCtx.Provider>
  );
}

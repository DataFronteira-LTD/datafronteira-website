import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RotateCcw, Save } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ImageField } from "@/components/admin/MediaPicker";
import { getSettingsAdmin, saveSettings } from "@/lib/admin.functions";
import { DEFAULT_SETTINGS, cssColor, mergeSettings, type SettingKey } from "@/lib/site-settings";

export const Route = createFileRoute("/_authenticated/admin/settings")({ component: SettingsPage });

type F = { key: SettingKey; label: string; type?: "text" | "textarea" | "image" | "color" | "switch"; help?: string };

const TABS: { id: string; label: string; fields: F[] }[] = [
  {
    id: "identity", label: "Identity", fields: [
      { key: "site_name", label: "Organisation name" },
      { key: "tagline", label: "Tagline", help: "Shown in the browser tab on the home page." },
      { key: "description", label: "Short description (used by Google)", type: "textarea" },
      { key: "logo", label: "Logo", type: "image", help: "Leave empty to use the current DataFronteira logo." },
      { key: "favicon", label: "Browser tab icon (square PNG)", type: "image" },
      { key: "og_image", label: "Default share image (when links are shared on WhatsApp, LinkedIn…)", type: "image" },
    ],
  },
  {
    id: "contact", label: "Contact & social", fields: [
      { key: "contact_email", label: "Main public email" },
      { key: "contact_email_2", label: "Second email (optional)" },
      { key: "contact_phone", label: "Phone" },
      { key: "address", label: "Office address", type: "textarea" },
      { key: "map_url", label: "Google Maps link for the address", help: "Open the office in Google Maps → Share → Copy link." },
      { key: "notification_email", label: "Send website form notifications to", help: "Contact-form messages are emailed here (and always kept in Messages). Leave empty to turn off emails." },
      { key: "autoreply_on", label: "Send an automatic reply when someone uses the contact form", type: "switch" },
      { key: "autoreply_subject", label: "Automatic reply — subject line" },
      { key: "autoreply_text", label: "Automatic reply — message (use {name} for their name)", type: "textarea" },
      { key: "booking_url", label: "Online booking link (Calendly, Cal.com, Google Calendar appointments…)", help: "Used by the Booking calendar page section. Visitors can pick a meeting time without leaving your site." },
      { key: "whatsapp_number", label: "WhatsApp number (digits only, with country code, e.g. 2347041300104)", help: "Shows a floating WhatsApp button on every page. Leave empty to hide it." },
      { key: "whatsapp_message", label: "WhatsApp pre-filled message", type: "textarea" },
      { key: "certificate_signatory", label: "Name to show on webinar certificates" },
      { key: "certificate_signatory_title", label: "Title for the signatory (e.g. CEO, Training Director)" },
      { key: "social_linkedin", label: "LinkedIn link" },
      { key: "social_twitter", label: "X / Twitter link" },
      { key: "social_instagram", label: "Instagram link" },
      { key: "social_facebook", label: "Facebook link" },
      { key: "social_youtube", label: "YouTube link" },
      { key: "social_medium", label: "Medium link" },
      { key: "social_tiktok", label: "TikTok link" },
    ],
  },
  {
    id: "integrations", label: "Chat, newsletter & analytics", fields: [
      { key: "tawk_url", label: "Tawk.to live-chat link", help: "In Tawk.to: Administration → Chat Widget → copy the https://embed.tawk.to/… address from the widget code. Leave empty to hide the chat bubble." },
      { key: "mailchimp_url", label: "Mailchimp sign-up form address (optional)", help: "Leave empty to keep subscribers here in the admin (Newsletter section). To send sign-ups to Mailchimp instead, paste the form action URL (https://….list-manage.com/subscribe/post?u=…&id=…)." },
      { key: "ga_id", label: "Google Analytics measurement ID", help: "Looks like G-XXXXXXXXXX. In Google Analytics: Admin → Data streams → your website. Leave empty to turn tracking off." },
      { key: "cookie_banner", label: "Ask visitors before turning on analytics & chat (cookie notice)", type: "switch", help: "Recommended (Nigeria Data Protection Act). When on, Google Analytics and the chat bubble only load after a visitor clicks “Accept”. Visitors can change their choice from the “Cookie settings” link in the footer." },
      { key: "cookie_text", label: "Cookie notice text", type: "textarea" },
    ],
  },
  {
    id: "header", label: "Header & footer", fields: [
      { key: "nav_button_label", label: "Header button text" },
      { key: "nav_button_url", label: "Header button link" },
      { key: "footer_blurb", label: "Footer text under the logo", type: "textarea" },
      { key: "newsletter_title", label: "Footer newsletter heading" },
      { key: "newsletter_text", label: "Footer newsletter text", type: "textarea" },
    ],
  },
  {
    id: "listings", label: "Listing pages", fields: [
      { key: "blog_eyebrow", label: "Blog — small label" }, { key: "blog_title", label: "Blog — title" }, { key: "blog_subtitle", label: "Blog — subtitle", type: "textarea" },
      { key: "events_eyebrow", label: "Events — small label" }, { key: "events_title", label: "Events — title" }, { key: "events_subtitle", label: "Events — subtitle", type: "textarea" },
      { key: "documents_eyebrow", label: "Resources — small label" }, { key: "documents_title", label: "Resources — title" }, { key: "documents_subtitle", label: "Resources — subtitle", type: "textarea" },
      { key: "publications_eyebrow", label: "Publications — small label" }, { key: "publications_title", label: "Publications — title" }, { key: "publications_subtitle", label: "Publications — subtitle", type: "textarea" },
      { key: "case_studies_eyebrow", label: "Case studies — small label" }, { key: "case_studies_title", label: "Case studies — title" }, { key: "case_studies_subtitle", label: "Case studies — subtitle", type: "textarea" },
      { key: "careers_eyebrow", label: "Careers — small label" }, { key: "careers_title", label: "Careers — title" }, { key: "careers_subtitle", label: "Careers — subtitle", type: "textarea" },
      { key: "news_eyebrow", label: "In the news — small label" }, { key: "news_title", label: "In the news — title" }, { key: "news_subtitle", label: "In the news — subtitle", type: "textarea" },
      { key: "archive_eyebrow", label: "Newsletter archive — small label" }, { key: "archive_title", label: "Newsletter archive — title" }, { key: "archive_subtitle", label: "Newsletter archive — subtitle", type: "textarea" },
    ],
  },
  {
    id: "colours", label: "Colours", fields: [
      { key: "theme_primary", label: "Brand colour (navy)", type: "color" },
      { key: "theme_accent", label: "Accent colour (red buttons & highlights)", type: "color" },
      { key: "theme_gold", label: "Gold highlight colour", type: "color" },
      { key: "theme_foreground", label: "Text colour (light mode)", type: "color" },
      { key: "theme_background", label: "Page background (light mode)", type: "color" },
      { key: "theme_muted", label: "Light grey sections (light mode)", type: "color" },
    ],
  },
];

/** Converts any CSS colour (incl. oklch) to #rrggbb so the native colour picker can show it. */
function toHex(c: string): string {
  if (typeof document === "undefined") return "#000000";
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const ctx = cv.getContext("2d");
  if (!ctx) return "#000000";
  ctx.fillStyle = "#000";
  ctx.fillStyle = cssColor(c);
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
}

function SettingsPage() {
  const get = useServerFn(getSettingsAdmin);
  const save = useServerFn(saveSettings);
  const router = useRouter();
  const { data } = useQuery({ queryKey: ["settings-admin"], queryFn: () => get() });
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setValues(mergeSettings(data) as unknown as Record<string, unknown>);
  }, [data]);

  const set = (k: string, v: unknown) => { setValues((s) => ({ ...s, [k]: v })); setDirty((d) => new Set(d).add(k)); };

  async function submit() {
    setBusy(true);
    try {
      const out: Record<string, unknown> = {};
      for (const k of dirty) out[k] = values[k];
      await save({ data: { values: out } });
      setDirty(new Set());
      await router.invalidate();
      toast.success("Settings saved — changes are live.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field = (f: F) => {
    const v = String(values[f.key] ?? "");
    return (
      <div key={f.key}>
        <Label>{f.label}</Label>
        <div className="mt-1.5">
          {f.type === "switch" ? <Switch checked={v !== "off"} onCheckedChange={(on) => set(f.key, on ? "on" : "off")} />
            : f.type === "textarea" ? <Textarea rows={3} value={v} onChange={(e) => set(f.key, e.target.value)} />
            : f.type === "image" ? <ImageField value={v} onChange={(x) => set(f.key, x)} />
            : f.type === "color" ? (
              <div className="flex items-center gap-2">
                <input type="color" value={toHex(v)} onChange={(e) => set(f.key, e.target.value)} className="h-10 w-14 cursor-pointer rounded border" />
                <Input value={v} onChange={(e) => set(f.key, e.target.value)} className="max-w-xs font-mono text-xs" />
                <Button type="button" variant="ghost" size="sm" title="Reset to the original colour" onClick={() => set(f.key, DEFAULT_SETTINGS[f.key])}><RotateCcw className="h-4 w-4" /></Button>
              </div>
            ) : <Input value={v} onChange={(e) => set(f.key, e.target.value)} />}
        </div>
        {f.help && <p className="mt-1 text-xs text-muted-foreground">{f.help}</p>}
      </div>
    );
  };

  return (
    <AdminPage
      title="Site Settings"
      description="Things that appear on every page: name, logo, contact details, footer and colours. To edit page content, go to Pages."
      actions={<Button onClick={submit} disabled={busy || dirty.size === 0} className="bg-accent text-accent-foreground"><Save className="mr-2 h-4 w-4" /> {busy ? "Saving…" : dirty.size ? `Save ${dirty.size} change${dirty.size > 1 ? "s" : ""}` : "Saved"}</Button>}
    >
      <Tabs defaultValue="identity">
        <TabsList className="flex h-auto flex-wrap">
          {TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.id} value={t.id} className="mt-4 max-w-3xl space-y-5 rounded-2xl border bg-card p-6">
            {t.id === "colours" && <p className="text-sm text-muted-foreground">Pick a colour or type any CSS colour. Click ↺ to restore the original DataFronteira colour.</p>}
            {t.fields.map(field)}
          </TabsContent>
        ))}
      </Tabs>
    </AdminPage>
  );
}

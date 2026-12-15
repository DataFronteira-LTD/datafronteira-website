import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldInput } from "@/components/admin/FieldEditor";
import { getSettingsAdmin, listPages, saveSettings } from "@/lib/admin.functions";
import { DEFAULT_SETTINGS, mergeSettings, type FooterColumn, type NavItem } from "@/lib/site-settings";
import type { Field } from "@/blocks/schema";

export const Route = createFileRoute("/_authenticated/admin/menus")({ component: Menus });

const linkFields: Field[] = [
  { name: "label", label: "Text", type: "text" },
  { name: "url", label: "Link (e.g. /about or https://…)", type: "url" },
];
const navField: Field = {
  name: "nav", label: "Top menu", type: "list", itemLabel: "menu item",
  fields: [...linkFields, { name: "children", label: "Drop-down items (optional)", type: "list", itemLabel: "drop-down item", fields: linkFields }],
};
const footerField: Field = {
  name: "footer_columns", label: "Footer link columns", type: "list", itemLabel: "column",
  fields: [{ name: "title", label: "Column heading", type: "text" }, { name: "links", label: "Links", type: "list", itemLabel: "link", fields: linkFields }],
};

function Menus() {
  const get = useServerFn(getSettingsAdmin);
  const save = useServerFn(saveSettings);
  const pagesFn = useServerFn(listPages);
  const router = useRouter();
  const { data } = useQuery({ queryKey: ["settings-admin"], queryFn: () => get() });
  const { data: pages } = useQuery({ queryKey: ["admin-pages"], queryFn: () => pagesFn() });
  const [nav, setNav] = useState<NavItem[]>(DEFAULT_SETTINGS.nav);
  const [footer, setFooter] = useState<FooterColumn[]>(DEFAULT_SETTINGS.footer_columns);
  const [footerTitle, setFooterTitle] = useState(DEFAULT_SETTINGS.newsletter_title);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    const s = mergeSettings(data);
    setNav(s.nav);
    setFooter(s.footer_columns);
    setFooterTitle(s.newsletter_title);
  }, [data]);

  async function submit() {
    setBusy(true);
    try {
      const strip = (v: unknown): unknown => (Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "__k").map(([k, x]) => [k, strip(x)])) : v);
      await save({ data: { values: { nav: strip(nav), footer_columns: strip(footer), newsletter_title: footerTitle } } });
      await router.invalidate();
      toast.success("Menus saved — they're live on the website.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminPage title="Menus" description="Choose which links appear in the top navigation and the footer. Drag to reorder." actions={<Button onClick={submit} disabled={busy} className="bg-accent text-accent-foreground"><Save className="mr-2 h-4 w-4" /> {busy ? "Saving…" : "Save menus"}</Button>}>
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-semibold">Top menu</h2>
            <FieldInput field={navField} value={nav} onChange={(v) => setNav(v as NavItem[])} />
          </section>
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-semibold">Footer</h2>
            <FieldInput field={footerField} value={footer} onChange={(v) => setFooter(v as FooterColumn[])} />
            <div className="mt-4 max-w-sm"><Label>Newsletter column heading</Label><Input value={footerTitle} onChange={(e) => setFooterTitle(e.target.value)} /></div>
            <p className="mt-2 text-xs text-muted-foreground">Up to 3 link columns are shown. Footer text and contact details are in Site Settings.</p>
          </section>
        </div>
        <aside className="h-fit rounded-2xl border bg-card p-4">
          <p className="text-sm font-semibold">Your pages</p>
          <p className="mb-3 text-xs text-muted-foreground">Copy a link into a menu item.</p>
          <ul className="space-y-1 text-sm">
            {[...(pages ?? []).map((p) => ({ t: p.title, u: p.slug === "home" ? "/" : `/${p.slug}` })), { t: "Blog", u: "/blog" }, { t: "Events & Webinars", u: "/events" }, { t: "Resources", u: "/resources" }, { t: "Publications", u: "/publications" }, { t: "Search", u: "/search" }].map((x) => (
              <li key={x.u}>
                <button type="button" className="w-full truncate rounded px-2 py-1 text-left hover:bg-muted" title="Click to copy" onClick={() => { navigator.clipboard.writeText(x.u); toast.success(`Copied ${x.u}`); }}>
                  {x.t} <span className="text-xs text-muted-foreground">{x.u}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </AdminPage>
  );
}

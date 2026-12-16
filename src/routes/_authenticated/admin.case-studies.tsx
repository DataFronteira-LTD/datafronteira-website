import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/case-studies")({
  component: () => (
    <CrudManager
      table="case_studies"
      title="Case Studies"
      singular="case study"
      sortable
      description={<>Each case study gets its own page under <a href="/case-studies" target="_blank" rel="noreferrer" className="underline">/case-studies</a>. Add a “Case studies” section to any page to show the latest ones. Drag to change the order.</>}
      defaults={{ published: true }}
      fields={[
        { name: "title", label: "Title", required: true, placeholder: "How Acme cut reporting time by 70%" },
        { name: "client", label: "Client (leave empty to keep it anonymous)", half: true },
        { name: "industry", label: "Industry", half: true, placeholder: "Healthcare, Finance…" },
        { name: "cover_image", label: "Cover image", type: "image" },
        { name: "summary", label: "Short summary (shown on cards and in Google)", type: "textarea" },
        { name: "metrics", label: "Key results — one per line as  number | label", type: "textarea", placeholder: "70% | less time spent on reports\n₦12m | saved in the first year" },
        { name: "challenge", label: "The challenge", type: "richtext" },
        { name: "solution", label: "What we did", type: "richtext" },
        { name: "results", label: "The results", type: "richtext" },
        { name: "quote", label: "Client quote (optional)", type: "textarea" },
        { name: "quote_author", label: "Quote by (name, role)", placeholder: "Jane Doe, COO, Acme" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <div className="flex items-center gap-3">
          {r.cover_image ? <img src={String(r.cover_image)} alt="" className="h-12 w-16 shrink-0 rounded object-cover" /> : <div className="h-12 w-16 shrink-0 rounded bg-muted" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">{String(r.title)}</p>
            <p className="text-xs text-muted-foreground">{[r.client, r.industry].filter(Boolean).join(" · ")}{!r.published && <span className="text-amber-600"> · Hidden</span>}</p>
          </div>
        </div>
      )}
    />
  ),
});

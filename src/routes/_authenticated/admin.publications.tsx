import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/publications")({
  component: () => (
    <CrudManager
      table="publications"
      title="Publications"
      singular="publication"
      description="Research papers and reports shown on the Publications page."
      defaults={{ published: true, year: new Date().getFullYear() }}
      fields={[
        { name: "title", label: "Title", required: true },
        { name: "authors", label: "Authors", half: true },
        { name: "year", label: "Year", type: "number", half: true },
        { name: "category", label: "Type", placeholder: "White Paper, Research, Report…", half: true },
        { name: "external_url", label: "Read-online link (optional)", type: "url", half: true },
        { name: "abstract", label: "Summary", type: "textarea" },
        { name: "file_url", label: "PDF / file", type: "file" },
        { name: "cover_image", label: "Cover image", type: "image" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <>
          <p className="font-semibold">{String(r.title)}</p>
          <p className="text-xs text-muted-foreground">{[r.category, r.year, r.authors].filter(Boolean).join(" · ")}{!r.published && <span className="text-amber-600"> · Hidden</span>}</p>
        </>
      )}
    />
  ),
});

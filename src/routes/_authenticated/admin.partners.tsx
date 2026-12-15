import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/partners")({
  component: () => (
    <CrudManager
      table="partners"
      title="Clients & Partners"
      singular="client"
      sortable
      description="Logos shown wherever a page has a 'Client logos' section."
      fields={[
        { name: "name", label: "Organisation name", required: true },
        { name: "logo", label: "Logo (transparent PNG works best)", type: "image" },
        { name: "url", label: "Website", type: "url" },
      ]}
      display={(r) => (
        <div className="flex items-center gap-3">
          {r.logo ? <img src={String(r.logo)} alt="" className="h-10 w-20 object-contain" /> : <div className="h-10 w-20 rounded bg-muted" />}
          <p className="font-semibold">{String(r.name)}</p>
        </div>
      )}
    />
  ),
});

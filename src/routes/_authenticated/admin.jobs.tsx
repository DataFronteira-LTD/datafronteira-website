import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CrudManager } from "@/components/admin/CrudManager";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/jobs")({
  component: () => (
    <CrudManager
      table="jobs"
      title="Job openings"
      singular="job opening"
      sortable
      description={<>Openings appear on the <a href="/careers" target="_blank" rel="noreferrer" className="underline">Careers page</a> with an application form. They disappear automatically after the closing date. Applications arrive in Careers.</>}
      headerExtra={<Button asChild variant="outline"><Link to={"/admin/careers" as never}><ArrowLeft className="mr-2 h-4 w-4" /> Applications</Link></Button>}
      defaults={{ published: true, employment_type: "Full-time", location: "Abuja, Nigeria" }}
      fields={[
        { name: "title", label: "Job title", required: true },
        { name: "department", label: "Team / department", half: true },
        { name: "location", label: "Location", placeholder: "Abuja, Nigeria · Remote · Hybrid", half: true },
        { name: "employment_type", label: "Type", placeholder: "Full-time, Part-time, Contract, Internship", half: true },
        { name: "apply_by", label: "Closing date (optional)", type: "datetime", half: true },
        { name: "summary", label: "Short summary (shown in the list)", type: "textarea" },
        { name: "description", label: "Full description — responsibilities, requirements, benefits", type: "richtext" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{String(r.title)}</p>
          <p className="text-xs text-muted-foreground">
            {[r.department, r.location, r.employment_type].filter(Boolean).join(" · ")}
            {r.apply_by ? ` · closes ${new Date(String(r.apply_by)).toLocaleDateString()}` : ""}
            {Boolean(r.apply_by) && new Date(String(r.apply_by)) < new Date() && <span className="text-amber-600"> (Closed)</span>}
            {!r.published && <span className="text-amber-600"> (Hidden)</span>}
          </p>
        </div>
      )}
    />
  ),
});

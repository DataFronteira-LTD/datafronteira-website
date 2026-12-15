import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/team")({
  component: () => (
    <CrudManager
      table="team_members"
      title="Team"
      singular="team member"
      sortable
      description="People shown wherever a page has a 'Team members' section (e.g. About)."
      fields={[
        { name: "name", label: "Name", required: true, half: true },
        { name: "role", label: "Role / title", half: true },
        { name: "photo", label: "Photo", type: "image" },
        { name: "bio", label: "Short bio", type: "textarea" },
        { name: "linkedin", label: "LinkedIn link", type: "url" },
      ]}
      display={(r) => (
        <div className="flex items-center gap-3">
          {r.photo ? <img src={String(r.photo)} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted font-bold">{String(r.name).slice(0, 1)}</div>}
          <div><p className="font-semibold">{String(r.name)}</p><p className="text-xs text-muted-foreground">{String(r.role ?? "")}</p></div>
        </div>
      )}
    />
  ),
});

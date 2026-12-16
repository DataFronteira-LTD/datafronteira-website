import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/_authenticated/admin/press")({
  component: () => (
    <CrudManager
      table="press_links"
      title="In the news"
      singular="news link"
      searchKeys={["title", "outlet"]}
      description={<>Newspaper, magazine, TV, radio and online coverage. Paste the article link and click “Fill in details from the link” to copy its headline, picture and date. They're listed on <a href="/in-the-news" target="_blank" rel="noreferrer" className="underline">/in-the-news</a> and in any “Media coverage” section. Videos and podcasts play right on the page.</>}
      defaults={{ published: true }}
      fields={[
        { name: "url", label: "Link to the article, video or podcast", type: "url", required: true, fill: { title: "title", description: "excerpt", image: "image", site: "outlet", published: "published_on" }, showPreview: true },
        { name: "title", label: "Headline", required: true },
        { name: "outlet", label: "Newspaper / channel / website", half: true, placeholder: "Punch, Channels TV, BusinessDay…" },
        { name: "published_on", label: "Date published", type: "datetime", half: true },
        { name: "image", label: "Picture (link or upload)", type: "image" },
        { name: "excerpt", label: "Short summary or quote", type: "textarea" },
        { name: "published", label: "Show on website", type: "boolean" },
      ]}
      display={(r) => (
        <div className="flex items-center gap-3">
          {r.image ? <img src={String(r.image)} alt="" className="h-12 w-16 shrink-0 rounded object-cover" /> : <div className="h-12 w-16 shrink-0 rounded bg-muted" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">{String(r.title)}</p>
            <p className="text-xs text-muted-foreground">{String(r.outlet ?? "")}{r.published_on ? ` · ${new Date(String(r.published_on)).toLocaleDateString()}` : ""}{!r.published && <span className="text-amber-600"> · Hidden</span>}</p>
          </div>
        </div>
      )}
    />
  ),
});

import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { archivedNewsletter, type ArchivedNL } from "@/lib/engage.functions";
import { SITE_ORIGIN, SITE_NAME } from "@/lib/site-origin";
import { longDate } from "@/lib/dates";

export const Route = createFileRoute("/newsletters/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const n = await archivedNewsletter({ data: { id: params.id } });
    if (!n) throw notFound();
    return n;
  },
  head: ({ loaderData }) => loaderData ? { meta: [{ title: `${loaderData.subject} | Newsletter | ${SITE_NAME}` }] } : {},
  component: NewsletterPage,
});

function NewsletterPage() {
  const n = Route.useLoaderData();
  return (
    <SiteShell>
      <div className="container-narrow py-14">
        <Link to="/newsletters" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-accent"><ArrowLeft className="h-4 w-4" /> All newsletters</Link>
        <h1 className="mb-2 font-display text-3xl font-bold">{n.subject}</h1>
        <p className="mb-8 text-sm text-muted-foreground">{longDate(n.date)}</p>
        <article className="rich-text rounded-2xl border bg-card p-6 md:p-10" dangerouslySetInnerHTML={{ __html: n.html }} />
      </div>
    </SiteShell>
  );
}

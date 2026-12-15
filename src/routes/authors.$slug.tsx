import { createFileRoute, notFound } from "@tanstack/react-router";
import { SiteShell } from "@/components/site/SiteShell";
import { PostCard } from "@/blocks/render";
import { getAuthor } from "@/lib/content.functions";
import { SITE_NAME, SITE_ORIGIN, absUrl } from "@/lib/site-origin";

// Public author page: profile (from My Account) and every published post with that byline.
export const Route = createFileRoute("/authors/$slug")({
  loader: async ({ params }) => {
    const res = await getAuthor({ data: { slug: params.slug } });
    if (!res) throw notFound();
    return res;
  },
  head: ({ params, loaderData }) => {
    if (!loaderData) return {};
    const { author } = loaderData;
    const description = author.bio || `Articles by ${author.name} on the ${SITE_NAME} blog.`;
    return {
      meta: [
        { title: `${author.name} | ${SITE_NAME}` },
        { name: "description", content: description },
        { property: "og:title", content: author.name },
        { property: "og:description", content: description },
        ...(author.photo ? [{ property: "og:image", content: absUrl(author.photo) }] : []),
      ],
      links: [{ rel: "canonical", href: `${SITE_ORIGIN}/authors/${params.slug}` }],
      scripts: [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@type": "Person", name: author.name, jobTitle: author.job_title ?? undefined, description: author.bio ?? undefined, image: author.photo ? absUrl(author.photo) : undefined, worksFor: { "@type": "Organization", name: SITE_NAME } }).replace(/</g, "\\u003c") }],
    };
  },
  component: AuthorPage,
});

function AuthorPage() {
  const { author, posts } = Route.useLoaderData();
  return (
    <SiteShell>
      <header className="bg-mesh pb-12 pt-36">
        <div className="container-narrow flex max-w-4xl flex-col items-center gap-6 text-center md:flex-row md:text-left">
          {author.photo
            ? <img src={author.photo} alt="" className="h-28 w-28 shrink-0 rounded-full object-cover" />
            : <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full bg-accent/10 font-display text-3xl font-bold text-accent">{author.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</div>}
          <div>
            <p className="text-sm uppercase tracking-wide text-muted-foreground">Author</p>
            <h1 className="font-display text-4xl font-bold">{author.name}</h1>
            {author.job_title && <p className="mt-1 text-lg text-muted-foreground">{author.job_title}</p>}
            {author.bio && <p className="mt-4 max-w-2xl text-foreground/80">{author.bio}</p>}
          </div>
        </div>
      </header>
      <section className="container-narrow py-16">
        <h2 className="mb-8 font-display text-2xl font-bold">{posts.length} article{posts.length === 1 ? "" : "s"}</h2>
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">{posts.map((p) => <PostCard key={p.id} p={p} />)}</div>
      </section>
    </SiteShell>
  );
}

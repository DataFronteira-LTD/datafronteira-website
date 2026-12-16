import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Calendar, Clock, Pencil, User } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { PostCard, Rich } from "@/blocks/render";
import { getPost, listPosts } from "@/lib/content.functions";
import { useAuth } from "@/lib/use-auth";
import { SITE_ORIGIN, SITE_NAME, absUrl } from "@/lib/site-origin";
import { longDate } from "@/lib/dates";
import { AuthorBox, ShareButtons } from "@/components/site/ShareButtons";
import { MediaLink } from "@/components/site/EmbedView";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const [post, all] = await Promise.all([getPost({ data: { slug: params.slug } }), listPosts()]);
    if (!post) throw notFound();
    const related = all.filter((p) => p.id !== post.id && (post.category ? p.category === post.category : true)).slice(0, 3);
    return { post, related };
  },
  head: ({ params, loaderData }) => {
    const post = loaderData?.post;
    if (!post) return {};
    const url = `${SITE_ORIGIN}/blog/${params.slug}`;
    const description = post.excerpt ?? "Insights on data analytics and business intelligence from DataFronteira.";
    return {
      meta: [
        { title: `${post.title} | ${SITE_NAME}` },
        { name: "description", content: description },
        ...(post.tags?.length ? [{ name: "keywords", content: post.tags.join(", ") }] : []),
        { property: "og:title", content: post.title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:type", content: "article" },
        ...(post.cover_image ? [{ property: "og:image", content: absUrl(post.cover_image) }, { name: "twitter:image", content: absUrl(post.cover_image) }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.excerpt ?? undefined,
            image: post.cover_image ? absUrl(post.cover_image) : undefined,
            datePublished: post.published_at ?? undefined,
            dateModified: post.updated_at ?? undefined,
            author: post.author_name ? { "@type": "Person", name: post.author_name } : { "@type": "Organization", name: "DataFronteira Ltd" },
            publisher: { "@type": "Organization", name: "DataFronteira Ltd", logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/favicon.png` } },
            keywords: post.tags?.join(", "),
            mainEntityOfPage: url,
          }).replace(/</g, "\\u003c"),
        },
      ],
    };
  },
  component: BlogPost,
});

function BlogPost() {
  const { post, related } = Route.useLoaderData();
  const { isStaff } = useAuth();
  const words = post.content.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return (
    <SiteShell>
      {!post.published && <div className="fixed bottom-5 left-5 z-50 rounded-full bg-amber-100 px-4 py-2 text-sm text-amber-900 shadow-lg">This post is a <strong>draft</strong> — only signed-in staff can see it.</div>}
      <article>
        <header className="bg-mesh pb-12 pt-36">
          <div className="container-narrow max-w-4xl">
            <Link to="/blog" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent"><ArrowLeft className="h-4 w-4" /> Back to blog</Link>
            {post.category && <span className="mb-5 block w-fit rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">{post.category}</span>}
            <h1 className="mb-6 text-balance font-display text-4xl font-bold leading-tight md:text-5xl">{post.title}</h1>
            <div className="flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><User className="h-4 w-4" />{post.author ? <Link to={"/authors/$slug" as never} params={{ slug: post.author.slug } as never} className="hover:text-accent">{post.author.name}</Link> : "DataFronteira Team"}</span>
              {post.published_at && <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" />{longDate(post.published_at)}</span>}
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{minutes} min read</span>
            </div>
          </div>
        </header>
        <div className="container-narrow max-w-4xl py-12">
          {post.cover_image && <img src={post.cover_image} alt="" className="card-shadow mb-12 w-full rounded-2xl object-cover" />}
          {post.media_url && <div className="mb-12"><MediaLink url={post.media_url} title={post.title} /></div>}
          <Rich html={post.content} className="text-lg text-foreground/90 [&_h2]:font-display [&_h3]:font-display" />
          {post.tags?.length > 0 && (
            <div className="mt-12 flex flex-wrap gap-2 border-t border-border pt-8">
              {post.tags.map((t) => <span key={t} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">#{t}</span>)}
            </div>
          )}
          <div className="mt-10"><ShareButtons url={`${SITE_ORIGIN}/blog/${post.slug}`} title={post.title} /></div>
          {post.author && <AuthorBox a={post.author} />}
          <div className="glass card-shadow mt-12 rounded-2xl p-8 text-center md:p-10">
            <h2 className="mb-3 font-display text-2xl font-bold">Need help with your <span className="text-gradient">data strategy?</span></h2>
            <p className="mb-6 text-muted-foreground">Our experts can help you turn these ideas into results for your organisation.</p>
            <Link to={"/contact" as never} className="glow inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-7 text-sm font-semibold text-accent-foreground hover:opacity-90">Let's Talk <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </article>
      {related.length > 0 && (
        <section className="bg-card/40 py-20">
          <div className="container-narrow">
            <h2 className="mb-10 text-center font-display text-3xl font-bold">Related <span className="text-gradient">Articles</span></h2>
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">{related.map((p) => <PostCard key={p.id} p={p} />)}</div>
          </div>
        </section>
      )}
      {isStaff && (
        <Link to="/admin/posts/$id" params={{ id: post.id }} className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-foreground shadow-xl hover:opacity-90">
          <Pencil className="h-4 w-4" /> Edit this post
        </Link>
      )}
    </SiteShell>
  );
}

import { notFound } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { SiteShell } from "./SiteShell";
import { BlockRenderer } from "@/blocks/render";
import { getPage } from "@/lib/content.functions";
import { useAuth } from "@/lib/use-auth";

import { SITE_ORIGIN as ORIGIN, SITE_NAME } from "@/lib/site-origin";

export type PageLoaderData = NonNullable<Awaited<ReturnType<typeof getPage>>>;

export async function loadCmsPage(slug: string): Promise<PageLoaderData> {
  const res = await getPage({ data: { slug } });
  if (!res) throw notFound();
  return res;
}

export function cmsHead(loaderData: PageLoaderData | undefined) {
  if (!loaderData) return {};
  const { page } = loaderData;
  const path = page.slug === "home" ? "/" : `/${page.slug}`;
  const title = page.slug === "home" ? `${page.title}` : `${page.title} | ${SITE_NAME}`;
  return {
    meta: [
      { title },
      ...(page.meta_description ? [{ name: "description", content: page.meta_description }, { property: "og:description", content: page.meta_description }] : []),
      { property: "og:title", content: page.title },
      { property: "og:url", content: ORIGIN + path },
      ...(page.og_image ? [{ property: "og:image", content: page.og_image.startsWith("/") ? ORIGIN + page.og_image : page.og_image }] : []),
      ...(!page.published ? [{ name: "robots", content: "noindex" }] : []),
    ],
    links: [{ rel: "canonical", href: ORIGIN + path }],
  };
}

export function CmsPageView({ data }: { data: PageLoaderData }) {
  const { isStaff } = useAuth();
  return (
    <SiteShell>
      {!data.page.published && (
        <div className="fixed bottom-5 left-5 z-50 rounded-full bg-amber-100 px-4 py-2 text-sm text-amber-900 shadow-lg">This page is a <strong>draft</strong> — only signed-in staff can see it.</div>
      )}
      <BlockRenderer blocks={data.page.blocks} data={data.blockData} />
      {isStaff && (
        <Link
          to="/admin/pages/$id"
          params={{ id: data.page.id }}
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-foreground shadow-xl hover:opacity-90"
        >
          <Pencil className="h-4 w-4" /> Edit this page
        </Link>
      )}
    </SiteShell>
  );
}

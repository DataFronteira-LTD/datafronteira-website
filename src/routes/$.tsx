import { createFileRoute } from "@tanstack/react-router";
import { CmsPageView, cmsHead, loadCmsPage } from "@/components/site/CmsPage";

// Every page created in Admin → Pages (About, What We Do, Contact, any new page…) is served from here.
export const Route = createFileRoute("/$")({
  loader: ({ params }) => loadCmsPage(params._splat ?? ""),
  head: ({ loaderData }) => cmsHead(loaderData),
  component: () => <CmsPageView data={Route.useLoaderData()} />,
});

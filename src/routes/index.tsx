import { createFileRoute } from "@tanstack/react-router";
import { CmsPageView, cmsHead, loadCmsPage } from "@/components/site/CmsPage";

// The home page is the CMS page with the URL "home". Edit it in Admin → Pages.
export const Route = createFileRoute("/")({
  loader: () => loadCmsPage("home"),
  head: ({ loaderData }) => cmsHead(loaderData),
  component: () => <CmsPageView data={Route.useLoaderData()} />,
});

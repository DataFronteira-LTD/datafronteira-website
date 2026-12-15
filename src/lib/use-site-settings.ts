import { getRouteApi } from "@tanstack/react-router";
import { DEFAULT_SETTINGS, type SiteSettings } from "./site-settings";

const root = getRouteApi("__root__");

/** Site-wide settings, loaded once on the server by the root route (so they're in the first HTML). */
export function useSiteSettings(): SiteSettings {
  const data = root.useLoaderData() as { settings?: SiteSettings } | undefined;
  return data?.settings ?? DEFAULT_SETTINGS;
}

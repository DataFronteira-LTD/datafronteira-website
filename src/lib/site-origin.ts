/** The public address of the site (used for canonical links, sharing previews and structured data). */
export const SITE_ORIGIN = ((import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) || "https://datafronteira.com").replace(/\/+$/, "");
export const SITE_NAME = "DataFronteira";
export const absUrl = (u: string) => (u.startsWith("/") ? SITE_ORIGIN + u : u);

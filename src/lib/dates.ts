// Dates on public pages are always shown in Nigerian time with an English format, so the
// server-rendered HTML matches what the browser renders (no hydration mismatch) and every
// visitor sees the same date for an event or article.
const TZ = "Africa/Lagos";
const fmt = (d: string | Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...o }).format(new Date(d));
export const longDate = (d: string | Date) => fmt(d, { dateStyle: "long" });
export const shortDate = (d: string | Date) => fmt(d, { month: "short", day: "numeric", year: "numeric" });
export const monthShort = (d: string | Date) => fmt(d, { month: "short" });
export const dayOfMonth = (d: string | Date) => fmt(d, { day: "numeric" });

// Calendar links shared by the browser and the server.
type CalEvent = { title: string; description?: string | null; location?: string | null; starts_at: string | Date; ends_at?: string | Date | null };

export const calStamp = (d: Date | string) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export const calEnd = (e: CalEvent) => (e.ends_at ? new Date(e.ends_at) : new Date(new Date(e.starts_at).getTime() + 60 * 60 * 1000));

/** "Add to Google Calendar" link. */
export function gcalUrl(e: CalEvent, opts: { joinUrl?: string | null; pageUrl?: string } = {}): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${calStamp(e.starts_at)}/${calStamp(calEnd(e))}`,
    details: [e.description ?? "", opts.joinUrl ? `Join: ${opts.joinUrl}` : "", opts.pageUrl ?? ""].filter(Boolean).join("\n\n").slice(0, 1500),
    location: opts.joinUrl || e.location || "",
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

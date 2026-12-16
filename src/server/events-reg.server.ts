import { randomBytes } from "node:crypto";
import { exec, one, query } from "./db.server";
import { sendMailOrError } from "./mail.server";
import { siteOrigin } from "./newsletter.server";
import { SITE_NAME } from "@/lib/site-origin";
import { eventWhen } from "@/lib/dates";
import { calEnd, calStamp, gcalUrl } from "@/lib/calendar";

export type RegEvent = {
  id: string; slug: string; title: string; description: string | null; location: string | null;
  starts_at: Date | string; ends_at: Date | string | null; join_url: string | null; certificates?: number | boolean;
};
export type Registration = { id: string; event_id: string; name: string; email: string; token: string };

export const newRegToken = () => randomBytes(16).toString("hex");

const icsStamp = calStamp;
const endOf = calEnd;
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines longer than 75 bytes must be folded in .ics files. */
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 73) { out.push(rest.slice(0, 73)); rest = " " + rest.slice(73); }
  out.push(rest);
  return out.join("\r\n");
};

export function eventPageUrl(e: { slug: string }) {
  return `${siteOrigin()}/events#${e.slug}`;
}

/** A calendar file (.ics) that Outlook, Apple Calendar and Google Calendar can all import. */
export function icsFor(e: RegEvent, joinUrl?: string | null): string {
  const where = joinUrl || e.location || "";
  const desc = [e.description ?? "", joinUrl ? `Join: ${joinUrl}` : "", `Details: ${eventPageUrl(e)}`].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${SITE_NAME}//Events//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@${new URL(siteOrigin()).host}`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(e.starts_at)}`,
    `DTEND:${icsStamp(endOf(e))}`,
    `SUMMARY:${icsText(e.title)}`,
    `DESCRIPTION:${icsText(desc)}`,
    ...(where ? [`LOCATION:${icsText(where)}`] : []),
    `URL:${eventPageUrl(e)}`,
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** "Add to Google Calendar" link. */
export function googleCalendarUrl(e: RegEvent, joinUrl?: string | null): string {
  return gcalUrl(e, { joinUrl, pageUrl: eventPageUrl(e) });
}

const manageUrl = (r: Registration) => `${siteOrigin()}/registration/${r.token}`;
const joinLine = (e: RegEvent) => (e.join_url ? `Join here: ${e.join_url}` : "We'll email you the joining link before the event starts.");

async function send(to: string, subject: string, text: string, e?: RegEvent) {
  return sendMailOrError({
    to, subject, text,
    attachments: e ? [{ filename: "event.ics", content: icsFor(e, e.join_url), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }] : undefined,
  });
}

export async function sendRegistrationConfirmation(r: Registration, e: RegEvent) {
  return send(r.email, `You're registered: ${e.title}`,
    `Hi ${r.name},\n\nThank you for registering for “${e.title}”.\n\nWhen: ${eventWhen(e.starts_at)}\n${e.location ? `Where: ${e.location}\n` : ""}${joinLine(e)}\n\n` +
    `Add it to your calendar: open the attached event.ics file, or use Google Calendar:\n${googleCalendarUrl(e, e.join_url)}\n\n` +
    `We'll send you a reminder the day before and shortly before it starts.\n\nCan't make it? View or cancel your registration:\n${manageUrl(r)}\n\n— ${SITE_NAME}\n${siteOrigin()}`, e);
}

/** Sends day-before and hour-before reminders. Called by the every-5-minutes cron job. */
export async function processEventReminders(): Promise<{ day: number; hour: number }> {
  let day = 0, hour = 0;
  const base = `SELECT r.id, r.event_id, r.name, r.email, r.token, e.slug, e.title, e.description, e.location, e.starts_at, e.ends_at, e.join_url
    FROM event_registrations r JOIN events e ON e.id = r.event_id
    WHERE r.cancelled_at IS NULL AND e.deleted_at IS NULL AND e.published = 1 AND e.rsvp = 1`;
  type R = Registration & RegEvent & { event_id: string };
  const daily = await query<R>(`${base} AND r.reminded_day IS NULL AND r.reminded_hour IS NULL
    AND e.starts_at BETWEEN UTC_TIMESTAMP() + INTERVAL 3 HOUR AND UTC_TIMESTAMP() + INTERVAL 26 HOUR
    AND r.created_at < e.starts_at - INTERVAL 26 HOUR LIMIT 60`);
  for (const r of daily) {
    const ev = { ...r, id: r.event_id };
    // Claim the row first so two overlapping cron runs never send twice.
    const claim = await exec("UPDATE event_registrations SET reminded_day = UTC_TIMESTAMP() WHERE id = ? AND reminded_day IS NULL", [r.id]);
    if (!claim.affectedRows) continue;
    await send(r.email, `Reminder: “${r.title}” is tomorrow`,
      `Hi ${r.name},\n\nA reminder that “${r.title}” starts ${eventWhen(r.starts_at)}.\n\n${joinLine(ev)}\n\nCan't make it any more? Please cancel so we can give your place to someone else:\n${manageUrl(r)}\n\n— ${SITE_NAME}`, ev);
    day++;
  }
  const soon = await query<R>(`${base} AND r.reminded_hour IS NULL
    AND e.starts_at BETWEEN UTC_TIMESTAMP() AND UTC_TIMESTAMP() + INTERVAL 70 MINUTE
    AND r.created_at < UTC_TIMESTAMP() - INTERVAL 20 MINUTE LIMIT 100`);
  for (const r of soon) {
    const ev = { ...r, id: r.event_id };
    const claim = await exec("UPDATE event_registrations SET reminded_hour = UTC_TIMESTAMP() WHERE id = ? AND reminded_hour IS NULL", [r.id]);
    if (!claim.affectedRows) continue;
    await send(r.email, `Starting soon: ${r.title}`,
      `Hi ${r.name},\n\n“${r.title}” starts soon — ${eventWhen(r.starts_at)}.\n\n${joinLine(ev)}\n\nSee you there!\n\n— ${SITE_NAME}`);
    hour++;
  }
  return { day, hour };
}

export async function sendCertificateEmail(r: Registration, e: RegEvent) {
  return send(r.email, `Your certificate: ${e.title}`,
    `Hi ${r.name},\n\nThank you for attending “${e.title}”. Your certificate of attendance is ready — open it here and print it or save it as a PDF:\n${siteOrigin()}/certificate/${r.token}\n\n— ${SITE_NAME}\n${siteOrigin()}`);
}

export async function registrationCount(eventId: string) {
  return Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM event_registrations WHERE event_id = ? AND cancelled_at IS NULL", [eventId]))?.n ?? 0);
}

// Visitor engagement shared by both sites: webinar registration (with reminders and
// certificates), sign-up lists, the public newsletter archive and download counts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, fromDb, one, query, uuid } from "@/server/db.server";
import { clientIp, rateLimit, requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { sendMail, sendMailOrError } from "@/server/mail.server";
import { cleanText } from "@/server/sanitize.server";
import { getSetting, notifyAddress } from "@/server/settings.server";
import { siteOrigin } from "@/server/newsletter.server";
import {
  googleCalendarUrl, newRegToken, registrationCount, sendCertificateEmail, sendRegistrationConfirmation, type RegEvent,
} from "@/server/events-reg.server";
import { toCsv } from "@/lib/insights.functions";
import { SITE_NAME } from "@/lib/site-origin";

const BUSY = "You've sent this form several times already. Please wait a little and try again.";
const honeypot = { website: z.string().max(0).optional().or(z.literal("")) };
const name = z.string().trim().min(1).max(200);
const email = z.string().trim().email().max(320).transform((s) => s.toLowerCase());
const optText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

async function limit(form: string, perIp = 6) {
  await rateLimit([{ key: `form:${form}:${clientIp()}`, max: perIp, minutes: 15 }], BUSY);
}
async function mayNotify(form: string) {
  try { await rateLimit([{ key: `notify:${form}`, max: 40, minutes: 60 }]); return true; } catch { return false; }
}

// ---------------------------------------------------------------- webinar / event registration (public)
type EvRow = RegEvent & { rsvp: number; capacity: number | null; published: number; deleted_at: string | null; certificates: number };

export const eventRegistrationInfo = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const e = await one<EvRow>("SELECT * FROM events WHERE id = ? AND published = 1 AND deleted_at IS NULL", [data.id]);
    if (!e || !e.rsvp) return null;
    const taken = await registrationCount(e.id);
    return { open: new Date(e.starts_at).getTime() > Date.now(), full: !!e.capacity && taken >= e.capacity, spotsLeft: e.capacity ? Math.max(0, e.capacity - taken) : null };
  });

export const registerForEvent = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), name, email, organization: optText(200), ...honeypot }).parse(input))
  .handler(async ({ data }) => {
    await limit("event");
    await rateLimit([{ key: `event:${data.eventId}:${data.email}`, max: 3, minutes: 1440 }], BUSY);
    const e = await one<EvRow>("SELECT * FROM events WHERE id = ? AND published = 1 AND deleted_at IS NULL", [data.eventId]);
    if (!e || !e.rsvp) throw new Error("Registration isn't open for this event.");
    if (new Date(e.starts_at).getTime() < Date.now()) throw new Error("This event has already started.");
    const existing = await one<{ id: string; token: string; cancelled_at: string | null }>("SELECT id, token, cancelled_at FROM event_registrations WHERE event_id = ? AND email = ?", [e.id, data.email]);
    if (!existing || existing.cancelled_at) {
      if (e.capacity && (await registrationCount(e.id)) >= e.capacity) throw new Error("Sorry — this event is fully booked.");
    }
    const reg = { id: existing?.id ?? uuid(), event_id: e.id, name: cleanText(data.name), email: data.email, token: existing?.token ?? newRegToken() };
    if (existing) {
      await exec("UPDATE event_registrations SET name = ?, organization = ?, cancelled_at = NULL WHERE id = ?", [reg.name, cleanText(data.organization ?? "") || null, reg.id]);
    } else {
      await exec("INSERT INTO event_registrations (id, event_id, name, email, organization, token) VALUES (?,?,?,?,?,?)",
        [reg.id, e.id, reg.name, reg.email, cleanText(data.organization ?? "") || null, reg.token]);
    }
    await sendRegistrationConfirmation(reg, e);
    return { ok: true, already: !!existing && !existing.cancelled_at, calendarUrl: googleCalendarUrl(e), icsUrl: `/api/events/${e.id}/ics` };
  });

async function regByToken(token: string) {
  return one<{ id: string; name: string; email: string; organization: string | null; attended: number; cancelled_at: string | null; event_id: string }>(
    "SELECT id, name, email, organization, attended, cancelled_at, event_id FROM event_registrations WHERE token = ?", [token]);
}
const tokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{32}$/) });

export type RegDetails = {
  name: string; email: string; cancelled: boolean; started: boolean;
  event: { id: string; title: string; slug: string; starts_at: string; location: string | null; description: string | null };
  joinUrl: string | null; calendarUrl: string; certificate: boolean;
};

export const getRegistration = createServerFn({ method: "GET" })
  .inputValidator((input) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<RegDetails | null> => {
    const r = await regByToken(data.token);
    if (!r) return null;
    const e = await one<EvRow>("SELECT * FROM events WHERE id = ? AND deleted_at IS NULL", [r.event_id]);
    if (!e) return null;
    const started = new Date(e.starts_at).getTime() < Date.now();
    return {
      name: r.name, email: r.email, cancelled: !!r.cancelled_at, started,
      event: { id: e.id, title: e.title, slug: e.slug, starts_at: new Date(e.starts_at).toISOString(), location: e.location, description: e.description },
      // The joining link is only shown to people who are registered.
      joinUrl: !r.cancelled_at ? e.join_url : null,
      calendarUrl: googleCalendarUrl(e, e.join_url),
      certificate: !!(e.certificates && r.attended),
    };
  });

export const cancelRegistration = createServerFn({ method: "POST" })
  .inputValidator((input) => tokenSchema.parse(input))
  .handler(async ({ data }) => {
    await limit("event-cancel", 10);
    await exec("UPDATE event_registrations SET cancelled_at = UTC_TIMESTAMP() WHERE token = ? AND cancelled_at IS NULL", [data.token]);
    return { ok: true };
  });

export type CertificateData = { name: string; eventTitle: string; date: string; siteName: string; logo: string | null; signatory: string | null; signatoryTitle: string | null; ref: string };

export const getCertificate = createServerFn({ method: "GET" })
  .inputValidator((input) => tokenSchema.parse(input))
  .handler(async ({ data }) => {
    const r = await regByToken(data.token);
    if (!r || !r.attended || r.cancelled_at) return null;
    const e = await one<EvRow>("SELECT * FROM events WHERE id = ?", [r.event_id]);
    if (!e || !e.certificates) return null;
    return {
      name: r.name, eventTitle: e.title, date: new Date(e.starts_at).toISOString(),
      siteName: (await getSetting("site_name")) || SITE_NAME, logo: await getSetting("logo"),
      signatory: await getSetting("certificate_signatory"), signatoryTitle: await getSetting("certificate_signatory_title"),
      ref: data.token.slice(0, 10).toUpperCase(),
    };
  });

// ---------------------------------------------------------------- webinar / event registration (admin)
export const eventRegistrations = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    const e = await one("SELECT id, title, starts_at, capacity, rsvp, certificates, join_url FROM events WHERE id = ?", [data.eventId]);
    if (!e) throw new Error("Event not found.");
    const rows = await query("SELECT id, name, email, organization, attended, cancelled_at, certificate_sent_at, created_at FROM event_registrations WHERE event_id = ? ORDER BY cancelled_at IS NOT NULL, created_at", [data.eventId]);
    return {
      event: fromDb(e, ["rsvp", "certificates"]) as { id: string; title: string; starts_at: string; capacity: number | null; rsvp: boolean; certificates: boolean; join_url: string | null },
      rows: rows.map((r) => fromDb(r, ["attended"])) as { id: string; name: string; email: string; organization: string | null; attended: boolean; cancelled_at: string | null; certificate_sent_at: string | null; created_at: string }[],
    };
  });

export const registrationCounts = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  const rows = await query<{ event_id: string; n: number }>("SELECT event_id, COUNT(*) AS n FROM event_registrations WHERE cancelled_at IS NULL GROUP BY event_id");
  return Object.fromEntries(rows.map((r) => [r.event_id, Number(r.n)])) as Record<string, number>;
});

export const setAttendance = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ ids: z.array(z.string().uuid()).min(1).max(5000), attended: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    await exec(`UPDATE event_registrations SET attended = ? WHERE id IN (${data.ids.map(() => "?").join(",")})`, [data.attended ? 1 : 0, ...data.ids]);
    return { ok: true };
  });

export const deleteRegistration = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const r = await one<{ email: string }>("SELECT email FROM event_registrations WHERE id = ?", [data.id]);
    await exec("DELETE FROM event_registrations WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "registration", data.id, r?.email ?? "");
    return { ok: true };
  });

/** Emails everyone registered (not cancelled). Used for joining links, changes, follow-ups. */
export const emailRegistrants = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), subject: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(20000), attendedOnly: z.boolean().default(false) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const e = await one<{ title: string }>("SELECT title FROM events WHERE id = ?", [data.eventId]);
    if (!e) throw new Error("Event not found.");
    const rows = await query<{ name: string; email: string; token: string }>(
      `SELECT name, email, token FROM event_registrations WHERE event_id = ? AND cancelled_at IS NULL ${data.attendedOnly ? "AND attended = 1" : ""} LIMIT 2000`, [data.eventId]);
    const replyTo = (await getSetting("contact_email")) || me.email;
    let sent = 0, failed = 0;
    for (const r of rows) {
      const body = cleanText(data.body).replace(/\{name\}/gi, r.name);
      const err = await sendMailOrError({ to: r.email, replyTo, subject: cleanText(data.subject), text: `${body}\n\n—\n${SITE_NAME}\nYour registration: ${siteOrigin()}/registration/${r.token}` });
      if (err) failed++; else sent++;
    }
    logActivity(me, "emailed registrants of", "events", data.eventId, `${e.title} (${sent})`);
    return { sent, failed };
  });

export const sendCertificates = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), resend: z.boolean().default(false) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const e = await one<EvRow>("SELECT * FROM events WHERE id = ?", [data.eventId]);
    if (!e) throw new Error("Event not found.");
    if (!e.certificates) throw new Error("Turn on “Certificates of attendance” for this event first (Edit the event).");
    const rows = await query<{ id: string; name: string; email: string; token: string; event_id: string }>(
      `SELECT id, name, email, token, event_id FROM event_registrations WHERE event_id = ? AND attended = 1 AND cancelled_at IS NULL ${data.resend ? "" : "AND certificate_sent_at IS NULL"} LIMIT 2000`, [data.eventId]);
    let sent = 0;
    for (const r of rows) {
      if (!(await sendCertificateEmail(r, e))) {
        await exec("UPDATE event_registrations SET certificate_sent_at = UTC_TIMESTAMP() WHERE id = ?", [r.id]);
        sent++;
      }
    }
    logActivity(me, "sent certificates for", "events", data.eventId, `${e.title} (${sent})`);
    return { sent, total: rows.length };
  });

export const exportRegistrationsCsv = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const rows = await query<{ created_at: string; name: string; email: string; organization: string | null; attended: number; cancelled_at: string | null }>(
      "SELECT created_at, name, email, organization, attended, cancelled_at FROM event_registrations WHERE event_id = ? ORDER BY created_at", [data.eventId]);
    logActivity(me, "exported", "registrations", data.eventId, `${rows.length} registrations (CSV)`);
    const d = (v: string | null) => (v ? new Date(v).toISOString().slice(0, 16).replace("T", " ") : "");
    return toCsv([["Registered", "Name", "Email", "Organisation", "Attended", "Cancelled"], ...rows.map((r) => [d(r.created_at), r.name, r.email, r.organization, r.attended ? "yes" : "", d(r.cancelled_at)])]);
  });

// ---------------------------------------------------------------- sign-up lists (waitlists)
const listName = z.string().trim().min(1).max(100);

export const submitSignup = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ list: listName, name, email, organization: optText(200), ...honeypot }).parse(input))
  .handler(async ({ data }) => {
    await limit("signup");
    const list = cleanText(data.list);
    const res = await exec("INSERT IGNORE INTO signups (id, list, name, email, organization) VALUES (?,?,?,?,?)",
      [uuid(), list, cleanText(data.name), data.email, cleanText(data.organization ?? "") || null]);
    if (res.affectedRows) {
      await sendMail({ to: data.email, subject: `You're on the list: ${list}`, text: `Hi ${cleanText(data.name)},\n\nThanks for signing up for “${list}”. We'll be in touch as soon as there's news.\n\n— ${SITE_NAME}\n${siteOrigin()}` });
      const to = await notifyAddress();
      if (to && (await mayNotify("signup"))) {
        await sendMail({ to, replyTo: data.email, subject: `New sign-up: ${list}`, text: `${cleanText(data.name)} <${data.email}>${data.organization ? ` (${cleanText(data.organization)})` : ""} joined the list “${list}”.\n\nSee everyone on the list: ${siteOrigin()}/admin/signups` });
      }
    }
    return { ok: true, already: !res.affectedRows };
  });

export const signupLists = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query<{ list: string; n: number; latest: string }>("SELECT list, COUNT(*) AS n, MAX(created_at) AS latest FROM signups GROUP BY list ORDER BY latest DESC"))
    .map((r) => ({ list: r.list, n: Number(r.n), latest: new Date(r.latest).toISOString() }));
});

export const signupEntries = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ list: listName }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    return (await query("SELECT id, name, email, organization, created_at FROM signups WHERE list = ? ORDER BY created_at DESC", [data.list])).map((r) => fromDb(r)) as
      { id: string; name: string; email: string; organization: string | null; created_at: string }[];
  });

export const deleteSignup = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const r = await one<{ email: string; list: string }>("SELECT email, list FROM signups WHERE id = ?", [data.id]);
    await exec("DELETE FROM signups WHERE id = ?", [data.id]);
    logActivity(me, "removed", "signup", data.id, r ? `${r.email} from ${r.list}` : "");
    return { ok: true };
  });

export const exportSignupsCsv = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ list: listName }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const rows = await query<{ created_at: string; name: string; email: string; organization: string | null }>("SELECT created_at, name, email, organization FROM signups WHERE list = ? ORDER BY created_at", [data.list]);
    logActivity(me, "exported", "signup", null, `${data.list} (${rows.length})`);
    return toCsv([["Signed up", "Name", "Email", "Organisation"], ...rows.map((r) => [new Date(r.created_at).toISOString().slice(0, 16).replace("T", " "), r.name, r.email, r.organization])]);
  });

// ---------------------------------------------------------------- public newsletter archive
export type ArchiveEntry = { id: string; subject: string; date: string; excerpt: string };
export const newsletterArchive = createServerFn({ method: "GET" }).handler(async (): Promise<ArchiveEntry[]> => {
  return (await query<{ id: string; subject: string; finished_at: Date | null; started_at: Date | null; html: string }>(
    "SELECT id, subject, finished_at, started_at, html FROM newsletter_campaigns WHERE status = 'sent' AND in_archive = 1 ORDER BY COALESCE(finished_at, started_at, created_at) DESC LIMIT 200"))
    .map((r) => ({
      id: r.id, subject: r.subject, date: new Date(r.finished_at ?? r.started_at ?? Date.now()).toISOString(),
      excerpt: r.html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 220),
    }));
});

export type ArchivedNL = { id: string; subject: string; html: string; date: string };
export const archivedNewsletter = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<ArchivedNL | null> => {
    const r = await one<{ id: string; subject: string; html: string; finished_at: Date | null; started_at: Date | null }>(
      "SELECT id, subject, html, finished_at, started_at FROM newsletter_campaigns WHERE id = ? AND status = 'sent' AND in_archive = 1", [data.id]);
    return r ? { id: r.id, subject: r.subject, html: r.html, date: new Date(r.finished_at ?? r.started_at ?? Date.now()).toISOString() } : null;
  });

export const setCampaignArchive = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), on: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    await exec("UPDATE newsletter_campaigns SET in_archive = ? WHERE id = ?", [data.on ? 1 : 0, data.id]);
    logActivity(me, data.on ? "added to archive" : "removed from archive", "newsletter", data.id, "");
    return { ok: true };
  });

// ---------------------------------------------------------------- download counts (admin)
export const downloadCounts = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  const rows = await query<{ item: string; n: number }>("SELECT item, SUM(n) AS n FROM stats_daily WHERE kind = 'download' GROUP BY item");
  return Object.fromEntries(rows.map((r) => [r.item, Number(r.n)])) as Record<string, number>;
});

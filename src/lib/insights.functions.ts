import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, fromDb, one, query, uuid } from "@/server/db.server";
import { requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { sendMail, sendMailOrError } from "@/server/mail.server";
import { siteOrigin } from "@/server/newsletter.server";
import { getState } from "@/server/state.server";
import { driveState } from "@/server/gdrive.server";
import { lagosDay } from "@/server/stats.server";
import { cleanText } from "@/server/sanitize.server";
import { SITE_NAME } from "@/lib/site-origin";
import type { Check } from "@/server/maintenance.server";

const n = (v: unknown) => Number(v ?? 0);
const daysAgo = (d: number) => lagosDay(new Date(Date.now() - d * 86_400_000));

// ---------------------------------------------------------------- statistics
export const getStats = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]).default(30) }).parse(input ?? {}))
  .handler(async ({ data }) => {
    await requireUser("editor");
    const from = daysAgo(data.days - 1);
    const prevFrom = daysAgo(data.days * 2 - 1);
    const daily = await query<{ day: string | Date; n: number }>(
      "SELECT day, SUM(n) AS n FROM stats_daily WHERE kind = 'view' AND day >= ? GROUP BY day ORDER BY day", [from]);
    const byDay = new Map(daily.map((r) => [typeof r.day === "string" ? r.day.slice(0, 10) : r.day.toISOString().slice(0, 10), n(r.n)]));
    const series = Array.from({ length: data.days }, (_, i) => {
      const day = daysAgo(data.days - 1 - i);
      return { day, n: byDay.get(day) ?? 0 };
    });
    const prev = await one<{ n: number }>("SELECT SUM(n) AS n FROM stats_daily WHERE kind = 'view' AND day >= ? AND day < ?", [prevFrom, from]);
    const top = (kind: string, limit: number) =>
      query<{ item: string; n: number }>("SELECT item, SUM(n) AS n FROM stats_daily WHERE kind = ? AND day >= ? GROUP BY item ORDER BY n DESC LIMIT ?", [kind, from, limit]);
    const [pages, referrers, downloads] = await Promise.all([top("view", 20), top("referrer", 15), top("download", 20)]);

    // Friendly names for the addresses.
    const titles = new Map<string, string>();
    const pageRows = await query<{ slug: string; title: string }>("SELECT slug, title FROM pages WHERE deleted_at IS NULL");
    for (const p of pageRows) titles.set(p.slug === "home" ? "/" : `/${p.slug}`, p.title);
    const blogSlugs = pages.map((p) => /^\/blog\/([^/]+)$/.exec(p.item)?.[1]).filter(Boolean) as string[];
    if (blogSlugs.length) {
      for (const b of await query<{ slug: string; title: string }>(`SELECT slug, title FROM blog_posts WHERE slug IN (${blogSlugs.map(() => "?").join(",")})`, blogSlugs)) titles.set(`/blog/${b.slug}`, b.title);
    }
    const docTitles = new Map<string, string>();
    if (downloads.length) {
      for (const t of ["documents", "publications"]) {
        try {
          for (const d of await query<{ file_url: string; title: string }>(`SELECT file_url, title FROM ${t} WHERE file_url IN (${downloads.map(() => "?").join(",")})`, downloads.map((d) => d.item))) docTitles.set(d.file_url, d.title);
        } catch { /* table without file_url */ }
      }
    }
    const total = series.reduce((a, s) => a + s.n, 0);
    return {
      days: data.days,
      series,
      total,
      previous: n(prev?.n),
      pages: pages.map((p) => ({ path: p.item, title: titles.get(p.item) ?? null, n: n(p.n) })),
      referrers: referrers.map((r) => ({ host: r.item, n: n(r.n) })),
      downloads: downloads.map((d) => ({ path: d.item, title: docTitles.get(d.item) ?? decodeURIComponent(d.item.split("/").pop() ?? d.item), n: n(d.n) })),
    };
  });

// ---------------------------------------------------------------- missing pages (404)
export const listNotFound = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  const rows = await query<{ path: string; hits: number; referrer: string | null; first_seen: string; last_seen: string }>(
    `SELECT nf.path, nf.hits, nf.referrer, nf.first_seen, nf.last_seen FROM not_found_log nf
      LEFT JOIN redirects r ON r.from_path = nf.path WHERE r.id IS NULL ORDER BY nf.hits DESC, nf.last_seen DESC LIMIT 200`);
  return rows.map((r) => ({ ...r, hits: n(r.hits), first_seen: new Date(r.first_seen).toISOString(), last_seen: new Date(r.last_seen).toISOString() }));
});

export const ignoreNotFound = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ path: z.string().max(500) }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    await exec("DELETE FROM not_found_log WHERE path = ?", [data.path]);
    return { ok: true };
  });

// ---------------------------------------------------------------- dashboard: needs attention + getting started
export type Attention = { key: string; tone: "warn" | "info"; text: string; to: string };

export const dashboardInsights = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author");
  const editor = me.role !== "author";
  const admin = me.role === "admin";
  const items: Attention[] = [];
  const meRow = await one<{ totp_enabled: number; bio: string | null; display_name: string | null; checklist_dismissed: number }>(
    "SELECT totp_enabled, bio, display_name, checklist_dismissed FROM users WHERE id = ?", [me.id]);

  if (editor) {
    const msgs = await one<{ n: number }>("SELECT COUNT(*) AS n FROM contact_messages WHERE status = 'new'");
    if (n(msgs?.n)) items.push({ key: "messages", tone: "warn", text: `${n(msgs?.n)} new message${n(msgs?.n) === 1 ? "" : "s"} waiting for a reply`, to: "/admin/messages" });
    const review = await query<{ id: string; title: string }>("SELECT id, title FROM blog_posts WHERE review_requested_at IS NOT NULL AND published = 0 AND deleted_at IS NULL ORDER BY review_requested_at LIMIT 5");
    for (const r of review) items.push({ key: `review-${r.id}`, tone: "warn", text: `“${r.title}” is waiting for your review`, to: `/admin/posts/${r.id}` });
    const past = await query<{ id: string; title: string }>(
      "SELECT id, title FROM events WHERE deleted_at IS NULL AND published = 1 AND starts_at < UTC_TIMESTAMP() AND starts_at > UTC_TIMESTAMP() - INTERVAL 60 DAY AND (recording_url IS NULL OR recording_url = '') ORDER BY starts_at DESC LIMIT 3");
    for (const e of past) items.push({ key: `rec-${e.id}`, tone: "info", text: `Add the recording or slides for “${e.title}”`, to: "/admin/events" });
    const soon = await query<{ id: string; title: string; starts_at: string }>(
      "SELECT id, title, starts_at FROM events WHERE deleted_at IS NULL AND published = 1 AND starts_at > UTC_TIMESTAMP() AND starts_at < UTC_TIMESTAMP() + INTERVAL 14 DAY ORDER BY starts_at LIMIT 3");
    for (const e of soon) items.push({ key: `soon-${e.id}`, tone: "info", text: `“${e.title}” is on ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Lagos" }).format(new Date(e.starts_at))} — share it with your audience`, to: "/admin/events" });
    const broken = await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM not_found_log nf LEFT JOIN redirects r ON r.from_path = nf.path WHERE r.id IS NULL AND nf.hits >= 3");
    if (n(broken?.n)) items.push({ key: "404", tone: "info", text: `${n(broken?.n)} missing page${n(broken?.n) === 1 ? " is" : "s are"} being visited — point ${n(broken?.n) === 1 ? "it" : "them"} somewhere useful`, to: "/admin/redirects" });
  } else {
    const back = await query<{ id: string; title: string }>("SELECT id, title FROM blog_posts WHERE author_id = ? AND published = 0 AND review_requested_at IS NULL AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 3", [me.id]);
    for (const b of back) items.push({ key: `draft-${b.id}`, tone: "info", text: `Your draft “${b.title}” — submit it for review when it's ready`, to: `/admin/posts/${b.id}` });
  }
  if (admin) {
    const health = await getState<{ at: string; checks: Check[] }>("health", { at: "", checks: [] });
    for (const c of health.checks.filter((c) => !c.ok)) items.push({ key: `health-${c.key}`, tone: "warn", text: `${c.label}: ${c.detail}`, to: "/admin/backups" });
    const drive = await driveState();
    if (!drive.refresh_token) items.push({ key: "drive", tone: "info", text: "Connect Google Drive so a copy of every backup is kept off the server", to: "/admin/backups" });
  }
  if (!meRow?.totp_enabled) items.push({ key: "2fa", tone: editor ? "warn" : "info", text: "Turn on two-step login to protect your account", to: "/admin/account" });

  // Getting-started checklist
  const posts = await one<{ n: number }>("SELECT COUNT(*) AS n FROM blog_posts WHERE author_id = ? AND deleted_at IS NULL", [me.id]);
  const users = await one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE active = 1");
  const drive = admin ? await driveState() : null;
  const checklist = [
    { key: "profile", label: "Add your name and a short bio (shown on your blog posts)", done: !!(meRow?.display_name && meRow?.bio), to: "/admin/account" },
    { key: "2fa", label: "Turn on two-step login", done: !!meRow?.totp_enabled, to: "/admin/account" },
    ...(admin ? [
      { key: "settings", label: "Check the contact details, social links and footer", done: false, to: "/admin/settings", manual: true },
      { key: "drive", label: "Connect Google Drive for off-server backups", done: !!drive?.refresh_token, to: "/admin/backups" },
      { key: "team", label: "Invite the colleagues who will help run the site", done: n(users?.n) > 1, to: "/admin/users" },
    ] : []),
    { key: "post", label: "Write your first blog post", done: n(posts?.n) > 0, to: "/admin/posts/new" },
    { key: "help", label: "Skim the help guide", done: false, to: "/admin/help", manual: true },
  ];

  const views = await one<{ a: number; b: number }>(
    "SELECT SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS a, SUM(CASE WHEN day < ? THEN n ELSE 0 END) AS b FROM stats_daily WHERE kind = 'view' AND day >= ?",
    [daysAgo(6), daysAgo(6), daysAgo(13)]);
  return { items, checklist, checklistDismissed: !!meRow?.checklist_dismissed, views7: n(views?.a), viewsPrev7: n(views?.b), canSeeStats: editor };
});

export const dismissChecklist = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ dismissed: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author");
    await exec("UPDATE users SET checklist_dismissed = ? WHERE id = ?", [data.dismissed ? 1 : 0, me.id]);
    return { ok: true };
  });

// ---------------------------------------------------------------- inbox
const STATUS = z.enum(["new", "in_progress", "replied", "closed"]);

export const setMessageStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), status: STATUS }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    await exec("UPDATE contact_messages SET status = ?, is_read = IF(? = 'new', is_read, 1) WHERE id = ?", [data.status, data.status, data.id]);
    return { ok: true };
  });

export const saveMessageNotes = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), notes: z.string().max(5000) }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    await exec("UPDATE contact_messages SET notes = ? WHERE id = ?", [cleanText(data.notes) || null, data.id]);
    return { ok: true };
  });

export const messageReplies = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await requireUser("editor");
    return (await query("SELECT id, user_name, body, created_at FROM message_replies WHERE message_id = ? ORDER BY created_at", [data.id])).map((r) => fromDb(r)) as { id: string; user_name: string | null; body: string; created_at: string }[];
  });

async function publicSetting(k: string) {
  const row = await one<{ v: string }>("SELECT v FROM site_settings WHERE k = ?", [k]);
  try { return row ? String(JSON.parse(row.v)) : ""; } catch { return ""; }
}

export const replyToMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), body: z.string().trim().min(1).max(20000) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const m = await one<{ name: string; email: string; subject: string | null; message: string; created_at: string }>("SELECT name, email, subject, message, created_at FROM contact_messages WHERE id = ?", [data.id]);
    if (!m) throw new Error("Message not found.");
    const replyTo = (await publicSetting("contact_email")) || me.email;
    const body = cleanText(data.body);
    const quoted = m.message.split("\n").map((l) => `> ${l}`).join("\n");
    const err = await sendMailOrError({
      to: m.email,
      replyTo,
      subject: `Re: ${m.subject || "Your message to " + SITE_NAME}`,
      text: `${body}\n\n—\n${me.display_name || SITE_NAME}\n${SITE_NAME} · ${siteOrigin()}\n\nOn ${new Date(m.created_at).toUTCString()}, ${m.name} wrote:\n${quoted}`,
    });
    if (err) throw new Error(`The email could not be sent: ${err}`);
    await exec("INSERT INTO message_replies (id, message_id, user_id, user_name, body) VALUES (?,?,?,?,?)", [uuid(), data.id, me.id, me.display_name || me.email, body]);
    await exec("UPDATE contact_messages SET status = 'replied', is_read = 1 WHERE id = ?", [data.id]);
    logActivity(me, "replied to", "message", data.id, m.email);
    return { ok: true };
  });

/** Spreadsheet-safe CSV (cells that start with = + - @ are prefixed so Excel won't run them as formulas). */
export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export const exportMessagesCsv = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("editor");
  const rows = await query<{ created_at: string; name: string; email: string; subject: string | null; message: string; status: string; notes: string | null }>(
    "SELECT created_at, name, email, subject, message, status, notes FROM contact_messages ORDER BY created_at DESC");
  logActivity(me, "exported", "message", null, `${rows.length} messages (CSV)`);
  return toCsv([["Date", "Name", "Email", "Subject", "Message", "Status", "Notes"], ...rows.map((r) => [new Date(r.created_at).toISOString().slice(0, 16).replace("T", " "), r.name, r.email, r.subject, r.message, r.status, r.notes])]);
});

// ---------------------------------------------------------------- blog review workflow
async function staffEmails(roles: string[]) {
  return (await query<{ email: string }>(`SELECT email FROM users WHERE active = 1 AND role IN (${roles.map(() => "?").join(",")})`, roles)).map((r) => r.email);
}

export const requestReview = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author");
    const post = await one<{ title: string; author_id: string | null; published: number }>("SELECT title, author_id, published FROM blog_posts WHERE id = ? AND deleted_at IS NULL", [data.id]);
    if (!post || post.published) throw new Error("Only drafts can be sent for review.");
    if (me.role === "author" && post.author_id !== me.id) throw new Error("You don't have permission to do that.");
    await exec("UPDATE blog_posts SET review_requested_at = UTC_TIMESTAMP() WHERE id = ?", [data.id]);
    const to = await staffEmails(["admin", "editor"]);
    for (const email of to) {
      await sendMail({
        to: email,
        subject: `Please review: “${post.title}”`,
        text: `${me.display_name || me.email} has finished a blog post and asked for it to be reviewed and published:\n\n“${post.title}”\n${siteOrigin()}/admin/posts/${data.id}\n\nOpen it, make any edits, then click Publish — or use “Request changes” to send it back with a note.`,
      });
    }
    logActivity(me, "submitted for review", "blog_posts", data.id, post.title);
    return { ok: true, notified: to.length };
  });

export const requestChanges = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), note: z.string().trim().min(1).max(5000) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const post = await one<{ title: string; author_id: string | null }>("SELECT title, author_id FROM blog_posts WHERE id = ?", [data.id]);
    if (!post) throw new Error("Post not found.");
    await exec("UPDATE blog_posts SET review_requested_at = NULL WHERE id = ?", [data.id]);
    const author = post.author_id ? await one<{ email: string }>("SELECT email FROM users WHERE id = ? AND active = 1", [post.author_id]) : null;
    if (author) {
      await sendMail({
        to: author.email,
        subject: `Changes requested: “${post.title}”`,
        text: `${me.display_name || me.email} reviewed your post “${post.title}” and asked for a few changes:\n\n${cleanText(data.note)}\n\nEdit it here, then click “Submit for review” again:\n${siteOrigin()}/admin/posts/${data.id}`,
      });
    }
    logActivity(me, "requested changes on", "blog_posts", data.id, post.title);
    return { ok: true, emailed: !!author };
  });

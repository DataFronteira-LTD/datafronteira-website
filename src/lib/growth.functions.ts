// DataFronteira growth tools: leads pipeline, gated resources, case studies and careers.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import fs from "node:fs";
import { exec, fromDb, one, query, uuid } from "@/server/db.server";
import { clientIp, rateLimit, requireUser } from "@/server/auth.server";
import { logActivity } from "@/server/activity.server";
import { cleanText } from "@/server/sanitize.server";
import { requestSubscription } from "@/server/newsletter.server";
import { resolvePrivate } from "@/server/private-files.server";
import { toCsv } from "@/lib/insights.functions";
import { caseStudiesQuery, csRow, jobsQuery, OPEN_JOB } from "@/server/public-lists.server";

const BUSY = "You've sent this form several times already. Please wait a little and try again.";
const stamp = (v: string | Date | null) => (v ? new Date(v).toISOString().slice(0, 16).replace("T", " ") : "");

// ---------------------------------------------------------------- leads pipeline
export const LEAD_STAGES = ["new", "contacted", "proposal", "won", "lost"] as const;
const stage = z.enum(LEAD_STAGES);
export type Lead = {
  id: string; name: string; email: string; subject: string | null; message: string; company: string | null; lead_stage: (typeof LEAD_STAGES)[number];
  lead_value: string | null; follow_up_on: string | null; notes: string | null; source: string | null; created_at: string; status: string;
};

export const listLeads = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  const rows = await query("SELECT id, name, email, subject, message, company, lead_stage, lead_value, DATE_FORMAT(follow_up_on, '%Y-%m-%d') AS follow_up_on, notes, source, created_at, status FROM contact_messages WHERE lead_stage IS NOT NULL ORDER BY created_at DESC");
  return rows.map((r) => fromDb(r)) as Lead[];
});

export const updateLead = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    id: z.string().uuid(),
    lead_stage: stage.nullable().optional(),
    company: z.string().max(200).optional(),
    lead_value: z.string().max(60).optional(),
    follow_up_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (data.lead_stage !== undefined) { sets.push("lead_stage = ?"); vals.push(data.lead_stage); }
    if (data.company !== undefined) { sets.push("company = ?"); vals.push(cleanText(data.company) || null); }
    if (data.lead_value !== undefined) { sets.push("lead_value = ?"); vals.push(cleanText(data.lead_value) || null); }
    if (data.follow_up_on !== undefined) { sets.push("follow_up_on = ?"); vals.push(data.follow_up_on || null); }
    if (!sets.length) return { ok: true };
    await exec(`UPDATE contact_messages SET ${sets.join(", ")} WHERE id = ?`, [...vals, data.id]);
    if (data.lead_stage !== undefined) logActivity(me, data.lead_stage ? `moved lead to “${data.lead_stage}”` : "removed lead", "message", data.id, "");
    return { ok: true };
  });

export const exportLeadsCsv = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("editor");
  const rows = await query<Lead & { created_at: string }>("SELECT created_at, name, email, company, lead_stage, lead_value, follow_up_on, subject, notes FROM contact_messages WHERE lead_stage IS NOT NULL ORDER BY created_at DESC");
  logActivity(me, "exported", "leads", null, `${rows.length} leads (CSV)`);
  return toCsv([["Date", "Name", "Email", "Company", "Stage", "Value", "Follow up on", "Subject", "Notes"],
    ...rows.map((r) => [stamp(r.created_at), r.name, r.email, r.company, r.lead_stage, r.lead_value, r.follow_up_on ? String(r.follow_up_on).slice(0, 10) : "", r.subject, r.notes])]);
});

// ---------------------------------------------------------------- gated resources
export const requestGatedDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    documentId: z.string().uuid(), name: z.string().trim().min(1).max(200), email: z.string().trim().email().max(320),
    company: z.string().trim().max(200).optional().or(z.literal("")), subscribe: z.boolean().default(false),
    website: z.string().max(0).optional().or(z.literal("")),
  }).parse(input))
  .handler(async ({ data }) => {
    await rateLimit([{ key: `form:gated:${clientIp()}`, max: 15, minutes: 15 }], BUSY);
    const doc = await one<{ id: string; file_url: string; title: string }>("SELECT id, file_url, title FROM documents WHERE id = ? AND published = 1 AND deleted_at IS NULL", [data.documentId]);
    if (!doc) throw new Error("This resource is no longer available.");
    const email = data.email.toLowerCase();
    // One row per person per resource per day is enough for the leads list.
    const recent = await one("SELECT id FROM resource_leads WHERE document_id = ? AND email = ? AND created_at > UTC_TIMESTAMP() - INTERVAL 1 DAY", [doc.id, email]);
    if (!recent) {
      await exec("INSERT INTO resource_leads (id, document_id, name, email, company, subscribed) VALUES (?,?,?,?,?,?)",
        [uuid(), doc.id, cleanText(data.name), email, cleanText(data.company ?? "") || null, data.subscribe ? 1 : 0]);
    }
    // Newsletter opt-in still uses the confirm-by-email step.
    if (data.subscribe) await requestSubscription(email).catch(() => undefined);
    return { url: doc.file_url };
  });

export const listResourceLeads = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT l.id, l.name, l.email, l.company, l.subscribed, l.created_at, d.title AS document FROM resource_leads l LEFT JOIN documents d ON d.id = l.document_id ORDER BY l.created_at DESC LIMIT 2000"))
    .map((r) => fromDb(r, ["subscribed"])) as { id: string; name: string; email: string; company: string | null; subscribed: boolean; created_at: string; document: string | null }[];
});

export const exportResourceLeadsCsv = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("editor");
  const rows = await query<{ created_at: string; name: string; email: string; company: string | null; subscribed: number; document: string | null }>(
    "SELECT l.created_at, l.name, l.email, l.company, l.subscribed, d.title AS document FROM resource_leads l LEFT JOIN documents d ON d.id = l.document_id ORDER BY l.created_at DESC");
  logActivity(me, "exported", "resource_leads", null, `${rows.length} downloads (CSV)`);
  return toCsv([["Date", "Name", "Email", "Company", "Resource", "Asked for newsletter"], ...rows.map((r) => [stamp(r.created_at), r.name, r.email, r.company, r.document, r.subscribed ? "yes" : ""])]);
});

export const deleteResourceLead = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    await exec("DELETE FROM resource_leads WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "resource_leads", data.id, "");
    return { ok: true };
  });

// ---------------------------------------------------------------- case studies (public)
export type CaseStudy = {
  id: string; slug: string; title: string; client: string | null; industry: string | null; cover_image: string | null; summary: string | null;
  challenge: string | null; solution: string | null; results: string | null; metrics: { value: string; label: string }[]; quote: string | null; quote_author: string | null; updated_at: string;
};
export const listCaseStudies = createServerFn({ method: "GET" }).handler(() => caseStudiesQuery());

export const getCaseStudy = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().max(250) }).parse(input))
  .handler(async ({ data }) => {
    const r = await one("SELECT * FROM case_studies WHERE slug = ? AND published = 1 AND deleted_at IS NULL", [data.slug]);
    if (!r) return null;
    const more = await query("SELECT id, slug, title, client, industry, cover_image, summary, metrics, updated_at FROM case_studies WHERE published = 1 AND deleted_at IS NULL AND id <> ? ORDER BY sort_order, created_at DESC LIMIT 3", [r.id]);
    return { study: csRow(r), more: more.map(csRow) };
  });

// ---------------------------------------------------------------- careers (public)
export type Job = {
  id: string; slug: string; title: string; department: string | null; location: string | null; employment_type: string | null;
  summary: string | null; description: string | null; apply_by: string | null; created_at: string; updated_at: string;
};
export const listJobs = createServerFn({ method: "GET" }).handler(() => jobsQuery());

export const getJob = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().max(250) }).parse(input))
  .handler(async ({ data }) => {
    const r = await one(`SELECT id, slug, title, department, location, employment_type, summary, description, apply_by, created_at, updated_at, (${OPEN_JOB}) AS open FROM jobs WHERE slug = ? AND published = 1 AND deleted_at IS NULL`, [data.slug]);
    return r ? (fromDb(r, ["open"]) as Job & { open: boolean }) : null;
  });

// ---------------------------------------------------------------- careers (admin)
export const APP_STATUSES = ["new", "shortlisted", "interview", "offer", "hired", "rejected"] as const;
export type Application = {
  id: string; job_id: string; job_title: string | null; name: string; email: string; phone: string | null; linkedin: string | null;
  cover_letter: string | null; cv_name: string | null; has_cv: boolean; status: (typeof APP_STATUSES)[number]; notes: string | null; created_at: string;
};

export const listApplications = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT a.id, a.job_id, j.title AS job_title, a.name, a.email, a.phone, a.linkedin, a.cover_letter, a.cv_name, a.cv_file IS NOT NULL AS has_cv, a.status, a.notes, a.created_at FROM job_applications a LEFT JOIN jobs j ON j.id = a.job_id ORDER BY a.created_at DESC LIMIT 3000"))
    .map((r) => fromDb(r, ["has_cv"])) as Application[];
});

export const updateApplication = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), status: z.enum(APP_STATUSES).optional(), notes: z.string().max(5000).optional() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    if (data.status) await exec("UPDATE job_applications SET status = ? WHERE id = ?", [data.status, data.id]);
    if (data.notes !== undefined) await exec("UPDATE job_applications SET notes = ? WHERE id = ?", [cleanText(data.notes) || null, data.id]);
    if (data.status) logActivity(me, `marked application “${data.status}”`, "job_applications", data.id, "");
    return { ok: true };
  });

export const deleteApplication = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const a = await one<{ cv_file: string | null; name: string }>("SELECT cv_file, name FROM job_applications WHERE id = ?", [data.id]);
    if (a?.cv_file) {
      const abs = resolvePrivate(a.cv_file);
      if (abs) fs.rmSync(abs, { force: true });
    }
    await exec("DELETE FROM job_applications WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "job_applications", data.id, a?.name ?? "");
    return { ok: true };
  });

export const exportApplicationsCsv = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("editor");
  const rows = await query<{ created_at: string; job_title: string | null; name: string; email: string; phone: string | null; linkedin: string | null; status: string; notes: string | null }>(
    "SELECT a.created_at, j.title AS job_title, a.name, a.email, a.phone, a.linkedin, a.status, a.notes FROM job_applications a LEFT JOIN jobs j ON j.id = a.job_id ORDER BY a.created_at DESC");
  logActivity(me, "exported", "job_applications", null, `${rows.length} applications (CSV)`);
  return toCsv([["Date", "Job", "Name", "Email", "Phone", "LinkedIn", "Status", "Notes"], ...rows.map((r) => [stamp(r.created_at), r.job_title, r.name, r.email, r.phone, r.linkedin, r.status, r.notes])]);
});

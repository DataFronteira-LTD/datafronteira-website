// Public list queries shared by the server functions and page-section data loading.
import { fromDb, query } from "@/server/db.server";
import type { CaseStudy, Job } from "@/lib/growth.functions";
import type { PressLink } from "@/lib/media-links.functions";

const parseMetrics = (v: unknown) => String(v ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => {
  const [value, ...rest] = l.split("|");
  return { value: value.trim(), label: rest.join("|").trim() };
});
export const csRow = (r: Record<string, unknown>) => ({ ...fromDb(r), metrics: parseMetrics(r.metrics) }) as unknown as CaseStudy;

export async function caseStudiesQuery(): Promise<CaseStudy[]> {
  return (await query("SELECT id, slug, title, client, industry, cover_image, summary, metrics, updated_at FROM case_studies WHERE published = 1 AND deleted_at IS NULL ORDER BY sort_order, created_at DESC")).map(csRow);
}

export const OPEN_JOB = "published = 1 AND deleted_at IS NULL AND (apply_by IS NULL OR apply_by >= UTC_TIMESTAMP())";

export async function jobsQuery(): Promise<Job[]> {
  return (await query(`SELECT id, slug, title, department, location, employment_type, summary, apply_by, created_at, updated_at FROM jobs WHERE ${OPEN_JOB} ORDER BY sort_order, created_at DESC`)).map((r) => fromDb(r)) as Job[];
}

export async function pressLinks(limit = 200): Promise<PressLink[]> {
  return (await query("SELECT id, title, outlet, url, published_on, excerpt, image FROM press_links WHERE published = 1 AND deleted_at IS NULL ORDER BY COALESCE(published_on, created_at) DESC LIMIT ?", [limit]))
    .map((r) => fromDb(r)) as PressLink[];
}

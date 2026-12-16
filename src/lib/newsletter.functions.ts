import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { exec, fromDb, one, query, uuid } from "@/server/db.server";
import { requireUser } from "@/server/auth.server";
import { cleanHtml, cleanText } from "@/server/sanitize.server";
import { logActivity } from "@/server/activity.server";
import { confirmSubscription, newUnsubToken, processNewsletterQueue, sendNewsletterEmail, siteOrigin } from "@/server/newsletter.server";

export type Campaign = {
  id: string; subject: string; html: string; status: "draft" | "sending" | "sent" | "cancelled";
  total: number; sent: number; failed: number; created_at: string; started_at: string | null; finished_at: string | null; in_archive: boolean;
};

const origin = () => siteOrigin(new URL(getRequest().url).origin);

export const listCampaigns = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return (await query("SELECT * FROM newsletter_campaigns ORDER BY created_at DESC LIMIT 200")).map((r) => fromDb(r, ["in_archive"])) as Campaign[];
});

export const saveCampaign = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid().optional(), subject: z.string().trim().min(1).max(300), html: z.string().max(500_000) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const subject = cleanText(data.subject);
    const html = cleanHtml(data.html);
    if (data.id) {
      const c = await one<{ status: string }>("SELECT status FROM newsletter_campaigns WHERE id = ?", [data.id]);
      if (!c) throw new Error("Newsletter not found.");
      if (c.status !== "draft") throw new Error("This newsletter has already been sent and can't be changed. Duplicate it instead.");
      await exec("UPDATE newsletter_campaigns SET subject = ?, html = ? WHERE id = ?", [subject, html, data.id]);
      return { id: data.id };
    }
    const id = uuid();
    await exec("INSERT INTO newsletter_campaigns (id, subject, html, created_by) VALUES (?,?,?,?)", [id, subject, html, me.id]);
    logActivity(me, "created", "newsletter", id, subject);
    return { id };
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const c = await one<{ status: string; subject: string }>("SELECT status, subject FROM newsletter_campaigns WHERE id = ?", [data.id]);
    if (c?.status === "sending") throw new Error("Stop sending first.");
    await exec("DELETE FROM newsletter_queue WHERE campaign_id = ?", [data.id]);
    await exec("DELETE FROM newsletter_campaigns WHERE id = ?", [data.id]);
    logActivity(me, "deleted", "newsletter", data.id, c?.subject);
    return { ok: true };
  });

export const sendTestNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ subject: z.string().trim().min(1).max(300), html: z.string().max(500_000), to: z.string().trim().email().max(320).optional() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const to = (data.to || me.email).toLowerCase();
    if (to !== me.email.toLowerCase() && !(await one("SELECT id FROM users WHERE email = ? AND active = 1", [to]))) {
      throw new Error("Test emails can only be sent to people who have an account on this admin panel.");
    }
    const err = await sendNewsletterEmail({ to, subject: `[TEST] ${cleanText(data.subject)}`, html: cleanHtml(data.html), token: "0".repeat(32), origin: origin() });
    if (err) throw new Error(`The test email could not be sent: ${err}`);
    return { to };
  });

export const startCampaign = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    const c = await one<{ status: string; subject: string }>("SELECT status, subject FROM newsletter_campaigns WHERE id = ?", [data.id]);
    if (!c) throw new Error("Newsletter not found.");
    if (c.status !== "draft") throw new Error("This newsletter has already been sent.");
    // Older subscribers may not have an unsubscribe token yet.
    const missing = await query<{ id: string }>("SELECT id FROM newsletter_subscribers WHERE unsub_token IS NULL");
    for (const m of missing) await exec("UPDATE newsletter_subscribers SET unsub_token = ? WHERE id = ?", [newUnsubToken(), m.id]);
    await exec(
      `INSERT INTO newsletter_queue (campaign_id, email, token)
       SELECT ?, email, unsub_token FROM newsletter_subscribers WHERE unsubscribed_at IS NULL AND confirmed_at IS NOT NULL`,
      [data.id],
    );
    const total = Number((await one<{ n: number }>("SELECT COUNT(*) n FROM newsletter_queue WHERE campaign_id = ?", [data.id]))?.n ?? 0);
    if (!total) throw new Error("There are no subscribers to send to.");
    await exec("UPDATE newsletter_campaigns SET status = 'sending', total = ?, started_at = UTC_TIMESTAMP() WHERE id = ?", [total, data.id]);
    logActivity(me, "started sending", "newsletter", data.id, `${c.subject} (${total} recipients)`);
    await processNewsletterQueue();
    return { total };
  });

export const cancelCampaign = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("editor");
    await exec("UPDATE newsletter_campaigns SET status = 'cancelled', finished_at = UTC_TIMESTAMP() WHERE id = ? AND status = 'sending'", [data.id]);
    logActivity(me, "stopped sending", "newsletter", data.id, null);
    return { ok: true };
  });

/** Sends the next batch while the Newsletter page is open (the cron job does the same in the background). */
export const pumpNewsletter = createServerFn({ method: "POST" }).handler(async () => {
  await requireUser("editor");
  return processNewsletterQueue();
});

// ---------------------------------------------------------------- public: unsubscribe page
export const unsubscribe = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().regex(/^[a-f0-9]{32}$/) }).parse(input))
  .handler(async ({ data }) => {
    const row = await one<{ email: string }>("SELECT email FROM newsletter_subscribers WHERE unsub_token = ?", [data.token]);
    if (!row) return { ok: false };
    await exec("UPDATE newsletter_subscribers SET unsubscribed_at = COALESCE(unsubscribed_at, UTC_TIMESTAMP()) WHERE unsub_token = ?", [data.token]);
    return { ok: true, email: row.email.replace(/^(.).*(@.*)$/, "$1•••$2") };
  });

// ---------------------------------------------------------------- public: confirm a newsletter sign-up
export const confirmNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().regex(/^[a-f0-9]{32}$/) }).parse(input))
  .handler(async ({ data }) => {
    const email = await confirmSubscription(data.token);
    return email ? { ok: true, email: email.replace(/^(.).*(@.*)$/, "$1•••$2") } : { ok: false };
  });

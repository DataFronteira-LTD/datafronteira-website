import { randomBytes } from "node:crypto";
import { db, exec, one, query } from "./db.server";
import { sendMailOrError } from "./mail.server";

export const newUnsubToken = () => randomBytes(16).toString("hex");

export function siteOrigin(fallback?: string) {
  return (process.env.PUBLIC_ORIGIN || fallback || "https://datafronteira.com").replace(/\/+$/, "");
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Makes "/uploads/…" links and images absolute so they work inside email clients. */
function absolutise(html: string, origin: string) {
  return html.replace(/(src|href)="\/(?!\/)/g, `$1="${origin}/`);
}

function htmlToText(html: string) {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h\d|li|div)>/gi, "\n\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function renderNewsletter(opts: { subject: string; html: string; origin: string; unsubscribeUrl: string; siteName?: string; logo?: string }) {
  const site = opts.siteName || "DataFronteira";
  const logo = opts.logo ? (opts.logo.startsWith("/") ? opts.origin + opts.logo : opts.logo) : "";
  const body = absolutise(opts.html, opts.origin);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(opts.subject)}</title></head>
<body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1d2440">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="padding:24px 32px;border-bottom:3px solid #e5322d">${logo ? `<img src="${esc(logo)}" alt="${esc(site)}" height="44" style="height:44px">` : `<strong style="font-size:20px">${esc(site)}</strong>`}</td></tr>
<tr><td style="padding:28px 32px;font-size:16px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:20px 32px;background:#1d2440;color:#c9cde0;font-size:12px;line-height:1.5">
You are receiving this because you subscribed at <a href="${esc(opts.origin)}" style="color:#ffffff">${esc(opts.origin.replace(/^https?:\/\//, ""))}</a>.<br>
<a href="${esc(opts.unsubscribeUrl)}" style="color:#ffffff">Unsubscribe</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${htmlToText(body)}\n\n—\n${site}\nUnsubscribe: ${opts.unsubscribeUrl}`;
  return { html, text };
}

async function siteBits() {
  const rows = await query<{ k: string; v: string }>("SELECT k, v FROM site_settings WHERE k IN ('site_name','logo')");
  const m: Record<string, string> = {};
  for (const r of rows) {
    try { m[r.k] = JSON.parse(r.v); } catch { m[r.k] = r.v; }
  }
  return { siteName: m.site_name || "DataFronteira", logo: m.logo || "" };
}

export async function sendNewsletterEmail(opts: { to: string; subject: string; html: string; token: string; origin: string }) {
  const unsubscribeUrl = `${opts.origin}/unsubscribe?token=${opts.token}`;
  const bits = await siteBits();
  const { html, text } = renderNewsletter({ subject: opts.subject, html: opts.html, origin: opts.origin, unsubscribeUrl, ...bits });
  return sendMailOrError({
    to: opts.to,
    subject: opts.subject,
    html,
    text,
    from: process.env.NEWSLETTER_FROM || process.env.MAIL_FROM || `${bits.siteName} <no-reply@datafronteira.com>`,
    headers: { "List-Unsubscribe": `<${opts.origin}/api/unsubscribe?token=${opts.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
}

const HOURLY_LIMIT = () => Math.max(10, Number(process.env.NEWSLETTER_HOURLY_LIMIT || 300));
const BATCH = () => Math.max(1, Math.min(100, Number(process.env.NEWSLETTER_BATCH || 25)));

/**
 * Sends the next few queued newsletter emails. Called by the cron job every few minutes and
 * while an admin has the Newsletter page open. Shared hosting limits outgoing email per hour,
 * so sending is throttled; a database lock stops two processes sending the same email.
 */
export async function processNewsletterQueue(): Promise<{ sent: number; remaining: number; paused?: string }> {
  const conn = await db().getConnection();
  try {
    const [lockRows] = await conn.query("SELECT GET_LOCK('df_newsletter', 0) AS ok");
    if (!(lockRows as { ok: number }[])[0]?.ok) return { sent: 0, remaining: -1, paused: "busy" };
    try {
      const lastHour = Number((await one<{ n: number }>("SELECT COUNT(*) n FROM newsletter_queue WHERE status <> 'pending' AND sent_at > UTC_TIMESTAMP() - INTERVAL 1 HOUR"))?.n ?? 0);
      const room = Math.min(BATCH(), HOURLY_LIMIT() - lastHour);
      let sent = 0;
      if (room > 0) {
        const jobs = await query<{ id: number; campaign_id: string; email: string; token: string; subject: string; html: string }>(
          `SELECT q.id, q.campaign_id, q.email, q.token, c.subject, c.html FROM newsletter_queue q
             JOIN newsletter_campaigns c ON c.id = q.campaign_id
            WHERE q.status = 'pending' AND c.status = 'sending' ORDER BY q.id LIMIT ?`,
          [room],
        );
        const origin = siteOrigin();
        for (const j of jobs) {
          const err = await sendNewsletterEmail({ to: j.email, subject: j.subject, html: j.html, token: j.token, origin });
          await exec("UPDATE newsletter_queue SET status = ?, error = ?, sent_at = UTC_TIMESTAMP() WHERE id = ?", [err ? "failed" : "sent", err, j.id]);
          await exec(`UPDATE newsletter_campaigns SET ${err ? "failed = failed + 1" : "sent = sent + 1"} WHERE id = ?`, [j.campaign_id]);
          if (!err) sent++;
        }
      }
      // Mark campaigns with nothing left as finished.
      await exec(
        `UPDATE newsletter_campaigns c SET status = 'sent', finished_at = UTC_TIMESTAMP()
          WHERE c.status = 'sending' AND NOT EXISTS (SELECT 1 FROM newsletter_queue q WHERE q.campaign_id = c.id AND q.status = 'pending')`,
      );
      const remaining = Number((await one<{ n: number }>(
        "SELECT COUNT(*) n FROM newsletter_queue q JOIN newsletter_campaigns c ON c.id = q.campaign_id WHERE q.status = 'pending' AND c.status = 'sending'",
      ))?.n ?? 0);
      return { sent, remaining, paused: room <= 0 && remaining > 0 ? "hourly-limit" : undefined };
    } finally {
      await conn.query("SELECT RELEASE_LOCK('df_newsletter')");
    }
  } finally {
    conn.release();
  }
}

/**
 * Newsletter sign-up with confirmation (double opt-in): nobody starts receiving newsletters
 * until the owner of the address clicks the link we email them. This stops strangers
 * subscribing other people (or re-subscribing someone who left), which would get the
 * site's emails marked as spam.
 */
export async function requestSubscription(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const row = await one<{ id: string; confirmed_at: Date | null; unsubscribed_at: Date | null; confirm_sent_at: Date | null }>(
    "SELECT id, confirmed_at, unsubscribed_at, confirm_sent_at FROM newsletter_subscribers WHERE email = ?", [email],
  );
  if (row?.confirmed_at && !row.unsubscribed_at) return; // already subscribed — nothing to do
  // At most one confirmation email per address per 12 hours.
  if (row?.confirm_sent_at && Date.now() - new Date(row.confirm_sent_at).getTime() < 12 * 3600_000) return;
  const token = newUnsubToken();
  if (row) {
    await exec("UPDATE newsletter_subscribers SET confirm_token = ?, confirm_sent_at = UTC_TIMESTAMP() WHERE id = ?", [token, row.id]);
  } else {
    await exec(
      "INSERT INTO newsletter_subscribers (id, email, unsub_token, confirm_token, confirm_sent_at) VALUES (UUID(), ?, ?, ?, UTC_TIMESTAMP())",
      [email, newUnsubToken(), token],
    );
  }
  const origin = siteOrigin();
  const { siteName } = await siteBits();
  const link = `${origin}/newsletter/confirm?token=${token}`;
  void sendMailOrError({
    to: email,
    subject: `Please confirm your subscription to ${siteName}`,
    text: `Thanks for signing up to the ${siteName} newsletter.\n\nPlease confirm your email address by opening this link:\n${link}\n\nIf you didn't sign up, ignore this email and you won't hear from us again.`,
    html: `<p>Thanks for signing up to the <strong>${esc(siteName)}</strong> newsletter.</p><p><a href="${esc(link)}" style="display:inline-block;background:#e5322d;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Confirm my subscription</a></p><p style="color:#666;font-size:13px">If you didn't sign up, ignore this email and you won't hear from us again.</p>`,
  });
}

export async function confirmSubscription(token: string): Promise<string | null> {
  const row = await one<{ id: string; email: string }>("SELECT id, email FROM newsletter_subscribers WHERE confirm_token = ?", [token]);
  if (!row) return null;
  await exec(
    "UPDATE newsletter_subscribers SET confirmed_at = UTC_TIMESTAMP(), unsubscribed_at = NULL, confirm_token = NULL WHERE id = ?",
    [row.id],
  );
  return row.email;
}

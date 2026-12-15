import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, one, uuid } from "@/server/db.server";
import { sendMail } from "@/server/mail.server";
import { requestSubscription } from "@/server/newsletter.server";
import { clientIp, rateLimit } from "@/server/auth.server";

const BUSY = "You've sent this form several times already. Please wait a little and try again.";
/** Per-visitor limit, plus a site-wide cap on notification emails so a flood can't use up the mail quota. */
async function formLimit(form: string, perIp = 5) {
  await rateLimit([{ key: `form:${form}:${clientIp()}`, max: perIp, minutes: 15 }], BUSY);
}
async function mayNotify(form: string): Promise<boolean> {
  try { await rateLimit([{ key: `notify:${form}`, max: 40, minutes: 60 }]); return true; } catch { return false; }
}

async function notifyEmail(): Promise<string | null> {
  const row = await one<{ v: string }>("SELECT v FROM site_settings WHERE k = 'notification_email'");
  try {
    return row ? (JSON.parse(row.v) as string) || null : "email@datafronteira.com";
  } catch {
    return row?.v ?? null;
  }
}

// A hidden "website" field catches simple spam bots: humans never fill it in.
const honeypot = { website: z.string().max(0).optional().or(z.literal("")) };

const contactSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  subject: z.string().trim().max(300).optional(),
  message: z.string().trim().min(1).max(5000),
  ...honeypot,
});

export const submitContactMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => contactSchema.parse(input))
  .handler(async ({ data }) => {
    await formLimit("contact");
    await exec("INSERT INTO contact_messages (id, name, email, subject, message) VALUES (?,?,?,?,?)", [
      uuid(), data.name, data.email, data.subject || null, data.phone ? `${data.message}\n\nPhone: ${data.phone}` : data.message,
    ]);
    const to = await notifyEmail();
    if (to && (await mayNotify("contact"))) {
      await sendMail({
        to,
        replyTo: data.email,
        subject: `New website message: ${data.subject || "(no subject)"}`,
        text: `From: ${data.name} <${data.email}>${data.phone ? `\nPhone: ${data.phone}` : ""}\n\n${data.message}\n\n— Sent from the website contact form. Reply directly to this email to respond.`,
      });
    }
    return { ok: true };
  });

export const subscribeNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email().max(320), ...honeypot }).parse(input))
  .handler(async ({ data }) => {
    await formLimit("subscribe");
    await rateLimit([{ key: `subscribe:${data.email.toLowerCase()}`, max: 3, minutes: 1440 }], BUSY);
    await requestSubscription(data.email);
    return { ok: true };
  });

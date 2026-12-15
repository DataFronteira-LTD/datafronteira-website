import nodemailer from "nodemailer";

// On cPanel, the local sendmail binary relays mail for the account's domains.
// Optionally use SMTP instead by setting SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS.
function transport() {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return nodemailer.createTransport({ sendmail: true, newline: "unix", path: process.env.SENDMAIL_PATH || "/usr/sbin/sendmail" });
}

let shared: ReturnType<typeof transport> | undefined;

type MailOpts = { to: string; subject: string; text: string; html?: string; replyTo?: string; headers?: Record<string, string>; from?: string;
  attachments?: { filename: string; path?: string; content?: string | Buffer; contentType?: string }[];
};

export async function sendMail(opts: MailOpts) {
  return (await sendMailOrError(opts)) === null;
}

/** Like sendMail but returns the error message (or null on success) so callers can record it. */
export async function sendMailOrError(opts: MailOpts): Promise<string | null> {
  const from = opts.from || process.env.MAIL_FROM || "DataFronteira <no-reply@datafronteira.com>";
  try {
    shared ??= transport();
    await shared.sendMail({ ...opts, from });
    return null;
  } catch (err) {
    // Never let an email failure break a form submission; the data is already saved.
    console.error("[mail] failed:", (err as Error).message);
    return (err as Error).message.slice(0, 300);
  }
}

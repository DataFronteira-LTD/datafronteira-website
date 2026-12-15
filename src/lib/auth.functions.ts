import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { exec, one, query } from "@/server/db.server";
import {
  clientIp, currentSessionHash, dummyHash, createSession, destroyOtherSessions, destroySession, forgive, getSessionUser, hashPassword,
  loginLimits, newToken, rateLimit, requireUser, sha256, validatePasswordStrength, verifyPassword,
} from "@/server/auth.server";
import { sendMail } from "@/server/mail.server";
import { siteOrigin } from "@/server/newsletter.server";
import { logActivity } from "@/server/activity.server";
import { describeAgent, noteSignIn } from "@/server/signin-alerts.server";
import { roleNeeds2fa, securityPolicy } from "@/server/security-policy.server";
import { newRecoveryCodes, newTotpSecret, openSecret, otpauthUrl, sealSecret, verifyTotp } from "@/server/totp.server";
import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";

// A short-lived signed "password was correct" ticket, exchanged for a session once the 6-digit code is checked.
function ticketKey() {
  const k = process.env.SESSION_SECRET;
  if (!k || k.length < 16) throw new Error("SESSION_SECRET is not configured on the server.");
  return k;
}
function makeTicket(userId: string) {
  const body = `${userId}.${Date.now() + 5 * 60_000}`;
  return `${body}.${createHmac("sha256", ticketKey()).update("2fa:" + body).digest("base64url")}`;
}
function readTicket(ticket: string): string | null {
  const parts = ticket.split(".");
  if (parts.length !== 3) return null;
  const body = `${parts[0]}.${parts[1]}`;
  const sig = Buffer.from(createHmac("sha256", ticketKey()).update("2fa:" + body).digest("base64url"));
  const got = Buffer.from(parts[2]);
  if (sig.length !== got.length || !timingSafeEqual(sig, got)) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return parts[0];
}

/** Accepts either a current 6-digit code or one of the unused recovery codes. */
async function checkSecondFactor(userId: string, code: string): Promise<"totp" | "recovery" | null> {
  const u = await one<{ totp_secret: string | null; totp_last_step: number | null; recovery_codes: string | null }>(
    "SELECT totp_secret, totp_last_step, recovery_codes FROM users WHERE id = ? AND totp_enabled = 1", [userId]);
  if (!u?.totp_secret) return null;
  const step = verifyTotp(openSecret(u.totp_secret), code, u.totp_last_step);
  if (step !== null) {
    await exec("UPDATE users SET totp_last_step = ? WHERE id = ?", [step, userId]);
    return "totp";
  }
  const normalized = code.trim().toLowerCase().replace(/\s+/g, "");
  if (/^[a-z0-9]{4}-?[a-z0-9]{4}$/.test(normalized) && u.recovery_codes) {
    const hashed = sha256(normalized.replace(/^(.{4})-?(.{4})$/, "$1-$2"));
    const list: string[] = JSON.parse(u.recovery_codes);
    if (list.includes(hashed)) {
      await exec("UPDATE users SET recovery_codes = ? WHERE id = ?", [JSON.stringify(list.filter((h) => h !== hashed)), userId]);
      return "recovery";
    }
  }
  return null;
}

export const getMe = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return await getSessionUser();
  } catch {
    return null;
  }
});

export const login = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    const attempts = await rateLimit(loginLimits(email));
    const user = await one<{ id: string; password_hash: string; active: number; totp_enabled: number; display_name: string | null }>(
      "SELECT id, password_hash, active, totp_enabled, display_name FROM users WHERE email = ?",
      [email],
    );
    const ok = await verifyPassword(data.password, user?.password_hash ?? dummyHash());
    if (!user || !ok || !user.active) throw new Error("Incorrect email or password.");
    await forgive(attempts);
    if (user.totp_enabled) return { ok: false, twoFactor: true, ticket: makeTicket(user.id) };
    await createSession(user.id);
    await exec("UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?", [user.id]);
    await noteSignIn({ id: user.id, email });
    logActivity({ id: user.id, email, display_name: user.display_name }, "signed in", null, null, null);
    return { ok: true, twoFactor: false, ticket: null as string | null };
  });

export const loginSecondStep = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ ticket: z.string().min(10).max(300), code: z.string().trim().min(6).max(20) }).parse(input))
  .handler(async ({ data }) => {
    const userId = readTicket(data.ticket);
    if (!userId) throw new Error("This sign-in has expired. Please enter your password again.");
    // Keyed by account (not only IP), so the 6-digit code can't be guessed by rotating addresses.
    const attempts = await rateLimit([{ key: `2fa:${userId}`, max: 5 }, { key: `ip:${clientIp()}`, max: 30 }], "Too many wrong codes. Please wait 15 minutes and try again.");
    const how = await checkSecondFactor(userId, data.code);
    if (!how) {
      throw new Error("That code isn't right. Check the time on your phone and try the newest code.");
    }
    const u = await one<{ email: string; display_name: string | null; active: number }>("SELECT email, display_name, active FROM users WHERE id = ?", [userId]);
    if (!u?.active) throw new Error("This account is disabled.");
    await forgive(attempts);
    await createSession(userId);
    await exec("UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?", [userId]);
    await noteSignIn({ id: userId, email: u.email });
    logActivity({ id: userId, email: u.email, display_name: u.display_name }, how === "recovery" ? "signed in (recovery code)" : "signed in", null, null, null);
    return { ok: true };
  });

// ---------------------------------------------------------------- two-step login setup (My Account)
export const twoFactorStatus = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author", { allowWithout2fa: true });
  const u = await one<{ totp_enabled: number; recovery_codes: string | null }>("SELECT totp_enabled, recovery_codes FROM users WHERE id = ?", [me.id]);
  return { enabled: !!u?.totp_enabled, recoveryLeft: u?.recovery_codes ? (JSON.parse(u.recovery_codes) as string[]).length : 0 };
});

export const twoFactorBegin = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author", { allowWithout2fa: true });
  const u = await one<{ totp_enabled: number }>("SELECT totp_enabled FROM users WHERE id = ?", [me.id]);
  if (u?.totp_enabled) throw new Error("Two-step login is already on.");
  const secret = newTotpSecret();
  await exec("UPDATE users SET totp_secret = ?, totp_last_step = NULL WHERE id = ?", [sealSecret(secret), me.id]);
  const url = otpauthUrl(secret, me.email);
  return { secret: secret.match(/.{1,4}/g)!.join(" "), qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
});

export const twoFactorEnable = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: z.string().trim().min(6).max(10) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author", { allowWithout2fa: true });
    const u = await one<{ totp_secret: string | null }>("SELECT totp_secret FROM users WHERE id = ?", [me.id]);
    if (!u?.totp_secret) throw new Error("Start the setup again.");
    const step = verifyTotp(openSecret(u.totp_secret), data.code);
    if (step === null) throw new Error("That code isn't right. Make sure you scanned the new QR code and try the newest code.");
    const codes = newRecoveryCodes();
    await exec("UPDATE users SET totp_enabled = 1, totp_last_step = ?, recovery_codes = ? WHERE id = ?", [step, JSON.stringify(codes.map(sha256)), me.id]);
    logActivity(me, "turned on 2-step login", "user", me.id, me.email);
    return { recoveryCodes: codes };
  });

export const twoFactorDisable = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(20) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author", { allowWithout2fa: true });
    await rateLimit([{ key: `2fa:${me.id}`, max: 5 }]);
    const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [me.id]);
    if (!row || !(await verifyPassword(data.password, row.password_hash))) throw new Error("Your password is incorrect.");
    if (roleNeeds2fa(await securityPolicy(), me.role)) throw new Error("2-step login is required for your role on this site, so it can't be turned off.");
    if (!(await checkSecondFactor(me.id, data.code))) throw new Error("That code isn't right. Use the newest code from your app, or a recovery code.");
    await exec("UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL, recovery_codes = NULL WHERE id = ?", [me.id]);
    logActivity(me, "turned off 2-step login", "user", me.id, me.email);
    return { ok: true };
  });

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true };
});

export const changeMyPassword = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ current: z.string().min(1).max(200), next: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author", { allowWithout2fa: true });
    const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [me.id]);
    if (!row || !(await verifyPassword(data.current, row.password_hash))) throw new Error("Your current password is incorrect.");
    validatePasswordStrength(data.next);
    await exec("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(data.next), me.id]);
    await destroyOtherSessions(me.id);
    await exec("UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL", [me.id]);
    logActivity(me, "changed password", "user", me.id, me.email);
    return { ok: true };
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    display_name: z.string().trim().max(200),
    job_title: z.string().trim().max(200).optional(),
    bio: z.string().trim().max(1500).optional(),
    photo: z.string().trim().max(1000).regex(/^$|^\/uploads\/|^https:\/\//, "Choose a photo from the media library.").optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author", { allowWithout2fa: true });
    await exec("UPDATE users SET display_name = ? WHERE id = ?", [data.display_name || null, me.id]);
    if (data.bio !== undefined || data.job_title !== undefined || data.photo !== undefined) {
      await exec("UPDATE users SET job_title = ?, bio = ?, photo = ? WHERE id = ?", [data.job_title || null, data.bio || null, data.photo || null, me.id]);
    }
    return { ok: true };
  });

export const getMyProfile = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author", { allowWithout2fa: true });
  const u = await one<{ display_name: string | null; job_title: string | null; bio: string | null; photo: string | null }>("SELECT display_name, job_title, bio, photo FROM users WHERE id = ?", [me.id]);
  return { display_name: u?.display_name ?? "", job_title: u?.job_title ?? "", bio: u?.bio ?? "", photo: u?.photo ?? "" };
});

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email().max(320) }).parse(input))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    // Counts every request so the form can't be used to flood someone's inbox.
    await rateLimit([{ key: `reset:${email}`, max: 3, minutes: 60 }, { key: `rip:${clientIp()}`, max: 10, minutes: 60 }], "Too many reset requests. Please wait an hour and try again.");
    const user = await one<{ id: string; active: number }>("SELECT id, active FROM users WHERE email = ?", [email]);
    if (user?.active) {
      const token = newToken();
      await exec("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?, UTC_TIMESTAMP() + INTERVAL 1 HOUR)", [sha256(token), user.id]);
      // Fixed site address, never the request's Host header (which could be forged).
      const origin = siteOrigin();
      // Not awaited, so the response time doesn't reveal whether the account exists.
      void sendMail({
        to: email,
        subject: "Reset your DataFronteira admin password",
        text: `Someone (hopefully you) asked to reset the password for this account.\n\nOpen this link within 1 hour to choose a new password:\n${origin}/reset-password?token=${token}\n\nIf you didn't ask for this, ignore this email — your password won't change.`,
      });
    }
    // Same response either way so the form can't be used to discover which emails have accounts.
    return { ok: true };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().min(20).max(200), password: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const row = await one<{ user_id: string }>(
      "SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()",
      [sha256(data.token)],
    );
    if (!row) throw new Error("This reset link is invalid or has expired. Please request a new one.");
    validatePasswordStrength(data.password);
    // Claim the token atomically so it can only ever be used once.
    const claim = await exec("UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE token_hash = ? AND used_at IS NULL", [sha256(data.token)]);
    if (!claim.affectedRows) throw new Error("This reset link is invalid or has expired. Please request a new one.");
    await exec("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(data.password), row.user_id]);
    await exec("UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL", [row.user_id]);
    await exec("DELETE FROM sessions WHERE user_id = ?", [row.user_id]); // sign out everywhere
    return { ok: true };
  });

// ---------------------------------------------------------------- where am I signed in? (My Account)
export const mySessions = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author", { allowWithout2fa: true });
  const current = currentSessionHash();
  const rows = await query<{ token_hash: string; created_at: string; ip: string | null; user_agent: string | null }>(
    "SELECT token_hash, created_at, ip, user_agent FROM sessions WHERE user_id = ? AND expires_at > UTC_TIMESTAMP() ORDER BY created_at DESC",
    [me.id],
  );
  return rows.map((r) => ({
    current: r.token_hash === current,
    since: new Date(r.created_at).toISOString(),
    ip: r.ip ?? "",
    device: describeAgent(r.user_agent ?? ""),
  }));
});

export const signOutOtherDevices = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireUser("author", { allowWithout2fa: true });
  await destroyOtherSessions(me.id);
  logActivity(me, "signed out other devices", "user", me.id, me.email);
  return { ok: true };
});

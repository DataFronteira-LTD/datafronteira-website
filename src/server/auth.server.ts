import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { getCookie, setCookie, deleteCookie, getRequest } from "@tanstack/react-start/server";
import { exec, one, uuid, query } from "./db.server";
import { roleNeeds2fa, securityPolicy, type SecurityPolicy } from "./security-policy.server";

export type Role = "admin" | "editor" | "author";
/** needs2fa: the site requires 2-step login for this role and the user hasn't set it up yet. */
export type SessionUser = { id: string; email: string; display_name: string | null; role: Role; needs2fa: boolean };

const COOKIE = "df_session";
const SESSION_DAYS = 14;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

// A real hash of a random string; comparing against it keeps login timing identical
// whether or not the email exists.
let dummy: string | undefined;
export const dummyHash = () => (dummy ??= bcrypt.hashSync(randomBytes(16).toString("hex"), 12));

export function validatePasswordStrength(pw: string) {
  if (pw.length < 10) throw new Error("Password must be at least 10 characters.");
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) throw new Error("Password must contain letters and numbers.");
}

/** Client IP. The proxy in front of Node (LiteSpeed) appends the real address as the
 *  last X-Forwarded-For entry; earlier entries are whatever the client sent. */
export function clientIp(): string {
  const h = getRequest()?.headers;
  const xff = h?.get("x-forwarded-for")?.split(",").map((x) => x.trim()).filter(Boolean) ?? [];
  return (xff[xff.length - 1] || h?.get("x-real-ip") || "unknown").slice(0, 64);
}

function isSecure(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export async function createSession(userId: string) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const req = getRequest();
  await exec(
    "INSERT INTO sessions (token_hash, user_id, expires_at, ip, user_agent) VALUES (?,?,?,?,?)",
    [sha256(token), userId, expires.toISOString().slice(0, 19).replace("T", " "), clientIp(), (req?.headers.get("user-agent") ?? "").slice(0, 400)],
  );
  setCookie(COOKIE, token, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: "lax",
    path: "/",
    expires,
  });
  // Opportunistic cleanup of expired rows.
  exec("DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()").catch(() => {});
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token) await exec("DELETE FROM sessions WHERE token_hash = ?", [sha256(token)]);
  deleteCookie(COOKIE, { path: "/" });
}

/** Hash of the current browser's session token (to mark "this device" in the sessions list). */
export function currentSessionHash() {
  const token = getCookie(COOKIE);
  return token ? sha256(token) : "";
}

/** Signs the user out on every other device (keeps the current session). */
export async function destroyOtherSessions(userId: string) {
  const token = getCookie(COOKIE);
  await exec("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", [userId, token ? sha256(token) : ""]);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const row = await one<Omit<SessionUser, "needs2fa"> & { active: number; totp_enabled: number }>(
    `SELECT u.id, u.email, u.display_name, u.role, u.active, u.totp_enabled
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`,
    [sha256(token)],
  );
  if (!row || !row.active) return null;
  const needs2fa = !row.totp_enabled && roleNeeds2fa(await cachedPolicy(), row.role);
  return { id: row.id, email: row.email, display_name: row.display_name, role: row.role, needs2fa };
}

// The policy rarely changes; re-read it at most every 10 seconds per process.
let policyCache: { at: number; p: SecurityPolicy } | null = null;
async function cachedPolicy() {
  if (!policyCache || Date.now() - policyCache.at > 10_000) {
    try {
      policyCache = { at: Date.now(), p: await securityPolicy() };
    } catch {
      return { require_2fa: "off", signin_alerts: false } as SecurityPolicy; // table missing before migration
    }
  }
  return policyCache.p;
}
export const forgetPolicyCache = () => { policyCache = null; };

const RANK: Record<Role, number> = { author: 1, editor: 2, admin: 3 };

/** Throws unless the signed-in user has at least `min` role. */
export async function requireUser(min: Role = "author", opts: { allowWithout2fa?: boolean } = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error("Please sign in.");
  if (user.needs2fa && !opts.allowWithout2fa) throw new Error("Please turn on 2-step login first (My Account) — it is required for your account.");
  if (RANK[user.role] < RANK[min]) throw new Error("You don't have permission to do that.");
  return user;
}

// ---- Rate limiting (login, 2-step codes, password resets, public forms).
// Each attempt is recorded *before* it is checked, so parallel requests can't
// slip past the limit. Keys that must not depend on the IP (per email, per
// user) stop attackers who rotate addresses.
type Limit = { key: string; max: number; minutes?: number };

export async function rateLimit(limits: Limit[], message = "Too many attempts. Please wait 15 minutes and try again."): Promise<number[]> {
  const ids: number[] = [];
  for (const l of limits) {
    const r = await exec("INSERT INTO login_attempts (k) VALUES (?)", [l.key.slice(0, 400)]);
    ids.push(r.insertId);
  }
  for (let i = 0; i < limits.length; i++) {
    const l = limits[i];
    const n = (await query<{ n: number }>(
      "SELECT COUNT(*) n FROM login_attempts WHERE k = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? MINUTE",
      [l.key.slice(0, 400), l.minutes ?? 15],
    ))[0]?.n ?? 0;
    if (n > l.max) {
      // Don't let an over-limit flood extend the lock-out indefinitely.
      await forgive(ids);
      throw new Error(message);
    }
  }
  if (Math.random() < 0.02) exec("DELETE FROM login_attempts WHERE created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY").catch(() => {});
  return ids;
}

/** Undo recorded attempts (e.g. after a successful sign-in). */
export async function forgive(ids: number[]) {
  if (ids.length) await exec(`DELETE FROM login_attempts WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
}

export const loginLimits = (email: string): Limit[] => {
  const ip = clientIp();
  return [
    { key: `ip:${ip}`, max: 30 },
    { key: `ue:${email}|${ip}`, max: 8 },
    { key: `e:${email}`, max: 20 },
  ];
};

export async function createUser(input: { email: string; password: string; display_name?: string | null; role: Role }) {
  validatePasswordStrength(input.password);
  const id = uuid();
  await exec("INSERT INTO users (id, email, password_hash, display_name, role) VALUES (?,?,?,?,?)", [
    id,
    input.email.trim().toLowerCase(),
    await hashPassword(input.password),
    input.display_name ?? null,
    input.role,
  ]);
  return id;
}

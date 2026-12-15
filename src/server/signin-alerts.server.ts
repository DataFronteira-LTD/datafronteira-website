import { getCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { SITE_NAME } from "@/lib/site-origin";
import { exec, one } from "./db.server";
import { clientIp, newToken, sha256 } from "./auth.server";
import { sendMail } from "./mail.server";
import { siteOrigin } from "./newsletter.server";
import { securityPolicy } from "./security-policy.server";

const DEVICE_COOKIE = "df_device";

/** "Chrome on Windows" from a user-agent string (good enough for an alert email). */
export function describeAgent(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "an unknown device";
  return `${browser} on ${os}`;
}

/**
 * Called after every successful sign-in. Remembers the browser (via a long-lived random cookie) and
 * emails the user when their account is used from a browser it hasn't seen before.
 */
export async function noteSignIn(user: { id: string; email: string }) {
  try {
    let token = getCookie(DEVICE_COOKIE);
    if (!token || token.length < 20) {
      token = newToken();
      setCookie(DEVICE_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
        sameSite: "lax",
        path: "/",
        maxAge: 400 * 86400,
      });
    }
    const hash = sha256(token);
    const ua = (getRequest()?.headers.get("user-agent") ?? "").slice(0, 400);
    const ip = clientIp();
    const known = await one("SELECT 1 AS k FROM known_devices WHERE user_id = ? AND device_hash = ?", [user.id, hash]);
    if (known) {
      await exec("UPDATE known_devices SET last_seen = UTC_TIMESTAMP(), ip = ?, user_agent = ? WHERE user_id = ? AND device_hash = ?", [ip, ua, user.id, hash]);
      return;
    }
    const before = await one<{ n: number }>("SELECT COUNT(*) AS n FROM known_devices WHERE user_id = ?", [user.id]);
    await exec("INSERT INTO known_devices (user_id, device_hash, ip, user_agent) VALUES (?,?,?,?)", [user.id, hash, ip, ua]);
    // The very first browser we record for someone isn't "new" — nothing to compare it with.
    if (!before?.n) return;
    const policy = await securityPolicy();
    if (!policy.signin_alerts) return;
    const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date());
    await sendMail({
      to: user.email,
      subject: `New sign-in to your ${SITE_NAME} website account`,
      text: [
        `Your ${SITE_NAME} website admin account was just used to sign in from a new browser.`,
        "",
        `When:    ${when} (Lagos time)`,
        `Device:  ${describeAgent(ua)}`,
        `Address: ${ip}`,
        "",
        "If this was you, there's nothing to do.",
        "",
        "If it wasn't you:",
        `1. Sign in at ${siteOrigin()}/auth and change your password (My Account). This also signs out every other device.`,
        "2. Turn on 2-step login on the same page.",
        "3. Tell the site administrator.",
      ].join("\n"),
    });
  } catch (err) {
    console.error("[signin-alert]", (err as Error).message);
  }
}

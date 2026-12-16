import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { findRedirect } from "./server/redirects.server";
import { EMBED_FRAME_HOSTS } from "./lib/embeds";
import { recordServerError } from "./server/errors.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

const PROD = process.env.NODE_ENV === "production";

/** Sends www.datafronteira.com (and any other name the server answers to) to the one real address, so Google
 *  sees one site and links can't be built from a forged Host header. */
function canonicalHostRedirect(request: Request): Response | null {
  const host = (request.headers.get("host") ?? "").toLowerCase().replace(/:\d+$/, "");
  const url = new URL(request.url);
  const configured = process.env.PUBLIC_ORIGIN?.replace(/\/+$/, "");
  if (PROD && configured) {
    const want = new URL(configured).hostname.toLowerCase();
    if (host === want || host === "localhost" || host === "127.0.0.1") return null;
    return new Response(null, { status: 301, headers: { location: `${configured}${url.pathname}${url.search}` } });
  }
  if (!host.startsWith("www.")) return null;
  return new Response(null, { status: 301, headers: { location: `${url.protocol}//${host.slice(4)}${url.pathname}${url.search}` } });
}

// Browser-side protections sent with every response.
const CSP = [
  "default-src 'self'",
  // Inline scripts are needed for page hydration; outside scripts are limited to Google Analytics and the Tawk.to chat.
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://embed.tawk.to https://*.tawk.to",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.tawk.to",
  "font-src 'self' data: https://fonts.gstatic.com https://*.tawk.to",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.tawk.to wss://*.tawk.to${PROD ? "" : " ws: wss:"}`,
  // Embedded players (EMBED_FRAME_HOSTS), the chat widget and online-booking calendars (see BOOKING_HOSTS in site-settings.ts).
  `frame-src 'self' ${EMBED_FRAME_HOSTS.map((h) => "https://" + h).join(" ")} https://*.tawk.to ` +
    "https://calendly.com https://*.calendly.com https://cal.com https://*.cal.com https://calendar.google.com https://outlook.office365.com https://outlook.office.com " +
    "https://tidycal.com https://zcal.co https://bookings.zoho.com https://*.zohobookings.com https://koalendar.com https://meetings.hubspot.com https://app.hubspot.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  // Mailchimp sign-up form (only used when a Mailchimp URL is set in Settings).
  "form-action 'self' https://*.list-manage.com",
  "object-src 'none'",
  ...(PROD ? ["upgrade-insecure-requests"] : []),
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CSP,
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  ...(PROD ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
};

function withSecurityHeaders(request: Request, response: Response): Response {
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  // Never let shared caches keep signed-in pages or API answers.
  const path = new URL(request.url).pathname;
  if (/^\/(admin|auth|_serverFn|api)(\/|$)/.test(path)) headers.set("Cache-Control", "no-store");
  headers.delete("X-Powered-By");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// Server functions read the whole request body into memory; refuse oversized ones up front.
const MAX_BODY = 2 * 1024 * 1024;
function tooLarge(request: Request): Response | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/_serverFn")) return null;
  const len = Number(request.headers.get("content-length") ?? NaN);
  if (!Number.isFinite(len) || len > MAX_BODY) return new Response("Request too large", { status: 413 });
  return null;
}

/** Old web addresses (e.g. from the previous WordPress site) are forwarded instead of showing "not found". */
async function legacyRedirect(request: Request, response: Response): Promise<Response> {
  if (response.status !== 404 || (request.method !== "GET" && request.method !== "HEAD")) return response;
  const url = new URL(request.url);
  const hit = await findRedirect(url.pathname);
  if (!hit) return response;
  return new Response(null, { status: hit.code === 302 ? 302 : 301, headers: { location: hit.to_url } });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const early = canonicalHostRedirect(request) ?? tooLarge(request);
      if (early) return withSecurityHeaders(request, early);
      const handler = await getServerEntry();
      const response = await legacyRedirect(request, await handler.fetch(request, env, ctx));
      if (response.status >= 500) recordServerError(new URL(request.url).pathname, response.status);
      return withSecurityHeaders(request, await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      recordServerError(new URL(request.url).pathname, 500, (error as Error)?.message);
      return withSecurityHeaders(request, brandedErrorResponse());
    }
  },
};

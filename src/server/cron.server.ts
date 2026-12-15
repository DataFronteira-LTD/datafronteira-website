import { timingSafeEqual } from "node:crypto";

/** True when the request carries the CRON_SECRET (Authorization: Bearer … or ?key=…). */
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const auth = request.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : new URL(request.url).searchParams.get("key") ?? "";
  return secret.length >= 16 && key.length === secret.length && timingSafeEqual(Buffer.from(key), Buffer.from(secret));
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

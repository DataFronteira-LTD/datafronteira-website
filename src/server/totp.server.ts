import { createCipheriv, createDecipheriv, createHash, randomBytes as rb } from "node:crypto";
// Time-based one-time passwords (RFC 6238) for authenticator apps such as
// Google Authenticator, Microsoft Authenticator or Authy. No external service involved.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32Encode(randomBytes(20));

function codeAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

export const currentStep = () => Math.floor(Date.now() / 30_000);

/**
 * Checks a 6-digit code, allowing one 30-second step of clock drift either way.
 * Returns the matching time step (so callers can refuse to accept the same code twice) or null.
 */
export function verifyTotp(secret: string, code: string, lastStep?: number | null): number | null {
  const c = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const now = currentStep();
  for (const step of [now - 1, now, now + 1]) {
    if (lastStep != null && step <= lastStep) continue;
    const expected = Buffer.from(codeAt(secret, step));
    if (timingSafeEqual(expected, Buffer.from(c))) return step;
  }
  return null;
}

export function otpauthUrl(secret: string, account: string, issuer = "DataFronteira") {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

/** Ten one-time recovery codes like "k3f9-x2ma", for when the phone is lost. */
export function newRecoveryCodes(): string[] {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 10 }, () => {
    const b = randomBytes(8);
    const s = Array.from(b, (x) => alphabet[x % alphabet.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}

// 2-step secrets are stored encrypted (AES-256-GCM, key derived from SESSION_SECRET), so a
// leaked database or backup alone can't be used to generate sign-in codes.
// Note: changing SESSION_SECRET means everyone must set up 2-step login again.
function sealKey() {
  const k = process.env.SESSION_SECRET;
  if (!k || k.length < 16) throw new Error("SESSION_SECRET is not configured on the server.");
  return createHash("sha256").update("totp-secret:" + k).digest();
}
export function sealSecret(secret: string): string {
  const iv = rb(12);
  const c = createCipheriv("aes-256-gcm", sealKey(), iv);
  const enc = Buffer.concat([c.update(secret, "utf8"), c.final()]);
  return "v1:" + Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
export function openSecret(stored: string): string {
  if (!stored.startsWith("v1:")) return stored; // set up before encryption was added
  const buf = Buffer.from(stored.slice(3), "base64");
  const d = createDecipheriv("aes-256-gcm", sealKey(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}

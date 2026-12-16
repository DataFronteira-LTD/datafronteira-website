import dns from "node:dns/promises";
import net from "node:net";

export type LinkPreview = { url: string; title: string; description: string; image: string; site: string; published: string | null };

/** Blocks loopback, private, link-local and other internal ranges (so staff can't make the server fetch internal services). */
function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

async function assertPublic(u: URL) {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only web links (https://…) can be previewed.");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("That link can't be previewed.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivate)) throw new Error("That link can't be previewed.");
}

const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();

function meta(html: string, keys: string[]): string {
  for (const k of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${k}["']`, "i");
    const m = html.match(re1) ?? html.match(re2);
    if (m?.[1]) return decode(m[1]);
  }
  return "";
}

/** Fetches a web page and reads its title, summary, image, site name and date (Open Graph / Twitter tags). */
export async function fetchLinkPreview(raw: string): Promise<LinkPreview> {
  let url = new URL(raw.trim());
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(url);
    res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)", accept: "text/html,application/xhtml+xml" },
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); continue; }
    break;
  }
  if (!res || !res.ok) throw new Error(`The page answered with an error (${res?.status ?? "no response"}). Fill in the details by hand.`);
  if (!/html/i.test(res.headers.get("content-type") ?? "")) throw new Error("That link isn't a web page. Fill in the details by hand.");
  // Read at most ~1.5 MB — the tags we need are in the <head>.
  const reader = res.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < 1_500_000) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (Buffer.concat(chunks).toString("utf8").includes("</head>")) break;
  }
  reader.cancel().catch(() => {});
  const html = Buffer.concat(chunks).toString("utf8");
  const abs = (v: string) => { try { return v ? new URL(v, url).toString() : ""; } catch { return ""; } };
  const title = meta(html, ["og:title", "twitter:title"]) || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
  const pub = meta(html, ["article:published_time", "datePublished", "og:updated_time", "date", "pubdate"]);
  const d = pub ? new Date(pub) : null;
  return {
    url: url.toString(),
    title: title.slice(0, 400),
    description: meta(html, ["og:description", "twitter:description", "description"]).slice(0, 600),
    image: abs(meta(html, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"])).slice(0, 1000),
    site: (meta(html, ["og:site_name", "application-name"]) || url.hostname.replace(/^www\./, "")).slice(0, 200),
    published: d && !Number.isNaN(d.getTime()) ? d.toISOString() : null,
  };
}

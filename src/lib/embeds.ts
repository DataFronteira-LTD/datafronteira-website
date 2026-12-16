// Turns a pasted link into something that can be shown inside a page: a video/audio/social
// player (iframe) for known providers, a media file, or — for everything else (newspaper and
// magazine articles, websites) — a link card. Shared by the browser, the editor and the server.

export type Embed =
  | { kind: "iframe"; src: string; provider: string; ratio: "16/9" | "9/16" | "square" | "audio" | "doc" | "post" }
  | { kind: "video" | "audio"; src: string; provider: "file" }
  | { kind: "link"; src: string; provider: string };

/** Hosts whose players may be framed. Keep in sync with frame-src in src/server.ts. */
export const EMBED_FRAME_HOSTS = [
  "www.youtube-nocookie.com", "www.youtube.com", "youtube.com", "player.vimeo.com", "www.facebook.com", "www.instagram.com", "www.tiktok.com",
  "open.spotify.com", "w.soundcloud.com", "docs.google.com", "drive.google.com", "www.google.com", "www.linkedin.com", "www.dailymotion.com",
  "geo.dailymotion.com", "embed.podcasts.apple.com", "anchor.fm", "podcasters.spotify.com", "www.loom.com", "player.twitch.tv", "x.com",
];

const host = (u: URL) => u.hostname.replace(/^m\./, "www.").toLowerCase();

export function embedFor(raw: string): Embed | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  if (/^\/uploads\/.+\.(mp4|webm|mov|m4v)(\?|$)/i.test(s)) return { kind: "video", src: s, provider: "file" };
  if (/^\/uploads\/.+\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(s)) return { kind: "audio", src: s, provider: "file" };
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = host(u);
  const path = u.pathname;
  const yt = (id: string) => ({ kind: "iframe" as const, src: `https://www.youtube-nocookie.com/embed/${id}${u.searchParams.get("t") ? `?start=${parseInt(u.searchParams.get("t")!, 10) || 0}` : ""}`, provider: "YouTube", ratio: "16/9" as const });

  // YouTube: watch, youtu.be, shorts, live, embed
  if (h === "youtu.be") { const id = path.slice(1).split("/")[0]; if (/^[\w-]{6,}$/.test(id)) return yt(id); }
  if (/(^|\.)youtube(-nocookie)?\.com$/.test(h)) {
    const v = u.searchParams.get("v");
    if (v && /^[\w-]{6,}$/.test(v)) return yt(v);
    const m = path.match(/^\/(embed|shorts|live)\/([\w-]{6,})/);
    if (m) return m[1] === "shorts" ? { ...yt(m[2]), ratio: "9/16" } : yt(m[2]);
  }
  // Vimeo
  if (/(^|\.)vimeo\.com$/.test(h)) { const m = path.match(/\/(?:video\/)?(\d{5,})/); if (m) return { kind: "iframe", src: `https://player.vimeo.com/video/${m[1]}`, provider: "Vimeo", ratio: "16/9" }; }
  // Facebook video / reel / post
  if (/(^|\.)facebook\.com$/.test(h) || h === "fb.watch") {
    const video = /\/(videos|reel|watch)\b/.test(path) || h === "fb.watch";
    return { kind: "iframe", src: `https://www.facebook.com/plugins/${video ? "video" : "post"}.php?href=${encodeURIComponent(s)}&show_text=${video ? "false" : "true"}`, provider: "Facebook", ratio: video ? "16/9" : "post" };
  }
  // Instagram post / reel
  if (/(^|\.)instagram\.com$/.test(h)) { const m = path.match(/^\/(p|reel|tv)\/([\w-]+)/); if (m) return { kind: "iframe", src: `https://www.instagram.com/${m[1]}/${m[2]}/embed`, provider: "Instagram", ratio: "post" }; }
  // TikTok video
  if (/(^|\.)tiktok\.com$/.test(h)) { const m = path.match(/\/video\/(\d+)/); if (m) return { kind: "iframe", src: `https://www.tiktok.com/embed/v2/${m[1]}`, provider: "TikTok", ratio: "9/16" }; }
  // Spotify episodes, shows, tracks, playlists
  if (h === "open.spotify.com") { const m = path.match(/^\/(?:embed\/)?(episode|show|track|album|playlist)\/(\w+)/); if (m) return { kind: "iframe", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, provider: "Spotify", ratio: "audio" }; }
  // SoundCloud
  if (/(^|\.)soundcloud\.com$/.test(h) && h !== "w.soundcloud.com") return { kind: "iframe", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(s)}&visual=false`, provider: "SoundCloud", ratio: "audio" };
  // Apple Podcasts
  if (h === "podcasts.apple.com") return { kind: "iframe", src: `https://embed.podcasts.apple.com${path}${u.search}`, provider: "Apple Podcasts", ratio: "audio" };
  // Google Docs / Slides / Sheets / Forms / Drive files / Maps
  if (h === "docs.google.com") {
    const m = path.match(/^\/(document|presentation|spreadsheets|forms)\/d\/(e\/)?([\w-]+)/);
    if (m) {
      const kind = m[1];
      const base = `https://docs.google.com/${kind}/d/${m[2] ?? ""}${m[3]}`;
      const src = kind === "presentation" ? `${base}/embed` : kind === "forms" ? `${base}/viewform?embedded=true` : m[2] ? `${base}/pubhtml?widget=true` : `${base}/preview`;
      return { kind: "iframe", src, provider: "Google", ratio: kind === "presentation" ? "16/9" : "doc" };
    }
  }
  if (h === "drive.google.com") { const m = path.match(/\/file\/d\/([\w-]+)/); if (m) return { kind: "iframe", src: `https://drive.google.com/file/d/${m[1]}/preview`, provider: "Google Drive", ratio: "16/9" }; }
  if ((h === "www.google.com" || h === "google.com") && path.startsWith("/maps/embed")) return { kind: "iframe", src: s, provider: "Google Maps", ratio: "16/9" };
  // LinkedIn posts (…/posts/…-activity-123 or feed/update/urn:li:activity:123)
  if (/(^|\.)linkedin\.com$/.test(h)) {
    const m = s.match(/(?:activity|share|ugcPost)[:-](\d{10,})/);
    if (m) {
      const type = /ugcPost/.test(s) ? "ugcPost" : /share/.test(s) ? "share" : "activity";
      return { kind: "iframe", src: `https://www.linkedin.com/embed/feed/update/urn:li:${type}:${m[1]}`, provider: "LinkedIn", ratio: "post" };
    }
  }
  // Dailymotion
  if (/(^|\.)dailymotion\.com$/.test(h) || h === "dai.ly") {
    const m = path.match(/\/video\/([a-z0-9]+)/i) ?? (h === "dai.ly" ? path.match(/^\/([a-z0-9]+)/i) : null);
    if (m) return { kind: "iframe", src: `https://www.dailymotion.com/embed/video/${m[1]}`, provider: "Dailymotion", ratio: "16/9" };
  }
  // Loom
  if (/(^|\.)loom\.com$/.test(h)) { const m = path.match(/\/(share|embed)\/(\w+)/); if (m) return { kind: "iframe", src: `https://www.loom.com/embed/${m[2]}`, provider: "Loom", ratio: "16/9" }; }
  // Direct media files on other sites
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(path)) return { kind: "video", src: s, provider: "file" };
  if (/\.(mp3|m4a|ogg|wav|aac)(\?|$)/i.test(path)) return { kind: "audio", src: s, provider: "file" };
  // Anything else (newspapers, magazines, blogs, X/Twitter posts): show as a link card.
  return { kind: "link", src: u.toString(), provider: h.replace(/^www\./, "") };
}

/** True if an iframe src is one we produce (used by the server-side HTML cleaner). */
export function isAllowedFrame(src: string): boolean {
  try { const u = new URL(src); return u.protocol === "https:" && EMBED_FRAME_HOSTS.includes(u.hostname); } catch { return false; }
}

export const RATIO_CLASS: Record<string, string> = {
  "16/9": "aspect-video", "9/16": "mx-auto aspect-[9/16] max-w-[340px]", square: "aspect-square", audio: "h-[166px]", doc: "h-[640px]", post: "mx-auto h-[620px] max-w-[540px]",
};

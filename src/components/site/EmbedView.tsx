import { embedFor, type Embed } from "@/lib/embeds";

/** Renders a player for a link (or nothing if it isn't embeddable — use LinkCardView then). */
export function EmbedView({ embed, url, title }: { embed?: Embed | null; url?: string; title?: string }) {
  const e = embed ?? embedFor(url ?? "");
  if (!e) return null;
  if (e.kind === "video") return <video controls preload="metadata" src={e.src} className="w-full rounded-xl" />;
  if (e.kind === "audio") return <audio controls preload="none" src={e.src} className="w-full" />;
  if (e.kind !== "iframe") return null;
  return (
    <div className="embed-frame" data-embed={e.ratio} data-provider={e.provider}>
      <iframe src={e.src} title={title || `${e.provider} content`} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" />
    </div>
  );
}

export function LinkCardView({ href, title, site, image, description }: { href: string; title: string; site?: string | null; image?: string | null; description?: string | null }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="link-card">
      {image ? <img src={image} alt="" loading="lazy" className="lc-img" /> : null}
      <span className="lc-body">
        <span className="lc-site">{site || (() => { try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return ""; } })()}</span>
        <strong className="lc-title">{title || href}</strong>
        {description ? <span className="lc-desc">{description}</span> : null}
      </span>
    </a>
  );
}

/** A player when the link supports it, otherwise a simple link card. */
export function MediaLink({ url, title }: { url: string; title?: string }) {
  const e = embedFor(url);
  if (!e) return null;
  if (e.kind === "link") return <LinkCardView href={e.src} title={title || e.src} site={e.provider} />;
  return <EmbedView embed={e} title={title} />;
}

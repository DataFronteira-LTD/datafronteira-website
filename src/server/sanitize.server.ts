import sanitizeHtml from "sanitize-html";
import { EMBED_FRAME_HOSTS } from "@/lib/embeds";

// Rich text from the admin editor. Staff are trusted to publish content, but we still strip
// scripts, event handlers and unknown iframes so a compromised account can't plant malware.
export function cleanHtml(html: string): string {
  return sanitizeHtml(html ?? "", {
    allowedTags: [
      "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "mark",
      "a", "ul", "ol", "li", "blockquote", "code", "pre", "img", "figure", "figcaption",
      "table", "thead", "tbody", "tr", "th", "td", "span", "div", "iframe", "video", "source", "sub", "sup",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel", "title"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      iframe: ["src", "width", "height", "allow", "allowfullscreen", "frameborder", "title", "loading", "referrerpolicy", "scrolling"],
      video: ["src", "controls", "poster", "width", "height", "preload"],
      source: ["src", "type"],
      "*": ["style", "class", "data-youtube-video", "data-embed", "data-provider", "data-link-card"],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
      },
    },
    allowedClasses: { "*": [/^[a-zA-Z0-9_-]+$/] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    // Video, podcast, social and document players (see src/lib/embeds.ts). Anything else is removed.
    allowedIframeHostnames: EMBED_FRAME_HOSTS,
    transformTags: {
      a: (tagName, attribs) => {
        const external = /^https?:\/\//i.test(attribs.href ?? "");
        return {
          tagName,
          attribs: external ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs,
        };
      },
    },
  });
}

/** Plain text, no markup at all. */
export function cleanText(s: string): string {
  return sanitizeHtml(s ?? "", { allowedTags: [], allowedAttributes: {} });
}

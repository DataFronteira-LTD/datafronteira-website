import { Node, mergeAttributes } from "@tiptap/react";


/** A player from YouTube, Vimeo, Facebook, Instagram, TikTok, Spotify, SoundCloud, Google Docs… */
export const EmbedFrame = Node.create({
  name: "embedFrame",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null }, provider: { default: "" }, ratio: { default: "16/9" } };
  },
  parseHTML() {
    return [{
      tag: "div[data-embed]",
      priority: 1000,
      getAttrs: (el) => {
        const e = el as HTMLElement;
        const src = e.querySelector("iframe")?.getAttribute("src");
        return src ? { src, provider: e.getAttribute("data-provider") ?? "", ratio: e.getAttribute("data-embed") ?? "16/9" } : false;
      },
    }];
  },
  renderHTML({ node }) {
    const ratio = String(node.attrs.ratio || "16/9");
    return ["div", { "data-embed": ratio, "data-provider": node.attrs.provider, class: "embed-frame" },
      ["iframe", mergeAttributes({ src: node.attrs.src, loading: "lazy", frameborder: "0", allowfullscreen: "true", title: `${node.attrs.provider || "Embedded"} content`,
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share", referrerpolicy: "strict-origin-when-cross-origin" })]];
  },
});

/** A card linking to an article elsewhere (newspaper, magazine, blog, X post): image, outlet, headline, summary. */
export const LinkCard = Node.create({
  name: "linkCard",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { href: { default: "" }, title: { default: "" }, site: { default: "" }, image: { default: "" }, description: { default: "" } };
  },
  parseHTML() {
    return [{
      tag: "a[data-link-card]",
      priority: 1000,
      getAttrs: (el) => {
        const a = el as HTMLElement;
        return {
          href: a.getAttribute("href") ?? "",
          title: a.querySelector(".lc-title")?.textContent ?? "",
          site: a.querySelector(".lc-site")?.textContent ?? "",
          description: a.querySelector(".lc-desc")?.textContent ?? "",
          image: a.querySelector("img")?.getAttribute("src") ?? "",
        };
      },
    }];
  },
  renderHTML({ node }) {
    const { href, title, site, image, description } = node.attrs as Record<string, string>;
    return ["a", { href, "data-link-card": "1", class: "link-card", target: "_blank", rel: "noopener noreferrer" },
      ...(image ? [["img", { src: image, alt: "", loading: "lazy", class: "lc-img" }]] : []),
      ["span", { class: "lc-body" },
        ["span", { class: "lc-site" }, site || ""],
        ["strong", { class: "lc-title" }, title || href],
        ...(description ? [["span", { class: "lc-desc" }, description]] : []),
      ]] as never;
  },
});

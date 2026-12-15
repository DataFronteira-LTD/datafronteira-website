// Page-builder block definitions. Pure data (no React) so the server can use it to sanitise
// content and the admin can use it to build edit forms.

export type FieldType =
  | "text"
  | "textarea"
  | "richtext"
  | "image"
  | "video"
  | "url"
  | "number"
  | "boolean"
  | "select"
  | "icon"
  | "list";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  help?: string;
  options?: { value: string; label: string }[];
  /** For type "list": the fields of each item. */
  fields?: Field[];
  /** For type "list": what to call one item ("stat", "card"…). */
  itemLabel?: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- block props are free-form JSON
export type Block = { id: string; type: string; hidden?: boolean; props: Record<string, any> };

export type BlockDef = {
  type: string;
  label: string;
  description: string;
  category: "Headers" | "Content" | "Media" | "Dynamic" | "Forms";
  fields: Field[];
  defaults: Record<string, unknown>;
};

export const ICONS = ["Activity", "AlertCircle", "Award", "BarChart", "BarChart3", "BookOpen", "Briefcase", "Building2", "Calendar", "CheckCircle", "CheckCircle2", "Clock", "Cloud", "Code", "Cog", "Coins", "Compass", "Cpu", "Database", "Droplets", "Eye", "Factory", "FileText", "Gauge", "Globe", "GraduationCap", "Handshake", "Headphones", "Heart", "Home", "Landmark", "Layers", "Leaf", "Lightbulb", "LineChart", "Lock", "Mail", "Map", "MapPin", "Megaphone", "MessageSquare", "Mic", "Network", "Package", "Phone", "PieChart", "Presentation", "Rocket", "Scale", "Search", "Server", "Share2", "Shield", "ShieldCheck", "ShoppingCart", "Sparkles", "Star", "Sun", "Tag", "Target", "TrendingUp", "Truck", "Users", "Video", "Workflow", "Wrench", "Zap"] as const;

const bg = { name: "background", label: "Background", type: "select" as const, options: [
  { value: "plain", label: "Plain" }, { value: "tint", label: "Light tint" }, { value: "mesh", label: "Soft colour glow" }, { value: "navy", label: "Navy (brand)" },
] };
const eyebrow = (label = "Small label above the title") => ({ name: "eyebrow", label, type: "text" as const });
const title = { name: "title", label: "Title", type: "text" as const };
const highlight = { name: "highlight", label: "Highlighted words (shown in brand red, after the title)", type: "text" as const };
const intro = { name: "intro", label: "Intro text", type: "textarea" as const };
const btn = (n: string, l: string) => [
  { name: `${n}Label`, label: `${l} — text`, type: "text" as const },
  { name: `${n}Url`, label: `${l} — link`, type: "url" as const, help: "A page on this site (/contact) or a full web address." },
];
const align = { name: "align", label: "Heading alignment", type: "select" as const, options: [{ value: "center", label: "Centred" }, { value: "left", label: "Left" }] };

export const BLOCKS: BlockDef[] = [
  // ---------------------------------------------------------------- Headers
  {
    type: "heroSplit",
    label: "Home hero",
    description: "Big headline with buttons and stats, next to an animated dashboard (or a photo).",
    category: "Headers",
    fields: [
      { name: "badge", label: "Small pill above the title", type: "text" },
      title, highlight,
      { name: "text", label: "Text under the title", type: "textarea" },
      ...btn("primary", "Main button"), ...btn("secondary", "Second button"),
      { name: "stats", label: "Numbers under the buttons", type: "list", itemLabel: "number", fields: [
        { name: "value", label: "Number (e.g. 10+)", type: "text" }, { name: "label", label: "Label", type: "text" },
      ] },
      { name: "visual", label: "Right side", type: "select", options: [{ value: "dashboard", label: "Animated dashboard" }, { value: "image", label: "Photo" }, { value: "none", label: "Nothing" }] },
      { name: "image", label: "Photo (if 'Photo' is chosen)", type: "image" },
      { name: "dashTitle", label: "Dashboard — title", type: "text" },
      { name: "dashSubtitle", label: "Dashboard — subtitle", type: "text" },
      { name: "metrics", label: "Dashboard — figures", type: "list", itemLabel: "figure", fields: [
        { name: "icon", label: "Icon", type: "icon" }, { name: "label", label: "Label", type: "text" }, { name: "value", label: "Value", type: "text" },
      ] },
      { name: "floatLabel", label: "Floating card — label", type: "text" },
      { name: "floatValue", label: "Floating card — value", type: "text" },
    ],
    defaults: {
      badge: "Pioneering Data Excellence", title: "Transform Your Data Into", highlight: "Actionable Insights",
      text: "Unlock the full potential of your data.", primaryLabel: "Let's Talk", primaryUrl: "/contact", secondaryLabel: "Explore Services", secondaryUrl: "/services",
      stats: [{ value: "10+", label: "Years Experience" }], visual: "dashboard", dashTitle: "Analytics Dashboard", dashSubtitle: "Real-time insights",
      metrics: [{ icon: "TrendingUp", label: "Revenue Growth", value: "+42%" }, { icon: "Database", label: "Data Processed", value: "2.4TB" }],
      floatLabel: "Conversion Rate", floatValue: "+37%",
    },
  },
  {
    type: "pageHero",
    label: "Page header",
    description: "Top of an inner page: small pill, big title, text and optional buttons.",
    category: "Headers",
    fields: [
      { name: "badge", label: "Small pill above the title", type: "text" },
      { name: "badgeIcon", label: "Pill icon", type: "icon" },
      title, highlight,
      { name: "text", label: "Text under the title", type: "textarea" },
      ...btn("primary", "Main button"), ...btn("secondary", "Second button"),
      { name: "align", label: "Alignment", type: "select", options: [{ value: "left", label: "Left" }, { value: "center", label: "Centred" }] },
      { name: "image", label: "Photo on the right (optional)", type: "image" },
    ],
    defaults: { badge: "Our Services", badgeIcon: "BarChart3", title: "Page title", highlight: "", text: "", align: "left" },
  },

  // ---------------------------------------------------------------- Content
  {
    type: "iconCards",
    label: "Cards with icons",
    description: "A grid of cards, each with an icon, title and text — services, features, values, industries.",
    category: "Content",
    fields: [
      eyebrow(), title, highlight, intro, align,
      { name: "columns", label: "Cards per row", type: "select", options: [{ value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }] },
      { name: "style", label: "Card style", type: "select", options: [{ value: "card", label: "Cards" }, { value: "plain", label: "Plain (no box)" }, { value: "centered", label: "Centred cards" }] },
      { name: "items", label: "Cards", type: "list", itemLabel: "card", fields: [
        { name: "icon", label: "Icon", type: "icon" }, { name: "title", label: "Title", type: "text" }, { name: "text", label: "Text", type: "textarea" },
        { name: "points", label: "Bullet points (one per line, optional)", type: "textarea" },
        { name: "url", label: "Link (optional)", type: "url" },
      ] },
      ...btn("button", "Button under the cards"),
      bg,
    ],
    defaults: { eyebrow: "What We Offer", title: "Our", highlight: "Services", intro: "", align: "center", columns: "3", style: "card", items: [{ icon: "BarChart3", title: "Card title", text: "Short description." }], background: "plain" },
  },
  {
    type: "checklistSplit",
    label: "Text + checklist",
    description: "Heading, text and a list of ticked points, with process steps, a photo or a highlight card beside it.",
    category: "Content",
    fields: [
      eyebrow(), title, highlight,
      { name: "text", label: "Text", type: "richtext" },
      { name: "items", label: "Ticked points", type: "list", itemLabel: "point", fields: [
        { name: "title", label: "Point", type: "text" }, { name: "text", label: "Detail (optional)", type: "text" },
      ] },
      { name: "listColumns", label: "Points per row", type: "select", options: [{ value: "1", label: "1" }, { value: "2", label: "2" }] },
      ...btn("button", "Button"),
      { name: "side", label: "Beside the text", type: "select", options: [{ value: "steps", label: "Numbered steps" }, { value: "image", label: "Photo" }, { value: "card", label: "Highlight card" }, { value: "stats", label: "Numbers" }, { value: "none", label: "Nothing (full width)" }] },
      { name: "steps", label: "Steps / numbers", type: "list", itemLabel: "step", fields: [
        { name: "title", label: "Title (or number)", type: "text" }, { name: "text", label: "Text", type: "text" },
      ] },
      { name: "image", label: "Photo", type: "image" },
      { name: "cardIcon", label: "Highlight card — icon", type: "icon" },
      { name: "cardTitle", label: "Highlight card — title", type: "text" },
      { name: "cardText", label: "Highlight card — text", type: "textarea" },
      { name: "reverse", label: "Put the side content on the left", type: "boolean" },
      bg,
    ],
    defaults: { eyebrow: "About Us", title: "Pioneering", highlight: "Data Excellence", text: "<p>Text…</p>", items: [{ title: "Innovation", text: "" }], listColumns: "2", side: "steps", steps: [{ title: "Discover", text: "" }], background: "plain" },
  },
  {
    type: "steps",
    label: "Process steps",
    description: "Numbered steps in a row (01, 02, 03…).",
    category: "Content",
    fields: [eyebrow(), title, highlight, intro, { name: "items", label: "Steps", type: "list", itemLabel: "step", fields: [
      { name: "title", label: "Title", type: "text" }, { name: "text", label: "Text", type: "textarea" },
    ] }, bg],
    defaults: { eyebrow: "Our Process", title: "How We", highlight: "Work", items: [{ title: "Discovery", text: "" }], background: "tint" },
  },
  {
    type: "stats",
    label: "Numbers",
    description: "Big figures with labels, e.g. 10+ years.",
    category: "Content",
    fields: [eyebrow(), title, highlight, { name: "items", label: "Numbers", type: "list", itemLabel: "number", fields: [
      { name: "value", label: "Number", type: "text" }, { name: "label", label: "Label", type: "text" },
    ] }, bg],
    defaults: { items: [{ value: "10+", label: "Years Experience" }], background: "plain" },
  },
  {
    type: "testimonials",
    label: "Testimonials",
    description: "Client quotes with star ratings.",
    category: "Content",
    fields: [eyebrow(), title, highlight, intro, { name: "items", label: "Quotes", type: "list", itemLabel: "quote", fields: [
      { name: "quote", label: "Quote", type: "textarea" }, { name: "author", label: "Name", type: "text" }, { name: "role", label: "Role", type: "text" },
      { name: "company", label: "Company", type: "text" }, { name: "photo", label: "Photo (optional)", type: "image" },
      { name: "rating", label: "Stars (1-5)", type: "number" },
    ] }, bg],
    defaults: { eyebrow: "Testimonials", title: "What Our", highlight: "Clients Say", items: [{ quote: "…", author: "Name", role: "Role", company: "Company", rating: 5 }], background: "tint" },
  },
  {
    type: "faq",
    label: "Questions & answers",
    description: "Expandable frequently asked questions.",
    category: "Content",
    fields: [eyebrow(), title, highlight, { name: "items", label: "Questions", type: "list", itemLabel: "question", fields: [
      { name: "question", label: "Question", type: "text" }, { name: "answer", label: "Answer", type: "richtext" },
    ] }, bg],
    defaults: { title: "Frequently Asked", highlight: "Questions", items: [{ question: "Question?", answer: "<p>Answer.</p>" }], background: "plain" },
  },
  {
    type: "richText",
    label: "Text",
    description: "Formatted text — headings, lists, links, images (great for policies and long text).",
    category: "Content",
    fields: [eyebrow(), title, highlight, { name: "html", label: "Text", type: "richtext" },
      { name: "width", label: "Width", type: "select", options: [{ value: "narrow", label: "Narrow (easy reading)" }, { value: "wide", label: "Wide" }] }, bg],
    defaults: { html: "<p>Write something…</p>", width: "narrow", background: "plain" },
  },
  {
    type: "imageText",
    label: "Photo + text",
    description: "A photo beside formatted text.",
    category: "Content",
    fields: [eyebrow(), title, highlight, { name: "html", label: "Text", type: "richtext" }, { name: "image", label: "Photo", type: "image" },
      { name: "alt", label: "Photo description (for screen readers)", type: "text" }, ...btn("button", "Button"),
      { name: "reverse", label: "Photo on the right", type: "boolean" }, bg],
    defaults: { title: "Title", html: "<p>Text…</p>", background: "plain" },
  },
  {
    type: "cta",
    label: "Call to action",
    description: "A highlighted panel inviting visitors to get in touch.",
    category: "Content",
    fields: [{ name: "icon", label: "Icon", type: "icon" }, title, highlight, { name: "text", label: "Text", type: "textarea" },
      ...btn("primary", "Main button"), ...btn("secondary", "Second button"), { name: "note", label: "Small note under the buttons", type: "text" }],
    defaults: { icon: "Sparkles", title: "Ready to Transform Your", highlight: "Data Strategy?", text: "", primaryLabel: "Let's Talk", primaryUrl: "/contact" },
  },

  // ---------------------------------------------------------------- Media
  {
    type: "video",
    label: "Video",
    description: "A YouTube/Vimeo link or an uploaded video.",
    category: "Media",
    fields: [title, { name: "url", label: "Video", type: "video" }, { name: "caption", label: "Caption", type: "text" }, bg],
    defaults: { url: "", background: "plain" },
  },
  {
    type: "image",
    label: "Image",
    description: "One wide image with an optional caption.",
    category: "Media",
    fields: [{ name: "image", label: "Image", type: "image" }, { name: "alt", label: "Description (for screen readers)", type: "text" }, { name: "caption", label: "Caption", type: "text" },
      { name: "width", label: "Width", type: "select", options: [{ value: "contained", label: "Contained" }, { value: "full", label: "Full width" }] }],
    defaults: { width: "contained" },
  },

  // ---------------------------------------------------------------- Dynamic
  {
    type: "latestPosts",
    label: "Latest blog posts",
    description: "Shows the newest articles automatically.",
    category: "Dynamic",
    fields: [eyebrow(), title, highlight, { name: "count", label: "How many", type: "number" }, bg],
    defaults: { eyebrow: "Insights", title: "Latest from the", highlight: "Blog", count: 3, background: "plain" },
  },
  {
    type: "eventsBlock",
    label: "Webinars & events",
    description: "Upcoming events and past webinar recordings, from the Events section.",
    category: "Dynamic",
    fields: [eyebrow(), title, highlight, intro, { name: "count", label: "How many of each", type: "number" }, bg],
    defaults: { eyebrow: "Webinars & Events", title: "Learn With", highlight: "Our Experts", intro: "", count: 3, background: "plain" },
  },
  {
    type: "documentsList",
    label: "Resource downloads",
    description: "Downloadable files from Resources (case studies, guides, reports), optionally one category.",
    category: "Dynamic",
    fields: [eyebrow(), title, highlight, intro,
      { name: "category", label: "Only this category (leave empty for all)", type: "text" },
      { name: "limit", label: "Maximum number (0 = all)", type: "number" }, bg],
    defaults: { eyebrow: "Resources", title: "Free", highlight: "Downloads", intro: "", category: "", limit: 0, background: "plain" },
  },
  {
    type: "partnersStrip",
    label: "Client logos",
    description: "The logos from Clients & Partners, in a row.",
    category: "Dynamic",
    fields: [{ name: "label", label: "Label above the logos", type: "text" }, bg],
    defaults: { label: "Trusted by organisations across Africa", background: "plain" },
  },
  {
    type: "teamGrid",
    label: "Team",
    description: "The people from the Team section, as cards.",
    category: "Dynamic",
    fields: [eyebrow(), title, highlight, bg],
    defaults: { eyebrow: "Our People", title: "Meet the", highlight: "Team", background: "plain" },
  },

  // ---------------------------------------------------------------- Forms
  {
    type: "contactSection",
    label: "Contact form + details",
    description: "The contact form (messages arrive in the admin Inbox and by email) with your contact details beside it.",
    category: "Forms",
    fields: [
      { name: "formTitle", label: "Form title", type: "text" }, { name: "formText", label: "Form intro", type: "textarea" },
      { name: "subjects", label: "Subject choices (one per line, optional)", type: "textarea" },
      { name: "infoTitle", label: "Details title", type: "text" }, { name: "infoText", label: "Details intro", type: "textarea" },
      { name: "hours", label: "Office hours", type: "textarea" },
    ],
    defaults: { formTitle: "Get in Touch", formText: "Fill out the form and our team will get back to you within 24 hours.", infoTitle: "Other Ways to Reach Us", infoText: "", hours: "Monday – Friday: 9:00 AM – 5:00 PM" },
  },
  {
    type: "newsletterSignup",
    label: "Newsletter sign-up",
    description: "An email sign-up panel.",
    category: "Forms",
    fields: [title, highlight, { name: "text", label: "Text", type: "textarea" }, bg],
    defaults: { title: "Stay", highlight: "Informed", text: "Get our latest insights on data and analytics.", background: "plain" },
  },
];

export const BLOCK_MAP: Record<string, BlockDef> = Object.fromEntries(BLOCKS.map((b) => [b.type, b]));

export function newBlock(type: string): Block {
  const def = BLOCK_MAP[type];
  return {
    id: Math.random().toString(36).slice(2, 10),
    type,
    props: JSON.parse(JSON.stringify(def?.defaults ?? {})),
  };
}

/** Walks a block's props and applies `fn` to every rich-text value (used for server-side sanitising). */
export function mapRichText(block: Block, fn: (html: string) => string): Block {
  const def = BLOCK_MAP[block.type];
  if (!def) return block;
  const walk = (fields: Field[], obj: Record<string, unknown>): Record<string, unknown> => {
    const out = { ...obj };
    for (const f of fields) {
      const v = out[f.name];
      if (f.type === "richtext") out[f.name] = fn(typeof v === "string" ? v : "");
      if (f.type === "list" && Array.isArray(v) && f.fields) {
        out[f.name] = v.map((item) => (item && typeof item === "object" ? walk(f.fields!, item as Record<string, unknown>) : item));
      }
    }
    return out;
  };
  return { ...block, props: walk(def.fields, block.props ?? {}) };
}

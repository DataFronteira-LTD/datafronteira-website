// Global, site-wide settings (identity, contact, menus, footer, colours).
// Page content itself lives in block-based pages, not here.

export type NavItem = { label: string; url: string; children?: { label: string; url: string }[] };
export type FooterColumn = { title: string; links: { label: string; url: string }[] };

export const DEFAULT_SETTINGS = {
  site_name: "DataFronteira",
  tagline: "Transform Your Data Into Actionable Insights",
  description:
    "DataFronteira Ltd is a consulting firm dedicated to transforming data into actionable insights — data analytics, data management and business intelligence services.",
  footer_blurb: "Powering rewarding decisions. We help businesses transform data into actionable insights that drive growth and innovation.",
  logo: "",
  favicon: "",
  og_image: "",

  contact_email: "email@datafronteira.com",
  contact_email_2: "datafronteira@gmail.com",
  contact_phone: "+234 704 130 0104",
  address: "No. 10 Durban Street, Wuse 2, Abuja, Nigeria",
  map_url: "https://maps.app.goo.gl/hT7xXDzTSbG61FzB9",
  notification_email: "email@datafronteira.com",
  // Automatic reply sent to people who use the contact form ({name} is replaced with their name).
  autoreply_on: "on",
  autoreply_subject: "Thanks for contacting DataFronteira",
  autoreply_text: "Hi {name},\n\nThank you for getting in touch with DataFronteira. We've received your message and a member of our team will reply within one working day.\n\nIf it's urgent, you can call us on +234 704 130 0104.",
  // Online booking (Calendly, Google Calendar appointment page, Cal.com, Microsoft Bookings…). Used by the "Booking calendar" section.
  booking_url: "",
  // WhatsApp chat button (international number, digits only, e.g. 2347041300104). Empty = no button.
  whatsapp_number: "",
  whatsapp_message: "Hello DataFronteira, I'd like to find out more about your services.",
  // Certificates of attendance (webinars)
  certificate_signatory: "",
  certificate_signatory_title: "",

  social_linkedin: "https://www.linkedin.com/company/datafronteira/",
  social_twitter: "https://x.com/datafronteira",
  social_instagram: "https://www.instagram.com/datafronteira/",
  social_facebook: "https://web.facebook.com/people/Datafronteira/",
  social_youtube: "https://www.youtube.com/@datafronteira",
  social_medium: "https://medium.com/@datafronteira",
  social_tiktok: "https://www.tiktok.com/@datafronteira",

  nav: [
    { label: "Home", url: "/" },
    { label: "About", url: "/about" },
    { label: "Services", url: "/services", children: [
      { label: "Data Analytics", url: "/services/data-analytics" },
      { label: "Training & Support", url: "/services/training-support" },
      { label: "Data Management", url: "/services/data-management" },
      { label: "Reporting & Visualization", url: "/services/reporting-visualization" },
      { label: "Data Strategy", url: "/services/data-strategy" },
    ] },
    { label: "Industries", url: "/industries", children: [
      { label: "Healthcare", url: "/industries/healthcare" },
      { label: "Finance", url: "/industries/finance" },
      { label: "Retail", url: "/industries/retail" },
      { label: "Manufacturing", url: "/industries/manufacturing" },
      { label: "Technology", url: "/industries/technology" },
      { label: "Agriculture", url: "/industries/agriculture" },
      { label: "Others", url: "/industries/others" },
    ] },
    { label: "Case Studies", url: "/case-studies" },
    { label: "Blog", url: "/blog" },
    { label: "Contact", url: "/contact" },
  ] as NavItem[],
  nav_button_label: "Let's Talk",
  nav_button_url: "/contact",

  footer_columns: [
    { title: "Services", links: [
      { label: "Data Analytics", url: "/services/data-analytics" },
      { label: "Training & Support", url: "/services/training-support" },
      { label: "Data Management", url: "/services/data-management" },
      { label: "Reporting & Visualization", url: "/services/reporting-visualization" },
      { label: "Data Strategy", url: "/services/data-strategy" },
    ] },
    { title: "Industries", links: [
      { label: "Healthcare", url: "/industries/healthcare" },
      { label: "Finance", url: "/industries/finance" },
      { label: "Retail", url: "/industries/retail" },
      { label: "Manufacturing", url: "/industries/manufacturing" },
      { label: "Technology", url: "/industries/technology" },
      { label: "Agriculture", url: "/industries/agriculture" },
      { label: "Others", url: "/industries/others" },
    ] },
    { title: "Company", links: [
      { label: "About Us", url: "/about" },
      { label: "Services", url: "/services" },
      { label: "Case Studies", url: "/case-studies" },
      { label: "Careers", url: "/careers" },
      { label: "In the News", url: "/in-the-news" },
      { label: "Blog", url: "/blog" },
      { label: "Contact", url: "/contact" },
    ] },
  ] as FooterColumn[],
  newsletter_title: "Newsletter",
  newsletter_text: "Stay updated with our latest insights and data trends.",
  // Optional: paste a Mailchimp "embedded form" link to send sign-ups to Mailchimp instead of the built-in list.
  mailchimp_url: "",

  // Live chat: the Tawk.to widget link (https://embed.tawk.to/…/…). Empty = no chat bubble.
  tawk_url: "https://embed.tawk.to/6810a4ebe616e1190d99e5b2/1iq0g8e3b",

  // Listing-page headers (Blog, Search)
  blog_title: "Insights & Resources",
  blog_eyebrow: "Our Blog",
  blog_subtitle: "Expert insights on data analytics, management, and business intelligence to help you make better decisions.",
  events_title: "Webinars & Events",
  events_eyebrow: "Learn With Us",
  events_subtitle: "Live webinars, workshops and training sessions, plus recordings of past sessions.",
  documents_title: "Free Resources",
  documents_eyebrow: "Downloads",
  documents_subtitle: "Guides, case studies, templates and reports you can download and use.",
  publications_title: "Research & Publications",
  publications_eyebrow: "Publications",
  publications_subtitle: "White papers and research from the DataFronteira team.",
  case_studies_eyebrow: "Case Studies",
  case_studies_title: "Our Work in Action",
  case_studies_subtitle: "How organisations across Africa use data with DataFronteira to make better decisions.",
  careers_eyebrow: "Careers",
  careers_title: "Join Our Team",
  careers_subtitle: "Help organisations turn their data into decisions. See our open positions below.",
  news_eyebrow: "Media",
  news_title: "In the News",
  news_subtitle: "Newspapers, TV, radio, podcasts and online coverage featuring DataFronteira.",
  archive_eyebrow: "Newsletter",
  archive_title: "Newsletter Archive",
  archive_subtitle: "Past issues of our newsletter. Subscribe to get the next one in your inbox.",

  // Google Analytics 4 measurement ID (G-XXXXXXX). Empty = no tracking.
  ga_id: "",

  // Cookie notice (Nigeria Data Protection Act / GDPR): analytics and live chat only load after the visitor agrees.
  cookie_banner: "on",
  cookie_text: "We use cookies for website analytics and our live chat. They're only turned on if you agree.",

  // Colours (any CSS colour: #hex, rgb(), hsl()). Dark mode keeps its own palette.
  theme_primary: "#2B3C72",
  theme_accent: "#D22027",
  theme_gold: "#C9A94E",
  theme_background: "#ffffff",
  theme_foreground: "hsl(224 40% 25%)",
  theme_muted: "hsl(220 14% 96%)",
};

export type SiteSettings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof SiteSettings;

export function mergeSettings(raw: Record<string, unknown>): SiteSettings {
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    const v = raw[k];
    if (v === undefined || v === null || v === "") continue;
    out[k] = v;
  }
  return out as SiteSettings;
}

/** Older settings stored colours as bare oklch numbers ("0.22 0.08 265"). */
export function cssColor(v: string): string {
  const s = (v ?? "").trim();
  if (/^[\d.]+\s+[\d.]+\s+[\d.]+$/.test(s)) return `oklch(${s})`;
  return s;
}

export function themeCss(s: SiteSettings): string {
  const safe = (v: string) => cssColor(v).replace(/[;{}<>]/g, "");
  // Brand colours apply in both modes; page colours only in light mode so dark mode keeps working.
  return `:root{--brand-navy:${safe(s.theme_primary)};--sidebar:${safe(s.theme_primary)};--brand-red:${safe(s.theme_accent)};--sidebar-primary:${safe(s.theme_accent)};--gold:${safe(s.theme_gold)};}` +
    `:root:not(.dark){--primary:${safe(s.theme_primary)};--accent:${safe(s.theme_accent)};--ring:${safe(s.theme_accent)};--background:${safe(s.theme_background)};--foreground:${safe(s.theme_foreground)};--muted:${safe(s.theme_muted)};}`;
}

/** Only accept a real Tawk.to widget link. */
export function validTawkUrl(v: string | undefined | null): string | null {
  const u = String(v ?? "").trim();
  return /^https:\/\/embed\.tawk\.to\/[a-z0-9]+\/[a-z0-9]+$/i.test(u) ? u : null;
}

/** Only accept a Mailchimp embedded-form link. */
export function validMailchimpUrl(v: string | undefined | null): string | null {
  const u = String(v ?? "").trim();
  return /^https:\/\/[a-z0-9-]+\.list-manage\.com\/subscribe\/post\?/i.test(u) ? u : null;
}

/** Only accept real GA4 IDs so nothing else can be injected into the page. */
export function validGaId(v: string | undefined | null): string | null {
  const id = String(v ?? "").trim().toUpperCase();
  return /^G-[A-Z0-9]{4,20}$/.test(id) ? id : null;
}

/** WhatsApp click-to-chat link, or null when no valid number is set. */
export function whatsappLink(number: string | undefined | null, message?: string | null): string | null {
  const digits = String(number ?? "").replace(/[^\d]/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** Online-booking pages that may be shown inside the site (also allowed in the security policy). */
export const BOOKING_HOSTS = [
  "calendly.com", "cal.com", "calendar.google.com", "outlook.office365.com", "outlook.office.com", "tidycal.com", "zcal.co", "bookings.zoho.com", "koalendar.com", "app.hubspot.com", "meetings.hubspot.com",
];
export function validBookingUrl(v: string | undefined | null): string | null {
  const u = String(v ?? "").trim();
  try {
    const url = new URL(u);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    return BOOKING_HOSTS.some((h) => host === h || host.endsWith("." + h)) ? url.toString() : null;
  } catch { return null; }
}

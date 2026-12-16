import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/help")({ component: Help });

type Guide = { id: string; title: string; who?: string; steps: React.ReactNode[]; tip?: React.ReactNode };
const L = ({ to, children }: { to: string; children: React.ReactNode }) => <Link to={to as never} className="font-medium text-accent underline underline-offset-2">{children}</Link>;

const GUIDES: Guide[] = [
  {
    id: "pages", title: "Change the text or pictures on a page", who: "Editors and admins",
    steps: [
      <>Open <L to="/admin/pages">Pages</L> and click the page (e.g. About).</>,
      "The page is made of sections (blocks). Click a section on the left to edit its text, pictures and buttons — the preview on the right updates as you type.",
      "Use the arrows to move a section up or down, the eye icon to hide it, and “Add section” to insert a new one.",
      "Click Save. Changes are live straight away. Every save keeps a copy, so “History” can bring back an earlier version.",
    ],
    tip: "To create a brand-new page, click “New page” on the Pages list, then add it to the menu under Menus.",
  },
  {
    id: "posts", title: "Write and publish a blog post",
    steps: [
      <>Open <L to="/admin/posts">Blog Posts</L> → New post. Add a title, then write in the editor (headings, links, images and YouTube videos are on the toolbar).</>,
      "On the right: choose a cover image, write a one or two sentence summary (used on cards and by Google), and pick a category.",
      "Editors click Publish (or set a future date and click Schedule). Authors click “Submit for review” — the editors get an email, and the author is emailed when it goes live or if changes are requested.",
      "After publishing, use the share buttons at the bottom of the article to post it on LinkedIn, X, Facebook or WhatsApp.",
    ],
  },
  {
    id: "events", title: "Add an event or webinar (and its recording)", who: "Editors and admins",
    steps: [
      <>Open <L to="/admin/events">Events &amp; Webinars</L> → Add. Fill in the title, date and time (Nigeria time), place or online link, and a short description.</>,
      "Upcoming events appear automatically on the Events page and in any “Events” section on other pages.",
      "After the event, open it again and add the recording: upload the video/audio, or paste a YouTube link. The dashboard reminds you if a recent event has no recording.",
    ],
  },
  {
    id: "files", title: "Upload documents, reports and images", who: "Editors and admins",
    steps: [
      <>Downloadable files (PDF reports, guides) go in their own section, e.g. <L to="/admin/documents">Resources</L> or <L to="/admin/publications">Publications</L>, with a title and short description.</>,
      <>Every uploaded file is also in the <L to="/admin/media">Media Library</L>. Large photos are shrunk automatically so pages stay fast.</>,
      <><L to="/admin/stats">Statistics</L> shows how many times each document was downloaded.</>,
    ],
  },
  {
    id: "messages", title: "Answer messages from the website", who: "Editors and admins",
    steps: [
      <>New messages from the contact forms arrive in <L to="/admin/messages">Messages</L> (and by email to the address in Site Settings).</>,
      "Open a message, type your answer and click “Send reply” — it is emailed to the visitor and kept with the message.",
      "Set the status (New, In progress, Replied, Closed) and add private notes so the team knows what has been done. “Export (CSV)” downloads everything for Excel.",
    ],
  },
  {
    id: "newsletter", title: "Send a newsletter", who: "Editors and admins",
    steps: [
      <>Open <L to="/admin/newsletter">Newsletter</L>. Subscribers sign up on the website and confirm by email.</>,
      "Create a campaign, write the email, and send yourself a test first.",
      "Click Send. Emails go out in small batches over time so they don't land in spam; every email has an unsubscribe link.",
    ],
  },
  {
    id: "menus", title: "Change the menu, footer, contact details or colours", who: "Admins",
    steps: [
      <><L to="/admin/menus">Menus</L>: the links in the top menu and footer columns — drag to reorder.</>,
      <><L to="/admin/settings">Site Settings</L>: logo, contact email/phone/address, social links, footer text, analytics and the cookie notice, and the site colours.</>,
    ],
  },
  {
    id: "redirects", title: "Fix broken or old links", who: "Editors and admins",
    steps: [
      <><L to="/admin/redirects">Redirects</L> lists addresses visitors tried that don't exist (old links, typos), most visited first.</>,
      "Click “Create redirect”, choose where it should go (e.g. /services), and save — visitors and Google are sent to the right page from then on.",
    ],
  },
  {
    id: "users", title: "Add a colleague and choose what they can do", who: "Admins",
    steps: [
      <>Open <L to="/admin/users">Users &amp; Roles</L> → Add user. Give them a temporary password and send it to them privately; they change it under My Account.</>,
      "Roles: Authors write blog drafts; Editors manage and publish all content and messages; Admins can also change settings, users and backups.",
      "On the same page you can require two-step login for some or all roles.",
    ],
  },
  {
    id: "security", title: "Keep your account safe",
    steps: [
      <>Under <L to="/admin/account">My Account</L>, turn on two-step login (a 6-digit code from a phone app). Save the recovery codes somewhere safe.</>,
      "You get an email whenever your account signs in from a new browser. If it wasn't you, change your password — that signs out every other device — and tell an admin.",
      "My Account also lists where you are signed in, with “Sign out all other devices”.",
    ],
  },
  {
    id: "backups", title: "Backups and restoring", who: "Admins",
    steps: [
      <>A full backup is made every night. <L to="/admin/backups">Backups</L> lists the last 14 days on the server, with download buttons.</>,
      "Connect Google Drive on that page so each backup is also copied off the server automatically (otherwise it is emailed to the backup address).",
      "You'll get an email if a backup fails, the security certificate is about to expire, storage is running out or the site shows errors.",
      "To restore, give the backup files to your developer — the steps are in the project's deploy/README.md.",
    ],
  },
  {
    id: "stats", title: "See how the website is doing", who: "Editors and admins",
    steps: [
      <><L to="/admin/stats">Statistics</L> shows page views per day, the most read pages, which websites send visitors, and document downloads — counted without cookies.</>,
      "The dashboard shows the last 7 days at a glance.",
    ],
  },
  {
    id: "leads", title: "Track leads and follow up", who: "Editors and admins",
    steps: [
      <><L to="/admin/leads">Leads</L> shows enquiries as columns: New → Contacted → Proposal sent → Won or Lost.</>,
      "Click a card to change its stage, add the company and deal value, and set a follow-up date. Leads due for follow-up are highlighted at the top.",
      "Export the pipeline to CSV for Excel or your CRM.",
    ],
  },
  {
    id: "case-studies", title: "Add a case study or success story", who: "Editors and admins",
    steps: [
      <><L to="/admin/case-studies">Case Studies</L> → Add. Enter the client name, challenge, your solution, and results with numbers if possible.</>,
      "A pull quote from the client and their logo make the page stronger.",
      "Published case studies appear on the Case Studies page and in any Case studies section on other pages.",
    ],
  },
  {
    id: "careers", title: "Post job openings", who: "Editors and admins",
    steps: [
      <><L to="/admin/jobs">Jobs</L> → Add. Fill in the title, department, location, a short summary, the full description (duties and requirements) and the closing date.</>,
      "Candidates apply on the website and their CVs arrive in Applications.",
      "Change an application's status (New, Shortlisted, Interview, Offer, Hired, Rejected), download the CV, and add private notes.",
    ],
  },
  {
    id: "registrations", title: "Manage webinar registrations and certificates", who: "Editors and admins",
    steps: [
      <>When an event's "Enable registration" is on, visitors can sign up and get calendar invites and reminders.</>,
      <><L to="/admin/registrations">Registrations</L> lists who signed up for each event. Mark attendance after the event.</>,
      "If certificates are enabled for the event, attendees who you tick as attended can download a certificate from their email link.",
    ],
  },
  {
    id: "gated", title: "Collect leads before a download (gated resources)", who: "Editors and admins",
    steps: [
      <>In <L to="/admin/documents">Resources</L>, edit a document and tick "Gated (collect contact before download)".</>,
      "Visitors fill in their name and email before getting the file — their details go to <L to=\"/admin/leads\">Leads</L>.",
    ],
  },
  {
    id: "embed", title: "Embed YouTube, podcasts, or article links", who: "Editors and admins",
    steps: [
      "In the blog or page editor, click the embed icon on the toolbar.",
      "Paste a YouTube, Vimeo, Spotify, Twitter, LinkedIn, or any article URL — the editor shows a preview.",
      "Video/audio becomes an embedded player; other URLs become a link card with the page's image and description.",
    ],
  },
  {
    id: "whatsapp", title: "Show a WhatsApp button for quick contact", who: "Admins",
    steps: [
      <><L to="/admin/settings">Site Settings</L>: enter your WhatsApp number (with country code, e.g. 2347041300104) and an optional pre-filled message.</>,
      "A floating WhatsApp button appears on every page. Leave the number blank to hide it.",
    ],
  },
  {
    id: "booking", title: "Let visitors book a meeting", who: "Admins",
    steps: [
      <><L to="/admin/settings">Site Settings</L>: paste your Calendly, Cal.com or Google Calendar appointments link.</>,
      "Add a Booking calendar section to any page — visitors pick a time without leaving your site.",
    ],
  },
];

/** Plain text of a React node (for searching the guides). */
function textOf(n: React.ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join(" ");
  if (typeof n === "object" && "props" in n) return textOf((n.props as { children?: React.ReactNode }).children);
  return "";
}

function Help() {
  const [q, setQ] = useState("");
  useEffect(() => { try { localStorage.setItem("admin-check-help", "1"); } catch { /* ignore */ } }, []);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return GUIDES;
    return GUIDES.filter((g) => g.title.toLowerCase().includes(t) || g.steps.some((s) => textOf(s).toLowerCase().includes(t)));
  }, [q]);
  return (
    <AdminPage title="Help & guides" description="Short how-tos for the everyday jobs. Something missing or unclear? Ask your site administrator.">
      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the guides (e.g. recording, password, menu)" className="pl-9" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map((g) => (
          <details key={g.id} id={g.id} className="group rounded-2xl border bg-card p-5 open:shadow-sm" open={!!q}>
            <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
              <span className="font-semibold">{g.title}</span>
              {g.who && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{g.who}</span>}
            </summary>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
              {g.steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
            {g.tip && <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">Tip: {g.tip}</p>}
          </details>
        ))}
        {!shown.length && <p className="text-sm text-muted-foreground">No guide matches “{q}”.</p>}
      </div>
    </AdminPage>
  );
}

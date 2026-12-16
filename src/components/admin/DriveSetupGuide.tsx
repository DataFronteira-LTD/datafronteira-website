// Step-by-step Google Drive setup for Admin → Backups, with the exact value to type in every Google box
// and answers to the questions people get stuck on (branding verification, which email, logo, privacy links).
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { SITE_NAME, SITE_ORIGIN } from "@/lib/site-origin";

// Both organisation websites can share ONE Google project and client — add both redirect addresses.
const ALL_SITES = [
  { name: "DataFronteira", origin: "https://datafronteira.com" },
  { name: "The IGR Initiative", origin: "https://theigrinitiative.org" },
];

function CopyValue({ value }: { value: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      <code className="break-all rounded bg-background px-1.5 py-0.5 font-mono text-xs">{value}</code>
      <button type="button" title="Copy" aria-label={`Copy ${value}`} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
        onClick={() => { navigator.clipboard.writeText(value); toast.success("Copied"); }}><Copy className="h-3.5 w-3.5" /></button>
    </span>
  );
}

const Row = ({ box, children }: { box: string; children: React.ReactNode }) => (
  <tr className="border-t align-top"><td className="py-2 pr-4 font-medium">{box}</td><td className="py-2">{children}</td></tr>
);
const Leave = () => <span className="text-muted-foreground">Leave empty</span>;

export function DriveSetupGuide({ redirectUri, privacyPath, termsPath, open }: { redirectUri: string; privacyPath?: string; termsPath?: string; open: boolean }) {
  const domain = new URL(SITE_ORIGIN).hostname.replace(/^www\./, "");
  return (
    <details className="rounded-xl border bg-muted/40 p-4 text-sm" open={open}>
      <summary className="cursor-pointer font-medium">One-time setup in Google — step by step, with exactly what to type (about 10 minutes)</summary>
      <div className="mt-3 space-y-5">
        <p className="rounded-lg border border-sky-600/30 bg-sky-600/10 p-3">
          <strong>Before you start:</strong> sign in to Google with the account whose Google Drive should hold the backups
          (for example the organisation’s Gmail). Backups are saved in that account’s Drive, in a folder the website creates.
          The website can only see the files it created itself — never anything else in that Drive.
        </p>

        <div>
          <p className="font-semibold">Step 1 — Create a project and switch on Google Drive</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Open <a className="text-accent underline" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud Console → New project</a>. Project name: <CopyValue value="Website backups" /> → <em>Create</em>.</li>
            <li>Open <a className="text-accent underline" href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">Google Drive API</a> (check the new project is selected at the top) → <em>Enable</em>.</li>
          </ol>
        </div>

        <div>
          <p className="font-semibold">Step 2 — Google Auth Platform → Get started (the “consent screen”)</p>
          <table className="mt-2 w-full text-left">
            <tbody>
              <Row box="App name"><CopyValue value={`${SITE_NAME} Website Backups`} /> <span className="text-muted-foreground">(any name works; one project for both websites can simply be called “Website Backups”)</span></Row>
              <Row box="User support email">Pick the Google account you are signed in with from the list. Google only offers that account (or a Google Group) — it does <strong>not</strong> have to be an @{domain} address.</Row>
              <Row box="Audience">Choose <strong>External</strong>. (Only choose <em>Internal</em> if your account is a paid Google Workspace account on {domain} — then you can skip Step 4.)</Row>
              <Row box="Contact information (developer email)">The same Google account email, or <CopyValue value={`admin@${domain}`} /> — Google only uses it to send you notices.</Row>
              <Row box="Agree to the policy">Tick it → <em>Create</em>.</Row>
            </tbody>
          </table>
        </div>

        <div>
          <p className="font-semibold">Step 3 — Branding page (optional boxes)</p>
          <table className="mt-2 w-full text-left">
            <tbody>
              <Row box="Logo"><strong>Leave empty.</strong> Uploading a logo is what makes Google demand a “branding verification” (see the questions below). The backup works perfectly without it.</Row>
              <Row box="Application home page">{privacyPath ? <CopyValue value={`${SITE_ORIGIN}/`} /> : <><CopyValue value={`${SITE_ORIGIN}/`} /> <span className="text-muted-foreground">(optional)</span></>}</Row>
              <Row box="Application privacy policy link">{privacyPath ? <CopyValue value={`${SITE_ORIGIN}${privacyPath}`} /> : <><Leave /> <span className="text-muted-foreground">— this website has no privacy policy page yet; the box is optional when there is no logo.</span></>}</Row>
              <Row box="Application Terms of Service link">{termsPath ? <CopyValue value={`${SITE_ORIGIN}${termsPath}`} /> : <><Leave /> <span className="text-muted-foreground">(optional)</span></>}</Row>
              <Row box="Authorised domains">{privacyPath ? <CopyValue value={domain} /> : <><CopyValue value={domain} /> <span className="text-muted-foreground">(only needed if you filled the links above)</span></>}</Row>
              <Row box="Developer contact">Same email as in Step 2 → <em>Save</em>.</Row>
            </tbody>
          </table>
        </div>

        <div>
          <p className="font-semibold">Step 4 — Audience → Publish app</p>
          <p className="mt-1">Click <strong>Publish app</strong> → <em>Confirm</em>, so the status says <strong>In production</strong>. If it stays on “Testing”, Google disconnects the backup every 7 days.
            Publishing does <strong>not</strong> need Google’s approval here, because the website only asks for the limited “files this app created” Drive permission.</p>
        </div>

        <div>
          <p className="font-semibold">Step 5 — Clients → Create client</p>
          <table className="mt-2 w-full text-left">
            <tbody>
              <Row box="Application type"><strong>Web application</strong></Row>
              <Row box="Name"><CopyValue value="Website backups" /></Row>
              <Row box="Authorised JavaScript origins"><Leave /></Row>
              <Row box="Authorised redirect URIs">Click <em>Add URI</em> and paste exactly: <CopyValue value={redirectUri} />
                <p className="mt-1 text-muted-foreground">Using the same Google project for both websites? Add both:</p>
                <ul className="mt-1 space-y-1">{ALL_SITES.map((s) => <li key={s.origin}>{s.name}: <CopyValue value={`${s.origin}/api/admin/google/callback`} /></li>)}</ul>
              </Row>
            </tbody>
          </table>
          <p className="mt-2">Click <em>Create</em>. Google shows a <strong>Client ID</strong> and <strong>Client secret</strong> — copy them into the two boxes below, click <em>Save</em>, then <em>Connect Google Drive</em>. (The same Client ID and secret can be pasted on both websites.)</p>
        </div>

        <div>
          <p className="font-semibold">Step 6 — Connect</p>
          <p className="mt-1">Google may say <em>“Google hasn’t verified this app”</em>. That is normal for your own private app: click <em>Advanced → Go to … (unsafe)</em>, tick the Google Drive box, and click <em>Continue</em>.
            You’ll come back here and see “Connected”. Then click <em>Copy now</em> once to test it.</p>
        </div>

        <div className="rounded-lg border bg-background p-3">
          <p className="font-semibold">Common questions</p>
          <dl className="mt-2 space-y-3">
            <div><dt className="font-medium">Google says “Branding verification issues — the website of your homepage URL is not registered to you”. What do I do?</dt>
              <dd className="mt-1 text-muted-foreground">Click <strong>Cancel</strong> — don’t submit for review. Go to <em>Branding</em>, remove the logo (and you can clear the home page / privacy / terms links), and <em>Save</em>. Without a logo Google doesn’t need to verify anything and the backup works.
                Only if you really want the logo shown: prove you own {domain} in <a className="text-accent underline" href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Google Search Console</a> (add a “Domain” property and put the TXT record it gives you in cPanel → Zone Editor), wait 24 hours, then choose <em>I have fixed the issues</em>.</dd></div>
            <div><dt className="font-medium">Which email should I use — a website address like admin@{domain}, or a Gmail account?</dt>
              <dd className="mt-1 text-muted-foreground">Sign in with the <strong>Google account whose Drive should hold the backups</strong>. The “User support email” box only accepts that account. Your website mailboxes (like admin@{domain}) are not Google accounts, so they can only be used as the developer contact. The same Google account can be used for both organisations’ websites.</dd></div>
            <div><dt className="font-medium">Do I have to fill every box?</dt>
              <dd className="mt-1 text-muted-foreground">No. Required: app name, user support email, audience, developer contact, and the redirect URI. Everything on the Branding page is optional as long as there is no logo.</dd></div>
            <div><dt className="font-medium">Is the website active / does Google need to check it?</dt>
              <dd className="mt-1 text-muted-foreground">The website is live at {SITE_ORIGIN}. Google doesn’t need to check it for this setup — it is only for the website’s own backups.</dd></div>
            <div><dt className="font-medium">What if we don’t set this up?</dt>
              <dd className="mt-1 text-muted-foreground">Nothing breaks: every night’s backup is still emailed (see “Off-server copy” above). Google Drive just keeps more history and handles larger files.</dd></div>
          </dl>
        </div>
      </div>
    </details>
  );
}

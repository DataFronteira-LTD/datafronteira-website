# Deploying to cPanel

The site runs as a cPanel **Setup Node.js App** (Node 24) with MySQL and an uploads folder.

| What | Where on the server |
| --- | --- |
| App (startup file `app.cjs`, built `.output/`, `.env`) | `~/df-app` |
| Uploaded images, videos, documents | `~/df-uploads` (outside the app, so deploys never touch it) |
| Database | MySQL `datawfkh_df` |
| Domain document root (main cPanel domain; Passenger's `.htaccess` + SSL `.well-known`) | `~/public_html` |

## Updating the site after code changes

```bash
bun install --frozen-lockfile
bun run build                       # creates .output/
tar czf output.tgz .output
scp -P 21098 output.tgz <user>@<server>:df-app/
ssh -p 21098 <user>@<server> 'cd ~/df-app && rm -rf .output && tar xzf output.tgz && rm output.tgz && touch tmp/restart.txt'
```

If the old version keeps running, stop its `lsnode:/home/<user>/df-app/` process; LiteSpeed starts a fresh one on the next request.

If `db/schema.sql` changed, run `bun scripts/migrate.ts` with `.env` pointing at the database (for example through an SSH tunnel).

## First-time setup (already done)

1. Create the MySQL database and user in cPanel.
2. Run `bun scripts/migrate.ts` (creates the tables and prints the first admin password).
3. Run `bun scripts/seed.ts` (all pages, the 20 blog articles and the logo, from `scripts/seed-data/`).
4. Upload `uploads/` to `~/df-uploads`. Upload `deploy/app.cjs`, `deploy/package.json` and `.output/` to `~/df-app`, plus `.env` based on `deploy/env.example`.
5. Run `cloudlinux-selector create --interpreter nodejs --version 24 --app-root df-app --domain datafronteira.com --app-uri / --app-mode production --startup-file app.cjs`.

## Scheduled jobs (cPanel → Cron Jobs)

```
45 2 * * *   /bin/bash $HOME/df-backup.sh >/dev/null 2>&1
*/5 * * * *  curl -s -H "Authorization: Bearer <CRON_SECRET>" https://datafronteira.com/api/cron/newsletter >/dev/null
7 * * * *    curl -s -m 120 -H "Authorization: Bearer <CRON_SECRET>" https://datafronteira.com/api/cron/maintenance >/dev/null
```

- **Backups**: `deploy/df-backup.sh` (copied to `~/df-backup.sh`) dumps the database and archives `~/df-uploads` into `~/backups/datafronteira` every night and keeps 14 days. Admins can download them under **Admin → Backups**.
- **Off-server copy**: after each backup the script asks the site to copy it off the server (`/api/cron/offsite`): to **Google Drive** once an admin connects it under Admin → Backups (step-by-step guide on that page; scope `drive.file`, so the site only sees its own files; keeps 30 database copies + 4 weekly file archives), otherwise — or if Drive fails — **by email** to the backup address (default: first admin). Failures are emailed to the alert address.
- **Health check**: the hourly `/api/cron/maintenance` job checks the https certificate, backup age, off-server copy, hosting storage and server errors, and emails the alert address (at most once a day per problem). `/api/health` returns 200 when the site and database work — point a free uptime monitor (e.g. UptimeRobot) at it.
- **Sign-in security**: Admin → Users sets whether 2-step login is required (per role) and whether staff get "new sign-in" emails. My Account lists active sessions with "Sign out all other devices".
- **Cookie notice**: Google Analytics and the Tawk.to chat only load after a visitor clicks Accept (Settings → Chat, newsletter & analytics).
- **Newsletter**: sends queued emails in batches (`NEWSLETTER_BATCH`, default 25) up to `NEWSLETTER_HOURLY_LIMIT` (default 300) per hour. The admin page also sends batches while it is open.

## Restoring a backup

```bash
gunzip -c ~/backups/datafronteira/df-db-YYYY-MM-DD.sql.gz | mysql -u <db user> -p datawfkh_df
mv ~/df-uploads ~/df-uploads.broken && tar xzf ~/backups/datafronteira/df-uploads-YYYY-MM-DD.tar.gz -C ~
```

## Security

What protects the site, and what to keep doing:

- **Sign-in**: passwords are hashed (bcrypt); repeated wrong passwords or codes are blocked (per account, not only per IP); 2-step login is available for every user (secrets encrypted in the database). Encourage all admins to turn it on under *My account*.
- **Roles**: authors can only write their own drafts; editors publish and manage content; only admins manage users, settings, backups and the activity log.
- **Content**: everything typed into the editor is cleaned of scripts before it is saved; uploads are limited to known file types and a daily size allowance.
- **Browser protections**: every response carries a Content-Security-Policy, HSTS, X-Frame-Options, nosniff and Referrer-Policy (see `src/server.ts`). Only `datafronteira.com` is served; other host names redirect to it.
- **Forms**: contact and newsletter forms are rate-limited; newsletter sign-ups must be confirmed by email.
- **Server**: the app, `.env` and backups are not reachable from the web; ModSecurity is on for the domain; HTTPS only (TLS 1.2+).
- **Keep doing**: remove SSH keys that are no longer needed (cPanel → SSH Access); keep the cPanel password strong with 2FA on; run `bun update` and redeploy every few months; download a backup off the server now and then.

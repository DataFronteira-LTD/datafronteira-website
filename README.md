# DataFronteira website + admin

The public website for DataFronteira Ltd, with an admin panel at `/admin` where staff edit every page, the blog, menus, colours and settings without touching code.

## What's inside

- **Public site**: home, about, services, industries, blog, contact, privacy and terms. Every page is built from sections (blocks) that you edit in the admin. Light/dark mode, Tawk.to live chat, newsletter sign-up and site search are included.
- **Admin (`/admin`)**:
  - Page builder with live preview, drafts, scheduling and history.
  - Blog with categories and tags.
  - Media library, menus, redirects, team, and clients & partners.
  - Contact-form inbox (messages are also emailed) and newsletter sending.
  - Users and roles, 2-step login, activity log, trash and backups.
- **Stack**:
  - TanStack Start (React 19, server functions) and Tailwind v4.
  - MySQL/MariaDB through `mysql2`.
  - Runs as a cPanel Node.js app; there are no outside services to pay for.

## Run it locally

```bash
bun install
cp deploy/env.example .env      # fill in DATABASE_*, SESSION_SECRET (32+ random chars), PUBLIC_ORIGIN=http://localhost:3000
bun scripts/migrate.ts --admin you@example.com   # creates the tables, prints the first admin password
bun scripts/seed.ts                               # pages, the 20 blog articles, the logo
bun run dev
```

On Windows, if `bun run build` fails, use `node node_modules/vite/bin/vite.js build`.

## Where things live

| Path | What |
| --- | --- |
| `src/blocks/schema.ts` | Section types and their admin fields (pure data) |
| `src/blocks/render.tsx` | How each section looks on the site |
| `src/lib/site-settings.ts` | Default settings: menus, contact details, socials, colours, chat |
| `src/routes/_authenticated/admin.*` | Admin screens |
| `src/server/*` | Database, auth, mail, uploads, backups, newsletter (server only) |
| `db/schema.sql` | Database tables (`bun scripts/migrate.ts` applies it) |
| `scripts/seed-data/` | Starting content converted from the original React site |
| `deploy/` | cPanel startup file, env example, nightly backup script, [deploy guide](deploy/README.md) |

## Notes

- **Newsletter**: sign-ups are kept in Admin → Newsletter by default. To send them to Mailchimp instead, paste the Mailchimp form URL in Settings → Chat, newsletter & analytics.
- **Live chat**: the Tawk.to widget address is in the same Settings tab. Clear it to hide the chat bubble.
- **Contact form**: messages go to Admin → Messages and are emailed to the "form notifications" address in Settings. EmailJS is no longer used.

# Manan — Psychotherapy & Counselling website

Website, client area and admin dashboard for Nani Gopal Das. It uses plain HTML5, CSS, JavaScript and Bootstrap 5, with Vercel serverless functions and Supabase.

## What's inside

| Area | Pages | What it does |
| --- | --- | --- |
| Public site | `index`, `about`, `concerns`, `therapies`, `blog`, `post`, `connect`, `join`, `legal` | Design B ("Breathe"). Contact details and photos come from the dashboard |
| Free guidance | `free-guidance.html` | 8-question intake. Creates the client's account and a request in the inbox. A safety question flags priority cases |
| Booking calendar | `book.html` | Live availability, taken slots blocked, Google Calendar link, optional Calendly link |
| Login | `login.html` | Sign in, create account, forgot password, set new password |
| Client area | `account.html` | Overview, bookings (cancel, add to calendar, video link), chat with therapist, past requests, profile, photo, **password change**, **desktop notifications**, data copy and deletion request |
| Admin dashboard | `admin.html` | Overview with charts, unified **inbox** (questionnaires, messages, video requests, chats) with live replies and private notes, **client pipeline**, **calendar** (confirm, cancel, add bookings, availability, days off, video links), **clients** with source and last-active tracking and CSV export, **blog editor**, **site images**, **therapist applications** and roles, **profile, password and notifications**, practice details |

Therapists who join get the same dashboard without the blog, site images or team sections.

## Two modes

**Demo mode** is the default and needs no setup. Data is stored in the visitor's browser (localStorage). Every feature works, and changes sync between open tabs. It is ideal for the class demo.

- Admin: `das.nanigopal08@gmail.com` / `Manan@2026`
- Client: `priya@example.com` / `Demo@1234`
- "Reset demo data" is in the top bar and in Settings.

**Live mode** switches on when you put Supabase keys in `assets/js/config.js`. Logins become real accounts, data is shared, photos go to Supabase Storage and updates arrive in real time.

## Run locally

```
npx serve .        # or: python3 -m http.server 8000
```
Open http://localhost:3000 (or :8000). Desktop notifications need `localhost` or https.

## Deploy (GitHub → Vercel)

1. Create a GitHub repo and push this folder.
2. On vercel.com, import the repo. Framework preset: **Other**. No build command. Output directory: root.
3. Deploy. The site runs in demo mode straight away.

## Go live with Supabase

1. Create a project at supabase.com (region: Mumbai).
2. Open **SQL Editor**, paste `supabase/schema.sql` and run it. It creates the tables, security rules, storage bucket, realtime and default settings.
3. Under **Authentication → URL configuration**, set Site URL to your Vercel URL and add `https://YOUR-SITE/login.html` to the redirect URLs.
4. In `assets/js/config.js`, fill `supabaseUrl` and `supabaseAnonKey` (Project Settings → API). Commit and push.
5. On the live site, sign up with `das.nanigopal08@gmail.com`. Then make that account the admin in the SQL Editor:
   ```sql
   update profiles set role = 'admin' where email = 'das.nanigopal08@gmail.com';
   ```
6. The demo logins don't exist in live mode, so nobody can use them.

### Email alerts (optional)

Create a free Resend account, then add these in Vercel → Settings → Environment Variables: `RESEND_API_KEY`, `NOTIFY_TO=das.nanigopal08@gmail.com`, and `NOTIFY_FROM` (a sender on a domain verified in Resend).

### Desktop push notifications

- **While the dashboard is open:** this works out of the box after you switch on "Desktop push notifications" in Profile & settings and allow the browser prompt.
- **When the browser is closed:**
  1. Run `npx web-push generate-vapid-keys`.
  2. In Vercel, add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:das.nanigopal08@gmail.com`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `WEBHOOK_SECRET` (any long random text).
  3. Put the public key in `config.js` → `vapidPublicKey`.
  4. In Supabase, open **Database → Webhooks** and create one webhook for INSERT on `queries`, `bookings`, `messages` and `applications`, plus UPDATE on `bookings`. It should POST to `https://YOUR-SITE/api/push` with the header `x-webhook-secret: <your secret>`.
  5. Each user switches notifications on once per browser.

## Everyday editing

- **Photos:** Dashboard → Site images → Replace. Blog cover photos are set in the blog editor. Each person sets their own profile photo.
- **Contact details, free call length:** Dashboard → Profile & settings → Practice details.
- **Availability and days off:** Dashboard → Calendar.
- **Blog:** Dashboard → Blog → New post.
- **Areas of work and therapy descriptions:** edit `assets/js/content.js`.
- **Colours and fonts:** edit `assets/css/theme.css`.

## Files

```
index.html … admin.html   pages
assets/css/theme.css      design B styles
assets/js/config.js       Supabase / push keys (empty = demo mode)
assets/js/store.js        data layer: demo (localStorage) + live (Supabase)
assets/js/ui.js           header, footer, helpers
assets/js/app.js          dashboard shell + profile/password/notifications panel
assets/js/notify.js       desktop notifications
assets/js/content.js      concerns and therapies text
sw.js                     service worker for notifications
api/notify.js             email alerts (Resend)
api/push.js               background push (web-push)
supabase/schema.sql       database, security rules, storage
```

## Before going public

- Replace the stock photos with real ones. They are free Unsplash images, and the man shown is not Nani Gopal Das.
- Have `legal.html` reviewed by a lawyer.
- Check whether he holds RCI registration before using any regulated title.
- Fees, session length and languages are not on the site yet.

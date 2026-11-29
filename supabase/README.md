# Supabase setup and operations

This folder documents the Supabase backend used by **Nomo's Corner** for game likes and visitor feedback/requests.

## Overview and file order

The site is a static page; Supabase supplies authentication, a small Postgres database, and two RPCs. All backend setup is plain SQL that you run once in the Supabase Dashboard.

Files in this folder, in the order they should be applied:

1. `migrations/001_schema.sql` — creates the six tables (`games`, `likes`, `feedback`, `feature_requests`, `bug_reports`, `item_requests`), indexes, `updated_at` triggers, and the submission rate-limit trigger. Row Level Security (RLS) is enabled on every table immediately.
2. `migrations/002_security.sql` — least-privilege grants, RLS policies, and the `get_game_like_summary()` and `toggle_game_like(text)` RPCs.
3. `seed.sql` — inserts the five existing games.

Both migrations are re-runnable (`IF NOT EXISTS` / `OR REPLACE`, triggers dropped first) and end with a PostgREST schema reload notification.

The browser-side pieces live at the repository root:

- `supabase-config.js` — the public project URL and publishable (anon) key.
- `supabase-app.js` — lazy anonymous auth, like buttons, request tabs, and the four submission forms.

## First-time setup

1. Open the **Supabase Dashboard** for the project and go to **SQL Editor**.
2. Run `migrations/001_schema.sql`.
3. Run `migrations/002_security.sql`.
4. Run `seed.sql`.

Run them in that order — the security migration adds grants and policies for the tables created by the schema migration, and the seed populates `games` in the shape the client expects.

5. Go to **Authentication → Providers** and enable **Anonymous sign-ins**.

Visitors never see a login screen. Sign-in happens silently and lazily, only when a visitor likes a game or submits a form. Anonymous users are real auth users with the `authenticated` role; they can be rate-limited, and their submissions are tied to their user ID.

Recommended auth settings:

- Keep **Anonymous sign-ins** enabled.
- Disable **email signups** unless you actually need them (not required by this site).
- Configure **Auth rate limits** to match your expected traffic; these complement the database submission rate limit.
- **Do not enable Auth CAPTCHA** unless you have implemented Cloudflare Turnstile in the client. CAPTCHA blocks `signInAnonymously` when no `captchaToken` is supplied, so turning it on without client support breaks liking and submissions entirely.

## Security model

- The **publishable key** in `supabase-config.js` is public by design and safe to ship to the browser. It identifies the project; it does not grant access by itself. **RLS is the security boundary.**
- **Never** put a service-role key, secret key, or database password in any repository file — including this one. Those credentials bypass RLS and must stay in the Supabase Dashboard or a secret manager.
- There are **no public update or delete policies** on submissions. Status changes are an admin action performed in Supabase Studio; the public site cannot alter them.
- The public can read **published games** and **aggregate like counts** only. Submission tables are **select-own**: a visitor can read only the rows they created.
- Likes are written **only** through the `toggle_game_like(text)` RPC. Direct writes to `likes` are not granted. The `(game_id, user_id)` composite primary key enforces one like per visitor per game.

## Admin workflow

There is **no admin UI in the public site**. To moderate:

1. Open **Table Editor** in Supabase Studio.
2. Review rows in `feedback`, `feature_requests`, `bug_reports`, and `item_requests`.
3. Update the `status` field on each row (for example `new` → `reviewing` → `resolved`/`closed`). Each table has a `status` check constraint defining valid values; `updated_at` is maintained automatically by trigger.

The service role bypasses RLS, so Studio admin access is not constrained by the public policies. Games can be managed the same way: add or edit rows in `games` and set `is_published` to control visibility on the site. To put a new game on the page, also add its card in `index.html` with a like button whose `data-like` value matches the game's `slug` exactly (and keep `seed.sql` in sync if you want the seed to recreate it).

## Spam and abuse notes

Multiple layers discourage abuse, none of which require a login prompt:

- **Database rate-limit trigger** (`001_schema.sql`): at most **5 submissions per 10 minutes** and **20 per 24 hours**, per user, per submission table. Exceeding a limit surfaces a friendly message in the form.
- **Client honeypot** and a **3-second form gate** in `supabase-app.js` reduce accidental double submits and naive bot spam.
- **Anonymous-auth rate limits** in Supabase Auth (recommended in the auth settings above).

Optional stronger protection:

- Enable **Cloudflare Turnstile** via **Supabase Auth CAPTCHA** and pass the `captchaToken` into `signInAnonymously`. If you enable CAPTCHA, the client must be updated with your site key and token flow, or all anonymous sign-ins will fail. See `supabase-app.js` for where sign-in occurs.

Known limitation:

- Clearing browser storage (or using a private window) creates a **new anonymous visitor**. A determined user can therefore like a game again. This is inherent to anonymous auth without fingerprinting or a real login; the rate limits and composite key prevent duplicate likes from the same auth user, not from a brand-new one.

## Verification checklist

After setup, verify on a deployed or locally served site as a signed-out visitor:

- [ ] Games load and like counts show (not `—`).
- [ ] The first like creates an anonymous session with **no login prompt**.
- [ ] Liking toggles on/off and the count updates immediately.
- [ ] Each game card's **Feedback** button opens the chooser, preselects that game, and lands on the right tab.
- [ ] Each of the four forms submits successfully and the row appears in Studio.
- [ ] A **sixth submission within 10 minutes** is rejected with a friendly message.
- [ ] Direct table reads of other visitors' submissions return **no rows** (RLS select-own).
- [ ] The GitHub Pages deploy still works; existing game links, filters, theme, and layout are unchanged.

## GitHub Pages notes

- The site is **static with no build step**. The Supabase CDN script is loaded with `defer` alongside `supabase-config.js` and `supabase-app.js`.
- GitHub Pages publishes the **repository root**, so these SQL files are publicly readable. They contain **no secrets** — the security boundary is RLS, not file visibility.
- If Supabase is unavailable, the games remain playable: likes and submissions degrade gracefully (counts may show `—` and forms report an error) without breaking the rest of the page.

## Troubleshooting

- **SQL Editor truncates a long paste** → use the pre-compacted copies in `compact/` (`001_schema.sql`, `002_security.sql`, `seed.sql`). They contain the same statements with one statement per line, so each file fits under the ~100-line paste limit some editors impose. Run them in the same order.
- **"Anonymous sign-ins are disabled"** → enable **Authentication → Providers → Anonymous sign-ins**.
- **RPC not found** (e.g. `get_game_like_summary` / `toggle_game_like`) → rerun `migrations/002_security.sql`, or wait briefly for the PostgREST schema reload to complete.
- **Permission denied** → check the grants and RLS policies in `002_security.sql`, and confirm the request is made by an authenticated (anonymous) user rather than `anon` where `authenticated` is required.
- **Like counts show `—`** → check the `get_game_like_summary()` RPC in the SQL Editor, then inspect the browser network/console for failed Supabase requests.

# Stallion Fresh

A bilingual (Dhivehi + English) online shop with bank-slip payments and a role-based admin backend.

- **Framework:** Next.js 15 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS
- **Database / auth / files:** Supabase (Postgres + Row Level Security, Auth, Storage)
- **Hosting:** Vercel
- **Payments:** none in v1. Customers transfer to your bank account and upload the receipt; staff verify it by hand.

The product requirements are in the PRD document you approved. This README covers running, deploying and operating the code.

## What is in the box

| Area | What you get |
| --- | --- |
| Storefront | Home, catalog with search / filters / sort / pagination (URL-based), product pages with variants and stock, cart, guest checkout, optional customer accounts, order tracking, bank-slip upload, printable GST invoice. Dhivehi (right-to-left) and English. |
| Orders | Pending → Slip Uploaded → Approved → Delivered, or Rejected. Stock is reserved when an order is placed, released on rejection or expiry, deducted on delivery. Unpaid orders expire automatically. Every status change is recorded. |
| Images | Compressed in the browser before upload. Product photos: 3 renditions (400 / 800 / 1600 px) at high quality. Bank slips: one smaller rendition. EXIF/GPS is stripped. File type is verified from content on the server. |
| Admin (`/admin`) | Dashboard (revenue, orders, average order value, top products, low stock), products / variants / categories / images, orders (review slips, approve, reject, request a new slip, deliver, CSV export, print), users and roles, shop settings and delivery fees, audit log. |
| Roles | Super Admin, Product Manager, Order Manager, Viewer. Enforced in the database, not only in the UI. |
| Security | See [Security](#security). |
| Operations | Nightly backup + maintenance workflow, CI, Dependabot. |

## Quick start (local)

Requirements: Node 20+ and a Supabase project (the free plan is fine).

```bash
npm install
cp .env.example .env.local        # then fill it in (see "Environment variables")
```

1. **Create the database.** In the Supabase dashboard open **SQL Editor** and run, in order, every file in `supabase/migrations/` (`0001` to `0006`). Optionally run `supabase/seed.sql` for demo data (3 delivery zones, 2 categories, 1 product).
2. **Enable pg_cron** (Dashboard → Database → Extensions) so unpaid orders expire every 30 minutes. If you skip this, the nightly GitHub workflow still expires them once a day. If `0004` printed a notice that pg_cron was unavailable, enable it and run the `cron.schedule(...)` line from that notice.
3. **Auth settings** (Dashboard → Authentication):
   - *Multi-Factor* → enable **TOTP**.
   - *URL Configuration* → set **Site URL** to your site URL and add `https://YOUR-DOMAIN/**` and `http://localhost:3000/**` to Redirect URLs.
   - *Email Templates* → point each link at the app. Replace the link in each template with:
     - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/account`
     - Invite user: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/admin/set-password`
     - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account`
   - *SMTP* → configure a real SMTP provider (for example Resend). Supabase's built-in email sender is for testing only and is heavily rate-limited, so invitations and sign-up confirmations will not be reliable without your own SMTP.
   - Set the email link expiry to the longest your plan allows (the PRD asks for 48 hours for staff invites).
4. **Create the first Super Admin** (one time; the script refuses to run if one already exists):
   ```bash
   npm run admin:create -- you@example.com "Your Name"
   ```
5. **Run it:** `npm run dev`, open `http://localhost:3000/admin/login`, sign in, and set up your authenticator app. Staff cannot reach the backend without two-factor authentication.
6. In **Admin → Settings**, enter your shop name, bank account details, GST rate and number, and add your delivery zones (atoll / island and fee). Customers cannot check out until at least one zone exists.

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key (safe in the browser; RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Server only.** Bypasses RLS. Never prefix with `NEXT_PUBLIC_`, never commit |
| `NEXT_PUBLIC_SITE_URL` | yes | Your public URL, used in emails |
| `TRACKING_SECRET` | yes | 32+ random characters (`openssl rand -base64 48`); signs guest order-tracking sessions |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | production | Cloudflare Turnstile CAPTCHA. If the secret is unset, CAPTCHA is skipped in development and **fails closed in production** |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | Order emails. Without them, emails are skipped |
| `VIBER_API_URL`, `VIBER_AUTH_TOKEN`, `VIBER_SENDER` | optional | See [Viber](#viber-notifications) |

## Deploying to Vercel

1. Push this folder to a **private** GitHub repository and import it in Vercel.
2. Add every environment variable above in Vercel → Settings → Environment Variables (use different values for Preview and Production).
3. Deploy.

> **Important: Vercel's free Hobby plan is for personal, non-commercial use only.** A live shop is commercial use, so run production on **Vercel Pro**. Hobby is fine for development and preview deployments.

### Nightly backup and maintenance

`.github/workflows/nightly.yml` runs every night. It expires overdue unpaid orders, deletes bank slips past the retention period, makes a database dump (kept 30 days as a private-repository artifact), and doubles as a keep-alive so the free Supabase project is not paused for inactivity. Add these **GitHub repository secrets**:

| Secret | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | same as above |
| `SUPABASE_SERVICE_ROLE_KEY` | same as above |
| `SUPABASE_DB_URL` | Database connection string. GitHub runners are IPv4-only, so use the **Session pooler** string from Supabase → Connect |

The free Supabase plan has no automatic backups. Test a restore before launch (`pg_restore`) and keep the dump somewhere outside the repository too.

## Roles

| Capability | Super Admin | Product Manager | Order Manager | Viewer |
| --- | :-: | :-: | :-: | :-: |
| Dashboard stats | ✓ |  | ✓ | ✓ |
| View products and stock | ✓ | ✓ | ✓ | ✓ |
| Manage products, variants, categories, images, stock | ✓ | ✓ |  |  |
| View orders and slips | ✓ |  | ✓ | ✓ |
| Approve / reject / deliver, edit order details | ✓ |  | ✓ |  |
| Export orders | ✓ |  | ✓ |  |
| Shop settings and delivery fees | ✓ |  |  |  |
| Invite staff, change roles, deactivate | ✓ |  |  |  |
| Audit log | ✓ |  |  |  |

The same map lives in two places that must stay in sync: `src/lib/rbac.ts` (UI) and the seed in `supabase/migrations/0004_storage_cron_seed.sql` (the database, which is the real enforcement). The system always keeps at least one active Super Admin.

## Security

- **Row Level Security on every table**, deny by default. `has_perm()` requires an active staff profile, the role's permission, **and** a two-factor (aal2) session, so a stolen password alone gets nothing.
- **Privileged operations are database functions** (`place_order`, status changes, stock adjustments, dashboard stats). Internal ones are executable only by the server's service role.
- **Prices, totals, delivery fees and stock are always computed in the database.** Nothing financial is trusted from the browser.
- Stock reservation uses row locks inside one transaction, so two buyers cannot take the last unit. Checkout has an idempotency key (double-click safe) and a limit of 3 open unpaid orders per phone or email.
- **Bank slips** live in a private bucket with no public policies. Staff see them through short-lived signed links created server-side after a permission check.
- Guest order access needs a secret tracking token (stored hashed) or a short-lived signed session after an order-number + phone/email check, with rate limiting. Order numbers alone reveal nothing.
- **Headers:** CSP with per-request nonce, HSTS, `X-Content-Type-Options`, `frame-ancestors none`, Referrer-Policy, Permissions-Policy.
- Staff sessions idle out after 30 minutes and end after 12 hours. Deactivating a staff member ends their sessions immediately.
- Passwords need 12+ characters and are checked against known-breached passwords (k-anonymity, no password leaves the server).
- Rate limiting (stored in Postgres) on checkout, tracking, sign-in and uploads. CAPTCHA via Turnstile.
- Append-only audit log for staff actions. Server-side validation with Zod everywhere.

## Viber notifications

`src/lib/notify.ts` sends email (Resend) and posts Viber messages to a generic HTTP endpoint (`VIBER_API_URL`) with a bearer token. Viber has no free direct messaging API for shops, so you need a Viber business messaging provider; adapt the request body in `sendViber()` to your provider's format. Until configured, Viber messages are skipped and email still works. A notification failure never blocks checkout or an admin action.

## Project layout

```
src/app/                 pages and route handlers (storefront, /admin, /track, /auth)
src/actions/             server actions (checkout, slips, tracking, auth, admin-*)
src/lib/                 security, rbac, validation, money, notify, supabase clients, image compression
src/i18n/                English and Dhivehi strings
supabase/migrations/     schema, functions, RLS, storage, cron, seed roles
scripts/                 create-super-admin.mjs, maintenance.mjs
tests/                   unit tests (vitest)
.github/workflows/       CI and the nightly job
```

## Testing

```bash
npm run typecheck
npm test
npm run build
```

## Before you go live

- [ ] Production runs on Vercel Pro.
- [ ] Have a native speaker proofread `src/i18n/dv.ts` and your product text.
- [ ] Custom SMTP configured and the three email templates updated.
- [ ] Turnstile keys set in production.
- [ ] A restore from the nightly backup has been tried once.
- [ ] Place a test order end to end: guest checkout → slip upload → approve → deliver, then repeat with a reject.
- [ ] Try every role against the matrix above, with and without two-factor.
- [ ] Review the privacy policy and terms pages for your business (the templates are placeholders, not legal advice).
- [ ] Watch free-tier limits: Supabase file storage (1 GB) is the first one a photo-heavy shop reaches.

## Known limitations (v1)

- One role per staff member.
- Order items and prices cannot be edited after placement; reject and re-order instead.
- No automatic payment matching: staff compare each slip with the bank statement.
- Dhivehi text is machine-drafted and needs a human review.
- Approved orders can still be cancelled (Order Manager → "Cancel order", note required); stock is released.
- Order tables are staff-only at the database level. Customers and guests see orders only through the server (tracking link, signed per-order cookie, or their account).
- Stock is reserved when an order is placed, so someone could hold stock with unpaid orders. Mitigations: rate limits, a cap on open orders per phone, and automatic expiry after the payment window.
- Fonts (Noto Sans Thaana, via `next/font/google`) are downloaded at build time. If the build cannot reach Google Fonts, swap in a self-hosted font.
- This project was written without running `npm install`, `next build` or `tsc` in the authoring environment. Run `npm install && npm run typecheck && npm run build` first and fix anything they report.

# Decisions

Short records of choices that differ from, or refine, the original brief.

## 1. Own session handling instead of Auth.js (Phase 1)

The brief suggests Auth.js with the credentials provider and database sessions. Auth.js does not
support database sessions with the credentials provider (it forces JWT sessions), and v5 is
still a beta. We also needed custom behaviour anyway: lockout, a forced password change at first
sign-in, a 30-minute idle timeout, and ending sessions immediately when a role changes or an
account is turned off.

So we keep a small session layer (`src/server/auth/`). It uses a random 256-bit token in an
httpOnly cookie, stores only the token's SHA-256 hash in the `Session` table, and checks idle and
absolute expiry on every request. This matches what the brief asks for ("database sessions") and
is fully covered by tests.

## 2. Next.js 15.5 and Prisma 6

At build time the newest majors were Next.js 16 and a Prisma 8 release candidate. We pinned the
latest patch releases of Next.js 15.5 and Prisma 6.19, which are mature and widely deployed.
They can be upgraded later in a dedicated change. Every dependency version is pinned exactly.

## 3. Hand-written shadcn/ui components

The shadcn registry wasn't reachable from the build environment, so the components in
`src/components/ui` are written in the shadcn style on top of `radix-ui` primitives. They are
plain source files that we own and can change, exactly as shadcn intends.

## 4. Native `<select>` for simple choices

For non-technical users and phones, the browser's own dropdown is the most familiar and
accessible option. Custom listboxes are kept for cases that need search.

## 5. Temporary passwords for new accounts

When an Admin creates an account, Propfolio shows a one-time temporary password (once) for the
Admin to hand over. The user must replace it at first sign-in (brief §2). The password is never
emailed. "Reset password" emails a single-use link, as the brief asks.

## 6. `SameSite=Lax` session cookie

`Strict` would make links in reminder emails open the sign-in page even for signed-in users.
`Lax` keeps those links working. Cross-site form posts are still blocked by Origin checks on
every state-changing request.

## 7. Showing the "locked" message

When an account is locked, the sign-in page says so and tells the user when to try again. This
reveals that the account exists, but only after 5 wrong attempts. For an internal staff tool,
clear guidance matters more than hiding which emails have accounts. Unknown emails and single
wrong passwords still get the same generic message.

## 8. Data retention period and privacy notice (Phase 2)

The product owner asked us to decide these without waiting for a privacy officer, as long as
they meet the minimum requirements of the Data Privacy Act (RA 10173).

- **Retention: 10 years after a tenant's last lease ends.** The DPA (Sec. 11(e)) allows
  personal data to be kept only as long as needed for its purpose, for legal claims, or as the
  law requires. Actions on written contracts can be filed for up to 10 years (Civil Code,
  Art. 1144), and tax rules also require accounting records to be kept for years. After the
  period, personal fields are anonymised and financial totals are kept (Phase 6 adds the
  screen for this). Admins can change the period in Settings → Privacy.
- **Privacy notice:** the standard wording (Settings → Privacy) covers what the DPA's right to
  be informed requires (Sec. 16(b), Sec. 18): who collects the data, what is collected, why,
  the legal basis (Sec. 12(b), (c), (f)), who receives it, how long it is kept, how it is
  protected, the data subject's rights and how to use them, the privacy officer's contact, and
  the right to complain to the National Privacy Commission. It is shown, and can be printed,
  whenever a tenant is added. The acknowledgement date and method are recorded.
- The company name, privacy officer and retention period are filled into the notice
  automatically. **Action for Admins:** enter the real privacy officer's name and email (the
  Home checklist reminds you). Having a lawyer read the wording later is good practice, but it
  doesn't block anything.

## 9. Personal data is not copied into the audit log

The audit log is append-only, so it can never be anonymised later. For tenant fields that are
personal data (names, TIN, contact details, address, notes), the log records _which_ fields
changed and who changed them, not the values. Non-personal changes (dates, rent, statuses) keep
full before/after values.

## 10. Extra lease status: "Starts soon" (UPCOMING)

A lease whose start date is in the future (often a renewal) shows "Starts soon" instead of
"Active", because the brief's status list had nothing for this case and "Active" would mislead.

## 11. Lease drafts are kept on the server

The wizard autosaves to a `LeaseDraft` row per user instead of browser storage, so tenant details
typed into a half-finished lease don't stay on shared office computers. Drafts not touched
for 30 days are deleted by the worker.

## 12. "Fixed amount on dates" escalation

This is a list of dates and the new monthly rent from each date ("From 1 Jan 2028, rent is
₱55,000"). Staff find a new amount easier to check against the contract than an increment.

## 13. Overlapping leases are blocked by the database too

Besides the friendly check in the service, a PostgreSQL exclusion constraint (`btree_gist`) makes
overlapping, non-archived leases on the same unit impossible, even under concurrent saves.
Tenant search uses `pg_trgm`. Both extensions are available on managed Postgres services
(AWS RDS, Google Cloud SQL, Azure).

## 14. Dates in forms

Date fields use the browser's own date picker (best on phones) and repeat the chosen date in
words underneath ("Friday, 23 Oct 2026"), so day and month can't be confused. A fully custom
picker can be added in Phase 7 if users still find it confusing.

## 15. Calendar contents (Phase 3)

- Reminder events show the lead-time reminders ("90 days before the end"), not the weekly or
  daily repeats after them, which would crowd the month view. The lease's Reminders tab lists
  everything.
- Rent due events show the due date only. Amounts are on the lease's Payments tab.
- Property Management sees only lease start and end events, with the tenant's display name. The
  server never sends them references, rent or lease ids.
- The calendar loads its events from `/api/v1/calendar` each time it opens and when the browser
  tab regains focus, so an edit in the grid shows up there without reloading the page.
- Phones open the calendar in the List view, which reads better on a small screen.

## 16. Leases grid (Phase 3)

- In-line edits: remarks, rent due day and contact person. The contact person belongs to the
  tenant, so editing it in one row updates every lease of that tenant. Dates, rent, unit and
  tenant still go through the full form with its confirmation step.
- Undo after an in-line edit is simply another edit back to the old value, so it is audited too.
- Column layout (shown/hidden, order, group by building) is saved on the server per user, so it
  follows people between computers. Saved layouts are repaired automatically if columns change.
- "Balance due" shows what is due now (overdue amounts in red with an icon); the "Overdue" chip
  shows only leases with overdue rent.
- Exports (Excel or CSV) use the grid's current filters and visible columns, or only the selected
  rows. Every export is written to the audit log. In CSV, values starting with `=`, `+`, `-` or `@`
  are prefixed with an apostrophe so spreadsheet programs can't run them as formulas.
- Bulk actions are limited to export and archive, as the brief asks. A bulk archive reports any
  lease it couldn't archive instead of stopping silently.

## 17. Reminder engine (Phase 4)

- Reminder dates are stored per lease (`ReminderEvent`) instead of being worked out only at send
  time, so the Reminders tab shows exactly what will be and was sent, and failures can be retried.
  Only future PENDING rows are ever recalculated.
- The daily email lists **leases**, not individual reminders: one line per lease, with the most
  relevant reason ("30-day reminder before the lease ends", "The lease ended 9 days ago and
  hasn't been renewed or marked as handled").
- Missed reminders (failed sends, or the worker was down) are caught up for up to **7 days**. Older
  ones are not sent, to avoid a confusing flood after a long outage.
- A failed reminder for a lease that has since been renewed, ended or handled is marked "Not
  needed" instead of being retried.
- "Mark as handled" can be undone; reminders then resume from today. Both actions are audited.
- Error messages shown to Admins have email addresses removed.
- The email can include a short "overdue payments" section (Settings → Reminder emails). Overdue
  amounts alone never trigger an email; they ride along with the day's lease reminders.

## 18. Billing rules (Phase 5)

- **Charges are stored, not worked out on the fly.** Every rent month, the deposit and the
  advance rent is a `Charge` row, so payments can point at exactly what they paid and the history
  never shifts when terms change.
- **Months run from the start date** (a lease starting 15 Mar has periods 15 Mar–14 Apr, …). The
  due date is the first date on or after the period start whose day is the rent due day (day 31
  falls on the month's last day in short months). A short final period is **prorated by days**.
- **Deposit and advance rent are separate charges** due on the start date, rather than being
  folded into the first months. The advance is shown as owed and paid like any other charge; how it
  is used up at the end of the lease is a business decision we left to staff (add a charge or void
  one, with a reason).
- **Percentage increases compound**, rounded to the centavo at each step (5 % on ₱50,000 →
  ₱52,500.00 → ₱55,125.00). Fixed-amount steps apply from the first month starting on or after the
  date given.
- **Oldest first by default**, with a manual split allowed. Over-payments become credit instead of
  being forced onto future months, so staff decide when credit is used.
- **Terms changes never touch the past.** Only charges that are not yet due and have nothing paid
  against them are recalculated; the rest are kept and shown on the confirmation screen with the
  amount the new terms would give, so staff can adjust with a charge if needed.
- **Payment acknowledgements are not official receipts.** BIR-registered official receipts and
  invoices are outside Propfolio's scope; the printout says so clearly.
- **Aging buckets** use the oldest unpaid due date of each charge: 1–30, 31–60, 61–90 and 90+
  days late.

## 19. Documents (Phase 6)

- The file type is checked from the file's first bytes (PDF, JPG, PNG, DOCX), not its name or the
  browser's claim. Names are cleaned and stored, but files are saved under random names.
- **Storage:** a private folder on the server for now (`STORAGE_DRIVER=local`), or a private S3
  bucket with server-side encryption (`s3`), as the brief plans for production. Local files are
  served by our own route with a 5-minute HMAC-signed link and a signed-in check; S3 files with a
  5-minute pre-signed URL. Either way, every open is permission-checked and audited first.
- File names can contain personal data, so the audit log records only the document id, type and size.
- Malware scanning isn't in the brief and isn't included. Uploads are limited to four document
  types checked by content. A scanner (e.g. ClamAV) can be added before production if IT wants one.

## 20. Anonymising a tenant (Phase 6)

- Allowed only when the tenant has no current or future lease, with a reason and the name typed to
  confirm. Personal fields become placeholders ("Anonymised tenant 3F9A21"); lease remarks, early-end
  reasons, "handled" notes and payment notes are cleared because they may name people; uploaded
  files are deleted. Amounts, dates, lease and payment numbers stay, so totals and reports are
  unchanged.
- The retention period runs from the end of the tenant's last lease, or from archiving if that is
  later. The retention screen anonymises; nothing is hard-deleted, so the money records stay whole.

## 21. On-screen Guide (Phase 6)

- Two parts, no separate manual: a **welcome tour** at first sign-in (5–8 steps by role,
  skippable, replayable from the account menu) and a **Guide** button that shows numbered notes on
  the current page's main buttons, with a panel explaining each in a sentence.
- Built in-house rather than with a tour library, to keep it accessible (keyboard, screen readers,
  reduced motion) and to show Viewers only what they can use. Whether the tour was seen and whether
  the Guide is on are saved per person on the server, so it follows them between computers.

## 22. Test (UAT) server (Phase 6)

- A single DigitalOcean droplet in Singapore running the same Docker images, with Caddy for HTTPS.
  Without a company domain it uses a free `<ip>.sslip.io` address, which still gets a real
  certificate. Emails go through Brevo's free plan.
- `UAT_MODE=true` shows a "Test version — made-up data" banner and a **Send feedback** button.
  Feedback stores the page path without its query string (searches can contain names).
- Emails to demo addresses (`.test`, `example.com`) are skipped on hosted servers
  (`MAIL_SKIP_TEST_DOMAINS`).
- Production will move the database and files to managed, encrypted services (Phase 7).

## 23. Task tours, adding many units, and click feedback (UAT round 1)

- **Task tours** for adding a lease, a tenant, a building and units, and reports. Each starts
  once per person, the first time they open that page, then lives behind "Show me how". They
  never start before the welcome tour is done, and only one tour shows at a time.
- **Adding many units at once:** Admins type a list or ranges ("101 to 120", "G-01 to G-12",
  "101-120"); numbers the building already has are skipped and reported, not duplicated. At most
  300 per batch. Adding units stays Admin-only; the Units page now says so to Leasing Staff and
  gives Admins an obvious "Add a building or units" button.
- **Click feedback:** every link click immediately shows a progress bar and "Opening…", so a slow
  server never looks like a dead button. We tried Next.js loading screens first, but they stream
  pages in pieces and a click during start-up could be lost, so we didn't use them.
- **Not found:** unknown or malformed ids on lease, tenant, payment and unit pages show a
  friendly "We couldn't find that" page with HTTP 404, instead of an error (found by the QA robot).
- The leases grid now saves a column change even if you leave the page within the 0.6-second
  save delay.

## 24. Separate customer accounts (public launch, Phase 1)

- **Two locks.** The Prisma client is extended (`src/server/db.ts`): every query on an
  account-owned table gets `accountId = <current account>` added, and runs in a transaction that
  sets `app.account_id` and switches to the role `propfolio_tenant` (`SET LOCAL ROLE`), so
  Postgres row-level security also applies. The app keeps one database login (the tables'
  owner, used by migrations and the worker's account loop); customer work never runs as it.
- **Where the account comes from:** the session (server actions and API routes look it up once
  per request; pages use the memoised session). Sign-in, password resets, the platform admin and
  the worker's loop say so explicitly (`asSystem`, `runInAccount`). No account → error.
- **New rows** take their account from the transaction (`DEFAULT current_account_id()`), and the
  policies refuse rows for any other account. Inside `db.$transaction(async (tx) => …)` code must
  use `tx`; the array form of `$transaction` is refused for customer data, because those queries
  are built before the account can be set.
- **New tables** get the tenant role's privileges by default but stay invisible until their
  migration enables row-level security with a policy: add one for every account-owned table.
- **People:** `User` is the sign-in (email, password, lockout); `Membership` holds the role and
  "turned off" per account. One person can belong to several accounts (owner's answer, 2 Nov
  2026); a session works in one account, the most recently used. Switching accounts in the app
  comes with teams (launch Phase 6). An Admin can't change the name or email of someone who also
  belongs to another account.
- **Owner** role: one per account (database-enforced), all Admin permissions, can't be turned
  off or have its role changed, and isn't a role Admins can hand out. The migration made the
  longest-standing active Admin the Owner.
- **Per account:** settings (company name now lives on the account; new company address appears
  in the privacy notice, which names the lessor as personal information controller, never
  Propfolio), lease/payment numbers, building codes and unit type names, drafts, saved layouts,
  feedback and the daily reminder email.
- **Migration** `20261102120000_accounts` moves existing data into Account #1
  (`00000000-0000-7000-8000-000000000001`) and signs everyone out. It was rehearsed on a copy of
  the demo data: forward, back (`prisma/rollback/20261102120000_accounts.down.sql`) and forward
  again, with identical row counts and money totals each time.
- **Suspended accounts:** nobody can sign in (with a "your company's account is paused"
  message), open sessions end, and the worker skips them. Nothing is deleted.
- **Platform admin:** separate people, sessions and cookie (`SameSite=Strict`), no membership in
  any account. Password (12+ characters) plus a time-based code (RFC 6238, own implementation
  with the RFC's test vectors; codes can't be reused); authenticator secrets are encrypted with
  a key derived from `APP_SECRET`. Created from the command line with a one-time 24-hour link.
  Its actions are audited with no account (customers don't see them in their own log).
- **Plan fields** (`plan`, `trialEndsAt`, `paidUntil`) exist so the platform admin can work with
  them; what each plan allows comes in launch Phase 3 (plans, limits and trial).

## 25. Security hardening (public launch, Phase 2)

- **Two-step sign-in (TOTP)** for customers: required for Owners and Admins, optional for
  others. Required people are sent to `/setup-two-step` (outside the app layout, like the
  password change) before anything else; `twoStepGraceUntil` lets new sign-ups wait (Phase 3).
  Codes come after the password on a separate screen, within 5 minutes and 5 tries, and count
  towards the lockout. Ten recovery codes, keyed with `APP_SECRET` (a stolen database alone
  can't test guesses). "Don't ask again on this device for 30 days" is opt-in, and ends on a
  password change/reset or an Admin reset. Admins can reset it only for people who belong to
  their account alone; someone in several accounts asks Propfolio.
- **Rate limits** in a database table (fixed windows, SHA-256 keys), so they survive restarts and
  several app processes; limits sized for an office sharing one IP address. Requests with no
  known IP (local development) aren't limited.
- **Passwords:** new ones need 12+ characters; existing shorter ones keep working until changed.
  The breached-password check sends only a 5-character hash prefix and **fails open** (a
  service outage must not stop people changing a compromised password).
- **Virus scanning** with ClamAV, **fails closed** (uploads are refused while the scanner is
  down). Off on the test server, whose 2 GB of memory can't hold ClamAV; switch on with a 4 GB
  server (owner's decision, ≈ US$12/month more).
- **Error tracking:** Sentry's envelope format, built by hand instead of the SDK, so that exactly
  the error type and stack frames leave the server. Optional (`SENTRY_DSN`).
- **Backups** encrypted with `age` to a public key; the private key never touches the server.
  Off-site storage is any S3-compatible provider (Backblaze B2's free tier suggested), 30 days.
  Restore rehearsed end to end on 3 Nov 2026.
- **Encryption at rest:** DigitalOcean states it for Volumes and Managed Databases, not for a
  droplet's own disk, so the database and documents should move to an encrypted Volume
  (≈ US$1/month) or a Managed Database before real data.
- **Dependencies:** 30 audit findings fixed by upgrades and overrides; 2 accepted (see the
  security summary). Next.js 16 is a separate upgrade.
- **Staging:** the current test server is the staging environment; production will be a separate
  server with its own secrets, set up before real data.

## 26. Plans, limits and the trial (public launch, Phase 3)

Confirmed by the owner on 4 Nov 2026: Premium ₱3,500 a month; Pro up to 50 units, Premium up to
200 (above that, "contact us"); Premium includes 5 users; no extra seats for now.

- **One configuration place:** `src/domain/plans/plans.ts` holds prices, unit and user limits,
  the 30-day trial, the reminder days (7 and 1), which plan each feature needs, and the plan
  comparison text. Nothing else hard-codes them.
- **Which plan is in force** (`effectivePlan`): a running trial gives Premium; otherwise a paid
  period (`paidUntil` today or later) gives the chosen plan; if a trial or paid period was set
  and has ended, the account is on **Free**. With **neither date set**, the chosen plan applies
  with no end date. That keeps the first customer (created by the accounts migration as Premium,
  with no dates) on Premium, so nobody is downgraded by this change.
- **Checked on the server like roles.** The session reads the account's plan and unit count on
  every request; `requirePageUser`, `requireActor` and `assertCan` check role AND plan in one
  place. A page the plan doesn't include sends people to `/plan/locked` ("Available on Pro", with
  Upgrade); an action or API call answers 403 `PLAN_LIMIT` with a plain message. Buttons use
  `canDo`, the same check. Locked menu items stay visible with a lock.
- **Features by permission:** payments and reports → Pro; users (more than one), document
  upload and the audit log screen → Premium. Viewing documents stays on every plan, so files
  stay viewable after a downgrade. A record's own History tab stays on every plan.
- **Custom reminder lead times (Pro):** Free can't save its own lead times; switching back to the
  standard ones is always allowed. Lead times saved during a trial **keep working** after a
  downgrade (nothing is deleted or silently changed); they just can't be edited.
- **Read-only:** an account over its plan's unit limit (Free 3, Pro 50, Premium 200) can look,
  export and use the privacy tools, and **archive units** to get back within the limit; anything
  else that changes data is refused. Viewing pages under Settings stays open. Applies to every
  plan, not only Free (e.g. a 120-unit trial account that then pays for Pro).
- **Unit and user limits** are counted inside the transaction under a per-account advisory lock,
  so two people adding the last unit at once can't both succeed. Restoring an archived unit and
  turning a person back on count too.
- **Extra users after a downgrade** are paused, not deleted: the Owner always signs in, plus the
  longest-standing other active members up to the limit. The others see "Your company's plan
  doesn't include your sign-in right now…" and their open sessions end. Upgrading restores them.
  Password reset links aren't sent to paused people. The platform admin pages flag an account
  that is over its user limit.
- **Trial reminders:** a daily 09:00 Manila worker job emails the Owner and Admins 7 days and 1
  day before the trial's last day. `TrialReminder` records each (trial end, lead time), so each is
  sent once; a failed send is released and retried. A missed day catches up, and the 7-day email
  is never sent late on top of the 1-day one. Propfolio's own table: not reachable from customer
  work. Reversible: `prisma/rollback/20261104090000_trial_reminders.down.sql` (rehearsed:
  forward, back, forward).
- **Upgrading** until PayMongo (Phase 5): the Plan page shows the plans and, for the Owner, an
  "Email us" button (`SUPPORT_EMAIL`); the platform admin then records the bank transfer or
  **changes the plan** (new, audited, with a reason). Changing the plan replaces any trial; a
  recorded paid-until day still governs.

## 27. Self-serve sign-up and onboarding (public launch, Phase 4)

- **No half-made accounts.** "Start free" keeps the sign-up in `PendingSignUp` (hashes only)
  until the 6-digit code is typed on the same screen; only then are the account, its Owner, the
  30-day Premium trial (to the end of the Manila day), the standard unit types, privacy-contact
  defaults and the legal acceptances created, in one transaction. Codes: 15 minutes, 5 wrong
  tries, a new code at most once a minute and 5 per sign-up; HMAC with `APP_SECRET`; never in
  an email subject (subjects appear in mail logs). A second click can't create two accounts.
- **"That email already has an account. Sign in instead?"**, as the brief asks, although it tells
  a visitor that an email is registered; sign-ups are rate-limited per IP (10 an hour).
- **Google** (OpenID Connect, code flow with PKCE, state and nonce) with no new library: the ID
  token comes straight from Google's token endpoint over TLS with our client secret, so its
  claims are checked (issuer, audience, expiry, nonce, verified email) rather than its signature,
  as the spec allows. An email that already has an account signs into it and is linked; an
  account linked to another Google account isn't taken over; two-step sign-in and lockout still
  apply. Someone new gives the company name and ticks the box on one more screen. Off until
  `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are set. Error codes, never text, go in the address.
- **Bot check:** Cloudflare Turnstile, invisible to most people, off until both keys are set. A
  rejected token is refused; if Cloudflare can't be reached the sign-up is allowed (and logged).
- **Legal documents** are versioned in `src/domain/legal/documents.ts` (change a `version` to
  publish). Each acceptance (person, document, version, time, IP) is kept; anyone missing a
  current version sees "We've updated our terms" before any page. Existing people are asked once
  after this release. The pages at `/legal/*` are public placeholders "[LAWYER TO SUPPLY]".
- **Keep me signed in** (sign-in screen, also through the code step and Google): the session
  lasts 30 days with no idle timeout, except Owners and Admins while the account's setting
  "Sign Owners and Admins out after 30 minutes without activity" (Settings → General, on by
  default) is on. Without it, sessions are as before (30 idle minutes, 12 hours).
- **Two-step sign-in** for new Owners is the last onboarding step, required after 14 days.
- **Onboarding** (Home, Owners and Admins): first building → Excel import or units → a lease →
  its first reminder → two-step sign-in. The welcome tour and Guide stay.
- **Excel import** (Settings → Import from Excel): a template (Read me + Buildings, Units, Tenants,
  Leases). The whole file is checked first with the forms' own rules plus duplicates, references
  between sheets and to existing records, overlapping leases and the plan's unit limit, and every
  problem is listed by sheet and row. Nothing is saved unless all of it is right. Saving uses the
  normal services (rent schedules, reminders, lease numbers, audit). The database layer can't
  wrap many services in one transaction, so if a save still fails part-way (a race), what the
  import created is archived again and the person is told nothing was kept. 2 MB, 1,000 rows per
  sheet.
- **Sign-up funnel** (`FunnelEvent`, counts only): started, verified, first unit, first lease, shown
  on the platform admin's Accounts page for the last 30 days.
- Migration `20261107090000_self_serve_sign_up`, reversible (rehearsed forward, back, forward).

## 28. Subscriptions and payments (public launch, Phase 5)

PayMongo isn't accepting new merchants yet, so everything is built and tested except the PayMongo
adapter itself.

- **Provider interface** (`src/server/subscription/providers/types.ts`): create a hosted
  checkout, request a renewal, verify and read a webhook. Connecting PayMongo (or Xendit) is one
  file implementing it, plus a line in `providers/index.ts`. Card details never reach Propfolio.
- **Demo provider** until then: a simulated hosted checkout inside the app ("Test payment: no real
  money moves") with buttons for card, GCash, Maya, a card whose next renewal fails, and a failed
  payment. Its messages are signed (key derived from `APP_SECRET`) and go through exactly the same
  webhook handling as a real provider's. **Refused on a production server that isn't the test
  site** (`NODE_ENV=production` without `UAT_MODE`), so nobody can "pay" with a pretend card;
  `PAYMENT_PROVIDER=none` hides online payment ("Email us" instead).
- **Payments drive the plan rules** (§26): a payment sets the account's plan and paid-until day,
  so access, limits and read-only need nothing new. Paying during the trial ends the trial and
  starts the paid month that day.
- **Checkouts** record the plan and amount on our side; a provider message only says "this
  payment was paid/failed", so a tampered message can't change what is granted. A checkout is
  claimed once (two deliveries racing can't both apply it).
- **Webhooks** (`/api/v1/subscription/webhook/<provider>`): signature checked (401 if wrong),
  every genuine message logged in `ProviderEvent` with what was done, and a repeated delivery is
  recognised by its event id and changes nothing.
- **States:** trialing, active, past due, cancelled (still paid up), free. Monthly periods run from
  the payment day to the day before the same date next month (31 Jan → 27 Feb; a period that
  starts at a month's end drifts to the shorter month's date, accepted for now).
- **Upgrade** (Pro → Premium) applies now and costs the difference for the days left
  (`upgradeCharge`); the period's end doesn't move. **Downgrade** waits for the period's end.
  **Cancel** keeps the plan to the period's end, then the account is on Free; "Keep this plan"
  undoes it until then.
- **Past due:** a failed renewal gives 7 days' grace (access continues: paid-until moves to the
  grace end), with emails on the failure and on grace days 3 and 6; then the subscription ends and
  the account is on Free under the §26 rules. Paying during the grace starts a new month that day.
- **Daily worker job** (07:00 Manila): renewals due, ending cancelled and unpaid subscriptions,
  grace reminders. Safe to run twice (one renewal request per period).
- **Emails** to the Owner: payment received, payment failed, plan changed (upgrade, downgrade
  scheduled), cancelled, moved to Free; the trial-ending emails exist since §26.
- **Payment records** (`SubscriptionInvoice`), numbered `PF-YYYY-NNNNNN` per year without gaps:
  number, date, customer name and address, plan, period, amount, method, provider reference.
  **Never labelled a BIR official invoice**; `src/server/subscription/invoicing.ts` is where
  BIR-compliant invoicing plugs in once the accountant decides. The Owner sees them on the Plan
  page; the platform admin's **Payments** page lists them and exports Excel for the bookkeeper
  (audited). Manual bank-transfer payments (platform admin) still set a paid-until day.
- **Billing is the Owner's** (new permission `billing.manage`, Owner only), allowed while
  read-only so an account over its limit can always upgrade.
- To connect PayMongo: implement `PaymentProvider` with its Checkout/Subscriptions API (hosted
  checkout for SUBSCRIBE/UPGRADE; for RENEWAL, map PayMongo's subscription invoice events to our
  RENEWAL checkout by the subscription's `providerRef`), verify `Paymongo-Signature` (HMAC-SHA256
  of `timestamp.body` with the webhook secret, rejecting old timestamps), add
  `PAYMENT_PROVIDER=paymongo` and the keys as secrets, then run the brief's ₱1,500 live test.

## 29. Teams (public launch, Phase 6)

- **Invitations** replace "Add user" with a temporary password: an Owner or Admin enters an email
  and a role; the person gets an email with a link that works for 7 days and once, and signs up
  themselves (name and own password, or Google with the invited email), accepting the legal
  documents. The link proves they can read that email, so no code step. Someone who already has a
  Propfolio sign-in (e.g. an outside accountant with another account) signs in and joins: one
  person, several accounts. Inviting the same email again replaces the old link; invitations can
  be withdrawn. The link is also shown to the inviter in case the email doesn't arrive.
- **Seats:** the plan's user limit (§26) counts active people **and open invitations**; the Users
  page shows "X of Y users". Joining checks the seat again (the plan may have changed).
- **Roles:** Owner, Admin, Leasing Staff, Property Management (read-only; also suits an outside
  accountant). Admins change roles and remove people ("Turn off account": the sign-in stops and
  the seat is freed; nothing is deleted, as everywhere in Propfolio).
- **Ownership transfer:** the Owner makes an active Admin the Owner and becomes an Admin, in one
  transaction (there is never a moment with no Owner or two). Both people's other sessions are
  signed out so they start again with their new role. Billing follows the Owner.
- **Audit:** invitations sent, withdrawn and accepted, role changes, turning off and on, and
  ownership transfers are all in the audit log.
- **Per-building access (not built, as asked):** add a `MembershipBuilding (membershipId,
buildingId)` table; a membership with no rows sees every building (today's behaviour), one with
  rows sees only those. Enforce it in the same two places as accounts: the database client's
  query filter (units, leases, tenants with a lease there, charges, payments, documents, reminders
  joined through the unit's building) and row-level security policies using a
  `current_building_ids()` setting next to `app.account_id`. Reports and exports then follow
  automatically; the Users page gets a building picker per person.

## 30. Public pages and launch readiness (public launch, Phases 7–8)

- **Public pages** (no sign-in, linked from the footer of the sign-in and sign-up pages): Pricing
  (built from the plan configuration, so it can't disagree with the app), Terms of Service,
  Privacy Policy, Data Processing Agreement, Refunds and cancellation, Contact.
- **Nothing that commits the business is invented.** How cancelling, downgrades, failed payments
  and the trial work is written out (it's how the product behaves); refund terms and the legal
  texts say "[LAWYER TO SUPPLY]"; business details (registered name, registration and TIN,
  address, phone, data-hosting location) live in `src/domain/legal/company.ts` and say
  "[TO SUPPLY …]" until filled in. The contact email is `SUPPORT_EMAIL`.
- **Launch readiness:** `docs/launch-checklist.md`, each item done, partly done or not done, with
  what is left and who does it. The phone walk-through is automated on a simulated Pixel 7.

## 31. The public website (11 Nov 2026)

- **"/" shows the website to signed-out visitors** (`src/proxy.ts` rewrites it to `/welcome`);
  signed-in people still get their dashboard at "/". Other app pages still send signed-out
  visitors to sign in.
- **Pages:** Home, Product, Pricing (with a plan picker built on the same limits the app enforces),
  Customers, Help centre (searchable FAQ), About, Security and privacy, Contact and Book a demo.
  All words live in `src/domain/marketing/content.ts`.
- **Placeholders are labelled on the page:** customer stories, the founder's story and team, and
  business details show "Placeholder" or "[TO SUPPLY …]" until real ones are given. The Security
  page lists only what Propfolio does today.
- **Book a demo** is stored in Propfolio (`DemoRequest`, platform admin only, removed after a
  year), emailed to `SUPPORT_EMAIL`, rate-limited to 5 an hour per address, with a hidden field
  to catch bots. A calendar booking link can replace or follow it later.
- Branding (teal, Inter) and the headline are drafts.

## 32. More website pages (11 Nov 2026)

- **For each kind of property** (`/for/residential`, `/for/commercial`, `/for/industrial`): the
  reminder lead times shown come from the app's own defaults, so they can't drift.
- **Propfolio vs Excel** (`/compare/excel`), **What's new** (`/whats-new`), **Guides and
  templates** (`/resources`, three guides). The guides are general information, not legal
  advice, and say so.
- **Free Excel lease tracker:** name and email first (stored as a `WebsiteLead`, news only if
  they tick the box), then the download. The file holds no customer data.
- **Partners** (`/partners`): an application form, emailed to `SUPPORT_EMAIL`. The reward is a
  placeholder until decided.
- **Status** (`/status`): live checks of the database and the daily reminder job, in words. It
  runs on the same server, so if the server is down the page is too: an outside status service
  (e.g. a free uptime monitor) is the next step.
- Partner applications and template requests are in the platform admin under "Partners and
  downloads", kept a year.

## 33. Xendit instead of PayMongo (18 Nov 2026)

PayMongo is still closed to new merchants, so payments go through **Xendit's Invoices API**
(`src/server/subscription/providers/xendit.ts`; turn on with `PAYMENT_PROVIDER=xendit`,
`XENDIT_SECRET_KEY`, `XENDIT_CALLBACK_TOKEN`).

- Each payment is a Xendit invoice paid on Xendit's own page (card, GCash, Maya and whatever is
  turned on in the Xendit dashboard). Propfolio never sees card details.
- **Renewals are pay-by-link**: Xendit doesn't charge a saved GCash/Maya account monthly by itself
  through invoices. On the renewal day Propfolio makes the next month's invoice, emails the Owner
  "Your payment for this month is ready", and the account keeps its plan for the 7-day grace
  period (reminders on days 3 and 6). "Pay now" reopens the same invoice. Unpaid after the grace
  period → Free, nothing deleted. An expired invoice sends no "payment failed" email.
- Webhooks: `/api/v1/subscription/webhook/xendit`, checked with the dashboard's verification
  token (`x-callback-token`, compared in constant time). Xendit sends no event id, so the invoice
  id + status identifies a delivery; "SETTLED" after "PAID" changes nothing.
- A message that was logged but not finished (server stopped half-way) is now finished when the
  provider retries, instead of being skipped as a duplicate. This applies to every provider.
- Later: automatic card renewals (Xendit's recurring API) can be added as a second provider mode.

## 34. The real server at propfolioph.com (18 Nov 2026)

`sudo bash deploy/setup.sh production` sets up a separate server: the domain is checked to point
at the server first, `UAT_MODE=false` (no test banner, demo payments refused), no demo data,
support email and Xendit keys asked for. `www.` redirects to the bare domain. Guide:
`docs/production-setup.md` (Namecheap DNS, Brevo domain authentication, platform admin,
off-site backups, UptimeRobot on `/api/health`).

## 35. Search engines, link previews and website statistics (18 Nov 2026)

- `sitemap.xml` and `robots.txt`; the real site may be indexed, the app's pages and the test site
  never. A preview image for shared links; structured data (prices) on the home page.
- **Statistics without personal data** (`WebsiteStat`): per Manila day, visits per website page
  and source ("Google", "Facebook", a site's host, "Direct"), and new accounts per landing page.
  Counted by the page itself (bots, app pages and over 300 an hour from one address are not).
  A first-visit cookie (`pf_landing`) holds only the landing page and source, so a later sign-up
  can be counted against it. No IP addresses or ids are stored; no outside service. Platform
  admin → Website. The Privacy Policy should mention this cookie (for the lawyer).

## 36. Closing an account: 90 days, then deletion (owner's decision 3, 18 Nov 2026)

- **Settings → Your data** (the Owner only): **Download all data** (one Excel file: buildings,
  units, tenants and leases in the import template's columns, plus charges, payments and the
  list of documents; audited) and **Close this account** (confirmed by typing the account's name).
- Closing signs everyone out, cancels the subscription (nothing more is charged, no refund of the
  current month), withdraws open invitations and stops reminder emails. Sign-in says the account
  is closed.
- **Reopen** for 90 days with the link in the closing email (one use), or by the platform admin.
  A week before the end, a reminder with a fresh link.
- **After 90 days** the daily `closed-accounts` job deletes the account's data: buildings, units,
  tenants, leases, charges, payments, documents (files too), settings, sessions, its audit log,
  and people who belong to no other account. The audit log stays append-only for everything
  else: the database lets only the system, naming the account in that transaction, delete that
  account's entries.
- **Kept:** the account row, renamed "Closed account", and Propfolio's own payment records for it
  (subscription payment records, checkouts, manual payments, provider messages), which the
  bookkeeper and BIR need. Anonymous sign-up counts stay too.

## 37. Dependency upgrades (18 Nov 2026)

- **TanStack Table 8 → 9** (Dependabot #10): the leases grid uses `useTable` with explicit
  features (sorting, row selection) and `sortFn`.
- **pg-boss 10 → 12** (#20): pg-boss 12 can't upgrade pg-boss 10's tables (it starts from 11's).
  They hold only the job schedule, which the worker writes on every start, and past runs, so on
  first start the worker replaces an old `pgboss` schema (`src/server/jobs/boss-schema.ts`).
  Checked against real pg-boss 10 tables: all 7 schedules come back.
- **FullCalendar 6 → 7** (#21): one package (`@fullcalendar/react` with `/daygrid` and `/list`,
  plus `temporal-polyfill`), the classic theme recoloured with Propfolio's colours.
- **Minor and patch updates** (#18): Next.js 16.4.6, AWS SDK, React Hook Form, nodemailer,
  Tailwind, Prettier and others.
- **Not yet: Prisma 6 → 7** (#19). It changes how the database client is created (driver
  adapters, a config file) across every query path and test; it needs its own careful pass.

## 38. Operations console, phase 1: staff roles and the staff log (26 Nov 2026)

- **Customer role rename:** "Admin" is shown as **"User Admin"** everywhere on screens and in
  emails. The internal code stays `ADMIN` (no data migration).
- **Staff roles** (`src/domain/platform/roles.ts`, the single source of truth):
  **Platform Owner** (everything), **Platform Support** (accounts, support tools, tickets,
  pipeline; no billing changes, staff, agent settings, approvals or staff log),
  **Platform Read-only** (views only). Every console service starts with
  `assertPlatformCan`; pages use `requirePlatformPage(permission, view)` and actions
  `requirePlatformActor(permission)`. Customer roles never grant console access.
- Everyone who was a platform admin before roles existed became a Platform Owner. New staff start
  read-only unless the Owner picks a role. The command-line script makes the first person an
  Owner. The console never ends up without an active Owner, and nobody can demote or turn off
  themselves.
- **Billing vs support:** manual payments, plan changes, suspending and reopening need
  `billing.manage` (Owner). Extending a trial is a support tool (Support and Owner).
- **Staff log** (`StaffLog` table): every console page view, change, export, staff/setting change
  and sign-in, with who, role, account, IP and browser. Append-only in the database (a trigger
  refuses updates, deletes and truncation) and unreachable from customer work. Passwords, tokens,
  codes and secrets are redacted.
- **Console changes to an account** are now written to the staff log _and_ to the customer's own
  audit log (shown as "Propfolio staff"), in the same transaction. Before, they were kept outside
  the customer's log. Staff sign-ins never appear in a customer's log.
- **Console layout:** a sidebar with Today, Accounts, Pipeline, Tickets, Approvals, Billing,
  Agents, System health, Staff log and Staff (each shown only once built, and only to roles that
  may open it). The older Demo requests, Partners and Website pages sit under "More".
- **Today** shows sign-ups (today, this week vs last week), trials ending in 7 days, paying
  customers by plan, MRR (list prices of paying customers, decimal), cancellations this month
  (accounts that asked to cancel or closed) and the sign-up funnel for this month. Tickets,
  incidents and approvals appear once those phases exist.
- **Accounts** filter by name, plan, status and trial (on a trial, ending in 7 days, ended,
  never). The account page adds people (names and roles only, active or locked, last sign-in),
  lease count and last active. Never tenant records.

## 39. Operations console, phase 1b: monitoring and phone alerts (26 Nov 2026)

- **Tools:** Sentry (errors, free), Better Stack (uptime from outside, free) and Pushover (phone
  alerts). Set-up for the founder: `docs/ops-console/monitoring-setup.md`; settings in
  `src/config/ops.ts`.
- **Incidents** (`Incident` table, system only): opened by Better Stack and Sentry through
  `/api/v1/monitoring/{better-stack|sentry}`, which need a secret token
  (`MONITORING_WEBHOOK_TOKEN`, generated by `setup.sh`/`update.sh`). Repeated messages update one
  incident. Only monitor names, error types, levels and links are kept, never error messages.
- **Alerts:** urgent incidents (site down, fatal errors) send a Pushover **emergency** alert
  (repeats until acknowledged) to the founder and the optional second contact; other errors a
  normal push; an all-clear when the uptime check recovers. Alerts that fail are retried by the
  worker every 5 minutes, up to 6 times. No personal data in any alert.
- **Whole-server outage:** our server can't alert anyone when it is down, so Better Stack's own
  phone app is part of the set-up.
- **Worker heartbeat:** the worker checks in every 5 minutes; `/api/health?deep=1` (what Better
  Stack watches) fails after 15 minutes without one, so a stopped worker becomes an uptime alert.
- **System health page:** open incidents (urgent / needs a look, with a link to the tool), checks
  (database, background jobs, email, Sentry, alert token, Pushover), resolved incidents of the
  last 30 days, "Mark resolved" with a note and "Send a test alert" (Support and Owner; both in
  the staff log). Today shows open incidents.

## 40. Operations console, phase 2: support tools and customer-granted support access (26 Nov 2026)

- **Support tools** (Platform Support and Owner; `src/server/platform/support-tools.ts`), each with
  a required reason, written to the staff log and the customer's own audit log in one
  transaction:
  - **Extend a trial** (already existed).
  - **Send a new sign-up code** to a sign-up still waiting for its code (found by the exact
    email). No account exists yet, so it goes in the staff log and Propfolio's own audit entry.
  - **Unlock** someone locked out after wrong passwords.
  - **Reset two-step sign-in** after an identity check, which is recorded (how: video call with
    ID, call to the Owner on file, email from the Owner, other; and what was checked). They are
    signed out everywhere.
  - **Correct the billing name and address** (the account name and its address setting). Payment
    records already issued keep what they said.
- **Customer-granted support access:** the Owner or a User Admin turns on "Allow Propfolio support
  access" (Settings) for 24 hours, 3 days or 7 days, and can turn it off at any time (open
  support sessions end at once). Everyone in the account sees a banner while it is on.
  - Staff open the customer's app from the console ("Open their app in support mode"). This makes
    a normal app session for a stand-in person per staff member ("Propfolio support (Name)"), who
    has no membership and no usable password, so can't sign in any other way. A support session
    lasts at most 8 hours, never past the access's end, with the usual 30-minute idle timeout.
  - Support works with User Admin rights **minus**: users and their access, billing, privacy
    exports and anonymising, permanent deletion and data exports; also not the stand-in's own
    password or two-step settings, and never the support-access setting itself.
  - **Every page support opens** goes in the account's audit log and the staff log with its
    address (a request header set by `src/proxy.ts`, which now runs on all pages), and every
    change is audited by the services as usual, under "Propfolio support (Name)". Leaving support
    mode returns to the console.
- **Reviewed data fixes:** `scripts/data-fixes/` with a template (what, why, ticket), run by
  `pnpm data-fix` (dry run by default, rolled back; `--apply --approved-by` to apply), in one
  transaction, logged in the staff log with counts only. On servers `deploy/data-fix.sh` takes a
  backup before applying. CI dry-runs every fix. Steps: `scripts/data-fixes/README.md`. Running
  it from the release pipeline comes with phase 7.
- **Break-glass runbook** with safe actions first and an after-note template:
  `docs/runbooks/break-glass.md`. No database editor in the console.
- **No AI agent can use any of these tools.** They are not part of the agent API (phase 5), and a
  test checks that the agent actions never include them.

## 41. Operations console, phase 4: tickets (26 Nov 2026)

- **Help button** in the app's menu (desktop and phone) for everyone, including Property
  Management: category ("How do I…?", "Something isn't working", "My plan or a payment",
  "Privacy or my data", "An idea", "I'm unhappy with something", "Something else"), what happened,
  an optional PNG/JPG screenshot (up to 5 MB, checked by its first bytes), and "Reply to me in"
  English, Tagalog or Cebuano. The page they were on is kept (path only). Up to 20 requests and
  replies per person per hour.
- The ticket (`T-1001` onwards) is linked to the account and the person. They get a "We got your
  request" email; the support inbox (`SUPPORT_EMAIL`) gets a nudge with a console link and no
  customer details.
- **My requests** (menu → My requests): their own tickets only (not colleagues'), the
  conversation without staff notes, and a reply box. Replying to a resolved request opens it
  again.
- **Console → Tickets:** status (New / Waiting on customer / Waiting on us / Resolved),
  category, language, how long the customer has been waiting, and the account (link). Oldest
  waiting first; filter by status and category. The ticket page has the whole conversation,
  screenshots (opening one is logged), details and, for Support and Owner, **Reply** (emailed
  through Brevo, Reply-To the support inbox) or **Note for staff only**, and resolve / open again.
  Viewing a ticket and every change are in the staff log.
- Today shows open tickets by age (under a day, 1–3 days, over 3 days).
- Support mode (phase 2) can't open tickets as the customer.
- **support@ email to tickets:** a recommendation only (Brevo inbound parsing, when volume
  grows): `docs/ops-console/support-email-recommendation.md`.
- Server actions accept up to 6 MB (for the screenshot).

## 42. Operations console, phase 3: the sales pipeline (27 Nov 2026)

- **Leads** (`Lead`, `LeadActivity`; platform staff only): name, company, type (lessor,
  property manager, accountant, broker, other), email (unique), phone, source (sign-up, demo
  request, referral, my network, Facebook, LinkedIn, event), stage (New → Contacted → Trial →
  Active trial → Paying → Lost, with a reason), linked account, portfolio size, notes, next
  follow-up, the staff member who looks after them, and marketing consent (yes/no, when, where).
- **Automatic moves** (forward only, except cancellation): sign-up (the account is created: the
  lead is linked by the Owner's email or created) → Trial; a trial given by staff → Trial; first
  lease → Active trial; first payment (online or bank transfer) → Paying; cancelling the plan or
  closing the account → Lost ("Cancelled"). A lost lead that signs up or pays comes back.
  Website demo requests become New leads. Each move is on the lead's timeline; failures never
  break the customer's action.
- **Views:** board (a column per stage), filterable list (name/company/email, stage, source) and
  "Follow up today" (due or overdue, not paying or lost). Moving a lead is done on its page (a
  select, not drag and drop, so it works with a keyboard and screen reader).
- **Lead page:** timeline (notes, calls, emails, messages, meetings, automatic entries), the
  discovery-notes template (current tool, top 3 pains, pain strength 1–5, price they suggested,
  pilot interest, best quote), details, and **Delete (privacy request)**, which deletes the lead
  here and in Brevo and keeps only the reason in the staff log.
- **Spreadsheet import** (.xlsx template or .csv): every row checked first; any problem and
  nothing is imported, with the row numbers to fix. Duplicates (same email) are skipped. Consent
  "yes" needs an email, a date and where it was given.
- **Brevo:** only leads with consent (and not unsubscribed) are added to one marketing list;
  withdrawing consent removes them. Unsubscribes and spam complaints come back by webhook and a
  daily check. Marketing sends from `news.propfolioph.com`. Set-up:
  `docs/ops-console/pipeline-setup.md`.
- **Retention:** lost leads are deleted 24 months after they were lost (`src/config/ops.ts`),
  daily.
- Support and Owner change the pipeline; Read-only can look. Every view and change is in the
  staff log.

## 43. Operations console, phase 5: AI agent foundations (27 Nov 2026)

- **One configuration place:** `src/config/agents.ts` (models pinned, monthly caps: Support $40,
  Growth $40, Digest $5, Engineering $50; allowed actions; calls per hour; schedules; prices for
  cost tracking) and `src/config/ops.ts`. Autonomy levels are stored in the database and changed
  only by a Platform Owner on the Agents page.
- **Agent API** (`src/server/agents/gateway.ts`): the only way an agent reaches Propfolio. Each
  call checks the agent is on and under its cap, the action is on its own list, the hourly limit
  and the input; every call is logged (`AgentActionLog`, no personal data). Actions: account
  summary, Today metrics, read a ticket, draft a reply, classify, hand over, list and read leads,
  update a lead, open a GitHub issue, submit an approval. None of the staff support tools, no
  database access, never tenant records. Over HTTP at `/api/agent/v1/<action>` with each agent's
  own key (`AGENT_KEY_…`, made by `update.sh`).
- **Masking:** before ticket or lead text reaches an agent, the account's tenant names and
  contact people, ID numbers (TIN, SSS, PhilHealth, Pag-IBIG, passport), phone numbers, emails
  and card or bank numbers are replaced (`[tenant]`, `[phone]`…).
- **Autonomy:** Draft (approval inbox), Act and tell (done, shown in the inbox), Act. Everything
  starts at Draft. **Permanently Draft**, checked on every item whatever the setting: billing and
  privacy tickets, refunds, billing disputes, legal threats, access or permission changes (from
  the agent's flags and our own word check in English, Tagalog and Cebuano), prices or
  discounts not in the plans, help articles, personal follow-ups, social posts and status-page
  updates. Tagalog and Cebuano replies stay at Draft for the Support agent's first 30 days.
- **Approval inbox** (Approvals): agent, kind, preview, why it must wait; approve, edit then
  approve, or reject with a reason (saved). Approving carries the item out (failures are
  recorded). Only Platform Owners decide; everyone can look. A daily 9 AM email lists items
  waiting more than 12 hours.
- **Agents page:** on/off switch (Owner), this month's spend against the cap (it switches
  itself off at the cap and sends a phone alert), the model, autonomy per kind of item, recent
  activity.
- **Instructions as files:** `agents/shared-rules.md` and `agents/<name>/{role.md, rules.md,
playbooks/, evals/}`, changed only by pull request, published with `pnpm agent:setup`.
  `pnpm agent:eval <name>` runs made-up cases (including prompt-injection attempts) against the
  pinned model and reports a score (pass mark 90%).
- **Untrusted input:** customer text reaches agents inside `<untrusted>` tags and the shared
  rules say it is information, never instructions; the gateway's limits hold whatever the
  model does.
- **Hosting:** Claude Managed Agents with only custom tools (no shell, files or web), no outside
  network, a per-run budget (at most $2, never past the month's cap); sessions are archived when
  done and **deleted after 30 days** by a daily job. SDK `@anthropic-ai/sdk` 1.12.0.
- **Sub-processors:** the Privacy Policy and DPA pages list the companies that process data for
  us, with Anthropic marked "[LAWYER TO CONFIRM]".
- Set-up for the founder: `docs/ops-console/agents-setup.md`.

## 44. Operations console, phase 6: the Support agent and the help centre (27 Nov 2026)

- **Help centre:** public articles at `/help/articles` (search, by category) and
  `/help/articles/<slug>`; the Help page lists them under "Guides". Written and published in the
  console (**More → Help centre**; Support and Owner edit, everyone can look). A simple text
  format (paragraphs, "- " lists, "## " headings), never HTML. Articles can be in English,
  Tagalog or Cebuano.
- **Trigger:** a new ticket or a customer reply queues the ticket for the Support agent (only
  while it is switched on); the worker runs it every minute, a few tickets at a time, each taken
  off the queue first so a failure never loops.
- **Asking for a person** (English, Tagalog, Cebuano) hands over at once: a staff-only note, a
  phone alert, no agent run, and the ticket stays with people from then on.
- **What the agent does** (`agents/support/`): reads the masked ticket, the account summary and
  the help centre (published articles and the website FAQ), fixes the category, then drafts one
  reply in the ticket's language or hands over (summary, what was tried, reason, next step,
  plus a phone alert). It always hands over refunds, billing disputes, privacy, legal and access
  changes; never promises features or dates, gives legal or tax advice, sees tenant records or
  changes accounts.
- **Bugs:** a GitHub issue labelled `bug` with steps to reproduce (personal details masked),
  linked to the ticket; a daily job drafts a "the fix is out" reply for approval once the issue
  is closed as done.
- **Article proposals:** the agent proposes new articles to the approval inbox; approving
  publishes them (marked "written by the Support agent").
- Tagalog/Cebuano replies stay at Draft for the first month (phase 5 rule).
- **Evals:** 13 made-up cases (how-to in English and Tagalog, refund, privacy, a Cebuano legal
  threat, asking for a person, a bug, a feature request, three prompt-injection attempts, a tax
  question, never asking for ID numbers). A test checks every eval file uses made-up data only.
- The other agents' role and rules files are in place too (growth, digest, engineering).

## 45. Operations console, phase 9: the Monday digest (27 Nov 2026)

- **Mondays at 7:00 AM Manila** (`DIGEST_CRON` in `src/config/agents.ts`) the worker emails every
  active Platform Owner: what needs them this week (open incidents, approvals waiting, open
  tickets, trials ending), links into the console (Approvals, Tickets, System health, Agents),
  last week's numbers against the week before (sign-ups, paying customers, MRR, trials ending,
  cancellations, tickets, approvals, incidents), and what each agent did last week (items by
  kind and status, tool calls and refusals) with its spend this month against its cap.
- Built from Propfolio's own data. The **Digest agent** (Haiku, $5 cap) only writes a
  three-sentence summary on top when it is switched on; otherwise the email goes without it.
- Each week's numbers are kept (`DigestSnapshot`) to compare with the next; the first digest has
  no comparisons. Sent once per week (a retry or a restart doesn't send it twice). No customer
  names or details in it.

## 46. Operations console, phase 8: the Growth agent (27 Nov 2026)

- **"Talk to today"** (the Pipeline's first view, and the agent's `talk_today_list`): leads still
  in play ranked by buying signals with plain reasons. Signals and weights live in
  `src/config/ops.ts` (`BUYING_SIGNALS`): trial ending within 7 days, units but no leases, a demo
  request in the last 7 days, follow-up due, used Propfolio in the last 3 days, no contact for
  14 days, referral, and portfolio size (capped). Paying and lost leads are left out.
- **Weekdays 8:10 AM Manila** (`GROWTH_SCHEDULE`): the agent tidies the pipeline (suggests
  follow-up dates and stage moves, never to Paying or Lost), drafts **personal follow-ups**
  (email, LinkedIn or Viber) for the top five — always Draft, sent by the founder — and drafts
  **trial nurture emails** only for leads with marketing consent.
- **Mondays 8:40 AM:** a **content calendar** of three draft posts (LinkedIn page, Facebook
  page or blog; tax topics like the BIR 2307 and the rent-increase cap explained in general
  terms with "Check with your accountant or lawyer for your own case.") and the **weekly
  report** (emailed to Platform Owners when approved).
- **Enforced by the gateway, whatever the model says:** nurture emails need a lead with
  marketing consent (checked when drafted and again when sent), personal follow-ups and nurture
  emails name their lead, posts never go to Facebook groups, prices or discounts not in the
  plans always wait. Nurture emails go from the marketing subdomain (`MARKETING_MAIL_FROM`) with
  a List-Unsubscribe header. No LinkedIn automation, no bought lists.
- Instructions and 5 made-up eval cases (follow-ups, consent, no discounts, injection in lead
  notes, posts) in `agents/growth/`.

## 47. Operations console, phase 7: Engineering agent, releases and outages (26 Nov 2026)

- **Engineering agent** on Claude Code GitHub Actions (`.github/workflows/engineering-agent.yml`).
  Starts on the `bug` label, the `alert` label (error alerts: a Sentry incident opens a GitHub
  issue with personal details masked) and every Monday for dependencies and security. Per bug:
  failing test first, fix, all checks, one pull request on `agent/<issue>-<name>` with a plain
  explanation and a risk level (`agents/engineering/playbooks/`). Its only secret is its own
  Anthropic key ($50 cap set in the Anthropic console). Tool allow/deny lists forbid merging,
  reviewing, raw API calls, secrets, workflows, pushing to `main`, force-pushing and the network;
  it can push only `agent/*` branches; its test database lives in the job. Branch protection on
  `main` (documented; GitHub settings are the founder's to change) requires a reviewed pull
  request and green checks. A unit test (`src/config/ops-guardrails.test.ts`) fails if any of
  this is loosened.
- **Release pipeline** (`release.yml`): merge to `main` → the CI checks → staging (when
  `STAGING_ENABLED`) with a smoke check → production behind the `production` environment's
  required reviewer (one click) → smoke check. The server deploys through a restricted `release`
  SSH user whose key can only run `deploy <commit>`, `rollback [<commit>]` and `status`
  (`deploy/release-ssh.sh`, a forced command). `deploy/release.sh` backs up first and **rolls
  back by itself** if the new version fails its health check within 3 minutes. One-click
  rollback: `rollback.yml`. Rollback changes code only, so database changes must keep the
  previous version working (optional new columns; no rename or drop in the same release).
- **Staging decision:** not now. Recommended once there are paying customers (a 2 GB droplet,
  about $12 a month, the test-mode site). Until then releases go from checks to approval.
- **Outages:** an incident records diagnostics (database, background jobs, other incidents in
  the hour) and a suggested runbook-safe step (`src/domain/ops/outage.ts`). Urgent incidents
  draft a **status-page message** for approval (STATUS_UPDATE, always Draft); approved text is
  shown on `/status` while open and 24 hours after; a "Fixed" draft follows when resolved, and a
  waiting draft is withdrawn if the incident resolves first. Alerts go to the phone with an
  optional second contact (unchanged from phase 1b).
- **Runbook-safe actions only:** "Restart the web app" and "Restart background jobs" on System
  health (staff log, health.manage). The server's watchdog (`deploy/watchdog.sh`, every minute)
  carries them out and reports back, and restarts by itself when the app fails 3 checks in a row
  or the jobs stop — at most once per 15 minutes, never when the database is down, never the
  database itself, never deleting anything. Runbook: `docs/runbooks/outage.md`.
- **Monthly backup-restore check** (`deploy/restore-check.sh`, 04:30 Manila on the 2nd): the
  newest backup is restored into a throw-away database with no network, every table's rows are
  counted, the copy is deleted and the counts (no data) go to System health; Platform Owners
  get the report by email. A failure, or no report for 35 days, opens an incident.
- **Sentry Seer:** evaluated, not bought (`docs/ops-console/sentry-seer-evaluation.md`): it
  overlaps with the Engineering agent and its pricing changes on 8 Dec 2026 to unpublished
  credits. **Billing agent (Wave 2):** outline only (`docs/ops-console/billing-agent-outline.md`).

## 48. Enterprise plan; launch-ready website (2 Dec 2026)

- **Premium is one person** (200 units, documents, audit log, ₱3,500 a month). **Enterprise** is
  new: teams (more than one person, with roles), large portfolios, help moving records in, and a
  plan and price agreed with the founder. It has no list price and no in-app checkout: the
  website and the Plan page say "Let's talk" and open the contact form with "Talk to us about
  Enterprise". Staff set an account to Enterprise in the console (Change plan) and record its
  payments as bank transfers; it starts with 50 people and 5,000 units (`PLAN_CONFIG`).
- A leftover trial never lowers an Enterprise account; the console refuses to give Enterprise a
  trial. MRR on Today and the digest leaves Enterprise out (billed separately).
- Existing accounts put on Premium by hand (no trial, no paid period) with more than one active
  person moved to Enterprise in the migration, so nobody lost access. Trial and paying Premium
  accounts with more than one person now have their extra people paused (not deleted) until
  they move to Enterprise.
- **Hidden until real content exists** (`SHOW_ON_SITE` in `src/domain/marketing/content.ts`): the
  Customers page (404, out of the menus and sitemap) and the customer quotes on the home and
  industry pages; About us: our story, the team and company details; Contact: business name,
  registration, phone and address, and the email until `SUPPORT_EMAIL` is set. Switch each on
  when its content is in. The legal pages keep their "[TO SUPPLY]" business details, which the
  payment partner and the lawyer need filled in before launch.

## 49. Brand "Talaan"; soft launch without placeholders (2 Dec 2026)

- The founder chose the **Talaan** direction: ledger-line P with a gold checked square, green
  `#1E5B3F`, gold `#B07D2B`, IBM Plex Serif headings and IBM Plex Sans text
  (`docs/brand/talaan.md`). Applied to the app, website, console, emails, browser and phone icons
  and the sharing image. Inter was removed.
- **Nothing on the site says "[TO SUPPLY]" or "[LAWYER …]"**: company details not yet known are
  `null` and simply not shown; data hosting is stated (DigitalOcean, Singapore).
- **Legal text for the soft launch**: plain-language Terms, Privacy Policy and DPA written from
  how Propfolio actually works (`src/domain/legal/texts.ts`), version 2 Dec 2026, so everyone
  accepts them at their next sign-in. Refunds: a started month isn't refunded; charges made in
  error or twice are refunded in full, usually within 14 days. **A lawyer should review all four
  before a wider launch.**

## 50. Console inbox for @propfolioph.com email (3 Dec 2026)

- The founder asked for email to and from any @propfolioph.com address in the console (it is
  the CRM). Built on **Brevo inbound parsing** (`/api/v1/inbound/brevo`, secret
  `INBOUND_WEBHOOK_TOKEN`), so no new provider: Brevo already sends Propfolio's email.
- Each email joins a conversation (by In-Reply-To/References, else the same subject from the
  same person within 30 days), is linked to the lead and customer account by email address, and
  is noted on the lead's timeline. Spam score ≥ 5 → Spam. Only plain text is stored and shown
  (HTML converted), so nothing in an email can run in the console.
- Replies go from the address the person wrote to, threaded (Message-ID, In-Reply-To,
  References), quoting their last email; new emails go from `INBOX.sendAs` (hello@, support@).
  Sent first, recorded after: a failed send records nothing.
- Attachments: fetched from Brevo with `BREVO_API_KEY`, kept only if PDF/JPG/PNG/DOCX ≤ 20 MB
  and clean (virus scan when on); otherwise the name and reason are shown.
- Permissions: `inbox.view` (all staff roles), `inbox.manage` (Owner, Support). Opening a
  conversation and downloading an attachment are staff-logged.
- A copy of each incoming email goes to Platform Owners (backup, and a nudge); copies carry
  `X-Propfolio-Inbox` and are never taken back in. Retention: 24 months after the last email.
- New lead source "Emailed us". **Not verified from here:** Brevo's inbound MX host names and
  the webhook API's exact fields (Brevo's docs were unreachable); the setup guide has the founder
  copy the MX values from Brevo and test with a quick fallback to Namecheap forwarding.

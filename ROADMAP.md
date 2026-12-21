# Roadmap

What's next for JPTL. Part one is building work; part two is the business work that doesn't need code. None of it is done yet.

# Part one: product (code)

## 1. Google sign-in

People can only sign in with an email and password today.

- [ ] **Google project:** create an OAuth client in Google Cloud (web, plus Android and iOS for the mobile app), and add the live and local addresses as allowed origins.
- [ ] **Settings:** `GOOGLE_CLIENT_ID` on the API and the web app, `GOOGLE_CLIENT_SECRET` on the API only.
- [ ] **"Continue with Google"** on the sign-in and sign-up pages, and in the mobile app.
- [ ] **Existing accounts:** if the Google email matches an account, sign in to that account; don't create a second one.
- [ ] **New accounts** start as a renter, like email sign-up.
- [ ] **Staff and superadmin** keep email, password and two-step sign-in. No Google sign-in for them.

## 2. Stripe payments

Nobody can pay for Professional (₱500 a month) in the app yet. Until this is done, everyone starts on Starter, and a superadmin turns on Professional by hand after a manual payment.

- [ ] **Check Stripe can take the business:** Stripe doesn't sign up businesses registered only in the Philippines. Decide between a company Stripe supports (for example Singapore or the US) and a local provider such as PayMongo, whose subscription code is already built and switched off (see `docs/on-hold.md`).
- [ ] **Upgrade button in Settings:** hosts on the free Starter plan see "Upgrade to Professional" in Settings (and when they reach a Starter limit). It opens Stripe Checkout, the payment goes to the JPTL Stripe account, and the account is upgraded automatically once Stripe confirms the payment (webhook). Nothing changes if the payment fails or is cancelled.
- [ ] **Monthly billing:** renewals, failed card retries, cancel at the end of the period, then back to Starter.
- [ ] **Receipts and billing page:** past invoices and the next charge date in Settings.
- [ ] **Settings:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and the Professional price ID on the API.

## 3. Real-time notifications

Pinned choice: extend the live connection the app already has (server-sent events), with Valkey to share events between servers.

Today only workspace Messages and home inquiries update live. The landlord dashboard and resident portal reload everything every 30 seconds, Market chat checks every 8 seconds, and resident compliance reminders query the database every 3 seconds per viewer.

- [ ] **One live connection per signed-in person** that sends a small "this changed" signal: new notification, ticket update, payment, booking or Market message.
- [ ] **Reload only what changed** instead of the whole dashboard, so open forms are never reset.
- [ ] **Slow safety check** every few minutes in case the connection dropped, and reconnect automatically (Render's free plan sleeps).
- [ ] **Valkey (Redis) pub/sub** so events reach people on any server once the API runs on more than one instance. Settings: `VALKEY_URL` on the API. Without it, one instance works as today.
- [ ] **Replace the 3-second compliance query** with the same signal.
- [ ] Phone notifications when the app is closed stay on web push (already set up).

## 4. Stopping fake accounts

Today anyone can sign up with any email, even one they don't own. Email verification is enough for now; add the rest only if fake accounts become a problem.

- [ ] **Email verification:** after sign-up, JPTL emails a link (or a 6-digit code) that expires in 24 hours. Until the email is confirmed, the account can browse the Market but can't message, book, post or list. A banner offers **Resend email**.
- [ ] **Hosts too:** "List your property" and landlord sign-up need a confirmed email before a listing goes public.
- [ ] **Existing accounts:** mark current accounts as confirmed, so nobody is locked out.
- [ ] **Limits:** at most a few sign-ups and resend emails per IP and per email each hour (the rate limiter is already in place).
- [ ] **Later, if needed:** a phone number check by SMS code for hosts, and the "Verified host" badge from Part two.
- [ ] **Settings:** uses the email settings already in the API (`SMTP_*`); no new keys.

# Part two: business (non-code)

What turns the product into a business people trust and pay for. Roughly in order: the first three decide whether you can launch at all; the rest decide whether you grow.

## 1. Get paid

- [ ] Open the payment provider account now (PayMongo or Stripe, see Part one, section 2). Business approval can take weeks.
- [ ] Until online payment works, keep manual payment and have a superadmin turn on Professional.

## 2. Trust and safety

- [ ] **Verified hosts:** owners upload an ID and proof of ownership or authority to rent; a superadmin approves them for a "Verified" badge.
- [ ] **Reviews:** guests rate the stay and the host after checkout, and hosts rate guests.
- [ ] **Report a listing:** a button on every listing, reviewed by a superadmin.

## 3. Legal basics

- [ ] Terms of Service and Privacy Policy reviewed by a lawyer.
- [ ] Data Privacy Act: register with the National Privacy Commission and name a Data Protection Officer. JPTL holds IDs, leases and payment receipts.
- [ ] Register the business (DTI or SEC, then BIR) so JPTL can issue official receipts for subscriptions.

## 4. Production readiness

- [ ] A separate production database with daily backups, kept apart from the demo data.
- [ ] Error alerts (for example Sentry's free plan).
- [ ] Run the full test suites before launch.
- [ ] Move Render off the free plan, which sleeps after 15 minutes, before real users arrive.

## 5. Know your numbers

- [ ] Track sign-ups, listings created, booking requests and approvals, and hosts who upgrade.
- [ ] Use a simple analytics tool from day one (PostHog or Plausible).

## 6. Pick one first market

- [ ] Start with one group and place, for example landlords and condo hosts in Metro Manila.
- [ ] Onboard 10 to 20 real landlords by hand, watch where they get stuck, and fix that before marketing widely.

## 7. Get found

- [ ] Listing pages that show well on Google and when shared (titles, descriptions, preview images).
- [ ] A Facebook page, and posts in local rental groups that link back to JPTL listings.

## 8. Support

- [ ] A support email or Messenger page that someone answers every day.
- [ ] Point people to the user guides (already in the app under Help).


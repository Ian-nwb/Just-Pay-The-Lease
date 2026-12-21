# Roadmap

What's next for JPTL. None of these is set up yet.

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


# To do

What's left for the mobile app, then what to build next. The full plan is in [ROADMAP.md](ROADMAP.md).

## Phone alerts (Firebase)

The code is finished and stays off until these are done. Full steps: [apps/mobile/README.md](apps/mobile/README.md#phone-alerts).

- [ ] Create a free Firebase project.
- [ ] Add an Android app named `com.centaim.jptl` and put `google-services.json` in `apps/mobile/android/app/`.
- [ ] Create a service account key and set it as `FIREBASE_SERVICE_ACCOUNT` on the server. Never commit it.
- [ ] Send a real alert to a real Android phone.
- [ ] iPhone: add the Apple app in Firebase, fill in `firebase-ios.json`, and upload an Apple push key.

## iPhone

- [ ] Get a paid Apple Developer account.
- [ ] Get a Mac with Xcode, or a cloud build service.
- [ ] Build the app and try every role on an iPhone. It has never run on one.

## Android release

- [ ] Back up the release signing key and its password somewhere safe. Without them, nobody can update the app.
- [ ] Get a Google Play developer account. Until then, people get the app from the website's `/download` page.

## Going live

- [ ] Deploy the server, so the 30-day phone sign-ins and phone alerts take effect.

## Still to check in the app

- [ ] Taking a photo with the camera
- [ ] Changing the password, which should keep you signed in
- [ ] Renewals
- [ ] A company paying and signing
- [ ] Hosting
- [ ] Finishing sign-up
- [ ] Run all the test suites once the work is finished

## Next: Google sign-in

Details: [ROADMAP.md, section 1](ROADMAP.md#1-google-sign-in).

- [ ] Create an OAuth client in Google Cloud for the website, Android and iPhone, with the live and local addresses.
- [ ] Set `GOOGLE_CLIENT_ID` on the server and the web app, and `GOOGLE_CLIENT_SECRET` on the server only.
- [ ] Add "Continue with Google" to sign-in and sign-up, on the website and in the app.
- [ ] Use the existing account when the Google email matches one. New people start as renters.
- [ ] Keep staff and superadmins on email, password and two-step sign-in.

## Next: Stripe payments

For the Professional plan (₱500 a month). Details: [ROADMAP.md, section 2](ROADMAP.md#2-stripe-payments).

- [ ] First decide: Stripe doesn't sign up businesses registered only in the Philippines. Use a company in a country it supports, or PayMongo instead.
- [ ] Open the account and create the Professional price.
- [ ] Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and the price ID on the server.
- [ ] Add "Upgrade to Professional" in Settings. The account upgrades once Stripe confirms the payment.
- [ ] Handle renewals, failed cards and cancelling.
- [ ] Show past invoices and the next charge date in Settings.

## Next: animations in the mobile app

- [ ] Smooth moves between screens, for example a home's photo growing into its page.
- [ ] A short confirmation when rent is sent, a repair is reported or a paper is signed.
- [ ] Repair progress bars that fill, and lists and sheets that ease in.
- [ ] Keep them short, and turn them off for people who switched off animations on their phone.

## After that

- [ ] Confirm email addresses at sign-up, to stop fake accounts ([section 4](ROADMAP.md#4-stopping-fake-accounts)).
- [ ] Live updates everywhere, instead of reloading every few seconds ([section 3](ROADMAP.md#3-real-time-notifications)).

## On hold

- [ ] Online payments with PayMongo. Built and switched off until the business account is approved.

# To do

What's left before the mobile app can go out. Bigger plans are in [ROADMAP.md](ROADMAP.md).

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
- [ ] Get a Google Play developer account.

## Going live

- [ ] Build with the real `https` addresses (`API_URL` and `WEB_URL`).
- [ ] Deploy the server, so the 30-day phone sign-ins and phone alerts take effect.

## Still to check in the app

- [ ] Taking a photo with the camera
- [ ] Changing the password, which should keep you signed in
- [ ] Renewals
- [ ] A company paying and signing
- [ ] Hosting
- [ ] Finishing sign-up
- [ ] Run all the test suites once the work is finished

## On hold

- [ ] Online payments with PayMongo. Built and switched off until the business account is approved.

# JPTL mobile app

One Flutter app for iPhone and Android. What someone sees after signing in depends on their account:

| Account | Second tab | What they can do |
| --- | --- | --- |
| Not signed in | My home | Browse the Market |
| Resident | My home | Pay rent and send receipts, report repairs with photos, see their lease, sign papers |
| Landlord, property manager | Rentals | Check receipts, assign repairs, answer bookings and renewals, see buildings, post news |
| Technician | Repairs | See their jobs, start them, mark them fixed |
| Company | My space | See land leases and bills, send proof of payment |

Everyone also gets Explore (the Market), Messages and Account. Setting up buildings, units and staff stays on the website.

## Run it

Start the API first (`npm run dev --prefix apps/server`), then:

```bash
flutter pub get
flutter run
```

A debug build on an Android emulator or the iPhone simulator finds the API and the web app on your computer by itself. A real phone needs your computer's address on the same Wi-Fi:

```bash
flutter run --dart-define=API_URL=http://192.168.1.20:8000/api --dart-define=WEB_URL=http://192.168.1.20:5173
```

## Build it for people

```bash
flutter build appbundle --dart-define=API_URL=https://YOUR-API/api --dart-define=WEB_URL=https://YOUR-SITE
flutter build ipa       --dart-define=API_URL=https://YOUR-API/api --dart-define=WEB_URL=https://YOUR-SITE
```

- A release build stops at launch if either address is missing or isn't `https`.
- Android: releases are signed with the key named in `android/key.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`), which stays out of git. Without that file they use the debug key, and phones refuse them as an update. Back the key up: every future update needs the same one.
- Raise `version` in `pubspec.yaml` for every release, including the number after the `+`.
- Until the app is on Google Play, the website's `/download` page always gives out `JPTL.apk` from the newest [GitHub release](https://github.com/Ian-nwb/Just-Pay-The-Lease/releases). Keep that exact file name, and don't mark the release as a pre-release.
- iPhone: `flutter build ipa` only runs on a Mac with Xcode, or on a cloud build service with a Mac, and needs an Apple Developer account.

## Phone alerts

Alerts go through Firebase Cloud Messaging, which is free and also delivers to iPhones. Until you do the steps below, the app and the server work as usual with alerts off.

1. In the [Firebase console](https://console.firebase.google.com), create a project. Google Analytics isn't needed.
2. **Android:** add an Android app with the package name `com.centaim.jptl`. Download `google-services.json` into `android/app/`.
3. **Server:** in Project settings, Service accounts, choose **Generate new private key**. Put the file on one line with `base64 -w0 the-file.json`, set it as `FIREBASE_SERVICE_ACCOUNT` in `apps/server/.env` and on your host, then delete the file. This key is a secret: never commit it.
4. **iPhone** (needs a paid Apple Developer account):
   - Add an Apple app with the bundle ID `com.centaim.jptl` and download `GoogleService-Info.plist`.
   - Copy `firebase-ios.example.json` to `firebase-ios.json` and fill it in from that file.
   - In the Apple Developer site, create an APNs key and upload it under Project settings, Cloud Messaging.
   - Add `--dart-define-from-file=firebase-ios.json` to `flutter run` and `flutter build ipa`.

Who gets what:

- Everyone signed in on a phone gets the same news as their in-app list. Tapping an alert opens the repair, bill or chat it is about.
- Residents' alert choices and quiet hours from the website apply. Alerts held for quiet hours go out with the reminder scheduler, which runs in production, or with `REMINDERS_ENABLED=true`.
- Alerts on a phone stop when the person signs out, changes their password somewhere else, or doesn't open the app for 60 days.

## How it is laid out

| Path | What is in it |
| --- | --- |
| `lib/core` | Colours and type sizes, icons, shared widgets, the API client, the saved sign-in |
| `lib/features` | One folder per part of the app. Data in `rent.dart`, `tickets.dart`, `work.dart` and so on, screens next to it |
| `lib/router.dart`, `lib/shell.dart` | Every screen's address, and the tab bar |
| `test` | Unit and widget tests: `flutter test` |

Good to know:

- The sign-in is kept in the phone's secure storage. Everyone stays signed in for 30 days (`MOBILE_JWT_EXPIRES_IN` on the server).
- Rent and lease dates are calendar days in Manila. Use `calendarDay`, `dayMonth` and `fullDate` from `lib/core/format.dart`, not the phone's time zone.
- Online payment (PayMongo) is off, as on the web. Residents transfer or pay cash, and the landlord confirms.
- Every in-app notification also goes to the person's phone, see below.

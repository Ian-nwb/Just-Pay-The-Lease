# JPTL mobile

Native Android and iOS app for residents, built with Expo SDK 58 and React Native. It uses the same Express API as the web app.

## Run it

1. Start the API: `npm run dev --prefix apps/server` (port 8000).
2. Start the app: `npm install --prefix apps/mobile`, then `npm start --prefix apps/mobile`.
3. Scan the QR code with Expo Go, or press `a` for an Android emulator. The phone and computer must be on the same Wi-Fi.

To use another API, copy `.env.example` to `.env`, set `EXPO_PUBLIC_API_URL`, and restart `npm start`.

## Layout

| Path | What it holds |
| --- | --- |
| `src/app` | Screens. `(auth)` is shown signed out, `(resident)` signed in |
| `src/components/ui.jsx` | Shared Text, Button, Field, Card, Badge, Notice, Row |
| `src/lib/tokens.js` | Colours for light and dark, mirrored from `apps/client/src/theme.css` |
| `src/lib/api.js` | API client and the saved login (device keystore via SecureStore) |
| `src/lib/auth.js` | Sign in, two-factor code, sign out, expired sessions |

Styling uses NativeWind 4, which needs Tailwind 3, so it doesn't share the web app's Tailwind 4 config.
Install packages with `npx expo install <name>` so versions match the SDK.

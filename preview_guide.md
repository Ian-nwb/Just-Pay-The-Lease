# Local preview guide

A one-click account switcher for browsing the app locally without typing credentials. It exists only on the dev server; production builds (Render) leave it out entirely.

## Open it

1. Start the API and the web app:

   ```bash
   npm run dev --prefix apps/server                # API on http://localhost:8000
   cd apps/client && npx vite --port 5180          # web app on http://localhost:5180
   ```

2. Make sure the database has the demo data (`npm run seed:full` in `apps/server`, on an empty database).
3. Go to **http://localhost:5180/preview**.

Click any person to sign in as them and land on their home page. Use the **Switch account** button (bottom left) to return to the list. The bottom of the page also links to the public pages: landing, both sign-in pages, sign up and forgot password.

| Group | Accounts |
| --- | --- |
| Landlord and staff | Rafael Dizon (landlord), Kristine Bautista and Joaquin Villanueva (property managers), Ramil Tolentino and Arnel Pascual (technicians) |
| Residents | Andrea, Paolo, Camille, Jerome, Miguel, Jasmine and Danica, each labelled with what their account shows |

Superadmin is not in the switcher. It runs separately at http://localhost:5174 and needs its own password and authenticator.

## How it works

**The page:** `apps/client/src/pages/DevPreviewPage.jsx` holds the list of demo accounts and the page each one opens. Clicking an account does what you would do by hand:

```js
if (isAuthenticated) await logout();                 // end the current session
await login(account.email, 'Password123!', portal);  // the same login the sign-in form uses
onNavigate(account.home);                            // open that role's home page
```

It calls the app's real `login` from `AuthContext`, so the server still checks the password and issues a normal session. Nothing on the server is bypassed. `portal` is `'landlord'` for landlord and staff accounts and `'tenant'` for residents, matching the two sign-in pages.

**The wiring:** `apps/client/src/App.jsx` has a few small additions:

```js
const DevPreviewPage = import.meta.env.DEV ? lazy(() => import('./pages/DevPreviewPage')) : null;
```

- **Route:** `/preview` renders the page instead of "Not found".
- **Route guards:** the app normally sends signed-in users to their own area; one line leaves `/preview` alone, so staff can get back to the list.
- **Switch account button:** shown while you are signed in and not on `/preview`.

## Why it never reaches production

`import.meta.env.DEV` is set by Vite itself; you never add it to a `.env` file.

| Command | `DEV` | `/preview` |
| --- | --- | --- |
| `npm run dev` / `npx vite` | `true` | available |
| `npm run build` (Render) | `false` | removed |

In a production build the line becomes `const DevPreviewPage = null`. The bundler sees the page is never used and drops it, along with the route, the Switch account button and the demo password. The production output was checked for the page text and the password, and neither appears.

**No new environment variables are needed**, locally or on Render.

## Limits

- It only works with the seeded demo accounts and the password `Password123!`. If you reseed different data or change a demo password, that account's button shows an error.
- An account with two-factor sign-in turned on shows a message instead of signing in.
- If a button fails, check that the API is running on port 8000 and the demo data is seeded.

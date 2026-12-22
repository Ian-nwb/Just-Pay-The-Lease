# JPTL: developer onboarding

From `git clone` to the whole app running on your machine, then how we work in the repository. For what the product does, read [HOW-IT-WORKS.md](HOW-IT-WORKS.md) first.

---

## 1. What you're setting up

| Part | Folder | Tech | Local address |
| --- | --- | --- | --- |
| API | `apps/server` | Node.js, Express 5, Mongoose | http://localhost:8000 (routes under `/api`, docs at `/api/docs`) |
| Web app (Market, landlords, residents, staff, companies) | `apps/client` | React 19, Vite, Tailwind | http://localhost:5173 |
| Superadmin console | `apps/superadmin` | React, Vite | http://localhost:5174 |
| Feed ranker ("For you" feed) | `apps/feed` | Python 3.12, FastAPI | http://localhost:8100 |
| Mobile app *(optional)* | `apps/mobile` | Flutter (Dart), Riverpod, go_router | an Android emulator, the iPhone simulator, or a phone |
| Database | — | MongoDB (Atlas, or local in Docker) | `mongodb://localhost:27017` if local |
| Files and email *(optional)* | — | Cloudinary, SMTP | external services |

The feed ranker is optional too: without it, the API shows a popular-posts order instead of a personal one.

---

## 2. Prerequisites

Install these first. Check each with the command on the right.

| Tool | Version | Get it | Check |
| --- | --- | --- | --- |
| Git | any recent | [git-scm.com/downloads](https://git-scm.com/downloads) | `git --version` |
| Node.js + npm | 22 or newer (production runs 22) | [nodejs.org](https://nodejs.org/en/download), or with [nvm](https://github.com/nvm-sh/nvm) / [nvm-windows](https://github.com/coreybutler/nvm-windows) | `node --version`, `npm --version` |
| Python | 3.12 (for the feed ranker) | [python.org/downloads](https://www.python.org/downloads/) (Windows: tick "Add python.exe to PATH") | `python3 --version` (Windows: `py --version`) |
| Python venv | comes with Python | Debian/Ubuntu only: `sudo apt install python3-venv` | `python3 -m venv --help` |
| A MongoDB database | 7 or newer | Free cloud database: [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register). Or run one locally with Docker (§6) | — |
| Docker + Compose | Compose v2.24 or newer | [Docker Desktop](https://docs.docker.com/get-started/get-docker/) (Windows/macOS) or [Docker Engine](https://docs.docker.com/engine/install/) (Linux) | `docker compose version` |

Optional but useful:

| Tool | Why | Get it |
| --- | --- | --- |
| VS Code | the editor most of us use | [code.visualstudio.com](https://code.visualstudio.com/) |
| GitHub CLI | issues and pull requests from the terminal | [cli.github.com](https://cli.github.com/) |
| MongoDB Database Tools | backups (`mongodump`, `mongorestore`) | [mongodb.com/try/download/database-tools](https://www.mongodb.com/try/download/database-tools) |
| MongoDB Compass | look inside the database | [mongodb.com/products/compass](https://www.mongodb.com/products/compass) |
| OpenSSL | generate secrets, unlock the shared `.env.enc` | built into macOS/Linux; on Windows it comes with Git Bash |

Docker is only needed for Option B (§6). With Option A (§5) you need Node, Python and a database.

**For the mobile app** (skip these if you only work on the web or the API):

| Tool | Version | Get it | Check |
| --- | --- | --- | --- |
| Flutter (Dart comes with it) | 3.47 or newer | [docs.flutter.dev/install](https://docs.flutter.dev/install) | `flutter --version` |
| Android Studio | any recent. Install its Android SDK, *SDK Command-line Tools* and an emulator | [developer.android.com/studio](https://developer.android.com/studio) | `flutter doctor` |
| Xcode and CocoaPods | iPhone only, needs a Mac | Mac App Store, [cocoapods.org](https://cocoapods.org) | `flutter doctor` |

Accept the Android licences once with `flutter doctor --android-licenses`. `flutter doctor` should then show a tick beside Flutter and Android. In VS Code, install the **Flutter** extension.

---

## 3. Get the code

```bash
git clone https://github.com/Ian-nwb/Just-Pay-The-Lease.git JPTL
cd JPTL
git checkout main
git pull
```

Ask a maintainer for access if the clone is refused.

---

## 4. Environment files

Every app reads its settings from a `.env` file next to its `.env.example`. The `.env` files are never committed (they're in `.gitignore`); the examples are, and list every setting with an explanation.

```bash
cp apps/server/.env.example     apps/server/.env
cp apps/client/.env.example     apps/client/.env
cp apps/superadmin/.env.example apps/superadmin/.env
cp apps/feed/.env.example       apps/feed/.env
```

On Windows PowerShell use `Copy-Item` instead of `cp`.

**Easier: get the team's values.** Ask a maintainer for the shared env list (`ENV-SHARE.txt`) and paste each block into the matching `.env`. Or, if you have the passphrase, unlock the encrypted copy kept in the repo:

```bash
npm run env:decrypt --prefix apps/server -- <passphrase>   # writes apps/server/.env
npm run env:decrypt --prefix apps/client -- <passphrase>   # writes apps/client/.env
```

### What to fill in yourself

**`apps/server/.env`** (API). The minimum to start:

| Setting | What to put |
| --- | --- |
| `MONGO_URI` | Your database. Atlas: the connection string from *Connect → Drivers*, ending in `/jptl`. Local Docker: `mongodb://localhost:27017/jptl` (or `mongodb://mongo:27017/jptl` when the API also runs in Docker). |
| `JWT_SECRET` | Any long random string: `openssl rand -hex 32` |
| `CLIENT_URL` | Keep `http://localhost:5173,http://localhost:5174` |
| `FEED_SERVICE_URL` | `http://localhost:8100` to use the feed ranker; empty to skip it |
| `FEED_SERVICE_TOKEN` | Same value as in `apps/feed/.env` (`openssl rand -hex 24`) |

Optional, for the features that need them:

| Setting | Needed for | Where to get it |
| --- | --- | --- |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | uploading photos and documents | [cloudinary.com](https://cloudinary.com/users/register_free), Dashboard |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | sending email (invites, password reset) | e.g. a Gmail [app password](https://support.google.com/accounts/answer/185833) with `smtp.gmail.com`, port 465, secure `true` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | browser push notifications | `npx web-push generate-vapid-keys`; subject is `mailto:you@example.com` |
| `FIREBASE_SERVICE_ACCOUNT` | alerts in the iPhone and Android app | see [`apps/mobile/README.md`](../apps/mobile/README.md#phone-alerts) |
| `REMINDERS_ENABLED` | rent and lease reminders locally | `true` to test them; leave `false` otherwise |

Without Cloudinary, photo and document uploads won't work (Market photos get placeholder links). Without SMTP, emails such as invites and password resets aren't sent.

**`apps/client/.env`** (web app): keep `VITE_API_URL=/api` and `VITE_PROXY_TARGET=http://localhost:8000`. Set `VITE_VAPID_PUBLIC_KEY` to the same public key as the server if you use push.

**`apps/superadmin/.env`**: keep the defaults.

**`apps/feed/.env`**: `FEED_SERVICE_TOKEN`, the same value as the server's.

> **Never point a local `.env` at the production database.** The seed and reset scripts replace data. Use your own Atlas database or the local Docker one.

---

## 5. Option A: run it from the terminal

### Install (once, and after pulling changes to any `package.json` or `requirements.txt`)

```bash
npm install                              # root: test tooling
npm install --prefix apps/server
npm install --prefix apps/client
npm install --prefix apps/superadmin
```

The feed ranker gets its own Python virtual environment:

```bash
cd apps/feed
python3 -m venv .venv                     # Windows: py -3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt    # Windows: .venv\Scripts\pip install -r requirements-dev.txt
cd ../..
```

### Start (one terminal each)

```bash
npm run dev --prefix apps/server          # API          http://localhost:8000
npm run dev --prefix apps/client          # Web app      http://localhost:5173
npm run dev --prefix apps/superadmin      # Superadmin   http://localhost:5174
```

```bash
cd apps/feed
.venv/bin/uvicorn feed.main:app --port 8100 --env-file .env --reload    # Windows: .venv\Scripts\uvicorn ...
```

Both web apps send `/api` requests to the API through Vite, so open them on `localhost`, not `127.0.0.1`.

**Account switcher for testing.** `npm run dev:preview --prefix apps/client` (instead of `dev`) adds a page at `/preview` and a **Switch account** button, to jump between demo accounts without signing in each time. It never appears in normal `dev` or in production.

### Mobile app (optional)

One Flutter app for iPhone and Android, for every role except superadmin. It has no `.env` file. Start the API first, then an emulator:

```bash
flutter emulators                         # list the emulators you have
flutter emulators --launch <id>           # start one
```

```bash
cd apps/mobile
flutter pub get                           # once, and after pulling changes to pubspec.yaml
flutter run
```

While it runs, press `r` to load your changes, `R` to restart the app, and `q` to quit.

The emulator and the iPhone simulator find the API on your computer by themselves. A real phone needs your computer's address on the same Wi-Fi:

```bash
flutter run --dart-define=API_URL=http://192.168.1.20:8000/api --dart-define=WEB_URL=http://192.168.1.20:5173
```

Sign in with the same demo accounts as the website (§7). Phone alerts stay off unless you add Firebase keys, and everything else works without them.

[`apps/mobile/README.md`](../apps/mobile/README.md) explains how the code is laid out, release builds, signing and phone alerts.

---

## 6. Option B: run it with Docker

Nothing to install except Docker. The containers install the packages themselves and reload when you edit code.

```bash
# from the repository root, after creating the .env files (§4)
docker compose up
```

That starts the API, web app, superadmin and feed ranker on the same addresses as Option A. The mobile app doesn't run in Docker: start it as in §5. The database comes from `MONGO_URI`.

**No database yet?** Start a local MongoDB alongside, and point the API at it:

```bash
# in apps/server/.env
MONGO_URI=mongodb://mongo:27017/jptl
```

```bash
docker compose --profile localdb up
```

Useful commands:

| What | Command |
| --- | --- |
| Run in the background | `docker compose up -d` |
| Follow one service's logs | `docker compose logs -f server` |
| Run a script inside the API container | `docker compose exec server npm run seed:full` |
| Stop everything | `docker compose down` |
| Start clean (reinstall packages; keeps the local database) | `docker compose down && docker volume rm jptl_server_node_modules jptl_client_node_modules jptl_superadmin_node_modules` |
| Also delete the local database | `docker compose down -v` |

The first start takes a few minutes while packages install.

---

## 7. Fill the database with demo data

Run these once on an empty development database, from `apps/server` (or prefix each with `docker compose exec server`):

```bash
cd apps/server
SUPERADMIN_PASSWORD='choose-a-password' node scripts/create-superadmin.js   # superadmin@jptl.sys
npm run seed:full         # landlords, properties, units, residents, rent, repairs, land
npm run seed:market       # Market posts, Quick Stays, bookings, chats
npm run seed:parking      # parking spaces
npm run migrate:roles     # fills in the roles list (safe to repeat)
npm run seed:roles        # accounts with several roles
npm run seed:photos       # photos for demo homes and land (needs Cloudinary)
cd ../..
```

`seed:full` and `seed:market` refuse to run over existing data, so they're safe to try. Demo accounts use the password `Password123!`; see [Demo accounts in the README](../README.md#demo-accounts).

To start over: back up, preview, then reset (keeps superadmin accounts only). See [Getting started in the README](../README.md#4-load-demo-data-optional).

---

## 8. Check that it works

1. http://localhost:8000/api/health returns `{"status":"ok",…}`.
2. http://localhost:5173 shows the landing page. Sign in as `landlord@jptl.dev` / `Password123!`; you land on the Market.
3. http://localhost:5174 opens the superadmin console with the account from §7.
4. http://localhost:8100/health returns `{"status":"ok",…}` if the feed ranker runs.
5. In the mobile app, sign in as `landlord@jptl.dev` / `Password123!`; you land on **Rentals**.

---

## 9. Working in the repository

### Issues

- Work starts from a GitHub issue: [Issues](https://github.com/Ian-nwb/Just-Pay-The-Lease/issues). Look for one that's unassigned, or open a new one with what's wrong (or wanted), how to reproduce it, and a screenshot.
- Assign yourself before you start, so nobody does it twice. With the GitHub CLI:

```bash
gh issue list
gh issue view 42
gh issue edit 42 --add-assignee @me
```

- Bigger plans live in [ROADMAP.md](../ROADMAP.md).

### Branches

Branch from an up-to-date `main`, named after the kind of change and the issue:

```bash
git checkout main && git pull
git checkout -b fix/42-rent-roll-reference
```

Use `feat/`, `fix/`, `docs/`, `refactor/`, `test/` or `chore/`.

### Commits: Conventional Commits

Write each commit message as `type(scope): what changed`, in the present tense, under about 72 characters. Add a body when the reason isn't obvious. Reference the issue.

| Type | For | Example |
| --- | --- | --- |
| `feat` | a new feature | `feat(market): list a Quick Stay from a vacant unit` |
| `fix` | a bug fix | `fix(rentroll): show the tenant's reference number` |
| `docs` | documentation only | `docs: add the developer onboarding guide` |
| `refactor` | code change with no new behaviour | `refactor(auth): move role checks into one helper` |
| `test` | tests only | `test(utility-bills): cover own-meter units` |
| `style` | formatting, no code change | `style(client): format the payments tab` |
| `chore` | tooling, dependencies, config | `chore(docker): add the feed ranker service` |

Scopes are the area you touched: `server`, `client`, `superadmin`, `feed`, `mobile`, `market`, `auth`, `rentroll`, `docker`, and so on.

```bash
git add apps/server/src/modules/landlord/rentroll
git commit -m "fix(rentroll): show the tenant's reference number" -m "Closes #42"
```

Use `feat!:` (or a `BREAKING CHANGE:` line in the body) when something others rely on stops working the old way.

### Before you push

```bash
npx oxlint apps/server/src apps/client/src apps/superadmin/src   # lint
npm run build --prefix apps/client                               # the web app still builds
npm run test:integration --prefix apps/server                    # API tests (in-memory database)
cd apps/feed && .venv/bin/pytest && cd ../..                      # feed ranker tests
cd apps/mobile && dart analyze lib test && flutter test && cd ../..   # mobile app, if you changed it
```

The end-to-end tests (`npm run test:e2e`) and API collections (`npm run test:postman`) need the app running; see [docs/testing](testing).

### Pull requests

```bash
git push -u origin fix/42-rent-roll-reference
gh pr create --fill --base main
```

Describe what changed and how you checked it, with screenshots for anything visible. One reviewer approves before merging.

### Never commit

- `.env` files, `ENV-SHARE.txt`, or any password or key
- database backups (the `database/` folder holds real people's data)
- `ACCOUNTS.md`, which has working logins
- the Android signing key, `apps/mobile/android/key.properties` or `apps/mobile/firebase-ios.json`
- `node_modules`, `.venv`, build output

---

## 10. Troubleshooting

| Problem | Fix |
| --- | --- |
| API says `MONGO_URI` is missing or can't connect | Check `apps/server/.env`. On Atlas, allow your IP under *Network Access*. |
| Web app shows "Network error" or 404 on `/api` | The API isn't running, or `VITE_PROXY_TARGET` is wrong (`http://localhost:8000`; in Docker `http://server:8000`). |
| Sign-in fails with a CORS error | Open the app on `localhost`, not `127.0.0.1`, or add that address to `CLIENT_URL`. |
| Port already in use | Something else uses 8000, 5173, 5174 or 8100. Stop it, or stop the other copy (terminal vs Docker). |
| `EACCES` errors from npm | Don't install with `sudo`. Fix ownership: `sudo chown -R $USER:$USER apps/*/node_modules`. |
| `python3 -m venv` fails on Linux | `sudo apt install python3-venv` |
| "For you" feed shows popular posts only | Normal without the feed ranker. To use it, run it (§5) and set `FEED_SERVICE_URL` and the same `FEED_SERVICE_TOKEN` in both `.env` files. |
| Docker changes to `package.json` don't apply | Remove the `node_modules` volumes (§6, "Start clean"). |
| Mobile app says "Can't reach JPTL" | Start the API. On a real phone, pass your computer's address (§5), use the same Wi-Fi, and allow port 8000 through your firewall. |
| `flutter run` finds no device | Start an emulator, or turn on *USB debugging* on the phone. `flutter devices` lists what it sees. |
| Android build fails after pulling | `flutter clean && flutter pub get`, then run it again. |
| Phone won't install an update ("App not installed") | The installed copy was signed with another key. Uninstall it first. |
| Uploads fail | Set the `CLOUDINARY_*` keys, or ignore it locally. |

Stuck for more than half an hour? Ask in the team chat with what you ran and the error.

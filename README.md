# JPTL

**Rental property operations for landlords, their staff and their residents.** JPTL brings rent collection, leases, documents, maintenance and messaging into one system, with a separate console for platform administrators.

| Who | What they do in JPTL |
| --- | --- |
| **Landlords** | Manage properties and units, run the rent roll, review payments, split utility bills, publish building policies, sign documents, see income reports and export CSVs. |
| **Property managers** | Work the rent roll, tickets and tenant requests for the buildings they're assigned to. |
| **Technicians** | See and update the maintenance tickets assigned to them, and message the landlord and the affected residents. |
| **Residents (tenants)** | Pay rent (QR, bank, e-wallet or onsite, with receipt review), report repairs with photos, sign documents, request renewals or IOUs, and message their landlord and building staff. |
| **Superadmin** | Oversees accounts, properties, land, sessions and the audit trail from a separate console, sends notices, and exports or imports all data. |

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Demo accounts](#demo-accounts)
- [Testing](#testing)
- [Deployment](#deployment)
- [Documentation](#documentation)
- [Project status](#project-status)

---

## Features

**Rent and money**
- Rent roll with paid, partially paid, overdue and in-review invoices; landlords approve transfer receipts and onsite payments.
- Partial payments, audited reversals and corrections, and resident IOU requests.
- Shared-meter utility billing: enter the real bill, review an exact split, post one invoice per unit, with no double charging against rent.
- **Reports:** monthly income by property, plus CSV exports of the rent roll, income summary, tenant directory, maintenance tickets and utility bills.

**Leases and documents**
- Leases with property-timezone date rules, renewal windows, early-termination requests and move-out.
- Document upload and review; building policies published per property.
- **Signatures for both sides:** drag signature boxes onto any PDF; landlord and resident draw or upload their signature; a signed copy is generated with the signatures stamped in, and the original is kept.
- **Public home listings:** landlords advertise a vacant unit at `/homes` with photos, rent, rooms and size. The unit number, building name and contact details are never shown, and the listing comes down when a tenant is added. Superadmins can take one down with a reason.
- **Listings page:** landlords see every vacant unit and free parcel in one place, with its status and inquiries, and can publish, edit or unpublish it.
- **User guides:** PDFs for landlords, residents, staff, companies, people looking for a place, and superadmins, opened from each **Help** link. Edit `docs/guides/text`, then run `node docs/guides/build.cjs`.
- **Inquiries without an account:** a renter's question arrives in the landlord's Messages (and in the messages of that building's property managers). The renter reads the answer and replies through a private link. Replies are also emailed when SMTP is set up; without it, the renter has to open their link.
- **Messages:** one inbox for residents, staff and inquiries, with search, unread counts and live updates.

**Land leased to businesses** (landlords only)

> This part is for the land only. If there's a house or building on the lot, it isn't included. Homes are handled by the rental features above.

- Record titled lots, split them into parcels, keep company details, and lease each parcel with fixed or per-sqm rent, scheduled increases, rent-free months and renewal options.
- Bills are created 14 days before they are due, with VAT and withholding tax set per lease. Record part or full payments, track BIR Form 2307, print a billing statement and download everything as CSV. Statements are not BIR invoices and can't be used to claim input VAT: owners issue their own registered invoice and note its number on the bill.
- Free parcels can be listed publicly at `/land` with photos, size, zoning and asking rent. Title numbers, notes and the owner's contact details are never shown, and the listing comes down when the parcel is leased. Photos need the Cloudinary keys.
- Companies send inquiries without an account. Owners follow each one from contact to visit, offer and lease, and the offer fills in the lease form. Inquiry emails need SMTP; the in-app notification doesn't.
- Titles, contracts and permits are kept privately with a site or lease, and shared with the company only when the owner chooses. Both sides can sign a lease's PDF; the signed copy adds a signature page and leaves the original pages unchanged. This is not notarization. Files need the Cloudinary keys.
- Superadmins see all land and can take a public listing down with a reason; the owner can't publish it again until it's allowed.
- The Privacy Policy and Terms (`apps/client/src/pages/LegalPage.jsx`) are drafts that need a lawyer's review before launch.
- When a lease ends early, the owner chooses whether to give back unused rent, and how much of it. Deposits are settled separately, with a reason for anything kept.
- Companies get their own logins (`/company`) to see their leases, bills and permits, send proof of payment and keep their contact details current. Only the owner can change a company's registered name, TIN and registration number. Companies can also record leases from owners who aren't on JPTL; those stay private and have no bills. Nothing counts as paid until the owner accepts it.
- Track each company's permits and insurance. Owners are reminded about bills, overdue rent, rent increases, renewal deadlines, lease ends and expiring permits.

**Maintenance and communication**
- Repair tickets with photos, priority, technician assignment and status history.
- Messaging scoped to who should talk: residents reach their landlord, their building's property managers and the technicians on their tickets.
- In-app, push and opt-in email-digest notifications; rent and lease-end reminders; resident quiet hours.

**Market**
- A public Market at `/market`: **Quick Stays** (condo and hotel short stays with Request to Book) and a **Feed** of rental, lease and sale posts. Guests browse without an account and are asked to sign in only when they save, vote, book or message.
- Bookmarks, up/down votes and private inquiry chat (no public comments). Hosts publish posts and stays, approve or decline bookings, send photos in chat and set an auto-reply.
- Tenants and landlords land on the Market after signing in; a green button switches to their dashboard. Details in [`docs/modules/market.md`](docs/modules/market.md).

**Security and access**
- Role- and property-scoped data on the server; staff only see their assigned buildings.
- Separate sign-in pages for landlords/staff and residents.
- Optional two-factor sign-in: authenticator app or email codes (Superadmin: authenticator).

---

## Tech stack

| Part | Built with |
| --- | --- |
| `apps/client` | React 19, Vite, Tailwind CSS v4, Framer Motion, Lucide icons (landlord, staff and resident web app, installable as a PWA) |
| `apps/mobile` | Expo SDK 58, React Native, Expo Router, NativeWind, TanStack Query (native resident app: sign in and home so far) |
| `apps/superadmin` | React 19, Vite, Tailwind CSS v4 |
| `apps/server` | Node.js, Express 5, MongoDB with Mongoose, JWT auth, Cloudinary file storage, Nodemailer, Web Push, `pdf-lib` |
| Tests | Jest + Supertest (API), Playwright (browser), Newman/Postman (API collections) |

The visual design system (IBM Plex type, slate surfaces, navy brand, emerald actions, light and dark themes) is documented in [`DESIGN.md`](DESIGN.md); tokens live in `apps/client/src/theme.css`.

---

## Repository layout

```text
JPTL/
├── apps/
│   ├── client/        # Landlord, staff and resident web app (Vite + React)
│   ├── superadmin/    # Platform administrator console (Vite + React)
│   └── server/        # REST API (Express + MongoDB)
│       └── scripts/   # Demo seed, safe reset, superadmin creation
├── docs/
│   ├── modules/       # How each feature area works
│   ├── architecture/  # Requirements, ERD, architecture notes
│   ├── deployment/    # Vercel, AWS and environment guides
│   ├── testing/       # Test plans, guides and coverage
│   ├── plans/         # Roadmap, on-hold items, implementation plans
│   └── credentials.md # Demo accounts
├── tests/             # Playwright specs and Postman collections
├── docker/            # Docker setup
├── scripts/           # Load testing
├── DESIGN.md          # Design system
├── PRODUCT.md         # Product context, users and principles
└── docker-compose.yml
```

Git-ignored, local only: `database/` (database backups; they contain personal data) and `archive/` (old build artifacts).

---

## Getting started

**New to the project? Follow [docs/ONBOARDING.md](docs/ONBOARDING.md)**: prerequisites with links, environment files, running from the terminal or with Docker, demo data, and how we use issues, branches and commits. The short version is below.

### Prerequisites

- Node.js 22 or newer (production runs 22)
- Python 3.12, for the optional feed ranker in `apps/feed`
- Or just Docker: `docker compose up` runs everything
- A MongoDB database (local, or MongoDB Atlas)
- Optional: a Cloudinary account (file uploads), SMTP credentials (email), VAPID keys (push notifications)

### 1. Install

```bash
git clone <repository-url> JPTL
cd JPTL
npm install                      # root test tooling
npm install --prefix apps/server
npm install --prefix apps/client
npm install --prefix apps/superadmin
```

### 2. Configure

Copy each example file and fill it in:

```bash
cp apps/server/.env.example apps/server/.env
cp apps/client/.env.example apps/client/.env
cp apps/superadmin/.env.example apps/superadmin/.env
```

The server needs at least `MONGO_URI`, `JWT_SECRET` and `CLIENT_URL` (the client and superadmin URLs, comma-separated). Uploads need the `CLOUDINARY_*` keys and email needs `SMTP_*`. The optional settings at the bottom of `.env.example` cover reminders, cron, encryption keys and PayMongo (on hold).

> **Use a separate development database.** The reset and seed scripts below replace data. Never point a local `.env` at production.

### 3. Run

In three terminals:

```bash
npm run dev --prefix apps/server      # API on http://localhost:8000
npm run dev --prefix apps/client      # Web app on http://localhost:5173
npm run dev --prefix apps/superadmin  # Superadmin on http://localhost:5174
```

Or start everything with Docker: `docker compose up` (add `--profile localdb` for a local MongoDB).

Both frontends proxy `/api` to the API. The reminder scheduler is off locally unless `REMINDERS_ENABLED=true`, so a local server never messages real residents.

### 4. Load demo data (optional)

```bash
cd apps/server
node scripts/create-superadmin.js   # once, if you have no superadmin yet
npm run seed:full                   # refuses to run if landlord data already exists
```

To start over, back up first, preview, then reset (keeps superadmin accounts only):

```bash
mongodump --uri="$MONGO_URI" --archive=../../database/backup-$(date +%Y%m%d-%H%M%S).archive.gz --gzip
npm run reset:dry-run
RESET_ALL_CONFIRM=1 node scripts/reset-except-superadmin.js --execute --confirm-database <db-name> --backup ../../database/<backup-file>
npm run seed:full
```

---

## Demo accounts

`npm run seed:full` (in `apps/server`, on an empty database) creates a working demo: four condominium buildings, six months of rent history for the reports, overdue / partial / in-review invoices, a shared water bill, tickets, messages, announcements, and four land sites leased to businesses, with bills, payments, a refund and permits. Every account uses the password `Password123!`:

| Role | Name | Email | Sign in at |
| --- | --- | --- | --- |
| Landlord | Rafael Dizon | `landlord@jptl.dev` | `/login` |
| Property managers | Kristine Bautista (Alta Vista, Bayview), Joaquin Villanueva (Lumina, Narra) | `pm@jptl.dev`, `pm2@jptl.dev` | `/login` |
| Technicians | Ramil Tolentino, Arnel Pascual | `tech@jptl.dev`, `tech2@jptl.dev` | `/login` |
| Residents | Andrea Reyes, Paolo Mendoza, Camille Garcia, Jerome Santos, Patricia Ramos, Miguel Aquino, Bea Castillo, Carlo Navarro, Jasmine Flores, Enrique Lopez, Danica Torres | `<first name>@jptl.dev`, e.g. `andrea@jptl.dev` | `/tenant-login` |
| Superadmin | | `superadmin@jptl.sys`, password from `SUPERADMIN_PASSWORD` when you run `create-superadmin.js` | Superadmin app |

The land companies sign in at `/login` with `company@jptl.dev` and `company2@jptl.dev`.

`npm run seed:minimal` creates one account per role instead. `npm run seed:land` adds only the demo land to an existing `landlord@jptl.dev` account; add `-- --replace` to delete that account's land records and start again.

`npm run seed:market` (after `seed:full`) adds Market posts, Quick Stays, an inquiry thread and a pending booking, plus a hotel host (`hotel@jptl.dev`) and a Market-only tenant (`guest@jptl.dev`), both with `Password123!`.

--- | --- | --- |
| Landlord | `landlord@jptl.dev` | `/login` |
| Property manager | `pm@jptl.dev` | `/login` |
| Technician | `tech@jptl.dev` | `/login` |
| Residents | `sophia@`, `liam@`, `david@`, `miguel@`, `ana@`, `elena@jptl.dev` | `/tenant-login` |
| Superadmin | `superadmin@jptl.sys`, password from `SUPERADMIN_PASSWORD` when you run `create-superadmin.js` (defaults to `admin123`; change it outside local development) | Superadmin app |

[`docs/credentials.md`](docs/credentials.md) lists what each demo account is set up to show (overdue rent, items awaiting review, a lease ending soon, and so on).

---

## Testing

Run these against a separate test database only.

```bash
npm run test:integration   # Jest + Supertest API tests (in-memory MongoDB)
npm run test:e2e           # Playwright browser tests
npm run test:postman       # Newman API collections (needs a running API and test accounts)
npm run test:all           # all of the above
npm run lint --prefix apps/client
```

Guides and coverage notes are in [`docs/testing/`](docs/testing/).

---

## Deployment

- **Frontends:** Vercel (see [`docs/deployment/vercel-deployment-checklist.md`](docs/deployment/vercel-deployment-checklist.md)).
- **API:** Docker or AWS (see [`docs/deployment/`](docs/deployment/)); environment variables are explained in [`docs/deployment/cloud-deployment-env-guide.md`](docs/deployment/cloud-deployment-env-guide.md).
- On serverless hosts the in-process reminder scheduler doesn't run; set `CRON_SECRET` and call `GET /api/internal/jobs/reminders` with `Authorization: Bearer <CRON_SECRET>` on a schedule.
- Set `TWO_FACTOR_ENCRYPTION_KEY` before going live, so rotating `JWT_SECRET` later doesn't invalidate saved two-factor setups.

---

## Documentation

| Topic | Where |
| --- | --- |
| Developer onboarding (setup, Docker, commits) | [`docs/ONBOARDING.md`](docs/ONBOARDING.md) |
| How it works (accounts, roles, Market) | [`docs/HOW-IT-WORKS.md`](docs/HOW-IT-WORKS.md) |
| For you feed ranker (Python) | [`apps/feed/README.md`](apps/feed/README.md) |
| Product, users and principles | [`PRODUCT.md`](PRODUCT.md) |
| Design system | [`DESIGN.md`](DESIGN.md) |
| Requirements and data model | [`docs/architecture/`](docs/architecture/) |
| Feature modules | [`docs/modules/`](docs/modules/) |
| Roadmap and status | [`docs/plans/future-plans.md`](docs/plans/future-plans.md) |
| Paused and unfinished work | [`docs/plans/on-hold.md`](docs/plans/on-hold.md) |

---

## Project status

Active development on the `overhaul` branch. Main gaps (details in [`docs/plans/on-hold.md`](docs/plans/on-hold.md)):

- **PayMongo** (plan subscriptions, automatic QR Ph rent, landlord payouts) is built but switched off until a PayMongo account and keys are set up. Rent is currently collected through the landlord's own QR, bank and e-wallet details with receipt review.
- **Signature placement** uses the browser's PDF viewer, so box positions are approximate; installing `pdfjs-dist` in `apps/client` enables exact page rendering.
- Several newer features have tests written that haven't yet been run against a test database.

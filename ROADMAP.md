# Roadmap

What's next for JPTL. Part one is building work; part two is the business work that doesn't need code. None of it is done yet, except the manual part of the pinned ID check.

Add buy and sell feature (Land)

Add MongoDB rag query 


Add SMS http://unismsapi.com/

# Part one: product (code)

## 📌 Pinned: automatic ID and selfie check

**Built now (manual):** before a host's listings go public (homes, land, stays, parking, feed posts), the host sends a photo of a government ID and a selfie holding it from Settings (Account in the company portal). A superadmin compares them by eye in Superadmin → Host Verification and approves or rejects with a reason. Approved hosts get a "Verified host" badge on the Market. Rejected photos are deleted. Photos are stored privately (Cloudinary authenticated delivery) and only superadmins can open them. Turn the check off with `HOST_ID_VERIFICATION=off` on the API.

**Next (needs a separate service or a paid vendor), so it is pinned here instead of built:**

- [ ] **Pick the approach.** Recommended: a KYC vendor with a web SDK that reads Philippine IDs (PhilSys, driver's license, UMID, passport). Confirm Philippine ID coverage and per-check price before signing. The alternative, our own Python microservice (face match plus liveness), means hosting a GPU-friendly service, tuning false matches and owning biometric data under the Data Privacy Act; only worth it at high volume.
- [ ] **Liveness:** the selfie is taken live in the browser (turn your head, blink), so a printed photo or a screen can't pass.
- [ ] **Face match:** a score comparing the selfie with the ID photo. High score: approve automatically. Middle: send to the existing superadmin queue. Low: reject with "the face doesn't match".
- [ ] **ID reading:** read the name and expiry from the ID and compare them with the account name; refuse expired IDs.
- [ ] **Webhook:** the vendor (or service) posts the result to the API, which sets the same `identity.status` the manual review uses, so nothing else changes.
- [ ] **Retention:** delete ID photos a set time after approval (for example 90 days), keeping only the decision, the ID type and who reviewed it.
- [ ] **Settings:** vendor API key and webhook secret on the API only.


## 🔥 High priority: what makes JPTL a business

The three to build next, in this order: one earns money, one keeps tenants paying on time, one gets landlords to switch.

### A. Online rent collection (earns money)

- [ ] **Tenants pay in the app** with GCash, Maya or QR Ph through PayMongo. The collection code is already built and switched off (`docs/on-hold.md`); turn it on once the PayMongo business account is approved.
- [ ] **No more checking screenshots:** a confirmed payment marks the bill paid, issues the PDF receipt and updates "Rent this month" automatically.
- [ ] **A small fee per payment** (paid by the tenant or the landlord, the landlord chooses), shown before paying.
- [ ] **Payouts** to the landlord's bank or e-wallet on a schedule, with a payout history.
- [ ] Bank transfer and cash stay available, confirmed by the landlord as today.

### B. Reminders on Messenger, Viber or SMS (keeps tenants paying)

- [ ] **Rent reminders** a few days before the due date, on the day, and when late, sent where tenants actually read: SMS first (a local SMS provider), then Viber and Messenger.
- [ ] **Each message has a pay link** that opens the bill (and online payment once A is live).
- [ ] **Tenants choose the channel** in Settings and can turn reminders off; landlords see which reminders were sent.
- [ ] **Booking updates for Quick Stays** (request approved, check-in tomorrow) on the same channels.
- [ ] **Cost control:** a monthly SMS allowance per plan; extra messages on Professional.

### C. Import from Excel or Google Sheets (gets landlords to switch)

- [ ] **Upload a spreadsheet** of buildings, units and tenants (or paste from Google Sheets); a downloadable template shows the columns.
- [ ] **Match columns** on screen ("Room" means unit, "Monthly" means rent), preview the result, and fix errors row by row before anything is saved.
- [ ] **Optional:** import past payments, so "who hasn't paid" is right from day one.
- [ ] **Invite tenants** by email or SMS after import, in one click.

### Next after these

- [ ] **Booking fees on Quick Stays:** a percentage of each booking once payments are online.
- [ ] **Featured listings:** pay to appear at the top of the Market and the landing page.
- [ ] **Tenant screening:** a paid check (ID, references, payment history) before signing a lease.
- [ ] **Calendar sync with Airbnb and Booking.com** (iCal) so a stay listed on several sites is never double-booked.
- [ ] **Expenses and profit per property:** repairs, association dues and utilities against rent, with a year-end tax summary.
- [ ] **Tagalog version** of the app.
- [ ] **Share to Facebook Marketplace and groups**, and city or building pages Google can find ("condos for rent in BGC").
- [ ] **Referral rewards:** a free month for each landlord who brings another.
- [ ] **Later:** a directory of vetted repair workers (commission per job), cleaning schedules between stays, and reports for property management companies.

## 1. Google sign-in

People can only sign in with an email and password today.

- [ ] **Google project:** create an OAuth client in Google Cloud (web, plus Android and iOS for the mobile app), and add the live and local addresses as allowed origins.
- [ ] **Settings:** `GOOGLE_CLIENT_ID` on the API and the web app, `GOOGLE_CLIENT_SECRET` on the API only.
- [ ] **"Continue with Google"** on the sign-in and sign-up pages, and in the mobile app.
- [ ] **Existing accounts:** if the Google email matches an account, sign in to that account; don't create a second one.
- [ ] **New accounts** start as a renter, like email sign-up.
- [ ] **Staff and superadmin** keep email, password and two-step sign-in. No Google sign-in for them.

## 2. Membership payments (Professional — ₱500/mo)

Nobody can pay for Professional (₱500 a month) in the app yet. Until this is done, everyone starts on Starter, and a superadmin turns on Professional by hand after a manual payment. This is for the JPTL membership only (landlords keep their own separate QR/bank details for tenant rent).

**📌 Pinned options (no DTI required, ₱0/month fixed fee — percentage cut only):**

- [ ] **Polar (`polar.sh`):** Merchant of Record built for SaaS subscriptions + webhooks, accepts PH individuals (no DTI), handles VAT/tax, pays out to PH bank via Stripe Connect. Fee: 5% + $0.50 (+1.5% non-US card) ≈ ₱60–₱65 per ₱500 sub. Hosts pay via PH debit/credit cards (including GCash/Maya virtual cards), Apple Pay, or Google Pay.
- [ ] **PayPal Subscriptions API:** Accepts PH individuals (no DTI), native PHP billing, automatic webhooks, withdraws to PH bank or GCash. Fee: 3.4% + ₱15 ≈ ₱32 per ₱500 sub. Hosts pay via PayPal or debit/credit cards.

**Later (requires business registration):**

- [ ] **PayMongo or Stripe:** PayMongo requires DTI + BIR for live API keys (subscription code is already built and switched off). Stripe doesn't sign up businesses registered only in the Philippines (requires a supported foreign entity such as Singapore or the US).

**Shared implementation steps (whichever provider is picked):**

- [ ] **Upgrade button in Settings:** hosts on the free Starter plan see "Upgrade to Professional" in Settings (and when they reach a Starter limit). It opens hosted checkout, and the account is upgraded automatically once the provider confirms payment via webhook. Nothing changes if the payment fails or is cancelled.
- [ ] **Monthly billing:** renewals, failed card retries, cancel at the end of the period, then back to Starter.
- [ ] **Receipts and billing page:** past invoices and the next charge date in Settings.
- [ ] **Settings:** provider API key, webhook secret, and the Professional plan/price ID on the API only.

## 3. Real-time notifications

Pinned choice: extend the live connection the app already has (server-sent events), with Valkey to share events between servers.

Today only workspace Messages and home inquiries update live. The landlord dashboard and resident portal reload everything every 30 seconds, Market chat checks every 8 seconds, and resident compliance reminders query the database every 3 seconds per viewer.

- [x] **One live connection per signed-in person** that sends a small "this changed" signal: new notification, ticket update, payment, booking or Market message.
- [x] **Reload only what changed** instead of the whole dashboard, so open forms are never reset.
- [x] **Slow safety check** every few minutes in case the connection dropped, and reconnect automatically (Render's free plan sleeps).
- [x] **Valkey (Redis) pub/sub** so events reach people on any server once the API runs on more than one instance. Settings: `VALKEY_URL` on the API (e.g. **Aiven for Valkey** free tier, `rediss://...`). Without it, one instance works as today.
- [x] **Replace the 3-second compliance query** with the same signal.
- [x] Alerts when the app is closed stay as they are: web push for browsers, Firebase for the phone app (steps in [TODO.md](TODO.md)).

## 4. Stopping fake accounts

Today anyone can sign up with any email, even one they don't own. Email verification is enough for now; add the rest only if fake accounts become a problem.

- [x] **Email verification:** after sign-up, JPTL emails a link (or a 6-digit code) that expires in 24 hours. Until the email is confirmed, the account can browse the Market but can't message, book, post or list. A banner offers **Resend email**.
- [x] **Hosts too:** "List your property" and landlord sign-up need a confirmed email before a listing goes public.
- [x] **Existing accounts:** mark current accounts as confirmed, so nobody is locked out.
- [x] **Limits:** at most a few sign-ups and resend emails per IP and per email each hour (the rate limiter is already in place).
- [ ] **Later, if needed:** a phone number check by SMS code for hosts, and the "Verified host" badge from Part two.
- [x] **Settings:** uses the email settings already in the API (`SMTP_*`); no new keys.

## 5. Landlord assistant (MongoDB query & AI assistant)

A chat/ask box in the landlord dashboard where a landlord asks plain questions about their own places and gets answers from their real data: "How many tenants do I have?", "How much will I gain this month?", "How much is still unpaid this month?", "Which units are vacant?", "How many guests are staying this weekend?", "What's the water bill for Bayview?". It only reads; it never changes anything.

### Option A: AI with Ollama + MongoDB Atlas RAG (its own service)

**Pinned choice (if using an LLM): free and open source.** The model runs on **Ollama** (open-source, no per-question cost) with an open model, instead of a paid AI API.

**Two parts**

- `apps/assistant/`: a small Node service on Render (the free plan is enough, since it only passes messages along). It takes the landlord's question, asks the model which data it needs, fetches that data from our API with the landlord's own session token, and sends back the answer.
- **Ollama server:** runs the model. It needs 2–8 GB of memory, so it **can't run on Render's free plan** (0.1 CPU, 512 MB, no GPU, sleeps after 15 minutes idle). Pick one:
  - [ ] **Free:** a free cloud VM with enough memory (for example Oracle Cloud's Always Free Arm VM; check its current limits). Ollama runs there; `apps/assistant` calls it over HTTPS with a secret header.
  - [ ] **On Render, paid:** a private Docker service running Ollama, 2 GB plan ($25/month) for a ~1.5B model or 4 GB ($85/month) for a ~3B model. No GPU, so answers take seconds to tens of seconds.
  - [ ] **For development:** Ollama on your own computer (`ollama serve`).
- [ ] **Model:** a small open model that supports tool calling, such as Qwen (3B–7B) or Llama 3.2 3B. Try two or three on the question set below and keep the one that gets the most right on the hardware we pick.

**Make a small model reliable**

Small models are good at understanding the question but bad at arithmetic and sometimes pick the wrong data. So:

- [ ] **The model only chooses; our code answers.** The model picks a tool and its filters (which month, which building). The numbers in the reply (totals, counts, names) come from our code, formatted from the tool result, never written by the model.
- [ ] **Read-only tools**, each calling an existing endpoint with the landlord's token, so it can only see what the landlord already sees:
  - `portfolio_summary`: properties, units, occupied and vacant (`/api/landlord/dash`)
  - `rent_status`: who has paid and who hasn't for a month, amounts still due (`/api/landlord/rentroll`)
  - `utility_bills`: bills by building and month (`/api/landlord/utility-bills`)
  - `stays_and_guests`: Quick Stays, bookings, who's staying when (`/api/market/stays/mine`, `/api/market/bookings/incoming`)
  - `maintenance`: open and recent tickets (`/api/landlord/tickets`)
**RAG for questions answered by text, not numbers**

Tools answer "how much / how many". Some questions are answered by writing instead: "How do I add a tenant?", "What do my house rules say about pets?", "What did I announce about the water interruption?", "When does Carlo's lease end, and what does it say about renewal?". For those, the assistant searches text first and answers from what it finds (RAG: retrieval-augmented generation).

- [ ] **What it searches:**
  - **JPTL's own help:** the user guide text in `docs/guides/text` and in-app help, so landlords can ask how to do things in the app. Same for everyone.
  - **The landlord's own text:** published house rules and building documents (`PropertyPolicy`), announcements, and lease terms. Each landlord's text is separate.
- [ ] **Embeddings on the same Ollama server:** a small embedding model (for example `nomic-embed-text`) turns each passage into numbers so similar meaning can be found. It needs little memory next to the chat model and costs nothing per use.
- [ ] **Where the vectors live:** MongoDB Atlas Vector Search, since the data is already on Atlas (check the free tier's index limits). For the help guides alone, a small file loaded at start-up is enough.
- [ ] **Keeping it current:** split text into short passages (a few paragraphs each), and re-index a document whenever it is published, edited or deleted. Help guides are re-indexed on each deploy.
- [ ] **Never mix landlords:** every search is filtered by the landlord from the session token, done in our code, never by the model. A landlord can never get a passage from another landlord's documents.
- [ ] **Show sources:** each answer lists the passages it used ("House rules, Bayview Suites, section 4") with a link. If nothing relevant is found, it says so instead of guessing.
- [ ] **Which way to answer:** the model picks a data tool for numbers and `search_documents` for text; some questions use both ("Who hasn't paid, and what do my rules say about late fees?").

- [ ] **Suggested questions** under the box, and a fallback: if Ollama is down or slow, those quick questions still work (answered straight from our data, no model needed).
- [ ] **Safety:** tool inputs never include a landlord ID (the token decides whose data it is). Text tenants typed (ticket descriptions, notes) is passed as data, never as instructions. Each answer links to the page it came from.
- [ ] **Privacy:** tenant data never leaves our own servers (Render and our Ollama host), which keeps the Data Privacy Act simple.
- [ ] **Speed:** show "Looking it up…" while it works; keep the Ollama model loaded (`keep_alive`) so the first question isn't extra slow.
- [ ] **Hosts only:** landlords with an approved ID check, on the hosting dashboard. Property managers later, limited to their assigned buildings. A daily limit per landlord so one account can't tie up the server.
- [ ] **Before launch:** 30–50 real questions with known answers from seeded data, checked automatically, to choose the model and catch wrong answers after changes.
- [ ] **Settings:** `OLLAMA_URL` and `OLLAMA_SECRET` on the assistant service, the chat and embedding model names (`ASSISTANT_MODEL`, `EMBEDDING_MODEL`), and the main API's URL.

### Option B: Direct MongoDB query router (no Ollama, no LLM — ₱0 forever)

For live database questions ("How many tenants do I have?", "How much will I gain this month?", "Who hasn't paid yet?", "Which units are vacant?", "Open tickets?"), skip Ollama, LLMs, and vector embeddings completely.

- [ ] **Intent + filter parser in the main API:** match plain-English (and Taglish) questions plus month/property filters to read-only MongoDB aggregations scoped strictly to the signed-in landlord (`req.user.id`).
- [ ] **Live DB intents:**
  - Active tenant count & breakdown by property
  - Monthly expected gain / collected rent vs. remaining due vs. expenses
  - Unpaid and overdue tenants with balances
  - Vacant units & occupancy rate
  - Open maintenance tickets, upcoming Quick Stay guests, utility bills, and expiring leases
- [ ] **Structured response cards:** return exact live numbers and direct links to the relevant dashboard page (Rent Roll, Tenants, Tickets, Stays). If a question doesn't match a known intent, show clickable suggested questions instead of guessing.
- [ ] **Zero extra infra:** runs inside `apps/server`, uses no extra RAM or external service, works identically in local dev and production, instant responses, and zero hallucinations. Can later feed into Option A if an LLM is ever added.

# Part two: business (non-code)

What turns the product into a business people trust and pay for. Roughly in order: the first three decide whether you can launch at all; the rest decide whether you grow.

## 1. Get paid

- [ ] Open the payment provider account now (PayMongo or Stripe, see Part one, section 2). Business approval can take weeks.
- [ ] Until online payment works, keep manual payment and have a superadmin turn on Professional.

## 2. Trust and safety

- [ ] **Verified hosts:** the ID and selfie check is built (see the pinned item in Part one). Still to do: proof of ownership or authority to rent (title, tax declaration, or a letter from the owner), reviewed the same way.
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


# Market Module

**Spec:** `market-feed-spec.md` (draft) · **Added:** 2026-12-21

## 1. Overview

The Market is a public page at `/market` with two tabs:

- **Quick Stays:** short stays in condo units and hotel rooms, booked with Request to Book (the host approves or declines).
- **Feed:** posts from hosts about units for rent, lease or sale, and other updates. Members vote on posts. There are no public comments: questions go through private inquiry chat.

Guests can browse both tabs and open any listing. Bookmarking, voting, requesting a booking or messaging a host opens a sign-in modal (`AuthGateModal`) over the page. Once the guest signs in or creates an account, the action they tried is carried out automatically.

Tenants and landlords land on `/market` after signing in. A green button next to the profile control switches between the Market ("Dashboard") and their dashboard ("Market"). Staff and Superadmin keep their own home pages.

## 1b. Stays & Rentals: homes for rent and land

The first tab, **Stays & Rentals**, has a type dropdown: All types; Quick Stays (Condo, Hotel; per night); Homes for rent (all, or Apartment, House, Townhouse, Studio, Room, Condo; per month); Land for lease. "All" shows Quick Stays, then a row of homes for rent and a row of land, each with "See all".

- **Homes for rent** are the vacant units a landlord publishes on the Listings page (the same list as `/homes`, via `GET /api/homes`). A unit leaves the Market as soon as a tenant is assigned, so a full property shows nothing.
- **Land for lease** is the published parcels (`/land`, via `GET /api/listings`).
- Both can be bookmarked (`POST /api/market/bookmarks/homes/:id`, `/bookmarks/land/:id`) and messaged from the Market, with the sign-in modal for guests.
- **Messaging a home** opens the landlord's existing home inquiry (`HomeInquiry`) for the signed-in renter: the landlord and that building's managers answer in **Messages** as before, and the renter reads and replies in Market chat. Nothing is copied; the Market thread only keeps the renter's private key (`homeInquiryKey`). Rental threads are left out of the host's Market inbox.
- **Messaging land** is a normal Market thread; its first message also files a lead (stage "new") in the owner's land inquiries, with the usual notification and email.

## 1c. Parking spaces for rent

Hosts (and their property managers) list monthly parking slots from the Market (My Listings → + Parking, or "List parking" with Parking selected): building (optional), title, slot number, location, car / motorcycle / SUV-van, covered or open-air, monthly rate, photos. Model: `ParkingSpace` (`apps/server/src/modules/market/parking.service.js`).

- Public: `GET /api/market/parking?q=&vehicle=&covered=&maxRate=&cursor=`, `GET /api/market/parking/:id`. Only `available` slots show; the host marks a slot **rented** (it leaves the Market) or **available** again, or archives it.
- Host: `GET /api/market/parking/mine`, `GET /api/market/parking/buildings`, `POST`, `PATCH`, `DELETE /api/market/parking/:id`.
- Bookmark (`POST /api/market/bookmarks/parking/:id`) and message like any listing; threads are normal Market chat with the host.
- Demo data: `npm run seed:parking` (four slots in landlord@jptl.dev's buildings).

## 2. Roles

Role lists live in one place on each side: `apps/server/src/modules/market/market.shared.js` and `apps/client/src/utils/roles.js`.

| Capability | Guest | Tenant | Landlord or Company (host) | Property manager | Technician |
| --- | --- | --- | --- | --- | --- |
| Lands on after sign-in | – | `/market` | `/market` (landlord), `/company` (company) | `/staff` | `/staff` |
| Browse Quick Stays and Feed | Yes | Yes | Yes | Yes | Yes |
| Bookmark, vote, message a host | Sign-in modal, then the action runs | Yes | Yes | No | No |
| Request to Book | Sign-in modal, then the request is sent | Yes | No (403; the UI offers a tenant account) | No | No |
| Create, edit and delete posts and Quick Stays | No | No | Yes | Yes, for their landlord | No |
| Approve or decline booking requests | No | No | Yes (own stays) | Yes, the landlord's | No |
| Answer inquiries, photos in chat (up to 10 MB), auto-reply | No | Text only | Yes | Yes, in the landlord's inbox | No |
| Voice or video calls | No | No | No | No | No |

Property managers act for the landlord they work for (`marketHostId` in `market.shared.js`): listings they create belong to the landlord (`createdBy` records who made them), they share the landlord's inbox and unread count, and their chat replies show "Name · Landlord's company". A reply from anyone on the host side counts as a personal reply, so the auto-reply stops. Every signed-in role can open `/market`; staff and companies reach it with the green Market button in their portal.

Guests who sign up from the modal choose **Find a place** (a tenant account via `POST /api/auth/signup/tenant`) or **List property** (the existing landlord sign-up). Market tenant accounts aren't linked to a landlord; their resident portal stays read-only until a landlord assigns a lease.

## 3. Files

### Backend (`apps/server`)

- `src/modules/market/market.routes.js`: routes, upload limits (multer, 10 MB per photo), role guards.
- `src/modules/market/market.controller.js`: wraps each service call as `{ success, data }`.
- `src/modules/market/posts.service.js`: feed, posts, votes and bookmarks.
- `src/modules/market/stays.service.js`: Quick Stays search, listings and booking requests.
- `src/modules/market/chat.service.js`: inquiry threads, messages, read state and auto-reply.
- `src/modules/market/market.shared.js`: role lists, errors, validation, photo checks (magic bytes) and uploads.
- `src/shared/models/`: `marketPost`, `marketVote`, `marketBookmark`, `marketConversation`, `marketMessage`, `marketAutoReply`, `quickStay`, `stayBookingRequest`, plus the shared `marketMedia.schema.js`.
- `src/shared/middleware/auth.middleware.js`: `optionalAuth` for public routes. A missing or invalid token continues as a guest instead of returning 401.
- `src/shared/config/cloudinary.js`: `uploadMarketImageToCloudinary` (listing photos are public; chat photos use authenticated delivery and are signed on read).
- `scripts/seed-market.js` (`npm run seed:market`): demo posts, stays, votes, bookmarks, an auto-reply, an inquiry thread and a pending booking.

### Frontend (`apps/client/src`)

- `pages/MarketPage.jsx`: layout (left ~75%, right ~25%), shared state, the sign-in gate and action replay.
- `components/market/`: `MarketNavbar`, `QuickStaysGrid`, `QuickStayCard`, `StayDetailModal`, `CreateStayModal`, `MarketFeed`, `MarketPostCard`, `CreatePostModal`, `PostDetailModal`, `RightSidePanel` (also the mobile dock), `BookmarksListingsPanel`, `MarketChatPanel`, `AutoReplySettingsModal`, `MyBookingsModal`, `AuthGateModal`, `PhotoPicker`, `MarketUI` (modal shell, carousel, avatar), `useMarketChat`, `marketUtils`, `MarketContext`.
- `components/common/MarketToggleButton.jsx`: the green Dashboard ↔ Market button, used by the Market, `DashboardPage` and `TenantPortalPage`.
- `components/common/Navbar.jsx`: the green **Market** tab on the landing page.
- `services/marketApi.js`: API client for `/api/market/*`.
- `utils/roles.js`: `homeFor(role)`, `dashboardFor(role)` and the Market role lists.

## 4. API (`/api/market`)

Public routes use `optionalAuth`; signed-in callers also get their own `userVote`, `isBookmarked` and `isOwner`.

| Method | Endpoint | Who | Notes |
| --- | --- | --- | --- |
| GET | `/posts` | Public | `?sort=new\|top&cursor=`; 10 per page |
| GET | `/posts/mine` | Host | My Listings |
| GET | `/posts/:id` | Public | Active posts only |
| POST | `/posts` | Host | Multipart: `title`, `body`, `location`, `listingType` (`renting`, `leasing`, `selling`), `size`, `contactPerson`, `photos[]` (up to 6). Needs a title and a description or photo |
| PATCH | `/posts/:id` | Author | Same fields; `keepMedia` (JSON list of photo ids to keep) plus new `photos[]` |
| DELETE | `/posts/:id` | Author | Archives the post |
| POST | `/posts/:id/vote` | Member | `{ value: 1 \| -1 \| 0 }` sets the vote (repeating a value changes nothing) |
| GET | `/bookmarks` | Member | `targetType`, `targetId`, `title`, `authorName`, `createdAt` (date added) |
| POST | `/bookmarks/:postId` | Member | `{ bookmarked: true \| false }` sets the state; an empty body toggles |
| POST | `/bookmarks/stays/:stayId` | Member | Same, for a Quick Stay |
| GET | `/stays` | Public | `?location=&checkIn=&checkOut=&guests=&stayType=condo\|hotel&minPrice=&maxPrice=&amenities=Pool,Wi-Fi&cursor=` |
| GET | `/stays/mine` | Host | Includes `pendingRequestCount` |
| GET | `/stays/:id` | Public | Adds `myBookings` for tenants and `pendingRequestCount` for the owner |
| POST | `/stays` | Host | Multipart: `title`, `stayType`, `location`, `pricePerNight`, `maxGuests`, `bedrooms` (0 = studio), `amenities` (JSON list), `checkInTime`, `checkOutTime`, `description`, `houseRules`, `photos[]` (1 to 10) |
| PATCH | `/stays/:id` | Owner | Same fields plus `status: active \| paused` and `keepMedia` |
| DELETE | `/stays/:id` | Owner | Archives the stay; pending requests are declined and their tenants notified |
| POST | `/stays/:id/bookings` | Tenant | `{ checkIn, checkOut, guests, note }` (dates as `YYYY-MM-DD`). The server computes nights and total; 1 to 30 nights; check-in not before today in Manila |
| GET | `/bookings/mine` | Tenant | |
| GET | `/bookings/incoming` | Host | `?status=&stayId=` |
| PATCH | `/bookings/:id` | Host | `{ status: approved \| declined }`, pending requests only |
| PATCH | `/bookings/:id/cancel` | Tenant | Pending requests, or approved bookings that haven't started |
| GET | `/chats` | Member | Threads plus `unreadTotal` |
| POST | `/chats` | Member | `{ postId \| stayId, initialMessage? }` opens or returns the caller's thread for that listing |
| GET | `/chats/:id/messages` | Participant | `?after=<ISO time>` for polling |
| POST | `/chats/:id/messages` | Participant | `{ text }`, or multipart with `image` (hosts only, up to 10 MB) |
| POST | `/chats/:id/read` | Participant | Clears only the caller's unread count |
| GET / PUT | `/auto-reply` | Host | `{ enabled, message }` (up to 500 characters) |
| GET | `/locations` | Public | `?q=` (2+ characters): up to 8 Philippine cities and municipalities from the PSGC API (`psgc.gitlab.io`), cities first, accents ignored. Cached for a day; returns nothing if PSGC is down, and the field still takes typed text. Override the source with `PSGC_API_URL` |

`POST /api/auth/signup/tenant` creates a Market tenant account (`firstName`, `lastName`, `email`, `password`, optional `phone`).

## 5. Rules worth knowing

- **Unread invariant.** Each thread has `ownerUnreadCount` and `inquirerUnreadCount`. An auto-reply (`isAutomated: true`) adds to the inquirer's count and never touches the host's, so the thread stays unread for the host until they open it. The client calls `/read` only while the thread is on screen and the browser tab is in the foreground. Sending a message doesn't clear the sender's count either.
- **Auto-reply** answers an inquirer once per thread (`autoReplySent`), and only if the host hasn't replied in person yet.
- **Notifications** (in-app, type `system`): new booking request (to the host), approved, declined or cancelled bookings, and a new chat message when the recipient had nothing unread in that thread (one notification per unread burst).
- **Overlaps.** A tenant can't request overlapping dates twice for the same stay. A condo can't have two approved bookings for overlapping nights, and Quick Stays search hides condos already approved for the searched dates. Hotels list several rooms under one stay, so they aren't blocked; the host decides.
- **Instant Book** is reserved: `bookingMode` exists on `QuickStay`, but the API accepts only `request` until payments are in place.
- **Location picker** (`LocationInput`) on the post and stay composers suggests places as you type; picking one fills e.g. "Parañaque City, Metro Manila". Typed text such as a building or barangay is still accepted.
- **Photos** are checked by type and size in the browser and again on the server, which checks the real file type from its first bytes.
- **Chat polling.** The open thread refreshes every 8 seconds, otherwise the thread list every 30 seconds (60 when the panel is hidden). Polling pauses in background tabs. This keeps well inside the API's 300 requests per 15 minutes per IP.
- **Action replay.** The pending action is kept in `sessionStorage` (`jptl_market_pending_action`) for 15 minutes, so it also survives a detour through Forgot password. Replayed bookmarks and votes set a state rather than toggling it, so a replay can't undo an earlier action.
- **Hide post** (in the `•••` menu) hides a post on that device only. There is no Report option yet.

## 6. Data model notes (changes from the spec)

- `MarketBookmark` uses `targetType` (`post` or `stay`) and `targetId`, because stays can be bookmarked too.
- `MarketConversation` has one thread per inquirer per listing (`threadKey`), with `contextType` plus `postId` or `stayId`. Unread state is two counters instead of a map.
- `QuickStay` adds `bedrooms` and `houseRules`. `StayBookingRequest` adds `nights` and `pricePerNight` (a price snapshot), plus `respondedAt` and `cancelledAt`.
- `MarketAutoReply` is keyed by `hostId` (the spec calls it `landlordId`).

## 7. Demo data and tests

- `cd apps/server && npm run seed:full && npm run seed:market`. New accounts (password `Password123!`): `hotel@jptl.dev` (hotel host) and `guest@jptl.dev` (Market tenant). `landlord@jptl.dev` gets the posts, condo stays and an auto-reply. Demo photos use the client's `/images/property-*.jpg`.
- API tests: `apps/server/src/modules/market/market.test.js` (in-memory MongoDB). They cover role limits, tenant-only booking, the 10 MB photo limit, the unread invariant, vote counters and tenant sign-up.
- Browser tests: `tests/market.spec.js`. They need the seeded API and client.


## For you feed

`GET /api/market/posts` defaults to `sort=foryou`; `new` and `top` are unchanged. For you is ranked by the Python service in `apps/feed` (see its README) from the viewer's bookmarks, votes, messages, booking requests, opened posts and searched places.

- The API side is `forYou.service.js`. It builds the profile, caches each viewer's order for 15 minutes so the cursor (`{ r, o }`) pages without repeats, and falls back to a trending order when `FEED_SERVICE_URL` is unset or the service fails (1.5 s timeout).
- `POST /api/market/activity { kind: 'search', query }` records a place a member searched. Opening a post (`GET /posts/:id`) records a view. Both are kept 120 days (`MarketActivity`, TTL index).
- Each item carries `reason` (text or null) and the page carries `personalized`.

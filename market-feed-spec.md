# JPTL Market — Curated Social Feed & Inquiry Workspace Specification

> **Status:** Draft Specification  
> **Target Apps:** `apps/client` (Web / PWA), `apps/server` (Express + MongoDB + Cloudinary), `apps/mobile` (Future parity)  
> **Related Modules:** `apps/client/src/App.jsx`, `apps/client/src/components/common/`, `apps/client/src/components/messages/`, `apps/server/src/modules/listings/`, `apps/server/src/modules/homes/`

---

## 1. Overview & Product Vision

JPTL Market introduces a **curated social marketplace & short-stay booking hub** that serves as both a **publicly browsable discovery hub** (accessible from the landing page without signing in) and the **primary post-login landing experience** for **Tenants** and **Landlords / Property Owners**.

Unauthenticated visitors can explore the Market (**Quick Stays** for hotels/condos and **Feed** for posts & listings) directly from a **`Market` tab in the landing page navbar**—without replacing the landing page itself—and are only prompted to sign in or sign up via an inline modal when they attempt an interactive action (bookmarking, voting, requesting a booking, or messaging a landlord, owner, or business). Authenticated users land on `/market` after login and remain one click away from their full operational **Dashboard** via a persistent green-accent navbar button.

---

## 2. Authentication & Post-Login Routing

### 2.1 Post-Login Redirect Flow
Update the role-based home redirect (`HOME` / `homeFor(role)` in `apps/client/src/App.jsx`):

| Role | Post-Login Destination | Original Operational Dashboard |
| --- | --- | --- |
| **Tenant (`tenant`)** | `/market` | `/tenant` |
| **Landlord / Owner (`landlord`)** | `/market` | `/dashboard` |
| **Staff (`staff`)** | `/staff` *(unchanged)* | `/staff` |
| **Business (`business`)** | `/company` *(unchanged)* | `/company` |
| **Superadmin (`superadmin`)** | Superadmin Console *(unchanged)* | Superadmin Console |

- `/market` is a **publicly accessible route**—unauthenticated visitors can browse the Market feed and open post details without signing in. Authenticated `tenant` and `landlord` accounts continue to land on `/market` after login.

### 2.2 Landing Page Navbar Entry (`Market` Tab)
- The public landing page (`/`) remains intact and is **not** replaced by `/market`.
- Add a **`Market`** tab/button in the **landing page top navbar**, styled with the same **green accent** treatment used for the authenticated `Market` ↔ `Dashboard` toggle button.
- Clicking **`Market`** from the landing page navigates directly to `/market` in guest browsing mode (no login wall on entry).

### 2.3 Guest Auth Gate Modal & Post-Auth Action Replay
Unauthenticated visitors on `/market` can freely scroll the feed, switch public feed tabs, and inspect listing details. Interactive actions are gated inline:
- **Gated Actions:**
  1. **Bookmark** a post or quick stay
  2. **Vote** (Upvote / Downvote) on a feed post
  3. **Request to Book** a quick stay (hotel/condo)
  4. **Direct Message / Inquire** with the landlord, owner, or business
- **Trigger Behavior:** Clicking any gated action while signed out opens an inline **Sign In / Sign Up Modal** (`AuthGateModal`) over `/market`—without navigating away or losing scroll position.
- **Deferred Action Replay:** Before opening the modal, the client captures the pending intent (e.g., `{ type: 'bookmark' | 'vote' | 'book' | 'message', targetId, voteValue?, bookingDraft?, ownerId? }`, stored in state/`sessionStorage`). Immediately after the user completes **Sign Up** or **Sign In**:
  - The modal closes and the authenticated session activates on `/market`.
  - The app automatically resumes the exact action they took:
    - **Bookmark:** Saves the target post/stay and updates the Top-Right Bookmarks panel.
    - **Vote:** Casts their chosen upvote/downvote on the target post.
    - **Request to Book:** Returns to the Stay Detail Modal with their selected dates/guests preserved and submits/resumes the booking request (for `tenant` accounts).
    - **Direct Message:** Opens/focuses the Direct Inquiry Chat thread with that post's/stay's landlord, owner, or business (with the reference attached).

### 2.4 Persistent Navbar Toggle (`Dashboard` ↔ `Market`)
For both **Tenants** and **Landlords/Owners**, add a prominent **green accent button** in the top navigation bar placed **directly next to the user profile control** (maintaining JPTL's existing black/white/green color palette).

- **Styling:** High-contrast green accent button matching the platform's black/white/green theme (e.g., `bg-emerald-600 hover:bg-emerald-700 text-white font-medium` or JPTL's existing primary green token, rounded pill/button matching `btn btn-sm` metrics).
- **Dynamic Behavior:**
  - **When on `/market`:** Button label reads **`Dashboard`**. Clicking navigates to `/tenant` (for tenants) or `/dashboard` (for landlords/owners).
  - **When on `/tenant` or `/dashboard`:** Button label changes to **`Market`** (retaining the exact same **green accent** styling). Clicking navigates back to `/market`.

---

## 3. Desktop Workspace Layout

The `/market` viewport uses a two-column split layout designed to maximize feed readability while keeping saved posts and active inquiries immediately accessible without leaving the feed.

```text
+---------------------------------------------------------------------------------+
| [JPTL Logo]     [Quick Stays] [Feed]               [ Dashboard (Green)  ] [User]|
+-----------------------------------------------------+---------------------------+
|                                                     |  TOP-RIGHT (25% area)     |
|                                                     |  [Bookmarks | My Listings]|
|                                                     |  (Landlord/Biz switcher)  |
|                  LEFT PANEL (~75%)                  |  • Author / Host Name     |
|                                                     |    Post / Stay Title      |
|   Tab 1: Quick Stays (Airbnb-Style Hotel & Condo)   |    Added: Dec 20, 2026    |
|   Tab 2: Feed (Reddit / Facebook-Style Stream)      |  (Click -> Detail Modal)  |
|                                                     +---------------------------+
|   +---------------------------------------------+   |  BOTTOM-RIGHT (25% area)  |
|   | [Avatar] Author Name • 1 day ago   [Badge]  |   |  Direct Inquiry Chat      |
|   | Post Title (Bold, crisp typography)         |   |                           |
|   | [Optional: Location • Type • Size • Contact]|   |  [Thread List / Active]   |
|   | +-----------------------------------------+ |   |  • Unread indicator       |
|   | |                                         | |   |  • Tenant: Text only      |
|   | |         Rounded Media Container         | |   |  • Landlord/Biz: Text +   |
|   | |      (Full-bleed / blurred framing)     | |   |    Image (<= 10MB) +      |
|   | |                                         | |   |    Auto-reply settings    |
|   | +-----------------------------------------+ |   |                           |
|   | [ ↑ 2.8K ↓ ]   [ Bookmark ]   [ Message ]   |   |  [ Type a message...    ] |
|   +---------------------------------------------+   |                           |
+-----------------------------------------------------+---------------------------+
```

### Column Proportions
- **Left Panel (~75% width):** Primary discovery container with a two-tab top switcher replacing `For You` / `Following`:
  - **`Quick Stays`:** Airbnb-style short-term booking grid for hotels and condos.
  - **`Feed`:** Scrollable Reddit/Facebook-style newsfeed for long-term rentals, leasing, selling, and community posts.
- **Right Panel (~25% width, sticky to viewport height):** Split vertically into two stacked panels:
  1. **Top-Right Panel (~50% height of right column):** Bookmarks (Tenant) or Bookmarks / My Listings switcher (Landlord/Owner & Business).
  2. **Bottom-Right Panel (~50% height of right column):** Direct Inquiry Chat widget.

### Responsive Behavior (Tablet / Mobile)
- Below `lg` breakpoints (`< 1024px`), the left panel (`Quick Stays` / `Feed`) occupies 100% width, while Bookmarks/Listings and Chat collapse into bottom-sheet drawers or top-level sub-tabs so mobile tenants retain WCAG-compliant 44×44px touch targets.

---

## 4. Newsfeed Card Specification

Inspired by the modern Reddit/Facebook feed card aesthetic:

### 4.1 Card Anatomy
1. **Header Row:**
   - Author avatar + Author display name + relative timestamp (e.g., `1 day ago`).
   - Subtle overflow menu (`•••`) for report/hide (or edit/delete if the viewer is the post owner).
2. **Title & Optional Metadata Strip:**
   - Bold, clear post title.
   - Optional concise metadata pills (only rendered if provided by the landlord/owner):
     - **Listing Type:** `For Rent`, `For Lease`, or `For Sale`
     - **Location:** e.g., `Banawe, QC`
     - **Size:** e.g., `45 sqm`
     - **Person to Contact:** e.g., `Rafael Dizon — 0917-xxx-xxxx`
3. **Media Container:**
   - Rounded card container (`rounded-xl overflow-hidden`).
   - Supports portrait and landscape photos gracefully (blurred/ambient backdrop framing for tall vertical photos, matching the reference layout).
4. **Action Bar (Strictly Scoped):**
   - **Upvote / Downvote Pill:** `[ ↑ <net_score> ↓ ]` — toggles upvote, downvote, or neutral state with optimistic UI updates.
   - **Bookmark Button:** Saves/unsaves the post and immediately updates the Top-Right Bookmarks panel.
   - **Direct Inquiry (Message Owner) Button:** Opens or focuses the direct inquiry chat thread with the post's author in the Bottom-Right Chat panel, attaching a lightweight post reference context.

> **Strict Rule — No Comments:** Newsfeed cards **must not** include a comment button, comment count, or public comment thread. All communication happens privately via Direct Inquiry Chat.

---

## 4B. Quick Stays Tab Specification (Airbnb-Style Hotel & Condo Bookings)

The **`Quick Stays`** tab sits alongside **`Feed`** at the top of the Left 75% Panel and provides an Airbnb-style short-term booking experience for **hotels** and **condos**.

### 4B.1 Sticky Search & Filter Pill Bar
- **Where:** Location, condo building, or hotel name search.
- **Check-in / Check-out:** Date range picker.
- **Guests:** Guest count selector.
- **Quick Filter Pills:** `All` | `Condo` | `Hotel`, plus Price/night range and key amenities (`Pool`, `Wi-Fi`, `Parking`, `Kitchen`, `Aircon`).

### 4B.2 Stay Card Grid (2–3 Columns)
Each card in the responsive grid displays:
1. **4:3 Rounded Photo Carousel:** Swipe/arrow navigation + dot indicators.
2. **Top-Left Badge:** `Condo` or `Hotel`.
3. **Top-Right Floating Bookmark Icon:** Saves/unsaves to the Top-Right Bookmarks panel (triggers `AuthGateModal` for guests).
4. **Scannable 3-Line Footer:**
   - **Property / Location** (bold, e.g., `Azure Urban Resort • Parañaque`)
   - **Unit Specs:** e.g., `1BR Condo • Up to 4 guests`
   - **Nightly Rate:** Bold price (e.g., `₱2,800 / night`), plus estimated total when dates are selected.

### 4B.3 Stay Detail Modal & Booking Flow
Clicking any stay card opens **`StayDetailModal`** over `/market`:
- **Left Column:** Full photo gallery, description, amenities list, check-in/check-out times, house rules, host/hotel profile, and **"Message Host / Hotel"** button (opens Bottom-Right Chat).
- **Right Column (Sticky Booking Box):** Check-in/Check-out date picker, guest count, nightly price breakdown (`rate × nights`), and primary **"Request to Book"** button.

#### Booking Mode: Request-to-Book (Current) & Instant Book (Future)
- **Phase 1 (Current Implementation — Request-to-Book):**
  - Submitting a booking creates a `StayBookingRequest` with `status: 'pending'`.
  - The host (**Landlord/Owner** or **Business**) receives the request in their dashboard/notifications and can **Approve** or **Decline** it.
  - The tenant sees live status updates (`pending` → `approved` / `declined` / `cancelled`).
- **Future Development — Instant Book:**
  - Data models and UI include a `bookingMode` field (`'request' | 'instant'`, defaulting to `'request'`).
  - **Instant Book** (automatic confirmation + integrated payment/reservation hold) is explicitly reserved for a future development phase so the schema and UI can enable it cleanly without breaking changes.

#### Strict Role Rule for Booking vs. Hosting
- **Who Can List Quick Stays:** Both **Landlords / Owners (`landlord`)** (e.g., condo units) and **Businesses (`business`)** (e.g., hotels) can create, edit, and manage Quick Stays.
- **Who Can Book Quick Stays:** **Only `tenant` accounts** can submit booking requests.
  - **Landlord/Owner (`landlord`) and Business (`business`) accounts CANNOT book stays** (neither their own nor others').
  - If a signed-in `landlord` or `business` user clicks **"Request to Book"**, the UI displays a clear prompt informing them that booking requires a **Tenant (`tenant`)** account (with a quick link to sign out / create or switch to a Tenant account). The backend enforces this strictly via RBAC (`role === 'tenant'`).

---

## 5. Role-Based Feature Breakdown

### 5.1 Feature Matrix

| Capability | Guest (Unauthenticated) | Tenant (`tenant`) | Landlord / Owner (`landlord`) | Business (`business`) |
| --- | --- | --- | --- | --- |
| Access `/market` from Landing Page navbar | Yes (green `Market` tab) | Yes | Yes | Yes |
| Redirected to `/market` after login | N/A | Yes | Yes | No (`/company`) |
| Green accent `Dashboard` ↔ `Market` navbar button | No (`Sign In` / `Sign Up`) | Yes (`/tenant`) | Yes (`/dashboard`) | Optional (`/company`) |
| Browse `Quick Stays` & `Feed` | Yes | Yes | Yes | Yes |
| Request to Book a Quick Stay | Prompts Auth Modal → replays booking | **Yes** | **No** *(must use Tenant account)* | **No** *(must use Tenant account)* |
| Create / Edit / Delete Quick Stays (Hotels/Condos) | **No** | **No** | **Yes** | **Yes** |
| Approve / Decline Stay Booking Requests | **No** | **No** | **Yes** (own stays) | **Yes** (own stays) |
| Upvote / Downvote feed posts | Prompts Auth Modal → replays vote | Yes | Yes | Yes |
| Public commenting on posts | **No** | **No** | **No** | **No** |
| Create / Edit / Delete feed posts | **No** | **No** | **Yes** | **Yes** |
| Bookmark posts & stays (Top-Right Panel) | Prompts Auth Modal → replays bookmark | Yes | Yes | Yes |
| Switch Top-Right Panel: Bookmarks ↔ My Listings | **No** | **No** (Bookmarks only) | **Yes** (fade-in/out transition) | **Yes** (fade-in/out transition) |
| Direct Inquiry Chat (Text) | Prompts Auth Modal → opens chat with host/owner/business | Yes | Yes | Yes |
| Voice / Video Calls in Chat | **No** | **No** | **No** | **No** |
| Image Upload in Chat | **No** | **No** | **Yes (max 10 MB per image)** | **Yes (max 10 MB per image)** |
| Automated Chat / Auto-Reply | **No** | **No** | **Yes** | **Yes** |

---

## 6. Top-Right Panel: Bookmarks & Landlord Switcher

### 6.1 Bookmark List Item (Short & Simple)
To keep the 25% top-right panel uncluttered and scannable, each bookmarked row displays **only three fields**:
1. **Author Name** (who posted)
2. **Post Title** (truncated cleanly to 1–2 lines)
3. **Date Added** (when the user bookmarked the post, e.g., `Dec 20, 2026`)

- **Click Behavior:** Clicking any bookmark item opens a **Post Detail Modal** over the current view (showing full media, optional metadata, upvote/downvote, unbookmark, and direct inquiry button). It does **not** navigate away from `/market`.

### 6.2 Landlord / Owner View Switcher (`Bookmarks` ↔ `My Listings`)
- Landlords and owners see a compact segmented toggle/switch button in the header of the top-right panel: **`Bookmarks`** | **`My Listings`**.
- **Transition:** Switching between `Bookmarks` and `My Listings` uses a smooth **fade-in / fade-out animation** (implemented via Framer Motion `AnimatePresence mode="wait"` with opacity transition, ~150–200ms).
- **My Listings View:** Lists the landlord's own published market posts (title, optional type badge, created date, vote count). Clicking an item opens a modal to preview, edit, or delete the listing.

---

## 7. Landlord / Owner Post Composer

Only users with the `landlord` role see a **"Create Post"** trigger at the top of the feed (and/or inside the `My Listings` panel).

### Fields
- **Required:**
  - `title` (string) — headline of the listing/post
  - `description` (string, optional if media is provided) / `media` (1+ photos uploaded via Cloudinary)
- **Optional Structured Fields:**
  - `location` (string, optional) — address, neighborhood, or city
  - `listingType` (enum: `'leasing' | 'renting' | 'selling' | null`, optional)
  - `size` (string, optional) — e.g., `"32 sqm"`, `"120 sqm lot"`
  - `contactPerson` (string, optional) — name and/or contact details of the person to reach

All four structured fields are strictly optional; landlords can publish a quick photo + title post without filling them out.

---

## 8. Bottom-Right Panel: Direct Inquiry Chat

The bottom-right 25% panel hosts an embedded, real-time (or polling-synced, reusing `apps/client/src/components/messages/useChat.js` patterns) inquiry chat scoped to Market inquiries.

### 8.1 Tenant Side Rules
- **Chat-only:** Text messages only.
- **No calls:** No audio/video call buttons or WebRTC hooks.
- **No uploads:** No file or image attachment picker on the tenant composer; server enforces rejecting attachments from `tenant` role on market chat endpoints.

### 8.2 Landlord / Owner Side Rules
- **Image Uploads:** Landlords can attach and send images in chat threads.
  - **File Size Limit:** Strictly **10 MB maximum** (`10 * 1024 * 1024` bytes) per image.
  - **Allowed MIME Types:** `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
  - **Validation:** Checked both client-side (immediate toast/inline error before upload) and server-side (Multer `limits.fileSize` + Cloudinary upload).
- **No calls:** Voice/video calls remain disabled.

### 8.3 Automated Chat (Auto-Reply) & Unread-State Invariant
Landlords/owners can configure a personal **Automated Inquiry Reply** from a settings icon inside the chat panel header:
- Toggle: `enabled` (`true` / `false`)
- Message template: e.g., *"Thanks for reaching out! I'll review your inquiry and get back to you shortly."*
- Trigger condition: Fires automatically when a tenant (or another user) sends the **first message** in a new inquiry thread (or after a configurable cooldown if desired).

> **Critical Unread-State Invariant:**  
> Sending an automated reply **MUST NOT** mark the conversation as read for the landlord/owner.  
> - `unreadByLandlord` (or `landlordUnreadCount`) **remains `> 0` / unread** until the landlord/owner explicitly opens and views the conversation thread in the UI and triggers the `markAsRead` endpoint.
> - Automated messages are flagged with `isAutomated: true` so the UI can subtly label them (e.g., *"Auto-reply"*) and so the backend never mistakes an automated reply for human landlord activity.

---

## 9. Proposed Backend Architecture (`apps/server`)

Create a dedicated module at `apps/server/src/modules/market/` following JPTL's existing modular layout.

### 9.1 Data Models (Mongoose)

1. **`MarketPost`**
   - `authorId`: `ObjectId` (ref `User`, required, indexed)
   - `title`: `String` (required, trimmed, max 200)
   - `body`: `String` (optional, max 3000)
   - `media`: `[{ url: String, publicId: String, width: Number, height: Number }]`
   - `location`: `String` (optional)
   - `listingType`: `String` (`enum: ['leasing', 'renting', 'selling', null]`, default `null`)
   - `size`: `String` (optional)
   - `contactPerson`: `String` (optional)
   - `upvoteCount`: `Number` (default `0`)
   - `downvoteCount`: `Number` (default `0`)
   - `score`: `Number` (default `0`, indexed for sorting)
   - `status`: `String` (`enum: ['active', 'archived', 'removed']`, default `'active'`)
   - `timestamps: true`

2. **`MarketVote`**
   - `postId`: `ObjectId` (ref `MarketPost`, required)
   - `userId`: `ObjectId` (ref `User`, required)
   - `value`: `Number` (`enum: [1, -1]`, required)
   - Unique compound index: `{ postId: 1, userId: 1 }`

3. **`MarketBookmark`**
   - `postId`: `ObjectId` (ref `MarketPost`, required)
   - `userId`: `ObjectId` (ref `User`, required)
   - `createdAt`: `Date` (used as **Date Added** in the top-right panel)
   - Unique compound index: `{ userId: 1, postId: 1 }`

4. **`MarketConversation`**
   - `postId`: `ObjectId` (ref `MarketPost`, optional context)
   - `inquirerId`: `ObjectId` (ref `User`, required)
   - `ownerId`: `ObjectId` (ref `User`, required — landlord/owner of the post)
   - `lastMessageAt`: `Date`
   - `lastMessagePreview`: `String`
   - `unreadCountByUser`: `Map<String, Number>` (keyed by `userId`) — **auto-replies do NOT clear `ownerId`'s unread count**
   - `autoReplySent`: `Boolean` (default `false`)
   - `timestamps: true`

5. **`MarketMessage`**
   - `conversationId`: `ObjectId` (ref `MarketConversation`, required, indexed)
   - `senderId`: `ObjectId` (ref `User`, required)
   - `text`: `String` (optional when `imageUrl` is present for landlord)
   - `imageUrl`: `String` (optional; **landlord-only**, validated ≤ 10 MB)
   - `imagePublicId`: `String` (optional, Cloudinary ID)
   - `isAutomated`: `Boolean` (default `false`)
   - `createdAt`: `Date`

6. **`MarketAutoReplyConfig`** (or embedded field on `User`)
   - `landlordId`: `ObjectId` (ref `User`, unique)
   - `enabled`: `Boolean` (default `false`)
   - `message`: `String` (max 500)
   - `updatedAt`: `Date`

7. **`QuickStay`**
   - `hostId`: `ObjectId` (ref `User`, required, indexed — `landlord` or `business`)
   - `title`: `String` (required, trimmed, max 200)
   - `description`: `String` (max 3000)
   - `stayType`: `String` (`enum: ['condo', 'hotel']`, required)
   - `location`: `String` (required, indexed)
   - `pricePerNight`: `Number` (required, min 0)
   - `maxGuests`: `Number` (required, min 1)
   - `amenities`: `[String]` (e.g., `['Wi-Fi', 'Pool', 'Parking', 'Kitchen']`)
   - `checkInTime`: `String` (e.g., `'14:00'`)
   - `checkOutTime`: `String` (e.g., `'12:00'`)
   - `media`: `[{ url: String, publicId: String, width: Number, height: Number }]`
   - `bookingMode`: `String` (`enum: ['request', 'instant']`, default `'request'` — `'instant'` reserved for future development)
   - `status`: `String` (`enum: ['active', 'paused', 'archived']`, default `'active'`)
   - `timestamps: true`

8. **`StayBookingRequest`**
   - `stayId`: `ObjectId` (ref `QuickStay`, required, indexed)
   - `tenantId`: `ObjectId` (ref `User`, required, indexed — strictly `tenant` role)
   - `hostId`: `ObjectId` (ref `User`, required, indexed)
   - `checkIn`: `Date` (required)
   - `checkOut`: `Date` (required)
   - `guests`: `Number` (required, min 1)
   - `totalPrice`: `Number` (required)
   - `note`: `String` (optional, max 500)
   - `status`: `String` (`enum: ['pending', 'approved', 'declined', 'cancelled']`, default `'pending'`)
   - `timestamps: true`

### 9.2 REST API Endpoints (`/api/market`)

| Method | Endpoint | Allowed Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/market/posts` | **Public** (optional auth), `tenant`, `landlord`, `business` | Paginated feed (`?cursor=...`). Uses optional auth: returns caller's `userVote` & `isBookmarked` when signed in, or `userVote: 0` & `isBookmarked: false` for guests |
| `GET` | `/api/market/stays` | **Public** (optional auth) | Searchable/filterable Quick Stays grid (`?location=&checkIn=&checkOut=&guests=&stayType=condo\|hotel&minPrice=&maxPrice=`) |
| `GET` | `/api/market/stays/:id` | **Public** (optional auth) | Full Quick Stay details for `StayDetailModal` |
| `POST` | `/api/market/stays` | `landlord`, `business` | Publish a new Quick Stay (hotel or condo) |
| `PATCH` / `DELETE` | `/api/market/stays/:id` | `landlord`, `business` (owner) | Edit or archive own Quick Stay |
| `POST` | `/api/market/stays/:id/bookings` | **`tenant` only** | Submit a Request-to-Book reservation (rejects `landlord` & `business` accounts with `403`) |
| `GET` | `/api/market/bookings/mine` | `tenant` | List tenant's own stay booking requests & statuses |
| `GET` | `/api/market/bookings/incoming` | `landlord`, `business` | List incoming stay booking requests for host's stays |
| `PATCH` | `/api/market/bookings/:id` | `landlord`, `business` (host) | Approve or decline a pending booking request (`{ status: 'approved' \| 'declined' }`) |
| `GET` | `/api/market/posts/mine` | `landlord` | Landlord's own listings for the Top-Right `My Listings` view |
| `GET` | `/api/market/posts/:id` | **Public** (optional auth), `tenant`, `landlord` | Full post details (used by post detail / bookmark / listing modal) |
| `POST` | `/api/market/posts` | `landlord` | Create a new market post (with optional location, type, size, contact) |
| `PATCH` | `/api/market/posts/:id` | `landlord` (owner) | Edit own market post |
| `DELETE` | `/api/market/posts/:id` | `landlord` (owner) | Archive/delete own market post |
| `POST` | `/api/market/posts/:id/vote` | `tenant`, `landlord` | Cast/toggle vote (`{ value: 1 \| -1 \| 0 }`) |
| `GET` | `/api/market/bookmarks` | `tenant`, `landlord` | List caller's bookmarks (`authorName`, `postTitle`, `createdAt`, `postId`) |
| `POST` | `/api/market/bookmarks/:postId` | `tenant`, `landlord` | Toggle bookmark on/off |
| `GET` | `/api/market/chats` | `tenant`, `landlord` | List inquiry conversations with unread counts |
| `POST` | `/api/market/chats` | `tenant`, `landlord` | Start or retrieve inquiry thread for a post (`{ postId, initialMessage }`); triggers owner's auto-reply if enabled while keeping thread unread for owner |
| `GET` | `/api/market/chats/:id/messages` | Participant | Fetch messages for a conversation |
| `POST` | `/api/market/chats/:id/messages` | Participant | Send message; rejects image upload if sender is `tenant`; enforces ≤ 10 MB image limit for `landlord` |
| `POST` | `/api/market/chats/:id/read` | Participant | Explicitly mark conversation as read for caller (only called when user opens/views the thread) |
| `GET` / `PUT` | `/api/market/auto-reply` | `landlord` | Get or update landlord's automated inquiry reply config |

---

## 10. Proposed Frontend Structure (`apps/client`)

```text
apps/client/src/
├── pages/
│   └── MarketPage.jsx                  # Main 75/25 split layout
├── components/
│   └── market/
│       ├── MarketNavbar.jsx            # Top bar with Quick Stays | Feed tabs & green Dashboard <-> Market toggle
│       ├── QuickStaysGrid.jsx          # Airbnb-style search/date pill bar + 2–3 col hotel/condo grid
│       ├── QuickStayCard.jsx           # 4:3 photo carousel, Condo/Hotel badge, bookmark, nightly rate
│       ├── StayDetailModal.jsx         # Full gallery, amenities, Request-to-Book box (Tenant-only) & Message Host
│       ├── CreateStayModal.jsx         # Landlord & Business composer for publishing Quick Stays
│       ├── MarketFeed.jsx              # Left 75% scrollable feed stream
│       ├── MarketPostCard.jsx          # Reddit/FB-style card (upvote/downvote, bookmark, inquire; NO comments)
│       ├── CreatePostModal.jsx         # Landlord-only composer with optional metadata fields
│       ├── PostDetailModal.jsx         # Modal opened from Bookmarks or My Listings
│       ├── RightSidePanel.jsx          # 25% sticky container (Top + Bottom halves)
│       ├── BookmarksListingsPanel.jsx  # Top-right panel + landlord fade-in/out switcher
│       ├── MarketChatPanel.jsx         # Bottom-right inquiry chat (role-aware composer)
│       ├── AutoReplySettingsModal.jsx  # Landlord automated chat config
│       └── AuthGateModal.jsx           # Inline Sign In / Sign Up modal for guests with deferred action replay
└── services/
    └── marketApi.js                    # API client wrappers for /api/market/*
```

### Existing Files to Update
- `apps/client/src/App.jsx`:
  - Register lazy-loaded `MarketPage` at `/market` as a **public route** (accessible to both guests and authenticated users).
  - Update `HOME` map so `tenant` and `landlord` land on `/market` after login.
- Landing Page Navbar component (public `/` layout):
  - Add the **green accent `Market` tab/button** alongside existing landing navigation links (without replacing the landing page).
- `DashboardPage.jsx` & `TenantPortalPage.jsx` (and their top navbars):
  - Render the shared **green accent `Market` button** next to the user profile control.

---

## 11. Implementation Checklist

- [ ] **Backend (`apps/server`):** Create `src/modules/market/` models, controllers, routes, optional-auth middleware for public `GET /posts` & `GET /posts/:id`, RBAC middleware for interactive routes, 10 MB image upload middleware, and auto-reply hook preserving unread state.
- [ ] **Routing & Navbar (`apps/client`):** Expose `/market` publicly, add the green accent `Market` tab to the landing page navbar, update post-login redirect to `/market`, and add the green accent `Dashboard` ↔ `Market` button next to the profile menu in Market, Landlord Dashboard, and Tenant Portal.
- [ ] **Guest Auth Gate & Action Replay:** Build `AuthGateModal` (Sign In / Sign Up) triggered when a guest clicks Bookmark, Vote, or Direct Message, and replay the captured action automatically after authentication succeeds.
- [ ] **Feed & Cards:** Build `MarketFeed` and `MarketPostCard` matching the reference card aesthetic (upvote/downvote, bookmark, direct inquiry; no comments).
- [ ] **Landlord Composer:** Build `CreatePostModal` with optional Location, Type (Leasing / Renting / Selling), Size, and Contact Person fields.
- [ ] **Top-Right Panel:** Build compact Bookmarks list (`Author`, `Title`, `Date Added`) + modal view, plus Landlord fade-in/out switcher to `My Listings`.
- [ ] **Quick Stays (Airbnb-Style Hotels & Condos):** Build `QuickStaysGrid`, `QuickStayCard`, `StayDetailModal` (with Request-to-Book flow, `tenant`-only booking enforcement, and `bookingMode` schema ready for future Instant Book), and `CreateStayModal` for Landlords & Businesses.
- [ ] **Bottom-Right Chat:** Build inquiry chat enforcing text-only for tenants, ≤ 10 MB image upload + auto-reply settings for landlords/businesses, and strict unread persistence until the host views the thread.
- [ ] **Verification:** Add API integration tests (role restrictions including `tenant`-only booking, 10 MB limit, auto-reply unread invariant) and Playwright E2E tests for Guest, Tenant, Landlord, and Business flows.

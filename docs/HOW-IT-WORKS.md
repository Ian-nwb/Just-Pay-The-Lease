# How JPTL works

A plain-language guide to accounts, roles and the Market. Technical details are in [`modules/accounts_roles.md`](modules/accounts_roles.md) and [`modules/market.md`](modules/market.md).

## Signing in and signing up

- **Everyone uses one sign-in page** (`/login`): renters, residents, landlords, staff and companies. The account decides where you land.
- **Sign up** (`/signup`) creates a free renter account. **List your property** creates a host account, or adds hosting to an account you already have.
- Staff are invited by their landlord. Company logins are invited by a landowner.

## One account, several roles

One person can be several things at once on the same account:

| Role | What it's for | Where it lives |
| --- | --- | --- |
| Renter | Book stays, rent homes, parking and land, message hosts, keep bookmarks | Market (`/market`) |
| Resident | Pay rent, report repairs, sign your lease | My home (`/tenant`) |
| Host (landlord) | Properties, tenants, rent roll, listings | Hosting (`/dashboard`) |
| Company | Land leases, bills, permits and documents | Company (`/company`) |

- **Signing in** takes you to your main role: the Market for renters, residents and landlords, the Company portal for companies, the Staff portal for staff.
- **Switch to…** (in the account menu on the Market, or the **Switch** button in each portal header) moves between Market, My home, Hosting and Company. It shows only the roles your account has.
- **List your property** in that menu starts setting up hosting on your account. Until you finish setup, the menu shows "Finish hosting setup", and you can cancel it from the setup page. Everyone starts on the free Starter plan; Professional turns on only after payment.
- **Becoming a resident:** when a landlord adds you with an email that already has an account, that account is linked instead of creating a new one. You keep your password and get a notice in the app.
- **Leaving a lease:** when a landlord removes you as a resident, your own account stays; only the link to that landlord is removed.
- **Staff and admin accounts** are separate: they can't hold other roles.

## The Market

The Market (`/market`) is open to everyone, signed in or not.

**Stays & Rentals** has a type dropdown:

- **Quick Stays** (per night): condos and hotel rooms. Pick dates and guests, then **Request to book**; the host approves or declines.
- **Homes for rent** (per month): vacant units landlords publish, by type (apartment, house, townhouse, studio, room, condo). A unit disappears once it's rented, so full buildings show nothing.
- **Parking** (per month): car, motorcycle and SUV/van slots. A slot disappears once the host marks it rented.
- **Land for lease** (per month): parcels for businesses.

**Feed** has posts from hosts about rentals, leases and sales, with up/down votes and no public comments. It has three orders:

- **For you** (default): every member gets their own order, learned from what they bookmark, vote on, message about, book, open and search for, mixed with fresh and popular posts. Each post says why it's there, e.g. "Because you looked at Legaspi Village". Signed-out visitors and new members see popular posts until they have activity. Posts you already saved or voted on move down, and one host can't fill the top.
- **New**: newest first, the same for everyone.
- **Top**: most upvoted first, the same for everyone.

The For you order comes from a separate Python service (`apps/feed`). If it's unavailable, the feed shows popular posts instead of failing.

**What you can do:**

- **Bookmark** anything; it shows in the Bookmarks panel.
- **Message** the host privately. Guests are asked to sign in first, and the action continues by itself once they do.
- **Rentals:** your message goes to the landlord's Messages inbox, and replies come back to your Market chat.
- **Land:** your message also becomes a lead in the landowner's land inquiries.

**Hosts** (landlords, companies, and property managers working for a landlord) can:

- post to the Feed, and list stays and parking
- approve bookings
- answer inquiries, send photos up to 10 MB, and set an auto-reply

An auto-reply never marks the conversation as read for the host.

**Technicians** can browse the Market but not act on it.

## Messages inside the portals

Residents, landlords, property managers and technicians message each other per building.

- Conversations you opened but never wrote in are hidden.
- A landlord you work with in several buildings shows once, with all the building names.

## Demo accounts

Every account below uses the password `Password123!`.

| Email | Shows |
| --- | --- |
| `landlord@jptl.dev` | Host: properties, Market posts, stays, parking, an unread inquiry and a booking request |
| `andrea@jptl.dev` | **Resident + host**: lives in Alta Vista Tower and lists her own parking slot. Use **Switch** to move between My home and Hosting |
| `guest@jptl.dev` | **Renter + company**: Market renter who is also a login for the company "Manok Republik" |
| `hotel@jptl.dev` | Hotel host with two hotel-room stays |
| `pm@jptl.dev` | Property manager: runs the landlord's Market listings, bookings and inbox |
| `tech@jptl.dev` | Technician: browses the Market only |
| `company@jptl.dev` | Company portal (land lease) |

To set up a fresh database: `cd apps/server`, then run `npm run seed:full`, `npm run seed:market`, `npm run seed:parking`, `npm run migrate:roles` and `npm run seed:roles`.

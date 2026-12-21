# Accounts and Roles

**Added:** 2026-12-21

## One sign-in, one account, several roles

- Everyone signs in at `/login` (`/tenant-login` opens the same page for old links). `/signup` creates a **renter** account; `/register` is the full host sign-up.
- An account can hold several roles at once:
  - **tenant**: renter on the Market, and a **resident** once a landlord links them to a lease.
  - **landlord**: hosting (properties, tenants, listings).
  - **business**: a company leasing land, invited by a landowner.
  - **staff** and **superadmin** stay single-role, invite-only accounts.
- `User.role` is the **main** role, where the account lands after signing in. `User.roles` lists every role, always including the main one (kept in step by a validate hook).
- The session token carries the **active** role. `requireAuth` accepts it if the account still holds it, otherwise it uses the main role, so every existing `requireRole(...)` check works per active role.

## Gaining and switching roles

| How | What happens |
| --- | --- |
| "List your property" from the account menu (`POST /api/auth/start-hosting`) | Adds `landlord` as a setup in progress (`hostingPending`), switches to it, and opens host onboarding. The menu shows "Finish hosting setup" instead of Hosting until onboarding is completed or a first land site is created. "Cancel hosting setup" (`POST /api/auth/stop-hosting`) removes the role again while nothing has been created. |
| A landlord adds a resident whose email already has an account | The account gains `tenant` and is linked to that landlord. No temporary password is sent; the person gets an in-app notice. Refused for staff/admin accounts, accounts already living with another landlord, and staff-submitted approval requests. |
| A landowner invites a company login with an existing email | The account gains `business`. |
| "Switch to…" (`POST /api/auth/switch-role { role }`) | A new session in that role. The menu shows Market, My home (tenant), Hosting (landlord) and Company (business). |

Removing a resident deletes only accounts the landlord created. A self-registered account (`selfRegistered`, set by `/signup` and `/register`) or a multi-role account is unlinked instead, so the person keeps their account.

## Plans

Nobody can give themselves a paid plan. Onboarding accepts Starter, or the plan the account already has. Professional is turned on only after payment: by a superadmin for now, and by the payment webhook once online payments are live (see `ROADMAP.md`).

## Database migration

Tenant lookups use `roles: 'tenant'`, so existing accounts need `roles` filled in. Run this once per environment (it is safe to repeat):

```bash
cd apps/server && npm run migrate:roles
```

It also marks landlord-less tenants (Market renters) as self-registered.

## Files

- Server: `shared/models/user.model.js` (`roles`, `rolesOf`, `COMBINABLE_ROLES`), `shared/middleware/auth.middleware.js`, `modules/auth/auth.service.js` (`switchRole`, `startHosting`, active role in `sanitizeUser` and `issueSession`), `modules/landlord/tenantdirectory/tenantdirectory.service.js` (linking and removal), `modules/landlord/land/landCompanies.service.js`, `scripts/backfill-roles.js`.
- Client: `components/common/SpaceSwitcher.jsx` (menu and header button), `context/AuthContext.jsx` (`switchRole`, `startHosting`), `pages/LoginPage.jsx`, `pages/SignUpPage.jsx`.
- Tests: `apps/server/src/modules/auth/roles.test.js`.

## Messaging with multi-role accounts

Workspace messaging treats the other person as whatever they are **in that property**: its landlord, staff, or a resident of the unit. Their main role doesn't matter, so a resident whose main role is landlord can still be reached in resident chat. Building-level contacts are merged, so a landlord of several buildings shows once, with all the building names.

## Demo data

`npm run seed:roles` (after `migrate:roles`) makes `andrea@jptl.dev` a resident and host, and `guest@jptl.dev` a renter and company login. See [`../HOW-IT-WORKS.md`](../HOW-IT-WORKS.md).

## Known limits

- Staff can't combine roles; use a separate email.

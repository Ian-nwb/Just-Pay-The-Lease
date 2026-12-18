title: Superadmin guide
for: JPTL administrators
intro: How to run the platform. You can see and change everyone's records, so work carefully.

# Getting started
1. Open the superadmin site and sign in with your administrator email and password.
1. Open **Security** and click **Set up authenticator app**. Add the key to your app, then enter the 6-digit code.
1. Save the recovery codes offline. Each one works once, and they're shown only once.

# Overview @overview
Accounts, land, homes, open repairs, recent sign-ins and the database size.
- **Connected services** shows if file storage, email and online payments are set up. Without email, invitations and replies can't be sent.
## Maintenance mode
- Use the toggle to lock the platform while you work on it. Everyone except superadmins is kept out until you turn it off.

# Public listings @homes
## Take down a listing
1. Open **Land** or **Homes** and find the listing.
1. Click **Take down listing**, write a reason and confirm. The owner sees the reason and can't publish it again.
1. Click **Allow listing again** when it's fixed. The owner then publishes it themselves.

# Properties and units @properties
- **Properties Registry** lists every property. Search it, filter by category, and create, edit or deactivate one.
- **Units Inventory** does the same for units.
! Occupied properties and units can't be deactivated. Move the tenant out first. Deactivating keeps the records. Deleting doesn't.

# Users @users
- Open **User & Tenant Hierarchy** to search by name, email or phone.
- Click **Create User** to add one, or edit a user to change their details or set a new password.
- Deactivating someone signs them out and keeps their records. You can reactivate them later.
! Delete an account only when you're sure. It can't be undone.

# Sign-ins and history @audit
- **Live Login Monitor** shows who is signed in and recent sign-ins, with their IP address. Click **Export CSV** to save them.
- **Audit Trail** shows who did what and when. Filter by role or record type, and export it.

# Notices @notices
- Open **Notices**, choose who it's for, write a title and message, and click **Send notice**.
! It appears under the bell in each person's account. It isn't emailed, and it can't be taken back.

# Backups and data @data
## Export everything
1. Open **Data**, enter your password and click **Download backup**.
! The file holds personal details, scrambled passwords and 2FA secrets. Keep it private, and never put it in a public GitHub repo. Photos and files aren't included.
## Restore a backup
1. Choose the file and click **Check file**. You see what would change first.
1. Choose to add only missing records, or to overwrite different ones too. Nothing is ever deleted.
## Get one table
- Click **CSV** beside a table to open it in Excel or Google Sheets. Passwords and 2FA secrets are left out.

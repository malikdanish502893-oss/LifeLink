# LifeLink 3 | Blood donation coordination

Extract to a NEW folder. Keep your old LifeLink folder and database as a separate backup. A fresh install starts with no members or sample data. Classroom and email modes have separate databases. There are no preset logins. Use fictional health and contact information for assessment.

## Upgrade from version 2

Stop the old server with Ctrl+C. Keep a private backup of the old project. To preserve accounts, copy its entire .local folder into the new LifeLink-v3 folder **before first launch**. Keep the database and key together. If you previously configured a sender, copy your private .env too. Do not copy node_modules. Use the same startup mode. On first launch the app adds the new columns and single-administrator constraint. If you had more than one administrator in the same v2 database, reconcile those assignments with the database owner before upgrading. No administrator is automatically removed. Old phone-only consent cannot authorize name sharing. Donors can renew permission under Matches → Accepted → View details. Use the previous project backup to roll back.

## Administrator quick start

1. Choose a trusted account dedicated to administration. If it already has admin access, just sign in. Otherwise register once, verify the email and save the name and city under Profile. Leave the blood group at Requester only. Sign out and stop the server.
2. In the classroom database run `npm.cmd run admin -- admin@example.test --classroom`, substituting the registered address. For real-email mode omit --classroom. Only the server operator can assign the role. Only one admin per database is allowed. Restart with the same mode. The administrator uses the same email and password on future visits.
3. Overview shows pending work, unread notices and accepted donors awaiting contact release. Review pending opens all pending requests. Check details directly with the requester or facility before choosing Approve or Reject. Approval is a human decision. The app checks required fields, status and deadlines. It does not verify a hospital or clinical suitability.
4. Users → Donors or Requesters → View history lists profile details, submitted requests, offers, donations and account actions. Users may appear in both lists. Use Suspend or Restore to control access. Inbox opens related requests. Audit log shows recent actions.
5. A donor with a saved phone accepts and checks permission for name and phone sharing. As admin, open Ready to share → View details → Share name & phone, then confirm. The requester gets an in-app notice and sees the name and phone in My requests → View details. Notifications contain no phone number. The app forwards the contact without displaying the number in the admin directory. Donor withdrawal, changed identity or phone, revoked permission, expiry and closure prevent subsequent access. The system cannot erase copies someone already made.

## First run

Install Node.js 24 LTS from https://nodejs.org/ and open the folder containing package.json in VS Code. In the PowerShell terminal run

```powershell
npm.cmd ci
npm.cmd run classroom
```

Open http://127.0.0.1:5173 and choose Create account. Use invented emails such as donor@example.test. Read the six-digit test code in the same terminal. Enter it within 10 minutes. Resend is available after 60 seconds. Each new code replaces the last. Five incorrect attempts invalidate it. In this mode the terminal simulates an inbox and cannot verify ownership. Run only on a trusted personal machine. For macOS/Linux use npm instead of npm.cmd.

## Real inbox delivery for the laptop server

1. Stop the server with Ctrl+C. In PowerShell run `Copy-Item mail.example .env` once. Edit only .env. Never put passwords in mail.example or chat.
2. Gmail example. For an eligible sender account with 2-Step Verification use https://myaccount.google.com/apppasswords to generate an app password for LifeLink. Enter the sender address in SMTP_USER and SMTP_FROM. Set SMTP_PASS to the app password without spaces inside quotes. Keep SMTP_HOST=smtp.gmail.com and SMTP_PORT=465. Do not use your normal Google password. If app passwords are unavailable use a verified SMTP provider with its corresponding host, sender, credentials and port 465 (TLS) or 587 (STARTTLS).
3. Run `npm.cmd run mailcheck` to test encrypted connectivity and authentication. This sends no email. Run `npm.cmd start` or use Start-LifeLink.cmd. Check that no classroom banner appears. Register using an inbox you control. If delivery fails, inspect spam, sender authorization and provider limits. No terminal fallback occurs in email mode.
4. Use an email with valid syntax and a password of at least 12 characters, up to 72 UTF-8 bytes, with uppercase and lowercase letters, a digit and a symbol. Verify the code and save a profile. For a fresh registration after an interrupted verification wait one minute and register again. For verified accounts use Forgot password.
5. This server accepts connections only from this laptop. An inbox can be external, but friends opening 127.0.0.1 on their own computers will reach their own computers. Follow docs/Hosting.md for a public multi-user site. Hosted Supabase Auth has separate users and sender settings.

## Demonstrate all three roles

- Create three separate accounts. Complete each profile. For the donor choose B+, Islamabad and G-8, enable availability and invitations, and save a fictional phone. For the requester and moderator leave the group as Requester only.
- Stop the server. In email mode run `npm.cmd run admin -- coordinator@example.com` with the exact verified coordinator email. For a classroom account use `npm.cmd run admin -- coordinator@example.test --classroom`. Restart the same mode. Only the person with local server access should run this command. Never promote an untrusted account.
- Sign in as requester. Select Request blood. Enter B+, Student Clinic, Islamabad, G-8, 2 units and a future deadline. Submit and check Pending. Sign out.
- As coordinator approve the request. As donor open Matches, then accept without sharing. The requester sees a private contact. The donor may now grant consent on this request. As administrator, authorize sharing from Ready to share. Verify the contact appears to the requester. Return as the donor and revoke permission. Mark the request fulfilled as requester. Further acceptance and contact viewing are blocked.
- Switch by signing out and back in. Each account can request, and adding a donor group enables donor participation. Moderation is separate. No clinical approval, compatibility determination or emergency dispatch is performed.

## Private VS Code records

Stop the server before exporting. Choose the command matching your mode.

| Mode | PowerShell command |
|---|---|
| Email on laptop | npm.cmd run records |
| Classroom | npm.cmd run records -- --classroom |

Open .local/records.json in VS Code. This is a snapshot, so repeat the command to refresh. It replaces the previous snapshot. The top-level mode identifies the source. users contains email, verification, name, city, area, group, flags, roles, account ID, encrypted phone and password_scrypt. Match users.id to requests.owner, responses.donor, donations.donor, messages.author, events.actor and notices.recipient. Requests and responses use request IDs. No cleartext passwords, salts, OTPs, session tokens or phone keys are exported. Hashes remain sensitive. Never send this file, push it to GitHub or use it in screenshots. Delete it after inspection. The server does not serve this folder. Hosted Supabase credentials are managed separately and unavailable through the local export.

Database folders are .local/v2-pg and .local/practice-pg. The encryption key is .local/key. Protect the entire folder. Make a private stopped-server backup before moving the app. The key must match the database. Anyone with laptop access may see local data. This prototype requires further operational and security review before handling real records.

## Testing and source

Run npm.cmd test for the automated suite. Run node tests/load.mjs for an in-memory benchmark. Local HTML is compiled by Vite. The front end is in src, business rules in server/core.js, local identity in server/accounts.js and the cloud function in netlify/functions/api.mjs. Database definitions are in schema.sql and hosted-role.sql. Documentation, diagrams, screenshots, test results and hosting steps are under docs.

Forms use autocomplete controls, new field identifiers and fresh input values. Browsers can override these settings. If an old suggestion appears, select that suggestion with the down arrow and try Shift+Delete on Windows, or check the browser's autofill settings. Saved browser suggestions are independent of the database.

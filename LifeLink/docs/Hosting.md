# Hosted classroom deployment

Local execution works without external accounts. The following deployment requires accounts owned by the team. No repository, cloud project or collaborator is provisioned in the archive.

## 1. Public source

Create an empty public repository named LifeLink under the correct GitHub account. In a clean extracted directory run these commands after checking the staged list for secrets and private files.

```sh
git init -b main
git add .
git status --short
git commit -m "LifeLink classroom application and tests"
git remote add origin https://github.com/YOUR-ACCOUNT/LifeLink.git
git push -u origin main
```

Replace YOUR-ACCOUNT. Invite your instructor and team under Settings > Collaborators. Confirm invitation acceptance before reporting it. Add your verified repository and live links to SRS section 7.

## 2. Supabase

Use a fresh project with no real health records. In the SQL editor run schema.sql and then hosted-role.sql once as owner. Leave the life schema outside the Data API's exposed schemas. Do not use the postgres administrator account in the app. Assign a new long random password privately to lifelink_api using your database administration tool. Never save that password in these scripts. Confirm the role can connect using your project's pooler.

Enable email confirmation, TOTP, and the password policy requiring at least 12 characters with upper/lowercase letters, numbers and symbols in Supabase Auth. In the Confirm signup and Reset password templates use the code placeholder `{{ .Token }}` instead of a confirmation link. Set email OTP length to six digits, expiry to 600 seconds and minimum resend interval to 60 seconds. Configure custom SMTP with a verified sender for external recipients. The laptop .env does not configure Supabase. Confirm provider settings in a staging environment. Hosted retry limits follow Supabase policies. See https://supabase.com/docs/guides/auth/auth-email-templates and https://supabase.com/docs/guides/auth/auth-smtp.

## 3. Netlify

Import the GitHub project, base directory at repository root. Build with npm run build, publish dist, and enable Netlify Functions. Keep the default HTTPS hostname or configure a secure custom domain. Set these runtime variables in the Functions scope only, then redeploy.

| Name | Value |
|---|---|
| SUPABASE_URL | Project URL such as https://PROJECT.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | Browser-safe publishable key |
| DATABASE_URL | Dashboard transaction pooler URI using lifelink_api.PROJECT as username, URL-encoded password and the pooler's hostname, port and database. Omit sslmode and other SSL query overrides. |
| CONTACT_KEY | Generate privately using npm run key. Copy the 64 hex characters only. Back up securely. |

The function verifies TLS certificates. If a project needs an additional CA, supply trusted certificate configuration through the hosting environment. Never disable verification. The browser receives only the URL and publishable key. A static-only host cannot execute this API.

## 4. First administrator

Create and confirm a normal account on the live app, open it and complete Profile. Establish control over the intended account before promotion. Obtain the verified UUID from Supabase Auth. Run the following privately in the SQL editor, substituting its UUID.

```sql
UPDATE life.people SET admin=true WHERE id='VERIFIED-UUID' RETURNING id;
```

Confirm one row. Sign in again, enter the displayed enrollment secret into an authenticator and verify the six-digit code. Protect the setup secret. If enrollment is interrupted, review unverified factors in Supabase Auth. The API checks the authenticated user and requires aal2 for administrator access. No browser role switch exists.

## 5. Acceptance and operations

Use three distinct verified accounts. Reproduce the README workflow. Confirm a regular account cannot approve, an unverified session cannot request, the contact disappears after revocation, and no demo links appear. Test recovery codes and sign-out. Run a small invitation test before any larger exercise. Record URLs, timestamps and results. Configure HTTPS, restore drills, log retention, dependency updates and rate limits. Export only fictional data for assessment.

The trusted function role may read rows across users. PostgreSQL denies access by default for other roles. Per-user checks occur in server/core.js, not in per-user SQL policies. Restrict function secrets and never give database credentials to a browser. Phone values use AES-256-GCM with random nonces and user ID as authenticated data. The database still contains readable profile and matching fields. Changing the server key without a data migration will make existing phones inaccessible. Before real use arrange independent review, account recovery procedures, retention rules, consent records, endpoint throttling and a verified medical partner.

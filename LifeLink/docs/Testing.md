# Verification record

Node 24, Linux, PGlite, synthetic data. Run npm test and compare test-run.txt. Each workflow case uses the previous test fixture within its module. The authentication suite launches an isolated loopback server on port 17493. The following actual results summarize assertions exercised locally.

| ID | Description | Preconditions | Steps | Expected | Actual |
|---|---|---|---|---|---|
| TC01 | Registration | Empty auth store | Register, attempt login, verify terminal code, reuse code | Login blocked until verified, code single use | Passed, token issued only after verification |
| TC02 | Reset | Verified user | Request reset, use new code, try old session and password | Both invalid | Passed, new password worked |
| TC03 | Sign out | Active session | Logout and read dashboard | Denied | Passed, session refused |
| TC04 | Admin MFA guard | Admin marked in fixture | Call state without MFA flag | Challenge required | Passed, mfa true |
| TC05 | Contact storage | Donor profile | Save phone, inspect ciphertext, load own profile | Ciphertext differs, original restored | Passed, round trip matched |
| TC06 | Quantity | Requester | Submit zero units | Reject | Passed, rejected |
| TC07 | Pending privacy | Pending request | Read donor dashboard | No request visible | Passed, zero rows |
| TC08 | Ownership | Pending request | Edit from foreign account, edit as owner | Only owner succeeds | Passed, owner saved three units |
| TC09 | Review | Pending request | Ordinary user tries approval, then admin approves | Only admin succeeds | Passed, one donor notice |
| TC10 | Nonmatch | Non-donor | List and attempt acceptance | No listing or acceptance | Passed, both blocked |
| TC11 | Availability | Matched donor | Disable, try response, re-enable | No acceptance or duplicate alert | Passed, one invitation |
| TC12 | Acceptance | Active match | Accept twice without sharing | One response, hidden phone | Passed, duplicate denied |
| TC13 | Consent | Accepted response | Grant, read as owner and outsider, revoke | Only owner during grant | Passed, hidden after revocation |
| TC14 | Withdrawal | Sole acceptance | Withdraw, reload | Active | Passed, Active |
| TC15 | Moderation | Eligible donor | Report, send feedback, inspect admin | Two messages and events | Passed, both visible |
| TC16 | Donation | Registered donor | Record historical date and centre | One ledger row | Passed, one record |
| TC17 | Fulfillment | Accepted with consent | Fulfill, inspect contact and retry acceptance | Hidden and blocked | Passed, both checks |
| TC18 | Rejection | New pending request | Reject with Duplicate | Owner sees reason | Passed, Duplicate |
| TC19 | Expiration | Active request | Set deadline in past and attempt acceptance | Rejected and expired on next read | Passed, Expired |
| TC20 | Suspension | Active account | Cancel request, suspend, read, restore | Denied until restored, availability off | Passed, restored unavailable |

The table groups checks differently from the 30 executable test names. Earlier version 2 Chromium automation exercised account registration, six-digit verification, profile saving, request submission, sign-out and a fresh empty registration form. The desktop and narrow screenshots use classroom mode. The private export contained the test member, 128 hex characters of scrypt output and one request. A loopback TLS SMTP receiver accepted a message addressed to a fictional recipient. The check used a simulated mail server and did not contact an external mailbox. The local admin command promoted a verified profile. The benchmark is a local measurement. Windows execution, hosted authentication, provider settings, live email delivery and other browsers still need confirmation.

| ID | Description | Preconditions | Steps | Expected | Actual |
|---|---|---|---|---|---|
| TC21 | Password | Empty signup | Omit each required class or use a short value | Reject | Passed |
| TC22 | Email | New user | Register with missing domain suffix | Reject | Passed |
| TC23 | OTP resend | Pending code | Retry immediately, advance clock 61 seconds, resend, try old code | Cooldown, then replacement | Passed |
| TC24 | OTP expiry | Code issued | Advance time beyond 600 seconds and verify | Expired | Passed |
| TC25 | Attempt limit | Fresh code | Submit five bad codes then correct code | Locked until resend | Passed |
| TC26 | Mail failure | Failing transport | Register and inspect database | Pending signup rolled back | Passed |

## Version 3 regression and administrator checks

| ID | Preconditions | Steps | Expected | Actual |
|---|---|---|---|---|
| TC27 | Verified administrator | Try assigning a second admin | Unique constraint refuses | Passed |
| TC28 | New pending request | Load twice, mark inbox read | One unread notice then read | Passed |
| TC29 | Users with histories | Read profile as admin and ordinary user | Only admin succeeds | Passed |
| TC30 | Active match | Accept, grant consent, release, repeat, revoke | No premature access, one release, then hidden | Passed |

The Chromium classroom run created three accounts, restarted the server after promotion, checked the administrator’s unread banner and approved a pending request. The donor accepted and granted permission. The administrator released the contact, checked both history filters and signed out. Only the intended requester received the contact in the workflow. Separate database assertions tested outsider denial. Hosted deployment remains unverified.

# LifeLink | Software Requirements Specification
Version 3.0 • 18 December 2026 • Classroom implementation

## 1. Introduction

### 1.1 Problem identification
A student who circulates a blood request in multiple group chats may receive stale replies and expose personal contact details. A volunteer cannot easily tell whether the request has been closed. These are working assumptions from the project brief. The team has not yet conducted stakeholder interviews.

### 1.2 Purpose of selecting this project
The project combines a local coordination problem with measurable privacy, approval, database integrity and usability requirements. It permits a full demonstration using invented identities.

### 1.3 Project description
One account may request blood and volunteer. An administrator reviews requests. The application invites available volunteers with the requested self-reported group and city. The requester sees an anonymous reference until the donor permits name and phone sharing and the administrator releases the details.

### 1.4 Scope
The first release covers dashboard statistics, moderation, responses, contact control, history and in-app notices. No GPS, payments, medical tests, patient records, clinical decisions, SMS, stock accounting or emergency dispatch. Acceptance indicates willingness only. Fulfillment is requester-reported. Never rely on the demonstration in an emergency.

### 1.5 Users and stakeholders
Requesters manage their own requests. Donors manage availability and responses. Administrators moderate activity. Medical staff remain external to the application. The team maintains software and the instructor assesses it. Ask volunteers how they find requests, when they wish to share a number and how they want to withdraw. Record anonymized answers and requirement changes only after genuine elicitation.

## 2. Requirements specification

### 2.1 Functional requirements
- **FR-01** The system shall register an account.
- **FR-02** The system shall verify email by six-digit code in SMTP or configured hosted mode and use an isolated simulated mailbox only in classroom mode.
- **FR-03** The system shall authenticate by email and password.
- **FR-04** The system shall reset a password after verification.
- **FR-05** The system shall invalidate a local session on logout or request provider sign-out when hosted.
- **FR-06** The system shall restrict administrator operations by role and require hosted MFA.
- **FR-07** The system shall save a member profile.
- **FR-08** The system shall update a private phone and revoke prior contact sharing.
- **FR-09** The system shall store city and optional area.
- **FR-10** The system shall allow a member to deactivate their account.
- **FR-11** The system shall register a donor through the profile.
- **FR-12** The system shall validate the eight supported self-reported ABO/Rh groups.
- **FR-13** The system shall toggle availability.
- **FR-14** The system shall record self-reported donations.
- **FR-15** The system shall allow alerts to be disabled.
- **FR-16** The system shall create a request.
- **FR-17** The system shall assign a UUID.
- **FR-18** The system shall record group, hospital, city, area, units, urgency and deadline.
- **FR-19** The system shall allow the owner to edit a pending request.
- **FR-20** The system shall allow the owner to cancel an open request.
- **FR-21** The system shall display current status.
- **FR-22** The system shall expire overdue requests on application access.
- **FR-23** The system shall match the exact requested group.
- **FR-24** The system shall filter by city.
- **FR-25** The system shall display same-area results first.
- **FR-26** The system shall exclude unavailable or inactive donors from new invitations.
- **FR-27** The system shall deduplicate invitations.
- **FR-28** The system shall create an in-app notice on approval for each eligible opted-in donor.
- **FR-29** The system shall accept or decline an eligible request.
- **FR-30** The system shall notify the owner on acceptance.
- **FR-31** The system shall withdraw a response.
- **FR-32** The system shall mark inbox items as read.
- **FR-33** The system shall reveal a phone only for an active accepted response with consent.
- **FR-34** The system shall list pending requests for administrators.
- **FR-35** The system shall approve or reject pending requests.
- **FR-36** The system shall retain a rejection reason.
- **FR-37** The system shall suspend or restore regular accounts.
- **FR-38** The system shall show reports to administrators.
- **FR-39** The system shall display aggregate dashboard counts.
- **FR-40** The system shall record administrative actions with actor, target and time.
- **FR-41** The system shall display request history.
- **FR-42** The system shall allow the owner to mark a live request fulfilled.
- **FR-43** The system shall collect feedback.
- **FR-44** The system shall allow a matching volunteer to report a request.
- **FR-45** The system shall display recent activity.

- **FR-46** The system shall accept only valid email syntax and require confirmation before access.
- **FR-47** The system shall enforce password length, uppercase, lowercase, number and symbol rules on registration and reset.
- **FR-48** The local server shall expire six-digit codes after ten minutes and replace them on resend after a one-minute cooldown.
- **FR-49** The local operator shall be able to generate a private records snapshot including scrypt hashes.
- **FR-50** The system shall start new registration and facility fields empty and request that the browser suppress suggestions.

- **FR-51** The system shall permit one administrator per database with persistent account privileges.
- **FR-52** The system shall display pending request notices at login and allow the administrator to review all pending requests.
- **FR-53** The system shall restrict access to other members’ histories to the administrator.
- **FR-54** The system shall release a name and phone only after donor consent and an administrator action on the live request.
- **FR-55** The system shall notify the requester of contact availability and hide it after permission ends.

### 2.2 Non-functional requirements

| ID | Target | Evidence or outstanding check |
|---|---|---|
| NFR-01 | Match 1,000 synthetic volunteers within 3 seconds at p95 | Single local approval measured. Repeat hosted for p95 |
| NFR-02 | Dashboard loads within 3 seconds under documented conditions | Hosted measurement pending |
| NFR-03 | HTTPS for hosted traffic | Hosting configuration required |
| NFR-04 | Deny unauthorized record operations | TC08–13 |
| NFR-05 | Hosted admin requires MFA | TC04 tests gate only |
| NFR-06 | Use managed hosted login and salted hashes locally | Supabase Auth and local scrypt |
| NFR-07 | Phone hidden without consent | TC13 |
| NFR-08 | Signed-in requester submits within three screens | Overview and form |
| NFR-09 | Chrome, Firefox, Safari and Edge | Chromium exercised |
| NFR-10 | No client OS-specific software for hosted users | Browser design |
| NFR-11 | Responsive 320–1920 px | 375 and 1360 px inspected |
| NFR-12 | One donor response per request | Composite key and TC12 |
| NFR-13 | Separate UI, data and server code | Section 5 |
| NFR-14 | 1,000 profiles and 50 simultaneous simulated reads | Local queue tested, see benchmark.txt |
| NFR-15 | Restore a database and matching key | Restart tested, separate restore rehearsal pending |
| NFR-16 | Keyboard navigation and visible focus | Manual accessibility review pending |
| NFR-17 | Valid groups and positive units | SQL checks and TC06 |
| NFR-18 | Timestamped administrator audit | TC15 and events table |

## 3. Analysis and design

### 3.1 Design overview
Increment 1 establishes identity and profiles. Increment 2 adds moderation and matching. Increment 3 adds consent and history. Increment 4 tests and packages the application. The server locks a request before accepting a response or closing it. A unique key prevents a second record for the same volunteer.

### 3.2 Architecture
```mermaid
flowchart TD
 UI[Responsive browser] -->|Local HTTP| L[Loopback Node server]
 UI -->|HTTPS| F[Netlify function]
 UI -->|Hosted sign in| A[Supabase Auth]
 F -->|Verify user| A
 L --> C[Shared application logic]
 F --> C
 C -->|Local transaction| P[(PGlite)]
 C -->|Hosted TLS| S[(Supabase PostgreSQL)]
```

### 3.3 Database
```mermaid
erDiagram
 PEOPLE ||--o{ REQUESTS : owns
 PEOPLE ||--o{ RESPONSES : volunteers
 REQUESTS ||--o{ RESPONSES : receives
 PEOPLE ||--o{ NOTICES : reads
 REQUESTS ||--o{ NOTICES : triggers
 PEOPLE ||--o{ DONATIONS : records
 PEOPLE ||--o{ EVENTS : performs
 PEOPLE ||--o{ MESSAGES : writes
 REQUESTS o|--o{ MESSAGES : concerns
```
Every application table has UUID primary key id except responses, keyed by request and donor. People holds member profile, donor flags, protected phone and role. Requests.owner references people. Responses.request references requests and donor references people. Consent is stored on the response. Notices references recipient and request and deduplicates by kind. Donations references donor. Events references actor and stores a target UUID. Messages references author and optionally request. The schema consolidates role, profile and consent fields from the original proposal. See schema.sql for the complete data dictionary. Auth identities are independent of application records and joined by the verified UUID.

### 3.4.1 Use case model
```mermaid
flowchart LR
 R[Requester] --> A
 D[Donor] --> A
 subgraph LifeLink
 A([Manage account])
 B([Submit and track])
 C([Accept or decline])
 E([Manage consent])
 F([Moderate requests])
 G([Manage members])
 H([Review history])
 end
 R --> B
 D --> C
 D --> E
 D --> H
 M[Administrator] --> F
 M --> G
 M --> H
```

### 3.4.2 Use case descriptions

| Use case | Actor and precondition | Main flow | Alternative and outcome |
|---|---|---|---|
| UC01 Account | Visitor with test email | Register, verify, save profile | Invalid code denied. Reset supplies a fresh verification step |
| UC02 Submit and track | Active member | Open form, enter details, submit, view Pending | Invalid units rejected. Owner can edit, cancel or close |
| UC03 Respond | Available matching donor | Open match, inspect hospital, accept | Decline or withdraw. Expired requests refused |
| UC04 Consent | Accepted donor with phone | Donor grants consent, admin releases contact, requester opens details | Uncheck to revoke. Closure hides contact |
| UC05 Moderate | Authorized coordinator | Inspect pending details and approve | Reject with reason. Only approval creates invitations |
| UC06 Manage members | Administrator | Review reports, identify account, suspend | Restore keeps availability off. Admin accounts protected |
| UC07 History | Authenticated member | Open history, record past donation, inspect activity | Future dates refused. Administrator sees audit events |

### 3.4.3 Conceptual class diagram
```mermaid
classDiagram
 class Person {
  +UUID id
  +String city
  +String bg
  +Boolean available
  +updateProfile()
  +toggleAvailability()
 }
 class Request {
  +UUID id
  +String status
  +Date deadline
  +approve()
  +cancel()
  +fulfill()
 }
 class Response {
  +String decision
  +Boolean consent
  +accept()
  +withdraw()
 }
 class Notice {
  +String message
  +Boolean seen
  +markRead()
 }
 Person "1" --> "*" Request : owns
 Person "1" --> "*" Response : submits
 Request "1" --> "*" Response
 Person "1" --> "*" Notice
```

### 3.4.4 Activity diagrams
```mermaid
flowchart TD
 A[Enter details] --> B{Valid?}
 B -->|No| A
 B -->|Yes| C[Save pending request]
 C --> D{Moderator approves?}
 D -->|No| E[Explain rejection]
 D -->|Yes| F[Find available matches]
 F --> G[Notify opted-in volunteers]
```
```mermaid
flowchart TD
 A[Open invitation] --> B{Still active?}
 B -->|No| C[Refuse response]
 B -->|Yes| D{Accept?}
 D -->|No| E[Record decline]
 D -->|Yes| F{Share contact?}
 F -->|Yes| G[Administrator releases contact]
 F -->|No| H[Keep phone hidden]
 G --> I[Notify requester]
 H --> I
```

### 3.4.5 State machine
```mermaid
stateDiagram-v2
 [*] --> Pending
 Pending --> Active : approve
 Pending --> Rejected
 Pending --> Cancelled
 Pending --> Expired
 Active --> InProgress : accept
 InProgress --> Active : last withdrawal
 Active --> Fulfilled
 InProgress --> Fulfilled
 Active --> Expired
 InProgress --> Expired
 Active --> Cancelled
 InProgress --> Cancelled
```

## 4. UI and screen designs

### 4.1 Overview
The navigation bar separates donor matches from the member's own requests. Status text accompanies color. A narrow viewport collapses navigation into a menu.

### 4.2 Wireframe reference
The planning brief specified a landing page, dashboard, request form and review panel. The following reconstruction is provided for design discussion. It is not a dated pre-implementation drawing. Attach original sketches if available.
```mermaid
flowchart TD
 A[Desktop shell] --> B[Top navigation]
 A --> C[Content column]
 C --> D[Page title and availability]
 D --> E[Welcome and request action]
 E --> F[Three summary counters]
 F --> G[Request cards and details]
```

### 4.3 Actual local screenshots

![Dashboard](screens/overview.png)

The donor sees nearby requests and personal counters. Availability controls new matching.

![Mobile layout](screens/mobile.png)

At 375 pixels the registration panel stacks below the brand. Required fields remain visible.

![Email verification](screens/code.png)

The email challenge offers a timed resend. The screenshot uses a simulated classroom mailbox.

![Request](screens/request.png)

The request form collects a facility, quantity and deadline. It deliberately omits patient identity.

![Pending request](screens/pending.png)

The requester tracks the submitted request. A coordinator reviews it before donors can respond.

![Sign in](screens/login.png)

Every user needs an account. The local app supports SMTP and a separate classroom mode.

![Administrator overview](screens/admin.png)

A persistent administrator reviews unread notifications and pending requests. The review queue is separate from contact release.

![Member history](screens/history.png)

The administrator can review an individual member’s requests, offers, donations and account activity. Donors and requesters can share the same account.

![Contact release](screens/share.png)

The administrator can forward contact details for a consenting volunteer. The requester receives the information in the application.

### 4.4 Navigation
```mermaid
flowchart TD
 A[Sign in] --> B[Overview]
 B --> C[Matches]
 B --> D[My requests]
 B --> E[Profile]
 B --> F[Admin review]
 C --> G[Response and consent]
 D --> H[Submit or track]
 F --> I[Approve or reject]
 G --> J[Inbox and history]
 H --> J
```

## 5. Implementation

### 5.1 Stack
HTML, CSS, JavaScript, Bootstrap Reboot, Lucide, Vite, Node.js, PGlite and PostgreSQL. Hosted adapter uses Supabase Auth, pg and Netlify Functions.

### 5.2 Structure
See README for the directory map. The compiled client contains no server key. The database, API and view layer can be tested separately.

### 5.3 Important logic
Local passwords use scrypt with a fresh 24-byte salt and parameters N=131072, r=8, p=1. Local session tokens use SHA-256 digests. Six-digit codes use HMAC-SHA-256 bound to the email and purpose. The 32-byte phone encryption key stays outside PostgreSQL. Raw matching fields remain readable to the trusted service.

### 5.4 API
POST /api accepts JSON with action, an optional target and form fields. The server derives user ID from a bearer token. State returns role-filtered records. Writes use parameterized SQL inside transactions. Admin actions require a server-side role. No external messaging API is used.

## 6. Testing
### 6.1 Test plan
Start with synthetic fixtures. Exercise positive and negative flows, then role transitions and recovery. Repeat against the hosted environment before sign-off.
### 6.2 Test cases
See [Testing.md](Testing.md) for preconditions, steps, expected and actual results and [test-run.txt](test-run.txt) for the execution log.
### 6.3 Tools
Node test runner, strict assertions, PGlite, Playwright and Chromium.

## 7. Deployment
### 7.1 Method
The local release runs on loopback. [Hosting.md](Hosting.md) describes the optional Netlify and Supabase deployment.
### 7.2 GitHub
Public repository URL, instructor username and collaborator acceptance remain outstanding. Add actual verified details before submission.
### 7.3 Execution
Install Node 24, extract the archive, run npm ci then npm run classroom. Visit http://127.0.0.1:5173.

## 8. Future enhancements
Evaluate Urdu localization, verified facility accounts, retention controls, stronger monitoring, resilient delivery and accessibility with stakeholders.

## 9. Conclusion
The local build demonstrates request coordination, moderation, privacy controls, relational integrity and repeatable tests. The project illustrates why invitation, acceptance and permission to reveal a phone are separate decisions. Operational readiness and stakeholder acceptance remain open.

## 10. References
1. OWASP Foundation. Password Storage Cheat Sheet. https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
2. OWASP Foundation. Authorization Cheat Sheet. https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
3. Supabase. Row Level Security. https://supabase.com/docs/guides/database/postgres/row-level-security
4. Supabase. Auth MFA. https://supabase.com/docs/guides/auth/auth-mfa
5. Supabase. Connecting to Postgres. https://supabase.com/docs/guides/database/connecting-to-postgres
6. World Health Organization. Blood donor selection. https://www.who.int/publications/i/item/9789241548519
7. Course project brief and SRS template supplied by the student, December 2026.

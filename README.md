# InternAlumni

An alumni community for the InternBridge ecosystem. Members can create a
separate account, edit a profile, publish posts and comments, request and accept
connections, browse company opportunities, and apply through InternBridge. The signed-in
workspace also includes a Talent Passport, alumni micro-projects, mentorship
and career matching, an application confidence center, and account safety.

Visitors see a public introduction at `/`; signed-in members see their feed
there. The landing page loads its background photographs from Pexels.

UI components live in `components/`: the landing sections and shared logo are
reusable, while the app views, shell, and member UI are grouped by feature.
`app/page.tsx` selects the appropriate view.

## Local setup

1. Run `npm install`.
2. Set `MONGODB_URI` in `.env.local` to the intended MongoDB database. The
   existing `MONGODB_URL` is also accepted; `MONGODB_URI` takes precedence.
   Optionally set `MONGODB_DB` to override the database name in the URI. The
   MongoDB 6.0+ account needs collection and index creation and read/write access.
   InternAlumni uses collections prefixed `alumni_`; it does not modify
   InternBridge collections directly.
3. Set `INTERNBRIDGE_API_KEY` to the same value as InternBridge's
   `CAMPUS_API_KEY`. Keep it server-side and never commit it. Set
   `INTERNBRIDGE_ORIGIN` if InternBridge is not at `http://localhost:4000`.
   The local InternBridge service uses HTTP, not HTTPS.
4. For photo and post image uploads, set `CLOUDINARY_URL` or all three of
   `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
   Keep these server-only credentials out of source control. Images use
   Cloudinary's authenticated delivery type and are served through
   InternAlumni only to signed-in members.
5. Start InternBridge separately, then run `npm run dev` and open
   http://localhost:3000.
6. To enable the moderation desk, set `ALUMNI_MODERATOR_IDS` to a comma-separated
   list of existing, operator-controlled `alumni_members` MongoDB `_id` values.
   The operator assigns these IDs after independently establishing control of
   the accounts. Signup, email, and profile fields never grant moderation.
7. For email verification and password recovery, configure `RESEND_API_KEY`,
   `RESEND_FROM_EMAIL` (a sender verified with Resend), and `APP_ORIGIN` (the
   exact public origin, for example `https://intern-alumni.vercel.app`).
   Configure these as server-side environment variables in the hosting project.
   In development, `APP_ORIGIN` may use HTTP only for localhost or 127.0.0.1.
   Never commit the API key. Members request a verification email in Account
   safety. Verification is required for posting, connections, mentorship,
   projects, group participation, community career/evidence sharing, and
   employer sharing. Members may still sign in, edit their community-visible
   profile, manage private data and make safety or deletion requests.

For MongoDB SRV lookups, `MONGODB_DNS_SERVERS` defaults to
`1.1.1.1,8.8.8.8`, matching InternBridge. Set it to an empty string to use
system DNS, or to a comma-separated list of resolvers. These settings affect
Node's DNS resolver for the server process.

## Production InternBridge connection

Set `INTERNBRIDGE_ORIGIN` to `https://internbridge-v1.vercel.app` and
`INTERNBRIDGE_API_KEY` to the same secret as the production InternBridge
`CAMPUS_API_KEY`. Configure these as server-side environment variables in the
InternAlumni hosting project; configure `CAMPUS_API_KEY` in the InternBridge
hosting project. Never expose the key in browser code or commit it to Git.
Redeploy each app after changing its hosting environment variables.

Local `.env` files are ignored by Git and do not configure a hosted deployment.
`.env.production.local` applies to local production runs; hosting environment
variables take precedence.

The opportunities page reports configuration or connection errors rather than
displaying sample roles. Opportunity listings and application history report
errors independently, so one can remain available if the other fails.
Moderators can check the authenticated InternBridge listing endpoint from the
moderation desk; this is an on-demand check, not continuous monitoring.
If InternBridge returns HTTP 500 and its logs say `MONGODB_URI is required`,
configure its own production MongoDB URI in the InternBridge hosting project
and redeploy it. Its health endpoint tests database readiness.
InternAlumni also exposes `GET /api/health`: it pings MongoDB, returns 503
when the check fails, and does not cache the response. Configure an external
HTTPS monitor and alert routing for this endpoint after deployment; the route
does not check email delivery, cron, queues, or the InternBridge API.
Applications use a new InternAlumni-specific student
ID; existing campus student records are not imported or linked. Each
application requires explicit consent: the member's name, email, university,
graduation year and bio are sent to InternBridge, where eligible verified
companies can discover the resulting student profile. The cover note is sent
with the application. New attempts are recorded in the member's profile with
their opportunity, date and confirmation status. A pending or unconfirmed
attempt does not prove delivery; check application status before retrying.
Existing applications predating this log will not appear in it.
Saving a verified alumni profile also sends the member's name, email, university,
graduation year and bio to InternBridge; the save fails if InternBridge does
not confirm sharing. An unverified member's changes are saved locally only.
A new application also sends the current profile and requires verified email.
InternBridge owns application status and duplicate checks.

The feed shows an introductory checklist until a member has added a headline
and introduction, saved career topics, and formed an accepted connection.
It also links to opportunities. Connection requests can include an optional
introduction, visible to the recipient and included in both members' data
exports.

Moderators create and close groups and create or cancel events under **Groups
& events**. Joining a group or RSVP is optional. Group members can see up to
24 fellow members; blocks and suspended accounts are excluded. Event RSVP
lists are private. Events display times in UTC and do not send reminders.

Members can save roles privately and revisit them under **Saved opportunities**.
The app looks up current availability in InternBridge; a removed or locally
restricted listing cannot be applied for from the saved list. Saved IDs are
included in account exports and removed with the account.
Location, compensation category and experience filters require the matching
InternBridge API update; deploy InternBridge first. Categories are supplied
by employers, not inferred from free-text stipends, so older unspecified
listings do not match category filters.

## Applications and status

Browsing and applying are free for candidates; the previous sandbox subscription
never collected payments and is no longer required. The opportunities page
still shows live statuses from InternBridge. In the **Application confidence
center**, select **Check for updates** to record a baseline and save later
observed changes to the timeline and in-app inbox. Failed checks preserve local
history; repeated observations of the same status do not create new alerts.
These are manually observed snapshots, not employer timestamps or a full audit
of upstream changes. Members may opt in under **Notifications** to daily
background application checks and a separate email digest for observed status
changes, new mentorship requests, and weekly reminders for requests pending at
least seven days. Members can separately opt in to new-job alerts based on exact
normalized matches between their saved career topics and employer-supplied job
skills. Only newly created, available listings are considered; alerts do not
guarantee that a role is still open. Matching happens locally without sending
private career topics to InternBridge. New-job alerts appear in the in-app
inbox and may be included in the next day's email digest if email updates are
enabled. Email requires a verified address and contains only links back to the
app. Push notifications are not available.

Daily processing uses a Vercel cron at 06:00 UTC and Vercel Queues (beta).
Set `CRON_SECRET` to a unique random server-side value of at least 32
characters in the Vercel production project, configure Resend and `APP_ORIGIN`
as above, and deploy the queue trigger in `vercel.json`. Never commit the
secret. Queue messages are signed using `CRON_SECRET`; changing it invalidates
messages already in flight. Check Vercel cron and queue logs for failures; Vercel does not retry
failed cron invocations automatically. Queue messages retry for up to 20
hours; Resend idempotency protects retries during its 24-hour window. The queue
consumer rejects unsigned or altered messages and requests outside Vercel
preview and production deployments. Verify the deployed trigger and its access
controls before launch. Do not expose it on another hosting platform. Delivery is not operational
until these services and credentials are configured and tested. A message
already in flight when preferences change may still be delivered. Job alerts
require the updated InternBridge cursor API, deployed first; an incomplete
catalogue scan does not advance member alert cursors.

## Talent Passport, micro-projects and matching

- Add your own evidence, optionally link to supporting material, and choose
  whether it appears on your signed-in alumni profile. New records are private by
  default and always **Self-declared**. Uploading a PDF, linking a portfolio, or
  finishing a micro-project does not verify evidence. **Institution-verified**
  and **Employer-confirmed** display only when genuine issuer provenance has
  been recorded through a trusted data source. There is no issuer integration
  or member/moderator action to grant those labels. A trusted import, if added
  by the operator, must verify the claim with the stated issuer and store
  `attestation: { level, issuer, reference, confirmedAt }` on the evidence row
  (with `confirmedAt` as a BSON date). Do not populate it from user claims or
  unverified documents.
- Alumni can host scoped micro-projects with deliverables, effort, work format
  and compensation or volunteer terms. Hosts accept or decline applications.
  Participants submit work as a private note or HTTPS link; hosts record
  changes requested or completion with feedback. Closing a project stops new
  applications, not active work. InternAlumni does not host project files or
  collect payments. Projects and participation are independent of InternBridge.
- Save private career topics and a preferred mentoring format to get reasoned
  matches. Members can opt in to offer mentorship and accept or decline
  requests. Mentors may share availability with alumni; optional scheduling
  links are visible only to accepted mentees. Requests include a session goal.
  Ranking uses topic/skill overlap and, for mentors, compatible formats;
  institution, employer, degree, network size, and evidence labels are not
  ranking signals. Links open third-party sites; use sources you trust.
- Members may request optional alumni verification in Account safety.
  Moderators must independently check the claim before approving it, record a
  review note, and cannot review their own request. Only an approved claim
  displays a verified institution and year on the member's profile. Changing
  the member's name requires a new review. References are visible to
  moderators; do not submit sensitive identity documents or numbers.

## Safety and moderation

Members can change passwords, revoke all current sessions, block/unblock
members, and track private reports. Blocked members cannot interact through
the app, and their public activity is hidden from each other. Previous project
records are retained; blocking does not invalidate links already shared.

Report controls are on opportunities, projects, member profiles, posts and
comments. Moderators can resolve without restriction, hide reported content
or opportunities locally, and suspend member access. The desk records decisions
and supports restoring restricted targets. A local opportunity restriction
prevents new applications from InternAlumni but does not alter the upstream
listing or existing applications. Reports are only visible to the reporter
and moderators; moderation notes stay in the desk. A moderator can forward
an opportunity report to InternBridge with only the public opportunity ID,
a random report reference, and a reason category. Identity, submitted text,
and internal notes are not forwarded.

## Profiles and career entries

Members can upload or remove a profile photo and attach an image with an
accessible description to a post. Images must be JPEG, PNG or WebP, up to 5 MB.
They are hosted on Cloudinary and shown to signed-in members; do not upload
confidential images. Signed Cloudinary URLs grant access to anyone who obtains
them, so keep Cloudinary credentials, logs, and asset settings protected.
Members can edit their own visible posts and delete their posts, images and
comments. If image deletion fails, the post is hidden and the member can retry
from the feed. Moderators can also hide reported posts and associated images.

Members can add, edit and delete career roles or milestones. Each entry is
private by default or can be made visible to signed-in alumni on the member's
directory profile. Changing visibility does not publish an automatic feed post
or share the entry with InternBridge.

Academic document uploads and downloads have been removed. Existing documents
remain in MongoDB until an operator purges them. Deploy this removal to every
instance first, confirm the intended database and take any required approved
backup, then run `node scripts/purge-academic-documents.mjs` with `MONGODB_URI`
and an explicit `MONGODB_DB` set to preview the count. To permanently delete
those records, rerun with `--apply --confirm-delete-alumni-documents`.
This does not delete database backups; apply the approved retention and
deletion policy to backups separately and repeat the purge after restoration.

Members can export profile details, text activity, connections,
application records, passport evidence, project activity, matching
preferences, submitted reports and block records as JSON from their profile.
The export does not contain uploaded files or private moderation notes.

The server action request limit is 6 MB including multipart overhead; hosting
providers or reverse proxies may impose lower limits. Image format
checks do not provide malware scanning.

## Deployment limitations

This is not a production-ready identity or moderation system. It does not
provide MFA or offer private messaging. Alumni verification relies on
moderators independently checking claims; configuring moderators alone does
not verify anyone. Email
verification and password recovery require a configured Resend sender and
origin; verify end-to-end delivery and configure network-level abuse controls
before public launch. Recovery links expire after 30 minutes and verification
links after 24 hours; both are single-use. Signed-in members can see other profiles and
community activity subject to blocking and moderation.
Connection requests do not create private communication channels. The
directory uses paginated server-side search and the feed shows up to 50 recent
posts. Arrange verified identity, account recovery, abuse controls, content
moderation, privacy/retention and data-deletion processes before public use.
Account safety includes an InternBridge withdrawal request and a
password-confirmed account deletion flow; both depend on InternBridge being
reachable and confirming withdrawal. Deletion removes the current profile photo
and post images from Cloudinary before deleting local records. If cleanup fails,
the account remains for retry, although InternBridge data has already been
withdrawn and some images may already be gone. Concurrent image uploads and
InternBridge profile or application submissions must finish first. If an interrupted server process leaves an account operation or
deletion marked in progress, an operator must verify it is no longer running
before clearing the member's `accountOperations` or `accountDeletionPending`
field. Existing orphaned assets, Cloudinary backups, database backups and
retained records still require operator-managed retention and deletion.

Use HTTPS in production, secure MongoDB, and configure a trusted deployment
environment. Cookies are secure in production. Login throttling is per email
and is not a substitute for network-level abuse controls. Do not expose the
InternBridge API key to browsers or use a campus-wide API key in an untrusted
environment.

Run `npm test` (Node.js 24 or later), `npm run lint`, and `npm run build` to
validate changes.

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

For MongoDB SRV lookups, `MONGODB_DNS_SERVERS` defaults to
`1.1.1.1,8.8.8.8`, matching InternBridge. Set it to an empty string to use
system DNS, or to a comma-separated list of resolvers. These settings affect
Node's DNS resolver for the server process.

The opportunities page reports configuration or connection errors rather than
displaying sample roles. Opportunity listings and application history report
errors independently, so one can remain available if the other fails.
Applications use a new InternAlumni-specific student
ID; existing campus student records are not imported or linked. Each
application requires explicit consent: the member's name, email, university,
graduation year and bio are sent to InternBridge, where eligible verified
companies can discover the resulting student profile. The cover note is sent
with the application. New attempts are recorded in the member's profile with
their opportunity, date and confirmation status. A pending or unconfirmed
attempt does not prove delivery; check application status before retrying.
Existing applications predating this log will not appear in it.
Editing an alumni profile later does not automatically
update an already shared InternBridge profile; another application syncs the
current profile. InternBridge owns application status and duplicate checks.

## Applications and status

Browsing and applying are free for candidates; the previous sandbox subscription
never collected payments and is no longer required. The opportunities page
still shows live statuses from InternBridge. In the **Application confidence
center**, select **Check for updates** to record a baseline and save later
observed changes to the timeline and in-app inbox. Failed checks preserve local
history; repeated observations of the same status do not create new alerts.
These are manually observed snapshots, not employer timestamps or a full audit
of upstream changes. There are no background checks, email alerts, or push
notifications.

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
  requests. Optional scheduling links are visible only to accepted mentees.
  Ranking uses topic/skill overlap and, for mentors, compatible formats;
  institution, employer, degree, network size, and evidence labels are not
  ranking signals. Links open third-party sites; use sources you trust.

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

## Profiles, career entries, and documents

Members can upload or remove a profile photo and attach an image with an
accessible description to a post. Images must be JPEG, PNG or WebP, up to 5 MB.
They are hosted on Cloudinary and shown to signed-in members; do not upload
confidential images. Signed Cloudinary URLs grant access to anyone who obtains
them, so keep Cloudinary credentials, logs, and asset settings protected. There is
no member-side post deletion; moderators can hide reported posts and their
associated images.

Members can add, edit and delete career roles or milestones. Each entry is
private by default or can be made visible to signed-in alumni on the member's
directory profile. Changing visibility does not publish an automatic feed post
or share the entry with InternBridge.

Academic documents are PDF-only, up to 5 MB, and stored in the configured
MongoDB database, not Cloudinary. Only the owner can download or delete them
through InternAlumni, and documents are not submitted with InternBridge
applications. Downloads are attachments rather than inline previews. Protect
the database and backups, and configure encryption, access controls, retention,
and scanning appropriate for sensitive documents before production use.
Removing a document from the app does not erase database backups.

Members can export profile details, text activity, connections, document
metadata, application records, passport evidence, project activity, matching
preferences, submitted reports and block records as JSON from their profile.
The export does not contain uploaded files or private moderation notes.

The server action request limit is 6 MB including multipart overhead; hosting
providers or reverse proxies may impose lower limits. Image/document format
checks do not provide malware scanning.

## Deployment limitations

This is not a production-ready identity or moderation system. It does not
verify email addresses or alumni status, provide password recovery or MFA,
delete accounts, or offer private messaging. Signed-in members can see other
profiles and community activity subject to blocking and moderation.
Connection requests do not create private communication channels. The
directory uses paginated server-side search and the feed shows up to 50 recent
posts. Arrange verified identity, account recovery, abuse controls, content
moderation, privacy/retention and data-deletion processes before public use.
InternBridge has its own deployment requirements and does not currently offer
an API to revoke or delete shared student data; coordinate such requests with
its operator.

Use HTTPS in production, secure MongoDB, and configure a trusted deployment
environment. Cookies are secure in production. Login throttling is per email
and is not a substitute for network-level abuse controls. Do not expose the
InternBridge API key to browsers or use a campus-wide API key in an untrusted
environment.

Run `npm test` (Node.js 24 or later), `npm run lint`, and `npm run build` to
validate changes.

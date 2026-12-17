import Link from "next/link";
import Image from "next/image";
import { Flag, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { changePassword, deleteAccount, forwardOpportunityReport, restoreTarget, reviewReport, signOutEverywhere, updateBlock, withdrawSharing } from "@/app/safety-actions";
import { requestEmailVerification } from "@/app/account-actions";
import { requestAlumniVerification, reviewAlumniVerification } from "@/app/verification-actions";
import { checkBridgeConnection } from "@/app/bridge-actions";
import type { SafetyReport } from "@/lib/alumni-models";
import { isModerator, objectId } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { directoryPage } from "@/lib/marketplace";
import { DateStamp, EmptyState, FeatureLink, Status } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { SubmitButton } from "./submit-button";

export async function AccountSafety({ member }: { member: Member }) {
  const db = await store();
  const [blocks, reports] = await Promise.all([
    db.blocks.find({ by: member._id }).sort({ createdAt: -1 }).toArray(),
    db.reports.find({ reporterId: member._id }).sort({ createdAt: -1 }).toArray(),
  ]);
  const people = await db.members.find({ _id: { $in: blocks.map((entry) => entry.target) } }, { projection: { name: 1 } }).toArray();
  return <>
    <PageTitle eyebrow="ACCOUNT SAFETY" title="You’re in control." description="Protect your sign-in, manage blocked accounts, and follow up on reports you submitted." />
    <div className="feature-grid">
      <section className="card feature-card"><ShieldCheck size={22} aria-hidden="true" /><h2>Email verification</h2><p>{member.emailVerifiedAt ? "Your email address is verified." : "Your email address is not verified. Request a link to confirm it; this does not verify alumni status."}</p>
        {!member.emailVerifiedAt && <form action={requestEmailVerification}><SubmitButton className="button outline small" pending="Sending…">Send verification email</SubmitButton></form>}
      </section>
      <section className="card feature-card"><ShieldCheck size={22} aria-hidden="true" /><h2>Alumni verification</h2>
        <p>{member.alumniVerification?.status === "verified" && member.alumniVerification.name === member.name ? `Verified for ${member.alumniVerification.institution}, ${member.alumniVerification.graduationYear}.` : member.alumniVerification?.status === "pending" ? "Your request is awaiting a moderator's independent review." : "Optional: request a manual review of your alumni status."}</p>
        {member.alumniVerification?.status !== "pending" && member.alumniVerification?.status !== "verified" && <form action={requestAlumniVerification} className="feature-form">
          <label>Institution<input name="institution" required maxLength={160} defaultValue={member.university} /></label>
          <label>Graduation year<input name="graduationYear" required pattern="(199[0-9]|20[0-9]{2}|2100)" maxLength={4} defaultValue={member.graduationYear} /></label>
          <label>Reference for review<textarea name="reference" required maxLength={500} placeholder="Describe how a moderator can independently check your alumni status." /></label>
          <p className="muted">Only moderators can see the reference. Do not include passwords, identity numbers, or sensitive documents. A verified institution and year are visible on your profile.</p>
          <SubmitButton className="button outline small">Request verification</SubmitButton>
        </form>}
      </section>
      <section className="card feature-card"><KeyRound size={22} aria-hidden="true" /><h2>Change password</h2><p>Use a unique password of 12–128 characters. Changing it signs out every device.</p>
        <form action={changePassword} className="feature-form">
          <label>Current password<input type="password" name="current" autoComplete="current-password" required maxLength={128} /></label>
          <label>New password<input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
          <label>Repeat new password<input type="password" name="confirmation" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
          <SubmitButton>Change password</SubmitButton>
        </form>
      </section>
      <section className="card feature-card"><LockKeyhole size={22} aria-hidden="true" /><h2>Sign out everywhere</h2><p>End all current InternAlumni sessions, including this browser. Sign-ins on InternBridge are not affected.</p>
        <details className="feature-disclosure"><summary>Review sign-out</summary><form action={signOutEverywhere} className="feature-form"><p className="muted">Make sure you know your password before continuing.</p><SubmitButton className="button outline small" pending="Signing out…">Sign out all devices</SubmitButton></form></details>
        <FeatureLink href="/?view=profile">Profile and data controls</FeatureLink>
      </section>
      <section className="card feature-card"><ShieldCheck size={22} aria-hidden="true" /><h2>Withdraw shared data</h2><p>Ask InternBridge to remove the shared profile fields and application data. Re-enabling sharing requires a profile update with newer consent.</p>
        <details className="feature-disclosure"><summary>Review data withdrawal</summary><form action={withdrawSharing} className="feature-form"><p className="muted">This removes eligible shared profile and application records from InternBridge. It does not delete your InternAlumni account.</p><SubmitButton className="button outline small" pending="Withdrawing…">Withdraw InternBridge sharing</SubmitButton></form></details>
      </section>
      <section className="card feature-card"><LockKeyhole size={22} aria-hidden="true" /><h2>Delete account</h2><p>Permanently delete your InternAlumni account after confirming password and withdrawal with InternBridge. If image cleanup fails, your account remains so you can retry; some images may already have been removed.</p>
        <details className="feature-disclosure"><summary>Review permanent deletion</summary><form action={deleteAccount} className="feature-form">
          <label>Password<input type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
          <label>Type DELETE<input name="confirmation" required maxLength={6} pattern="DELETE" /></label>
          <SubmitButton className="button outline small" pending="Deleting…">Delete account</SubmitButton>
        </form></details>
      </section>
    </div>
    <div className="list-heading"><h2>Blocked members</h2></div>
    <section className="card feature-card"><p>Block from a member’s profile. Blocking hides profiles and public activity from each other and prevents new interactions. Existing project records aren’t deleted.</p>
      {blocks.length ? <ul className="feature-list">{blocks.map((entry) => <li key={entry._id.toHexString()}>
        <strong>{people.find((person) => person._id.equals(entry.target))?.name || "Alumni member"}</strong>
        <form action={updateBlock}><input type="hidden" name="memberId" value={entry.target.toHexString()} /><input type="hidden" name="command" value="unblock" /><SubmitButton className="button outline small">Unblock</SubmitButton></form>
      </li>)}</ul> : <p className="muted">You haven’t blocked anyone.</p>}
    </section>
    <div className="list-heading"><h2>Your reports</h2></div>
    {reports.length ? <div className="card feature-card"><ul className="feature-list">{reports.map((report) => <li key={report._id.toHexString()}>
      <div><p className="feature-kicker">{report.kind}</p><strong>{report.targetLabel}</strong><p>{report.reason} · <DateStamp date={report.createdAt} /></p></div>
      <Status value={report.state === "resolved" ? "Reviewed" : "Awaiting review"} tone={report.state === "resolved" ? "good" : undefined} />
    </li>)}</ul></div> : <EmptyState icon={Flag} title="No reports submitted"><p>Use the report link on an opportunity, project, profile, post, or comment. Reports aren’t shared with the person or company you reported.</p></EmptyState>}
  </>;
}

async function ReportContext({ report }: { report: SafetyReport }) {
  if (report.kind === "opportunity") return <p className="muted">Use the opportunity ID above to check the listing with the InternBridge operator.</p>;
  const id = objectId(report.target);
  if (!id) return null;
  const db = await store();
  if (report.kind === "post") {
    const post = await db.posts.findOne({ _id: id, deletingAt: { $exists: false } }, { projection: { content: 1, image: 1, imageAlt: 1 } });
    return post ? <details className="feature-disclosure"><summary>Inspect reported post</summary>
      {post.content && <p className="feature-copy moderation-context">{post.content}</p>}
      {post.image && <Image className="post-image moderation-context" src={`/api/images/post/${report.target}?report=${report._id.toHexString()}`} alt={post.imageAlt || "Image attached to the reported post"} width={720} height={500} unoptimized />}
    </details> : <p className="muted">The original post no longer exists.</p>;
  }
  if (report.kind === "comment") {
    const comment = await db.comments.findOne({ _id: id }, { projection: { content: 1, postId: 1 } });
    const post = comment && await db.posts.findOne({ _id: comment.postId, deletingAt: { $exists: false } }, { projection: { content: 1 } });
    return comment ? <details className="feature-disclosure"><summary>Inspect reported comment</summary>
      <p className="feature-copy moderation-context">{comment.content}</p>
      {post?.content && <p className="feature-copy moderation-context"><strong>Original post: </strong>{post.content}</p>}
    </details> : <p className="muted">The original comment no longer exists.</p>;
  }
  if (report.kind === "project") {
    const project = await db.projects.findOne({ _id: id }, { projection: { summary: 1, deliverable: 1, terms: 1 } });
    return project ? <details className="feature-disclosure"><summary>Inspect reported brief</summary>
      <p className="feature-copy moderation-context">{project.summary}</p>
      <p className="feature-copy moderation-context"><strong>Expected deliverable: </strong>{project.deliverable}</p>
      <p className="feature-copy moderation-context"><strong>Participation terms: </strong>{project.terms}</p>
    </details> : <p className="muted">The original project no longer exists.</p>;
  }
  const targetMember = await db.members.findOne({ _id: id }, { projection: { headline: 1, bio: 1 } });
  return targetMember ? <details className="feature-disclosure"><summary>Inspect reported profile</summary>
    <p className="feature-copy moderation-context">{[targetMember.headline, targetMember.bio].filter(Boolean).join("\n") || "This profile does not have a headline or bio."}</p>
  </details> : <p className="muted">The original profile no longer exists.</p>;
}

function BridgeReportControl({ report }: { report: SafetyReport }) {
  if (report.kind !== "opportunity") return null;
  if (report.forwardedAt) return <Status value="Forwarded to InternBridge" tone="good" />;
  return <details className="feature-disclosure"><summary>Forward to InternBridge</summary>
    <form action={forwardOpportunityReport} className="feature-form">
      <input type="hidden" name="id" value={report._id.toHexString()} />
      <p className="muted">Sends the opportunity ID, a randomly generated report reference, and a reason category only. The reporter’s identity and the report text stay local.</p>
      <SubmitButton className="button outline small" pending="Forwarding…">Forward anonymous report</SubmitButton>
    </form>
  </details>;
}

export async function Moderation({ member, page }: { member: Member; page: number }) {
  if (!isModerator(member._id)) return <EmptyState icon={ShieldCheck} title="Moderators only"><FeatureLink href="/?view=safety">Go to account safety</FeatureLink></EmptyState>;
  const db = await store();
  const [pending, resolvedCount, verifications] = await Promise.all([
    db.reports.find({ state: { $in: ["open", "reviewing"] } }).sort({ createdAt: 1, _id: 1 }).toArray(),
    db.reports.countDocuments({ state: "resolved" }),
    db.members.find({ "alumniVerification.status": { $in: ["pending", "verified"] }, suspendedByReport: { $exists: false } }).sort({ "alumniVerification.status": 1, "alumniVerification.requestedAt": 1 }).limit(50).toArray(),
  ]);
  const size = 20;
  const current = directoryPage(page, resolvedCount, size);
  const reviewed = await db.reports.find({ state: "resolved" }).sort({ resolvedAt: -1, _id: -1 }).skip((current - 1) * size).limit(size).toArray();
  return <>
    <PageTitle eyebrow="MODERATION DESK" title="Review safety reports." description="Review context, record a reason for each decision, and restrict unsafe listings or community activity within InternAlumni." />
    <div className="feature-hero"><div className="feature-icon"><ShieldCheck aria-hidden="true" /></div><div><h2>Local enforcement only</h2><p>Restricting an opportunity hides it and prevents new applications here. It doesn’t remove the listing on InternBridge. Member restrictions suspend sign-in without deleting account data.</p></div></div>
    <section className="card feature-card"><h2>InternBridge connection</h2><p>Check the authenticated listing endpoint, including its database query. This does not test applications or email delivery.</p><form action={checkBridgeConnection}><SubmitButton className="button outline small" pending="Checking…">Check connection</SubmitButton></form></section>
    <div className="list-heading"><h2>Alumni verification</h2><span>First 50 pending or verified</span></div>
    {verifications.length ? <div className="feature-grid">{verifications.map((person) => {
      const request = person.alumniVerification;
      if (!request) return null;
      return <article className="card feature-card" key={person._id.toHexString()}>
        <div className="feature-card-line"><h3>{request.name}</h3><Status value={request.status} /></div>
        <p>{request.institution} · {request.graduationYear}</p><p className="feature-copy">{request.reference}</p>
        {person._id.equals(member._id) ? <p className="muted">Another moderator must review your request.</p> : <form action={reviewAlumniVerification} className="feature-form">
          <input type="hidden" name="memberId" value={person._id.toHexString()} />
          <label>Review note<textarea name="note" required maxLength={500} placeholder="Record the independent source checked or reason for the decision." /></label>
          {request.status === "pending" ? <><label className="consent"><input type="checkbox" name="confirmed" value="yes" /><span>I independently checked this claim with a reliable source.</span></label>
            <div className="feature-actions"><SubmitButton name="decision" value="verify">Verify alumni status</SubmitButton><SubmitButton name="decision" value="decline" className="button outline small">Decline</SubmitButton></div></>
            : <SubmitButton name="decision" value="revoke" className="button outline small">Revoke verification</SubmitButton>}
        </form>}
      </article>;
    })}</div> : <p className="muted">No pending or verified alumni requests.</p>}
    <div className="list-heading"><h2>Review queue</h2><span>{pending.length} pending</span></div>
    {pending.length ? <div className="feature-grid">{pending.map((report) => <article className="card feature-card" key={report._id.toHexString()}>
      <div className="feature-card-line"><span className="feature-kicker">{report.kind} report</span><Status value={report.state} tone="warm" /></div>
      <h3>{report.targetLabel}</h3><p>{report.reason} · <DateStamp date={report.createdAt} /></p><p className="muted">Target ID: {report.target}</p>
      {report.details && <p className="feature-copy">{report.details}</p>}
      <ReportContext report={report} />
      <BridgeReportControl report={report} />
      <form action={reviewReport} className="feature-form">
        <input type="hidden" name="id" value={report._id.toHexString()} />
        {report.state === "reviewing" ? <><p className="muted">A review is in progress. If it was interrupted, retry the saved decision after one minute.</p><SubmitButton name="decision" value="resume" className="button outline small">Retry saved decision</SubmitButton></> : <>
          <label>Internal decision note<textarea name="note" required maxLength={1500} placeholder="Record what you reviewed and why you took this action." /></label>
          <div className="feature-actions"><SubmitButton name="decision" value="dismiss" className="button outline small">Resolve without restriction</SubmitButton>
            {!(report.kind === "member" && report.targetMemberId && isModerator(report.targetMemberId)) && <SubmitButton name="decision" value="restrict">{report.kind === "member" ? "Suspend member" : "Restrict item"}</SubmitButton>}
          </div>
        </>}
      </form>
    </article>)}</div> : <EmptyState icon={Flag} title="No pending reports"><p>New reports from alumni will appear here.</p></EmptyState>}
    <div className="list-heading"><h2>Review history</h2><span>{resolvedCount} resolved</span></div>
    <div className="card feature-card">{reviewed.length ? <ul className="feature-list review-list">{reviewed.map((report) => <li key={report._id.toHexString()}>
      <div><p className="feature-kicker">{report.kind} · {report.restoredAt ? "Restored" : report.decision === "restrict" ? "Restricted" : "Resolved without restriction"}</p><strong>{report.targetLabel}</strong><p className="feature-copy">{report.moderatorNote}</p>{report.resolvedAt && <DateStamp date={report.resolvedAt} />}<BridgeReportControl report={report} /></div>
      {report.decision === "restrict" && !report.restoredAt && <form action={restoreTarget}><input type="hidden" name="id" value={report._id.toHexString()} /><SubmitButton className="button outline small">{report.kind === "member" ? "Reinstate member" : "Restore item"}</SubmitButton></form>}
    </li>)}</ul> : <p className="muted">No reports have been resolved.</p>}</div>
    <nav className="pagination" aria-label="Moderation history pages">{current > 1 && <Link className="button outline" href={`/?view=moderation&page=${current - 1}`}>Previous</Link>}{current * size < resolvedCount && <Link className="button outline" href={`/?view=moderation&page=${current + 1}`}>Next</Link>}</nav>
  </>;
}

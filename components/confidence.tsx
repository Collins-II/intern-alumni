import Link from "next/link";
import { Bell, ClipboardCheck, History, ShieldCheck } from "lucide-react";
import { markInboxRead, refreshApplications, saveNotificationPreferences } from "@/app/confidence-actions";
import { labelStatus } from "@/lib/alumni-policy";
import { store, type Member } from "@/lib/db";
import { DateStamp, EmptyState, FeatureLink, ReportForm, Status } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { SubmitButton } from "./submit-button";

export async function ConfidenceCenter({ member }: { member: Member }) {
  const db = await store();
  const [applications, attempts] = await Promise.all([
    db.trackedApplications.find({ memberId: member._id }).sort({ appliedAt: -1, applicationId: -1 }).toArray(),
    db.applicationConsents.find({ memberId: member._id }).sort({ createdAt: -1 }).limit(50).toArray(),
  ]);
  return <>
    <PageTitle eyebrow="APPLICATION CONFIDENCE CENTER" title="Know where you stand." description="Check what was shared, track the statuses InternBridge returned, and flag an opportunity that doesn’t look right." />
    <section className="feature-hero"><div className="feature-icon"><ClipboardCheck aria-hidden="true" /></div><div><h2>Check your applications</h2><p>InternBridge owns hiring statuses. Checks save the statuses seen at that moment and add later changes to your in-app inbox. Daily checks are optional in notification settings.</p></div><form action={refreshApplications}><SubmitButton pending="Checking InternBridge…">Check for updates</SubmitButton></form></section>
    <div className="feature-grid">
      <section className="card feature-card"><ShieldCheck size={22} aria-hidden="true" /><h2>Before you apply</h2><p>Confirm the role, employer, work mode, and compensation terms. Don’t pay to apply or send identity or banking documents in a cover note. If a listing appears unsafe, report it privately.</p><FeatureLink href="/?view=opportunities">Browse opportunities</FeatureLink></section>
      <section className="card feature-card"><Bell size={22} aria-hidden="true" /><h2>Understand sharing</h2><p>When you consent, InternBridge gets your name, email, university, graduation year and bio. The hiring company gets your cover note. Passport evidence and private PDFs are not shared.</p><FeatureLink href="/?view=notifications">Open your inbox</FeatureLink></section>
    </div>
    <div className="list-heading"><h2>Application status history</h2><span>{applications.length} tracked</span></div>
    {applications.length ? <div className="feature-grid">{applications.map((application) => <article className="card feature-card" key={application.applicationId}>
      <div className="feature-card-line"><span className="feature-kicker">Application #{application.applicationId}</span><Status value={application.status} tone="good" /></div>
      <h3>{application.title || `Opportunity #${application.opportunityId}`}</h3>
      <p>{application.company} · Applied <DateStamp date={application.appliedAt} /></p>
      <p className="muted">Last checked <DateStamp date={application.checkedAt} />. Dates in the timeline are when InternAlumni observed each status, not necessarily when the company changed it.</p>
      <details className="feature-disclosure"><summary><History size={16} aria-hidden="true" /> View status timeline</summary><ol className="feature-timeline">
        {application.history.slice().reverse().map((event) => <li key={event.at.toISOString()}><div className="feature-card-line"><Status value={event.status} /><DateStamp date={event.at} /></div></li>)}
      </ol></details>
      <ReportForm kind="opportunity" target={String(application.opportunityId)} from="confidence" />
    </article>)}</div> : <EmptyState icon={History} title="No saved application statuses"><p>Check for updates to load any applications tied to this alumni account. A first check records a baseline; later changes appear in your inbox.</p></EmptyState>}
    <div className="list-heading"><h2>Sharing and delivery receipts</h2><span>Latest 50 attempts</span></div>
    <section className="card feature-card"><p>Confirmed means InternBridge returned an application receipt, not that the employer has reviewed it. If delivery is pending or unconfirmed, check status before retrying.</p>
      {attempts.length ? <ul className="feature-list">{attempts.map((attempt) => <li key={attempt._id.toHexString()}>
        <div><strong>Opportunity #{attempt.opportunityId}</strong><p><DateStamp date={attempt.createdAt} />{attempt.applicationId && ` · Receipt #${attempt.applicationId}`}</p></div>
        <Status value={attempt.status === "confirmed" ? "Delivery confirmed" : attempt.status === "pending" ? "Delivery pending" : "Delivery unconfirmed"} tone={attempt.status === "confirmed" ? "good" : "warm"} />
      </li>)}</ul> : <p className="muted">No application attempts have been recorded for your account.</p>}
    </section>
  </>;
}

export async function Inbox({ member }: { member: Member }) {
  const db = await store();
  const [notifications, applications] = await Promise.all([
    db.notifications.find({ memberId: member._id }).sort({ createdAt: -1 }).limit(75).toArray(),
    db.trackedApplications.find({ memberId: member._id, "history.notify": true }).toArray(),
  ]);
  const events = [
    ...notifications.map(({ _id, title, detail, href, createdAt, readAt }) => ({ id: _id.toHexString(), title, detail, href, createdAt, readAt })),
    ...applications.flatMap((application) => application.history.filter((event) => event.notify).map((event) => ({
      id: `${application.applicationId}:${event.at.toISOString()}`, title: "Application status changed",
      detail: `${application.title || `Opportunity #${application.opportunityId}`}: ${labelStatus(event.status)}`, href: "/?view=confidence",
      createdAt: event.at, readAt: event.readAt,
    }))),
  ].sort((a, b) => Number(Boolean(a.readAt)) - Number(Boolean(b.readAt)) || b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 75);
  return <>
    <PageTitle eyebrow="IN-APP NOTIFICATIONS" title="Stay in the loop." description="Find updates about your projects, mentorship, opportunity applications, and safety reports." />
    <details className="card feature-card feature-disclosure"><summary>Daily notification preferences</summary><form action={saveNotificationPreferences} className="feature-form">
      <label className="feature-check"><input type="checkbox" name="dailyApplicationChecks" value="yes" defaultChecked={member.dailyApplicationChecks} /> Check my application statuses daily</label>
      <label className="feature-check"><input type="checkbox" name="jobAlerts" value="yes" defaultChecked={member.jobAlerts} /> Notify me about new roles matching my saved career topics</label>
      <label className="feature-check"><input type="checkbox" name="emailUpdates" value="yes" defaultChecked={member.emailUpdates} /> Email me a daily digest for job alerts, new mentorship requests, weekly pending-request reminders, and observed application changes</label>
      <p className="muted">Job alerts match skills to your private career topics. Email updates require a verified email address. A digest contains links to the app, not private status or request details. Delivery depends on the configured scheduler and email provider.</p>
      <SubmitButton className="button outline small">Save preferences</SubmitButton>
    </form></details>
    <div className="list-heading"><h2>Inbox</h2>{events.some((item) => !item.readAt) && <form action={markInboxRead}><SubmitButton className="button outline small">Mark all as read</SubmitButton></form>}</div>
    {events.length ? <div className="card feature-card"><ul className="feature-list inbox-list">{events.map((item) => <li key={item.id}>
      <div className="inbox-item-icon"><Bell size={16} aria-hidden="true" /></div>
      <div className="inbox-item-copy"><Link href={item.href}>{item.title}</Link><p>{item.detail}</p><DateStamp date={item.createdAt} /></div>
      {!item.readAt && <Status value="Unread" tone="warm" />}
    </li>)}</ul></div> : <EmptyState icon={Bell} title="You’re all caught up"><p>New updates will appear here. Check the confidence center for application status changes.</p><FeatureLink href="/?view=confidence">Application confidence center</FeatureLink></EmptyState>}
  </>;
}

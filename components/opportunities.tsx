import Link from "next/link";
import { ArrowDownLeft, ArrowRight, BriefcaseBusiness, ChevronRight, MapPin } from "lucide-react";
import { apply } from "@/app/actions";
import type { BridgeApplication } from "@/lib/alumni-models";
import { rankMatches } from "@/lib/alumni-policy";
import { opportunityProof } from "@/lib/alumni-server";
import { bridgeApplications } from "@/lib/application-tracking";
import { bridge, BridgeError, type Opportunity } from "@/lib/bridge";
import { store, type Member } from "@/lib/db";
import { opportunityFilters, opportunityTypes, workModes } from "@/lib/marketplace";
import { DateStamp, FeatureLink, ReportForm } from "./alumni-ui";
import { PageTitle } from "./member-ui";

export async function Opportunities({ member, page, query, type, workMode }: { member: Member; page: number; query: string; type: string; workMode: string }) {
  let items: Opportunity[] = [];
  let applications: BridgeApplication[] = [];
  let total = 0;
  let rolesError = "";
  let applicationsError = "";
  const filters = opportunityFilters(query, type, workMode);
  const pageLink = (nextPage: number) => `/?${new URLSearchParams({ view: "opportunities", ...Object.fromEntries(filters), page: String(nextPage) })}`;
  const db = await store();
  const [roles, submitted, preferences] = await Promise.allSettled([
    bridge<{ data: Opportunity[]; meta: { total: number } }>(`/api/v1/opportunities?${new URLSearchParams({ ...Object.fromEntries(filters), limit: "50", page: String(page) })}`),
    bridgeApplications(member._id),
    db.mentoringProfiles.findOne({ memberId: member._id }, { projection: { goals: 1 } }),
  ]);
  if (roles.status === "fulfilled") {
    const restricted = await db.opportunityRestrictions.find({ _id: { $in: roles.value.data.map((job) => job.id) } }).toArray();
    const hidden = new Set(restricted.map((entry) => entry._id));
    items = roles.value.data.filter((job) => !hidden.has(job.id));
    total = roles.value.meta.total;
  } else if (roles.reason instanceof BridgeError) rolesError = roles.reason.message;
  else throw roles.reason;
  if (submitted.status === "fulfilled") applications = submitted.value;
  else if (submitted.reason instanceof BridgeError) applicationsError = submitted.reason.message;
  else throw submitted.reason;
  if (preferences.status === "rejected") throw preferences.reason;
  const goals = preferences.value?.goals || [];
  const ranked = goals.length ? rankMatches(items, goals, "", (job) => ({ key: String(job.id), topics: job.skills })) : items.map((item) => ({ item, reasons: [] }));
  return <>
    <PageTitle eyebrow="YOUR NEXT CHAPTER" title="Find what moves you." description="Explore opportunities from companies across the InternBridge ecosystem." />
    <div className="bridge-banner"><span className="bridge-icon"><BriefcaseBusiness size={21} /></span><div><strong>{rolesError ? "InternBridge unavailable" : "Connected to InternBridge"}</strong><p>Real opportunities, shared by companies looking for talent like you.</p></div><ArrowDownLeft size={22} /></div>
    <div className="subscription-banner"><div><strong>Applications are free</strong><p>Explore opportunities and apply without a candidate subscription.</p></div><FeatureLink href="/?view=confidence">Application confidence center</FeatureLink></div>
    <form className="card opportunity-filters" method="get">
      <input type="hidden" name="view" value="opportunities" />
      <label>Search<input name="q" defaultValue={query} maxLength={100} placeholder="Role, company, skill or location" /></label>
      <label>Opportunity type<select name="type" defaultValue={filters.get("type") || ""}><option value="">All types</option>{opportunityTypes.map((item) => <option key={item} value={item}>{item.replaceAll("-", " ")}</option>)}</select></label>
      <label>Work mode<select name="workMode" defaultValue={filters.get("workMode") || ""}><option value="">All modes</option>{workModes.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <button className="button primary">Search</button>
    </form>
    <div className="list-heading"><h2>Open opportunities</h2>{!rolesError && <span>{items.length} shown on this page</span>}</div>
    {!rolesError && <p className="application-hint opportunity-match">{goals.length ? "Roles on this page are ordered by skills that match your saved topics, not by company or school." : <>Set your <Link className="feature-external" href="/?view=matching">career topics</Link> to see why roles match.</>}</p>}
    {rolesError ? <div className="notice" role="alert">{rolesError}</div> : <>
      <div className="jobs-grid">{ranked.map(({ item: job, reasons }) => {
        const application = applications.find((item) => item.opportunityId === job.id);
        const activity = job.lastActivityAt && Number.isFinite(Date.parse(job.lastActivityAt)) ? new Date(job.lastActivityAt) : null;
        const response = job.lastResponseAt && Number.isFinite(Date.parse(job.lastResponseAt)) ? new Date(job.lastResponseAt) : null;
        return <article className="card job-card" key={job.id}>
          <div className="job-top"><span className="company-icon">{job.company.slice(0, 1).toUpperCase()}</span><div><h3>{job.title}</h3><p>{job.company} {job.industry && `· ${job.industry}`}</p></div><span className="job-arrow"><ChevronRight size={18} /></span></div>
          <div className="job-tags"><span>{job.type.replaceAll("-", " ")}</span><span>{job.workMode}</span>{job.location && <span><MapPin size={12} /> {job.location}</span>}</div>
          <p className="job-compensation"><strong>Compensation:</strong> {job.stipend || "Not specified"}</p>
          {(activity || response) && <div className="feature-meta job-activity">{activity && <span>Listing activity: <DateStamp date={activity} /></span>}{response && <span>Last hiring response: <DateStamp date={response} /></span>}</div>}
          {job.skills.length > 0 && <div className="job-tags" aria-label="Skills">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
          {reasons.length > 0 && <p className="match-reason">{reasons.join(" · ")}</p>}
          <p className="job-description">{job.description}</p>{job.deadline && <p className="job-deadline">Apply by {job.deadline}</p>}
          {application ? <p className="job-deadline">Application status: <span className="status-pill">{application.status}</span></p>
            : <details><summary>View and apply <ArrowRight size={15} /></summary><form action={apply} className="apply-form"><input type="hidden" name="opportunityId" value={job.id} /><label>Cover note <span>(optional)</span><textarea name="coverNote" maxLength={2000} placeholder="Tell the company why you're interested." /></label><label className="consent"><input type="checkbox" name="consent" value="yes" required /> <span>I agree to share my name, email, university, graduation year, and bio with InternBridge, where eligible approved companies can discover my profile. My cover note will be sent to the hiring company.</span></label><button className="button primary small">Submit application <ArrowRight size={15} /></button></form></details>}
          <ReportForm kind="opportunity" target={String(job.id)} proof={opportunityProof(member, job.id, `${job.title} · ${job.company}`)} />
        </article>;
      })}</div>
      {!items.length && <div className="card empty"><BriefcaseBusiness size={25} /><h3>No opportunities on this page</h3><p>Check back later or explore another page.</p></div>}
      <nav className="pagination" aria-label="Opportunity pages">{page > 1 && <Link className="button outline" href={pageLink(page - 1)}>Previous</Link>}{page * 50 < total && <Link className="button outline" href={pageLink(page + 1)}>Next <ArrowRight size={15} /></Link>}</nav>
    </>}
    <div className="list-heading"><div><h2>Your applications</h2><p className="application-hint">Live statuses come from InternBridge. To save snapshot changes, check for updates in the confidence center.</p></div><form action="/" method="get"><input type="hidden" name="view" value="opportunities" /><button className="button outline small">Refresh status</button></form></div>
    {applicationsError ? <div className="notice" role="alert">{applicationsError}</div> : <div className="card application-list">{applications.length ? applications.map((a) => <div className="application-row" key={a.id}><div><strong>{a.title}</strong><p>{a.company} · Applied {new Date(a.createdAt).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</p></div><span className="status-pill">{a.status.replaceAll("-", " ")}</span></div>) : <p className="muted">Your submitted applications will appear here.</p>}</div>}
  </>;
}

export function Subscription() {
  return <><PageTitle eyebrow="YOUR MEMBERSHIP" title="Applications are free." description="A subscription is no longer required to apply for opportunities." />
    <div className="subscription-card card">
      <div className="card-kicker">NO CANDIDATE CHARGE</div>
      <p>The previous subscription was a sandbox simulation and never collected payments. Browsing, applying and checking application status are free.</p>
      <Link href="/?view=opportunities" className="text-link">Back to opportunities <ArrowRight size={15} /></Link>
    </div>
  </>;
}

import Link from "next/link";
import { ArrowDownLeft, ArrowRight, BriefcaseBusiness, ChevronRight, MapPin } from "lucide-react";
import { apply } from "@/app/actions";
import { saveOpportunity } from "@/app/opportunity-actions";
import type { BridgeApplication } from "@/lib/alumni-models";
import { rankMatches } from "@/lib/alumni-policy";
import { opportunityProof } from "@/lib/alumni-server";
import { bridgeApplications } from "@/lib/application-tracking";
import { bridge, BridgeError, type Opportunity } from "@/lib/bridge";
import { store, type Member } from "@/lib/db";
import { compensationTypes, experienceLevels, opportunityFilters, opportunityTypes, workModes } from "@/lib/marketplace";
import { DateStamp, FeatureLink, ReportForm } from "./alumni-ui";
import { PageTitle } from "./member-ui";

function SaveControl({ member, id, label, saved, view, page, filters }: { member: Member; id: number; label: string; saved: boolean; view: "saved" | "opportunities"; page: number; filters?: URLSearchParams }) {
  return <form action={saveOpportunity} className="save-opportunity">
    <input type="hidden" name="opportunityId" value={id} />
    <input type="hidden" name="command" value={saved ? "remove" : "save"} />
    <input type="hidden" name="returnView" value={view} />
    <input type="hidden" name="page" value={page} />
    {!saved && <input type="hidden" name="proof" value={opportunityProof(member, id, label)} />}
    {filters && [...filters].map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
    <button className="button outline small">{saved ? "Remove from saved" : "Save opportunity"}</button>
  </form>;
}

export async function Opportunities({ member, page, query, type, workMode, location, compensation, experience }: { member: Member; page: number; query: string; type: string; workMode: string; location: string; compensation: string; experience: string }) {
  let items: Opportunity[] = [];
  let applications: BridgeApplication[] = [];
  let total = 0;
  let rolesError = "";
  let applicationsError = "";
  const filters = opportunityFilters(query, type, workMode, location, compensation, experience);
  const pageLink = (nextPage: number) => `/?${new URLSearchParams({ view: "opportunities", ...Object.fromEntries(filters), page: String(nextPage) })}`;
  const db = await store();
  const [roles, submitted, preferences] = await Promise.allSettled([
    bridge<{ data: Opportunity[]; meta: { total: number; filterVersion?: number } }>(`/api/v1/opportunities?${new URLSearchParams({ ...Object.fromEntries(filters), limit: "50", page: String(page) })}`),
    bridgeApplications(member._id),
    db.mentoringProfiles.findOne({ memberId: member._id }, { projection: { goals: 1 } }),
  ]);
  if (roles.status === "fulfilled" && (filters.get("location") || filters.get("compensation") || filters.get("experience")) && roles.value.meta.filterVersion !== 1) {
    rolesError = "InternBridge has not yet enabled the selected filters. Remove them or try again after the update.";
  } else if (roles.status === "fulfilled") {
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
  const saved = new Set((await db.savedOpportunities.find({ memberId: member._id, opportunityId: { $in: items.map((item) => item.id) } }).toArray()).map((entry) => entry.opportunityId));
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
      <label>Location<input name="location" maxLength={100} defaultValue={filters.get("location") || ""} placeholder="City or country" /></label>
      <label>Compensation<select name="compensation" defaultValue={filters.get("compensation") || ""}><option value="">All compensation</option>{compensationTypes.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label>Experience<select name="experience" defaultValue={filters.get("experience") || ""}><option value="">All experience levels</option>{experienceLevels.map((item) => <option key={item} value={item}>{item === "entry" ? "Entry level" : item === "mid" ? "Mid level" : item}</option>)}</select></label>
      <button className="button primary">Search</button>
    </form>
    <div className="list-heading"><h2>Open opportunities</h2>{!rolesError && <span>{items.length} shown on this page</span>}</div>
    {!rolesError && <p className="application-hint opportunity-match">{goals.length ? "Roles on this page are ordered by skills that match your saved topics, not by company or school." : <>Set your <Link className="feature-external" href="/?view=matching">career topics</Link> to see why roles match.</>}</p>}
    {rolesError ? <div className="notice" role="alert">{rolesError} <Link className="text-link" href={pageLink(page)}>Try again</Link></div> : <>
      <div className="jobs-grid">{ranked.map(({ item: job, reasons }) => {
        const application = applications.find((item) => item.opportunityId === job.id);
        const activity = job.lastActivityAt && Number.isFinite(Date.parse(job.lastActivityAt)) ? new Date(job.lastActivityAt) : null;
        const response = job.lastResponseAt && Number.isFinite(Date.parse(job.lastResponseAt)) ? new Date(job.lastResponseAt) : null;
        return <article className="card job-card" key={job.id}>
          <div className="job-top"><span className="company-icon">{job.company.slice(0, 1).toUpperCase()}</span><div><h3>{job.title}</h3><p>{job.company} {job.industry && `· ${job.industry}`}</p></div><span className="job-arrow"><ChevronRight size={18} /></span></div>
          <div className="job-tags"><span>{job.type.replaceAll("-", " ")}</span><span>{job.workMode}</span>{job.location && <span><MapPin size={12} /> {job.location}</span>}</div>
          <p className="job-compensation"><strong>Compensation:</strong> {job.stipend || "Not specified"}</p>
          {job.compensation && <p className="muted">Compensation category: {job.compensation}</p>}{job.experience && <p className="muted">Experience: {job.experience}</p>}
          {(activity || response) && <div className="feature-meta job-activity">{activity && <span>Listing activity: <DateStamp date={activity} /></span>}{response && <span>Last hiring response: <DateStamp date={response} /></span>}</div>}
          {job.skills.length > 0 && <div className="job-tags" aria-label="Skills">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
          {reasons.length > 0 && <p className="match-reason">{reasons.join(" · ")}</p>}
          <p className="job-description">{job.description}</p>{job.deadline && <p className="job-deadline">Apply by {job.deadline}</p>}
          <SaveControl member={member} id={job.id} label={`${job.title} · ${job.company}`} saved={saved.has(job.id)} view="opportunities" page={page} filters={filters} />
          {application ? <p className="job-deadline">Application status: <span className="status-pill">{application.status}</span></p>
            : applicationsError ? <p className="muted">Application status could not be checked. Refresh before applying.</p>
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

export async function SavedOpportunities({ member, page }: { member: Member; page: number }) {
  const db = await store();
  const pageSize = 16;
  const total = await db.savedOpportunities.countDocuments({ memberId: member._id });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  const entries = await db.savedOpportunities.find({ memberId: member._id }).sort({ createdAt: -1, _id: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).toArray();
  const [results, restrictions, applicationResult] = await Promise.all([
    Promise.allSettled(entries.map((entry) => bridge<{ data: Opportunity }>(`/api/v1/opportunities/${entry.opportunityId}`))),
    db.opportunityRestrictions.find({ _id: { $in: entries.map((entry) => entry.opportunityId) } }).toArray(),
    bridgeApplications(member._id).then((value) => ({ value, error: "" }), (error: unknown) => {
      if (error instanceof BridgeError) return { value: [], error: error.message };
      throw error;
    }),
  ]);
  const hidden = new Set(restrictions.map((item) => item._id));
  const pageLink = (next: number) => `/?${new URLSearchParams({ view: "saved", page: String(next) })}`;
  return <>
    <PageTitle eyebrow="YOUR NEXT CHAPTER" title="Saved opportunities." description="Keep track of roles you want to revisit. Availability is checked with InternBridge." />
    <FeatureLink href="/?view=opportunities">Browse opportunities</FeatureLink>
    {applicationResult.error && <div className="notice" role="alert">Application status unavailable: {applicationResult.error}</div>}
    {!entries.length ? <div className="card empty"><BriefcaseBusiness size={25} /><h3>No saved opportunities</h3><p>Save a role from the opportunities page to find it here.</p></div> : <div className="jobs-grid">{entries.map((entry, index) => {
      const result = results[index];
      const unavailable = hidden.has(entry.opportunityId) || (result.status === "rejected" && result.reason instanceof BridgeError && result.reason.status === 404);
      if (result.status === "rejected" && !(result.reason instanceof BridgeError)) throw result.reason;
      const job = result.status === "fulfilled" && !unavailable ? result.value.data : null;
      const application = applicationResult.value.find((item) => item.opportunityId === entry.opportunityId);
      return <article className="card job-card" key={entry.opportunityId}>
        {job ? <>
          <div className="job-top"><span className="company-icon">{job.company.slice(0, 1).toUpperCase()}</span><div><h3>{job.title}</h3><p>{job.company} {job.industry && `· ${job.industry}`}</p></div></div>
          <div className="job-tags"><span>{job.type.replaceAll("-", " ")}</span><span>{job.workMode}</span>{job.location && <span><MapPin size={12} /> {job.location}</span>}</div>
          <p className="job-compensation"><strong>Compensation:</strong> {job.stipend || "Not specified"}</p>
          {job.compensation && <p className="muted">Compensation category: {job.compensation}</p>}{job.experience && <p className="muted">Experience: {job.experience}</p>}
          <p className="job-description">{job.description}</p>{job.deadline && <p className="job-deadline">Apply by {job.deadline}</p>}
          {application ? <p className="job-deadline">Application status: <span className="status-pill">{application.status}</span></p> : !applicationResult.error && <details><summary>View and apply <ArrowRight size={15} /></summary><form action={apply} className="apply-form"><input type="hidden" name="opportunityId" value={job.id} /><label>Cover note <span>(optional)</span><textarea name="coverNote" maxLength={2000} placeholder="Tell the company why you're interested." /></label><label className="consent"><input type="checkbox" name="consent" value="yes" required /> <span>I agree to share my name, email, university, graduation year, and bio with InternBridge, where eligible approved companies can discover my profile. My cover note will be sent to the hiring company.</span></label><button className="button primary small">Submit application <ArrowRight size={15} /></button></form></details>}
          <ReportForm kind="opportunity" target={String(job.id)} proof={opportunityProof(member, job.id, `${job.title} · ${job.company}`)} />
        </> : <><h3>Opportunity #{entry.opportunityId}</h3><p className="muted">{unavailable ? "This opportunity is no longer available." : "InternBridge could not load this opportunity. Try again later."}</p></>}
        <SaveControl member={member} id={entry.opportunityId} label="" saved view="saved" page={currentPage} />
      </article>;
    })}</div>}
    <nav className="pagination" aria-label="Saved opportunity pages">{currentPage > 1 && <Link className="button outline" href={pageLink(currentPage - 1)}>Previous</Link>}{currentPage * pageSize < total && <Link className="button outline" href={pageLink(currentPage + 1)}>Next <ArrowRight size={15} /></Link>}</nav>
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

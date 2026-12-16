import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, Clock, MapPin, Plus } from "lucide-react";
import { applyProject, createProject, setProjectOpen, updateParticipation } from "@/app/career-actions";
import type { MicroProject, ProjectParticipation } from "@/lib/alumni-models";
import { projectModes, type ProjectCommand } from "@/lib/alumni-policy";
import { canInteract, excludedAuthors, objectId } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { directoryPage, escapeSearch } from "@/lib/marketplace";
import { DateStamp, EmptyState, ExternalLink, FeatureLink, ReportForm, Status, TagList } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { SubmitButton } from "./submit-button";

function CreateProject() {
  return <details className="card feature-card feature-disclosure" id="create-project">
    <summary><Plus size={17} aria-hidden="true" /> Host a micro-project</summary>
    <form action={createProject} className="feature-form">
      <label>Project title<input name="title" required maxLength={120} placeholder="Give your brief a clear title" /></label>
      <label>Project brief<textarea name="summary" required maxLength={1800} placeholder="Explain the problem, who benefits, and what support you can offer." /></label>
      <label>Expected deliverable<textarea name="deliverable" required maxLength={1000} placeholder="Explain what a finished submission should include." /></label>
      <div className="form-grid">
        <label>Skills or topics<input name="topics" required maxLength={560} placeholder="e.g. writing, accessibility, research" /></label>
        <label>Time commitment<input name="effort" required maxLength={100} placeholder="e.g. 4 hours over one week" /></label>
        <label>Format<select name="mode">{projectModes.map((mode) => <option key={mode}>{mode}</option>)}</select></label>
        <label>Location <span>(for hybrid or in person)</span><input name="location" maxLength={100} /></label>
      </div>
      <label>Compensation or participation terms<textarea name="terms" required maxLength={500} placeholder="State the compensation or explicitly say this is voluntary." /></label>
      <SubmitButton pending="Publishing…">Publish project</SubmitButton>
    </form>
  </details>;
}

export function ProjectCard({ project, reasons, host }: { project: MicroProject; reasons?: string[]; host?: string }) {
  return <article className="card feature-card">
    <div className="feature-card-line"><span className="feature-kicker">Alumni micro-project</span><Status value={project.open ? "Open" : "Closed"} tone={project.open ? "good" : undefined} /></div>
    <h3>{project.title}</h3>
    {host && <p>Hosted by {host}</p>}
    <p className="project-excerpt">{project.summary}</p>
    <div className="feature-meta"><span><MapPin size={15} aria-hidden="true" /> {project.mode}{project.location && ` · ${project.location}`}</span><span><Clock size={15} aria-hidden="true" /> {project.effort}</span></div>
    <TagList items={project.topics} />
    {reasons?.length ? <p className="match-reason">{reasons.join(" · ")}</p> : null}
    <FeatureLink href={`/?view=projects&id=${project._id.toHexString()}`}>Read brief</FeatureLink>
  </article>;
}

function ParticipationHistory({ record }: { record: ProjectParticipation }) {
  return <ol className="feature-timeline" aria-label="Participation history">
    {record.history.slice().reverse().map((event, index) => <li key={`${event.at.toISOString()}:${index}`}>
      <div className="feature-card-line"><Status value={event.status} tone={event.status === "completed" ? "good" : undefined} /><DateStamp date={event.at} /></div>
      {event.note && <p className="feature-copy">{event.note}</p>}
      <ExternalLink href={event.link}>Open deliverable</ExternalLink>
    </li>)}
  </ol>;
}

function ProjectStep({ record, command, label, field }: { record: ProjectParticipation; command: ProjectCommand; label: string; field?: "submission" | "feedback" }) {
  return <form action={updateParticipation} className={field ? "feature-form" : undefined}>
    <input type="hidden" name="participationId" value={record._id.toHexString()} />
    <input type="hidden" name="command" value={command} />
    {field === "submission" && <><label>Submission note<textarea name="note" maxLength={2000} placeholder="Describe your work or add a link the host can access." /></label><label>Deliverable link <span>(optional, HTTPS)</span><input name="link" type="url" maxLength={1000} /></label></>}
    {field === "feedback" && <label>Feedback<textarea name="note" required maxLength={2000} placeholder="Be specific about the work and next steps." /></label>}
    <SubmitButton className={`button ${["decline", "withdraw", "request-changes"].includes(command) ? "outline" : "primary"} small`}>{label}</SubmitButton>
  </form>;
}

function ParticipationCard({ record, role, title }: { record: ProjectParticipation; role: "host" | "participant"; title: string }) {
  return <article className="card feature-card">
    <div className="feature-card-line"><h3>{title}</h3><Status value={record.status} tone={record.status === "completed" ? "good" : undefined} /></div>
    <p className="feature-copy">{record.note}</p>
    <details className="feature-disclosure"><summary>History, submissions and feedback</summary><ParticipationHistory record={record} /></details>
    {role === "host" && record.status === "applied" && <div className="feature-actions"><ProjectStep record={record} command="accept" label="Accept" /><ProjectStep record={record} command="decline" label="Decline" /></div>}
    {role === "host" && record.status === "submitted" && <div className="feature-stack">
      <details className="feature-disclosure"><summary>Complete and give feedback</summary><ProjectStep record={record} command="complete" label="Mark completed" field="feedback" /></details>
      <details className="feature-disclosure"><summary>Request changes</summary><ProjectStep record={record} command="request-changes" label="Send feedback and request changes" field="feedback" /></details>
    </div>}
    {role === "participant" && (record.status === "accepted" || record.status === "changes-requested") && <ProjectStep record={record} command="submit" label={record.status === "accepted" ? "Submit work" : "Resubmit work"} field="submission" />}
    {role === "participant" && ["applied", "accepted", "changes-requested"].includes(record.status) && <ProjectStep record={record} command="withdraw" label="Withdraw participation" />}
  </article>;
}

async function ProjectDetail({ member, id }: { member: Member; id: string }) {
  const db = await store();
  const key = objectId(id);
  const project = key && await db.projects.findOne({ _id: key, hiddenByReport: { $exists: false } });
  if (!project || !await canInteract(db, member._id, project.hostId)) return <EmptyState icon={BriefcaseBusiness} title="Project not available"><FeatureLink href="/?view=projects">Back to micro-projects</FeatureLink></EmptyState>;
  const hostView = project.hostId.equals(member._id);
  const projectId = project._id.toHexString();
  const [host, excluded] = await Promise.all([
    db.members.findOne({ _id: project.hostId }, { projection: { name: 1 } }),
    hostView ? excludedAuthors(db, member._id) : [],
  ]);
  const records = await db.projectParticipants.find({
    projectId: project._id, memberId: hostView ? { $nin: excluded } : member._id,
  }).sort({ updatedAt: -1 }).toArray();
  const participants = hostView && records.length ? await db.members.find({ _id: { $in: records.map((record) => record.memberId) } }, { projection: { name: 1 } }).toArray() : [];
  return <>
    <Link className="text-link feature-link" href="/?view=projects"><ArrowLeft size={15} aria-hidden="true" /> All micro-projects</Link>
    <PageTitle eyebrow="ALUMNI MICRO-PROJECT" title={project.title} description={hostView ? "You’re hosting this project." : `Hosted by ${host?.name || "an alumni member"}.`} />
    <div className="card feature-card">
      <div className="feature-card-line"><div className="feature-meta"><span><MapPin size={16} aria-hidden="true" /> {project.mode}{project.location && ` · ${project.location}`}</span><span><Clock size={16} aria-hidden="true" /> {project.effort}</span></div><Status value={project.open ? "Applications open" : "Applications closed"} tone={project.open ? "good" : undefined} /></div>
      <h2>Project brief</h2><p className="feature-copy">{project.summary}</p>
      <h3>What you’ll deliver</h3><p className="feature-copy">{project.deliverable}</p>
      <h3>Compensation or participation terms</h3><p className="feature-copy">{project.terms}</p>
      <TagList items={project.topics} />
      {hostView ? <form action={setProjectOpen}><input type="hidden" name="id" value={projectId} /><input type="hidden" name="command" value={project.open ? "close" : "reopen"} /><SubmitButton className="button outline small">{project.open ? "Close applications" : "Reopen applications"}</SubmitButton></form>
        : <div className="feature-actions"><FeatureLink href={`/?view=member&id=${project.hostId.toHexString()}`}>Host profile</FeatureLink><ReportForm kind="project" target={projectId} /></div>}
    </div>
    {hostView
      ? <><div className="list-heading"><h2>Review participation</h2><span>{records.length} {records.length === 1 ? "application" : "applications"}</span></div><div className="feature-grid">{records.map((record) => <ParticipationCard key={record._id.toHexString()} record={record} role="host" title={participants.find((person) => person._id.equals(record.memberId))?.name || "Applicant"} />)}</div>{!records.length && <EmptyState icon={BriefcaseBusiness} title="No applicants yet"><p>Applications will appear here for review.</p></EmptyState>}</>
      : <><div className="list-heading"><h2>Your participation</h2></div>{records[0] ? <ParticipationCard record={records[0]} role="participant" title="Your application" />
        : project.open ? <form className="card feature-card feature-form" action={applyProject}><input type="hidden" name="id" value={projectId} /><label>Why would you like to take part?<textarea name="note" required maxLength={1500} /></label><p className="muted">Only the host can see your application and submissions. Completion feedback is not employer confirmation.</p><SubmitButton pending="Sending…">Apply to this project</SubmitButton></form>
        : <EmptyState icon={BriefcaseBusiness} title="Applications are closed"><FeatureLink href="/?view=projects">Browse open briefs</FeatureLink></EmptyState>}</>}
  </>;
}

export async function Projects({ member, id, query, page }: { member: Member; id?: string; query: string; page: number }) {
  if (id) return <ProjectDetail member={member} id={id} />;
  const db = await store();
  const excluded = await excludedAuthors(db, member._id);
  const search = escapeSearch(query);
  const filter = {
    hostId: { $nin: excluded }, open: true, hiddenByReport: { $exists: false },
    ...(search ? { $or: ["title", "summary", "topics", "location"].map((key) => ({ [key]: { $regex: search, $options: "i" } })) } : {}),
  };
  const [total, hosted, mine] = await Promise.all([
    db.projects.countDocuments(filter),
    db.projects.find({ hostId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.projectParticipants.find({ memberId: member._id }).sort({ updatedAt: -1 }).toArray(),
  ]);
  const pageSize = 18;
  const current = directoryPage(page, total, pageSize);
  const projects = await db.projects.find(filter).sort({ createdAt: -1, _id: -1 }).skip((current - 1) * pageSize).limit(pageSize).toArray();
  const hosts = await db.members.find({ _id: { $in: projects.map((project) => project.hostId) } }, { projection: { name: 1 } }).toArray();
  const indexLink = (next: number) => `/?${new URLSearchParams({ view: "projects", q: query, page: String(next) })}`;
  return <>
    <PageTitle eyebrow="LEARN BY DOING" title="Alumni micro-projects." description="Take on a focused, real brief or host a small project and support another member as they learn." />
    <div className="feature-hero"><div className="feature-icon"><BriefcaseBusiness aria-hidden="true" /></div><div><h2>Small briefs. Real outcomes.</h2><p>Agree on scope up front, submit work to the host, and keep feedback in one place.</p></div><a className="feature-hero-link" href="#create-project">Host a project <ArrowUpRight size={17} aria-hidden="true" /></a></div>
    <CreateProject />
    <div className="list-heading"><h2>Open briefs</h2><span>{total} available</span></div>
    <form className="card search-bar" method="get"><input type="hidden" name="view" value="projects" /><input name="q" defaultValue={query} maxLength={100} aria-label="Search project briefs" placeholder="Search by title, topic or location" /><button className="button primary small">Search</button></form>
    {projects.length ? <div className="feature-grid">{projects.map((project) => <ProjectCard key={project._id.toHexString()} project={project} host={hosts.find((host) => host._id.equals(project.hostId))?.name} />)}</div>
      : <EmptyState icon={BriefcaseBusiness} title="No open briefs found"><p>{query ? "Try a broader search or check again later." : "Be the first to host a brief for the community."}</p></EmptyState>}
    <nav className="pagination" aria-label="Micro-project pages">{current > 1 && <Link className="button outline" href={indexLink(current - 1)}>Previous</Link>}{current * pageSize < total && <Link className="button outline" href={indexLink(current + 1)}>Next</Link>}</nav>
    <div className="feature-grid">
      <section className="card feature-card"><h2>Projects you host</h2>{hosted.length ? <ul className="feature-list">{hosted.map((project) => <li key={project._id.toHexString()}>{project.hiddenByReport ? <><strong>{project.title}</strong><Status value="Hidden by moderation" /></> : <><FeatureLink href={`/?view=projects&id=${project._id.toHexString()}`}>{project.title}</FeatureLink><Status value={project.open ? "Open" : "Closed"} /></>}</li>)}</ul> : <p>You haven’t hosted a brief yet.</p>}</section>
      <section className="card feature-card"><h2>Your applications</h2>{mine.length ? mine.map((record) => <details className="feature-disclosure" key={record._id.toHexString()}><summary>{record.projectTitle} <Status value={record.status} tone={record.status === "completed" ? "good" : undefined} /></summary><ParticipationHistory record={record} /><FeatureLink href={`/?view=projects&id=${record.projectId.toHexString()}`}>Open project</FeatureLink></details>) : <p>Applications, submissions, and feedback will appear here.</p>}</section>
    </div>
  </>;
}

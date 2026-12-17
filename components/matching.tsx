import { Compass, Handshake, Sparkles } from "lucide-react";
import { requestMentoring, respondMentoring, saveMentoring } from "@/app/career-actions";
import type { MentoringProfile, MentorRequest } from "@/lib/alumni-models";
import { mentoringFormats, rankMatches } from "@/lib/alumni-policy";
import { excludedAuthors } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { EmptyState, ExternalLink, FeatureLink, Status, TagList } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { ProjectCard } from "./projects";
import { SubmitButton } from "./submit-button";

function FormatSelect({ name, selected }: { name: string; selected?: string }) {
  return <select name={name} defaultValue={selected || ""}><option value="">No format selected</option>{mentoringFormats.map((format) => <option key={format}>{format}</option>)}</select>;
}

function Preferences({ profile }: { profile: MentoringProfile | null }) {
  return <details className="card feature-card feature-disclosure" open={!profile || undefined}>
    <summary><Compass size={18} aria-hidden="true" /> Your matching preferences</summary>
    <form action={saveMentoring} className="feature-form">
      <div className="form-grid">
        <label>Topics you want to explore<input name="goals" maxLength={560} defaultValue={profile?.goals.join(", ")} placeholder="e.g. UX research, interviews, climate" /></label>
        <label>Preferred mentoring format<FormatSelect name="format" selected={profile?.format} /></label>
      </div>
      <p className="muted">Enter up to 12 comma-separated topics. Your goals are private and are not shared with mentors or employers.</p>
      <fieldset>
        <legend>Offer mentorship</legend>
        <label className="feature-check"><input type="checkbox" name="offering" value="yes" defaultChecked={profile?.offering} /> Show my mentoring offer to alumni</label>
        <div className="form-grid">
          <label>Topics you can help with<input name="topics" maxLength={560} defaultValue={profile?.topics.join(", ")} placeholder="e.g. web development, portfolios" /></label>
          <label>Format you offer<FormatSelect name="offerFormat" selected={profile?.offerFormat} /></label>
        </div>
        <label>Introduction<textarea name="intro" maxLength={1000} defaultValue={profile?.intro} placeholder="Explain what you can help with and what a session looks like." /></label>
        <label>Availability <span>(optional, visible to alumni while offering mentorship)</span><input name="availability" maxLength={300} defaultValue={profile?.availability} placeholder="e.g. weekday evenings, East Africa Time" /></label>
        <label>Scheduling link <span>(optional, accepted mentees only)</span><input type="url" name="contact" maxLength={1000} defaultValue={profile?.contact} placeholder="https://…" /></label>
      </fieldset>
      <SubmitButton>Save matching preferences</SubmitButton>
    </form>
  </details>;
}

function MentorRequestCard({ request, incoming, name, contact }: { request: MentorRequest; incoming: boolean; name: string; contact?: string }) {
  return <article className="card feature-card">
    <div className="feature-card-line"><h3>{incoming ? "From" : "To"} {name}</h3><Status value={request.status} tone={request.status === "accepted" ? "good" : undefined} /></div>
    <p className="feature-copy">{request.note}</p>
    {request.status === "accepted" && <>{request.response && <p className="feature-copy">{request.response}</p>}<ExternalLink href={contact}>Open the mentor’s scheduling link</ExternalLink>{!incoming && !contact && <p className="muted">No scheduling link was shared. You can connect through the alumni directory.</p>}</>}
    {(request.status === "pending" || request.status === "accepted") && <form action={respondMentoring} className="feature-form">
      <input type="hidden" name="id" value={request._id.toHexString()} />
      {request.status === "accepted" ? <SubmitButton name="command" value="end" className="button outline small">End mentorship</SubmitButton> : incoming ? <>
        <label>Note for the mentee <span>(optional, shared on acceptance)</span><textarea name="response" maxLength={1000} placeholder="Share availability or agree on a next step." /></label>
        <div className="feature-actions"><SubmitButton name="command" value="accept">Accept</SubmitButton><SubmitButton name="command" value="decline" className="button outline small">Decline</SubmitButton></div>
      </> : <SubmitButton name="command" value="cancel" className="button outline small">Cancel request</SubmitButton>}
    </form>}
  </article>;
}

export async function Matching({ member }: { member: Member }) {
  const db = await store();
  const [profile, excluded] = await Promise.all([db.mentoringProfiles.findOne({ memberId: member._id }), excludedAuthors(db, member._id)]);
  const goals = profile?.goals || [];
  const format = profile?.format || "";
  const otherIds = { $nin: [...excluded, member._id] };
  const preferences = [...(goals.length ? [{ topics: { $in: goals } }] : []), ...(format ? [{ offerFormat: format }] : [])];
  const [requests, mentors, projects] = await Promise.all([
    db.mentorRequests.find({ $or: [{ requesterId: member._id, mentorId: otherIds }, { mentorId: member._id, requesterId: otherIds }] }).sort({ updatedAt: -1 }).toArray(),
    db.mentoringProfiles.find({ offering: true, memberId: otherIds, ...(preferences.length ? { $or: preferences } : {}) }, { projection: { contact: 0 } }).toArray(),
    goals.length ? db.projects.find({ open: true, hiddenByReport: { $exists: false }, hostId: otherIds, topics: { $in: goals } }).toArray() : [],
  ]);
  const topMentors = rankMatches(mentors, goals, format, (mentor) => ({ key: mentor.memberId.toHexString(), topics: mentor.topics, format: mentor.offerFormat })).slice(0, 12);
  const topProjects = rankMatches(projects, goals, "", (project) => ({ key: project._id.toHexString(), topics: project.topics })).slice(0, 6);
  const acceptedMentors = requests.filter((request) => request.status === "accepted" && request.requesterId.equals(member._id)).map((request) => request.mentorId);
  const [people, contacts] = await Promise.all([
    db.members.find({ _id: { $in: [...topMentors.map(({ item }) => item.memberId), ...requests.map((request) => request.mentorId.equals(member._id) ? request.requesterId : request.mentorId)] } }, { projection: { name: 1 } }).toArray(),
    db.mentoringProfiles.find({ memberId: { $in: acceptedMentors } }, { projection: { memberId: 1, contact: 1 } }).toArray(),
  ]);
  return <>
    <PageTitle eyebrow="MENTORSHIP & CAREER MATCHING" title="Find your next step." description="Meet alumni who can help and explore work that fits what you want to learn." />
    <div className="feature-hero"><div className="feature-icon"><Sparkles aria-hidden="true" /></div><div><h2>See why it’s a match</h2><p>Shared topics and compatible mentoring formats determine the order. School, employer, degree, network size, and verification labels never affect your ranking.</p></div></div>
    <Preferences profile={profile} />
    {!!requests.length && <><div className="list-heading"><h2>Your mentorship requests</h2></div><div className="feature-grid">
      {requests.map((request) => {
        const incoming = request.mentorId.equals(member._id);
        const other = incoming ? request.requesterId : request.mentorId;
        const person = people.find((person) => person._id.equals(other));
        return person && <MentorRequestCard key={request._id.toHexString()} request={request} incoming={incoming} name={person.name} contact={request.status === "accepted" && !incoming ? contacts.find((contact) => contact.memberId.equals(other))?.contact : undefined} />;
      })}
    </div></>}
    <div className="list-heading"><h2>{preferences.length ? "Mentors who match" : "Available mentors"}</h2></div>
    {topMentors.length ? <div className="feature-grid">{topMentors.map(({ item, reasons }) => {
      const person = people.find((person) => person._id.equals(item.memberId));
      const active = requests.find((request) => request.requesterId.equals(member._id) && request.mentorId.equals(item.memberId) && ["pending", "accepted"].includes(request.status));
      return person && <article className="card feature-card" key={item.memberId.toHexString()}>
        <div className="feature-card-line"><span className="feature-kicker">Alumni mentor</span><Status value={item.offerFormat} tone="good" /></div>
        <h3>{person.name}</h3><p className="feature-copy">{item.intro}</p>{item.availability && <p className="feature-copy"><strong>Availability:</strong> {item.availability}</p>}<TagList items={item.topics} />
        <p className="match-reason">{reasons.length ? reasons.join(" · ") : "Available mentor; add interests to see a personalized match reason."}</p>
        <FeatureLink href={`/?view=member&id=${person._id.toHexString()}`}>View alumni profile</FeatureLink>
        {active ? <Status value={`Request ${active.status}`} /> : <details className="feature-disclosure"><summary>Request mentorship</summary><form action={requestMentoring} className="feature-form">
          <input type="hidden" name="mentorId" value={item.memberId.toHexString()} />
          <label>What is your goal for a first session?<textarea name="note" required maxLength={1000} /></label>
          <SubmitButton pending="Sending…">Send mentorship request</SubmitButton>
        </form></details>}
      </article>;
    })}</div> : <EmptyState icon={Handshake} title="No mentors match yet"><p>Try adding different topics or changing your preferred format. Alumni can also opt in to offer mentorship.</p></EmptyState>}
    <div className="list-heading"><h2>Career practice</h2><FeatureLink href="/?view=opportunities">Explore matching roles</FeatureLink></div>
    {topProjects.length ? <div className="feature-grid">{topProjects.map(({ item, reasons }) => <ProjectCard key={item._id.toHexString()} project={item} reasons={reasons} />)}</div> : <EmptyState icon={Compass} title="No matching micro-projects yet"><p>{goals.length ? "No open briefs share your saved topics right now." : "Add topics to see open projects that match your goals."}</p><FeatureLink href="/?view=projects">Browse all micro-projects</FeatureLink></EmptyState>}
  </>;
}

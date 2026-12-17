import Link from "next/link";
import { CalendarDays, Users } from "lucide-react";
import { createCommunityEvent, createCommunityGroup, manageCommunity } from "@/app/community-actions";
import { excludedAuthors, isModerator, objectId } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { EmptyState, FeatureLink } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { SubmitButton } from "./submit-button";

export async function CommunitySpaces({ member, groupId }: { member: Member; groupId?: string }) {
  const db = await store();
  const [groups, events, memberships, rsvps] = await Promise.all([
    db.communityGroups.find({ active: true }).sort({ createdAt: -1 }).limit(100).toArray(),
    db.communityEvents.find({ active: true, startsAt: { $gt: new Date() } }).sort({ startsAt: 1 }).limit(100).toArray(),
    db.groupMemberships.find({ memberId: member._id }).toArray(),
    db.eventRsvps.find({ memberId: member._id }).toArray(),
  ]);
  const selected = objectId(groupId);
  const selectedGroup = selected && groups.find((group) => group._id.equals(selected));
  const joined = selected && memberships.some((entry) => entry.groupId.equals(selected));
  let groupPeople: { _id: Member["_id"]; name: string }[] = [];
  if (selectedGroup && joined) {
    const excluded = await excludedAuthors(db, member._id);
    const participants = await db.groupMemberships.find({ groupId: selectedGroup._id, memberId: { $nin: excluded } }).sort({ createdAt: 1 }).limit(24).toArray();
    groupPeople = await db.members.find({ _id: { $in: participants.map((item) => item.memberId) }, suspendedByReport: { $exists: false } }, { projection: { name: 1 } }).toArray();
  }
  const moderator = isModerator(member._id);
  return <>
    <PageTitle eyebrow="BETTER TOGETHER" title="Groups and events." description="Join alumni around shared interests and meet at community events." />
    {moderator && <div className="feature-grid">
      <details className="card feature-card feature-disclosure"><summary>Create a group</summary><form action={createCommunityGroup} className="feature-form">
        <label>Name<input name="name" required maxLength={100} placeholder="e.g. Class of 2025 or Product design" /></label>
        <label>Description<textarea name="description" required maxLength={1000} /></label>
        <SubmitButton>Create group</SubmitButton>
      </form></details>
      <details className="card feature-card feature-disclosure"><summary>Create an event</summary><form action={createCommunityEvent} className="feature-form">
        <label>Event title<input name="title" required maxLength={120} /></label>
        <label>Description<textarea name="description" required maxLength={1000} /></label>
        <label>Venue or online meeting details<input name="location" required maxLength={200} /></label>
        <label>Start time (UTC)<input type="datetime-local" name="startsAt" required /></label>
        <SubmitButton>Create event</SubmitButton>
      </form></details>
    </div>}
    {selectedGroup && joined && <section className="card feature-card"><h2>{selectedGroup.name} members</h2><p>Up to 24 members are shown. Blocked members are hidden.</p>
      <ul className="feature-list">{groupPeople.map((person) => <li key={person._id.toHexString()}><Link className="text-link" href={`/?view=member&id=${person._id.toHexString()}`}>{person.name}</Link></li>)}</ul>
      <FeatureLink href="/?view=community">Close member list</FeatureLink>
    </section>}
    <div className="list-heading"><h2>Alumni groups</h2><span>Up to 100 shown</span></div>
    <p className="muted">Joining is optional. Your name is visible to other group members, except people you have blocked or who have blocked you.</p>
    {groups.length ? <div className="feature-grid">{groups.map((group) => {
      const isJoined = memberships.some((entry) => entry.groupId.equals(group._id));
      return <article className="card feature-card" key={group._id.toHexString()}><h3>{group.name}</h3><p className="feature-copy">{group.description}</p>
        {isJoined && <FeatureLink href={`/?view=community&id=${group._id.toHexString()}`}>View members</FeatureLink>}
        <form action={manageCommunity} className="feature-actions"><input type="hidden" name="kind" value="group" /><input type="hidden" name="id" value={group._id.toHexString()} />
          <SubmitButton name="command" value={isJoined ? "leave" : "join"} className="button outline small">{isJoined ? "Leave group" : "Join group"}</SubmitButton>
          {moderator && <SubmitButton name="command" value="close" className="button outline small">Close group</SubmitButton>}
        </form>
      </article>;
    })}</div> : <EmptyState icon={Users} title="No groups yet"><p>Moderators can create groups for interests or graduation years.</p></EmptyState>}
    <div className="list-heading"><h2>Upcoming events</h2><span>Up to 100 shown</span></div>
    {events.length ? <div className="feature-grid">{events.map((event) => {
      const attending = rsvps.some((entry) => entry.eventId.equals(event._id));
      return <article className="card feature-card" key={event._id.toHexString()}><h3>{event.title}</h3>
        <p>{event.startsAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC · {event.location}</p><p className="feature-copy">{event.description}</p>
        <form action={manageCommunity} className="feature-actions"><input type="hidden" name="kind" value="event" /><input type="hidden" name="id" value={event._id.toHexString()} />
          <SubmitButton name="command" value={attending ? "leave" : "join"} className="button outline small">{attending ? "Cancel RSVP" : "RSVP"}</SubmitButton>
          {moderator && <SubmitButton name="command" value="close" className="button outline small">Cancel event</SubmitButton>}
        </form>
      </article>;
    })}</div> : <EmptyState icon={CalendarDays} title="No upcoming events"><p>Check back for moderated alumni events.</p></EmptyState>}
  </>;
}

import Link from "next/link";
import { ObjectId } from "mongodb";
import { ArrowRight, GraduationCap, MapPin } from "lucide-react";
import { deleteCareer, deleteDocument, removePhoto, saveCareer, updateProfile, uploadDocument, uploadPhoto } from "@/app/actions";
import { updateBlock } from "@/app/safety-actions";
import { canInteract } from "@/lib/alumni-server";
import { store, type CareerEntry, type Member } from "@/lib/db";
import { FeatureLink, ReportForm } from "./alumni-ui";
import { Avatar, avatarUrl, PageTitle } from "./member-ui";
import { EvidenceCards } from "./passport";
import { SubmitButton } from "./submit-button";

export function CareerForm({ entry }: { entry?: CareerEntry }) {
  return <form action={saveCareer} className="career-form">
    {entry && <input type="hidden" name="careerId" value={entry._id.toHexString()} />}
    <div className="form-grid">
      <label>Role or milestone<input name="title" required maxLength={120} defaultValue={entry?.title} placeholder="e.g. Software engineer" /></label>
      <label>Organization<input name="organization" required maxLength={160} defaultValue={entry?.organization} placeholder="Company or organization" /></label>
      <label>Start month<input type="month" name="start" required defaultValue={entry?.start} /></label>
      <label>End month <span>(leave blank if current)</span><input type="month" name="end" defaultValue={entry?.end} /></label>
      <label>Visibility<select name="visibility" defaultValue={entry?.visibility || "private"}><option value="private">Only me</option><option value="community">Alumni community</option></select></label>
    </div>
    <label>Details <span>(optional)</span><textarea name="description" maxLength={1000} defaultValue={entry?.description} placeholder="Share what you worked on or achieved." /></label>
    <button className="button primary small">{entry ? "Save entry" : "Add entry"}</button>
  </form>;
}

export function CareerTimeline({ entries, editable = false }: { entries: CareerEntry[]; editable?: boolean }) {
  return <div className="career-list">{entries.length ? entries.map((entry) => <article className="career-entry" key={entry._id.toHexString()}>
    <div className="career-entry-top"><div><h3>{entry.title}</h3><p>{entry.organization} · {entry.start} — {entry.end || "Present"}</p></div>{editable && <span className="status-pill">{entry.visibility === "private" ? "Only me" : "Community"}</span>}</div>
    {entry.description && <p className="career-description">{entry.description}</p>}
    {editable && <><details><summary>Edit entry</summary><CareerForm entry={entry} /></details><form action={deleteCareer}><input type="hidden" name="careerId" value={entry._id.toHexString()} /><button className="button text-button">Delete entry</button></form></>}
  </article>) : <p className="muted">No career entries to show yet.</p>}</div>;
}

export async function Profile({ member }: { member: Member }) {
  const db = await store();
  const [careers, documents, consents] = await Promise.all([
    db.careers.find({ memberId: member._id }).sort({ start: -1 }).toArray(),
    db.documents.find({ memberId: member._id }, { projection: { data: 0 } }).sort({ createdAt: -1 }).toArray(),
    db.applicationConsents.find({ memberId: member._id }).sort({ createdAt: -1 }).limit(50).toArray(),
  ]);
  return <>
    <PageTitle eyebrow="TELL YOUR STORY" title="Your profile." description="A little about you goes a long way. Help your community get to know you." />
    <div className="feature-actions profile-shortcuts"><FeatureLink href="/?view=passport">Manage your Talent Passport</FeatureLink><FeatureLink href="/?view=safety">Account safety</FeatureLink><FeatureLink href="/?view=confidence">Application confidence center</FeatureLink></div>
    <div className="profile-layout">
      <div className="card profile-preview"><div className="profile-cover"><span>✳</span></div><Avatar name={member.name} photo={avatarUrl(member)} large /><div className="profile-info"><h2>{member.name}</h2><p>{member.headline || "Alumni member"}</p><div>{member.university && <span><GraduationCap size={15} /> {member.university}{member.graduationYear && ` · ${member.graduationYear}`}</span>}{member.location && <span><MapPin size={15} /> {member.location}</span>}</div><p className="profile-bio">{member.bio || "Your story is yours to tell."}</p>
        <form action={uploadPhoto} className="photo-form"><label>Profile photo <span>(JPEG, PNG or WebP, up to 5 MB)</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label><button className="button outline">Upload photo</button></form>
        {member.photo && <form action={removePhoto}><button className="button text-button">Remove photo</button></form>}
        <p className="privacy-note">Photos are visible to the community and hosted on Cloudinary.</p>
      </div></div>
      <form action={updateProfile} className="card profile-form"><div className="form-heading"><div><h2>Edit your profile</h2><p>This information is visible to other alumni members.</p></div><span>✳</span></div><div className="form-grid"><label>Full name<input name="name" required maxLength={120} defaultValue={member.name} /></label><label>Headline<input name="headline" maxLength={120} defaultValue={member.headline} placeholder="e.g. Product designer" /></label><label>University<input name="university" maxLength={160} defaultValue={member.university} placeholder="Your university" /></label><label>Graduation year<input name="graduationYear" inputMode="numeric" pattern="(199[0-9]|20[0-9]{2}|2100)" maxLength={4} defaultValue={member.graduationYear} placeholder="e.g. 2025" /></label><label>Location<input name="location" maxLength={120} defaultValue={member.location} placeholder="City, country" /></label></div><label>About you<textarea name="bio" maxLength={1000} defaultValue={member.bio} placeholder="Share a little about your journey, interests, or what you're working on." /></label><button className="button primary">Save changes <ArrowRight size={16} /></button></form>
    </div>
    <div className="profile-sections">
      <section className="card profile-section"><div className="form-heading"><div><h2>Your career journey</h2><p>Choose who can see each role or milestone.</p></div></div><CareerTimeline entries={careers} editable /><details className="add-career"><summary>+ Add a role or milestone</summary><CareerForm /></details></section>
      <section className="card profile-section"><div className="form-heading"><div><h2>Academic documents</h2><p>Only you can access these PDFs. They are not shared with InternBridge.</p></div></div><div className="document-list">{documents.length ? documents.map((document) => <div className="document-row" key={document._id.toHexString()}><a href={`/api/documents/${document._id.toHexString()}`}>{document.name}</a><form action={deleteDocument}><input type="hidden" name="documentId" value={document._id.toHexString()} /><button className="button text-button">Delete</button></form></div>) : <p className="muted">No documents uploaded yet.</p>}</div><form action={uploadDocument} className="document-form"><label>Upload a PDF <span>(up to 5 MB)</span><input type="file" name="document" accept="application/pdf,.pdf" required /></label><button className="button outline">Upload document</button></form></section>
      <section className="card profile-section"><div className="form-heading"><div><h2>Application sharing</h2><p>For each application, you consent to share your name, email, university, graduation year and bio with InternBridge and eligible approved companies. Your cover note goes to the hiring company.</p></div></div><p className="privacy-note">Saving an updated profile also synchronizes the fields above to InternBridge. You can withdraw all InternBridge sharing from Account safety. The latest 50 attempts are shown below.</p><div className="document-list">{consents.length ? consents.map((entry) => <div className="document-row" key={entry._id.toHexString()}><span>Opportunity #{entry.opportunityId} · {entry.createdAt.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}{entry.applicationId ? ` · Receipt #${entry.applicationId}` : ""}</span><span className="status-pill">{entry.status === "confirmed" ? "Confirmed" : "Check application status"}</span></div>) : <p className="muted">No recorded application consent attempts yet.</p>}</div></section>
      <section className="card profile-section"><div className="form-heading"><div><h2>Your data</h2><p>Download your profile and account activity as JSON. Uploaded files are not included; download your academic documents individually above.</p></div></div><a className="text-link" href="/api/export">Download account data <ArrowRight size={15} /></a></section>
    </div>
  </>;
}

export async function MemberProfile({ viewer, memberId }: { viewer: Member; memberId?: string }) {
  if (!memberId || !/^[a-f\d]{24}$/i.test(memberId)) return <div className="card empty"><h3>Member not found</h3></div>;
  const db = await store();
  const id = new ObjectId(memberId);
  if (!await canInteract(db, viewer._id, id)) return <div className="card empty"><h3>Member not found</h3></div>;
  const [member, entries, evidence] = await Promise.all([
    db.members.findOne({ _id: id }),
    db.careers.find({ memberId: id, visibility: "community" }).sort({ start: -1 }).toArray(),
    db.evidence.find({ memberId: id, visibility: "community" }).sort({ createdAt: -1 }).toArray(),
  ]);
  if (!member) return <div className="card empty"><h3>Member not found</h3></div>;
  return <><PageTitle eyebrow="ALUMNI COMMUNITY" title={member.name} description={member.headline || "Alumni member"} /><div className="member-profile">
    <section className="card profile-section member-summary"><Avatar name={member.name} photo={avatarUrl(member)} large /><div><h2>{member.name}</h2><p>{[member.headline, member.university, member.location].filter(Boolean).join(" · ") || "Alumni member"}</p>{member.alumniVerification?.status === "verified" && member.alumniVerification.name === member.name && <p><span className="status-pill">Alumni verified: {member.alumniVerification.institution}, {member.alumniVerification.graduationYear}</span></p>}<p className="career-description">{member.bio}</p></div></section>
    <section className="card profile-section"><h2>Career journey</h2><CareerTimeline entries={entries} /></section>
    <section aria-label="Talent Passport"><div className="list-heading"><h2>Talent Passport</h2></div><EvidenceCards items={evidence} /></section>
    {!viewer._id.equals(id) && <section className="card feature-card"><h2>Profile safety</h2>
      <ReportForm kind="member" target={id.toHexString()} />
      <details className="feature-disclosure"><summary>Block member</summary><form action={updateBlock} className="feature-form"><input type="hidden" name="memberId" value={id.toHexString()} /><input type="hidden" name="command" value="block" /><p>Blocking hides your public community activity from one another and removes your active connection and mentorship requests.</p><SubmitButton className="button outline small">Block {member.name}</SubmitButton></form></details>
    </section>}
    <Link className="text-link" href="/?view=directory">Back to directory <ArrowRight size={15} /></Link>
  </div></>;
}

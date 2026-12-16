import Link from "next/link";
import { BadgeCheck, BookOpenCheck, Fingerprint, Plus, ShieldCheck } from "lucide-react";
import { manageEvidence, saveEvidence } from "@/app/career-actions";
import type { Evidence } from "@/lib/alumni-models";
import { evidenceLabels, evidenceLevel } from "@/lib/alumni-policy";
import { store, type Member } from "@/lib/db";
import { DateStamp, EmptyState, ExternalLink } from "./alumni-ui";
import { PageTitle } from "./member-ui";
import { SubmitButton } from "./submit-button";

function EvidenceForm({ item }: { item?: Evidence }) {
  return <form action={saveEvidence} className="feature-form">
    {item && <input type="hidden" name="id" value={item._id.toHexString()} />}
    <div className="form-grid">
      <label>Evidence title<input name="title" required maxLength={120} defaultValue={item?.title} placeholder="e.g. Accessibility audit for a community site" /></label>
      <label>Category<input name="category" required maxLength={50} defaultValue={item?.category} placeholder="e.g. Portfolio, coursework, or skill" /></label>
    </div>
    <label>What does it show?<textarea name="description" required maxLength={1500} defaultValue={item?.description} placeholder="Explain your contribution and what someone should look for." /></label>
    <div className="form-grid">
      <label>Evidence link <span>(optional, HTTPS)</span><input type="url" name="link" maxLength={1000} defaultValue={item?.link} placeholder="https://…" /></label>
      <label>Visibility<select name="visibility" defaultValue={item?.visibility || "private"}><option value="private">Only me</option><option value="community">Alumni community</option></select></label>
    </div>
    <p className="muted">Use only evidence you have permission to share. Academic PDFs in your profile stay private.</p>
    <SubmitButton>{item ? "Save changes" : "Add self-declared evidence"}</SubmitButton>
  </form>;
}

export function EvidenceCards({ items, editable = false }: { items: Evidence[]; editable?: boolean }) {
  if (!items.length) return <EmptyState icon={BookOpenCheck} title={editable ? "Your passport starts here" : "No shared evidence yet"}><p>{editable ? "Add a project, work sample, or milestone that helps tell your story." : "This member has not made any evidence visible to the community."}</p></EmptyState>;
  return <div className="feature-grid">
    {items.map((item) => {
      const level = evidenceLevel(item.attestation);
      return <article key={item._id.toHexString()} className={`card feature-card passport-card ${level}`}>
        <div className="feature-card-line"><span className="feature-kicker">{item.category}</span><span className="feature-badge">{evidenceLabels[level]}</span></div>
        <h3>{item.title}</h3>
        <p className="feature-copy">{item.description}</p>
        {level !== "self-declared" && item.attestation && <p className="feature-provenance"><BadgeCheck size={16} aria-hidden="true" /> {item.attestation.issuer} · <DateStamp date={item.attestation.confirmedAt} /></p>}
        <ExternalLink href={item.link}>View evidence</ExternalLink>
        {editable && <><p className="muted">{item.visibility === "private" ? "Only you can see this" : "Visible on your alumni profile"}</p>
          {!item.attestation && <details className="feature-disclosure"><summary>Edit evidence</summary><EvidenceForm item={item} /></details>}
          <form action={manageEvidence} className="feature-actions">
            <input type="hidden" name="id" value={item._id.toHexString()} />
            {!!item.attestation && <SubmitButton name="command" value={item.visibility === "private" ? "community" : "private"} className="button outline small">{item.visibility === "private" ? "Share with alumni" : "Make private"}</SubmitButton>}
            <SubmitButton name="command" value="remove" className="button text-button small" pending="Removing…">Remove evidence</SubmitButton>
          </form>
        </>}
      </article>;
    })}
  </div>;
}

export async function Passport({ member }: { member: Member }) {
  const items = await (await store()).evidence.find({ memberId: member._id }).sort({ createdAt: -1 }).toArray();
  return <>
    <PageTitle eyebrow="TALENT PASSPORT" title="Show what you can do." description="Collect work samples, accomplishments and learning evidence. You choose what the alumni community can see." />
    <div className="feature-hero"><div className="feature-icon"><Fingerprint aria-hidden="true" /></div><div><h2>Evidence, not assumptions</h2><p>Labels tell readers who is making the claim. Sharing evidence or completing a local project does not verify it or send it to InternBridge.</p></div></div>
    <div className="feature-grid three">
      {([
        ["Self-declared", "Evidence you add yourself. A link or PDF is supporting material, not third-party verification."],
        ["Institution-verified", "Reserved for evidence with an attestation from the relevant institution."],
        ["Employer-confirmed", "Reserved for evidence with an attestation from the relevant employer."],
      ]).map(([title, description]) => <div className="card feature-card compact" key={title}><ShieldCheck size={19} aria-hidden="true" /><h3>{title}</h3><p>{description}</p></div>)}
    </div>
    <div className="list-heading"><h2>Your evidence</h2><Link className="text-link" href={`/?view=member&id=${member._id.toHexString()}`}>View alumni profile</Link></div>
    <details className="card feature-card feature-disclosure"><summary><Plus size={16} aria-hidden="true" /> Add evidence</summary><EvidenceForm /></details>
    <EvidenceCards items={items} editable />
  </>;
}

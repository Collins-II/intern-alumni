import { currentMember } from "@/lib/auth";
import { evidenceLevel } from "@/lib/alumni-policy";
import { store } from "@/lib/db";

export async function GET() {
  const member = await currentMember();
  if (!member) return new Response("Sign in to export your data.", { status: 401, headers: { "Cache-Control": "no-store" } });

  const db = await store();
  const [careers, posts, comments, connections, documents, consents, evidence, projects, participation, preferences, applications, reports, blocks, savedOpportunities, groups, events] = await Promise.all([
    db.careers.find({ memberId: member._id }).sort({ start: -1 }).toArray(),
    db.posts.find({ authorId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.comments.find({ authorId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.connections.find({ $or: [{ from: member._id }, { to: member._id }] }).sort({ createdAt: -1 }).toArray(),
    db.documents.find({ memberId: member._id }, { projection: { data: 0 } }).sort({ createdAt: -1 }).toArray(),
    db.applicationConsents.find({ memberId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.evidence.find({ memberId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.projects.find({ hostId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.projectParticipants.find({ memberId: member._id }).sort({ updatedAt: -1 }).toArray(),
    db.mentoringProfiles.findOne({ memberId: member._id }),
    db.trackedApplications.find({ memberId: member._id }).sort({ appliedAt: -1 }).toArray(),
    db.reports.find({ reporterId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.blocks.find({ by: member._id }).sort({ createdAt: -1 }).toArray(),
    db.savedOpportunities.find({ memberId: member._id }).sort({ createdAt: -1 }).toArray(),
    db.groupMemberships.find({ memberId: member._id }).toArray(),
    db.eventRsvps.find({ memberId: member._id }).toArray(),
  ]);
  return Response.json({
    exportedAt: new Date().toISOString(),
    note: "Uploaded files are not included. Academic documents can be downloaded individually from your profile.",
    profile: {
      name: member.name, email: member.email, headline: member.headline, university: member.university,
      graduationYear: member.graduationYear, location: member.location, bio: member.bio, createdAt: member.createdAt,
      hasPhoto: !!member.photo,
      emailVerifiedAt: member.emailVerifiedAt,
      dailyApplicationChecks: !!member.dailyApplicationChecks, emailUpdates: !!member.emailUpdates, jobAlerts: !!member.jobAlerts,
      alumniVerification: member.alumniVerification && {
        status: member.alumniVerification.status, name: member.alumniVerification.name,
        institution: member.alumniVerification.institution, graduationYear: member.alumniVerification.graduationYear,
        reference: member.alumniVerification.reference, requestedAt: member.alumniVerification.requestedAt,
        reviewedAt: member.alumniVerification.reviewedAt,
      },
    },
    careers: careers.map(({ title, organization, start, end, description, visibility, createdAt }) => ({ title, organization, start, end, description, visibility, createdAt })),
    posts: posts.map(({ content, image, imageAlt, createdAt }) => ({ content, hasImage: !!image, imageAlt, createdAt })),
    comments: comments.map(({ postId, content, createdAt }) => ({ postId: postId.toHexString(), content, createdAt })),
    connections: connections.map(({ from, to, status, note, createdAt }) => ({ memberId: (from.equals(member._id) ? to : from).toHexString(), direction: from.equals(member._id) ? "sent" : "received", status, note, createdAt })),
    documents: documents.map(({ name, createdAt }) => ({ name, createdAt })),
    applicationConsents: consents.map(({ opportunityId, createdAt, status, applicationId }) => ({ opportunityId, createdAt, status, applicationId })),
    passportEvidence: evidence.map(({ title, category, description, link, visibility, createdAt, attestation }) => ({
      title, category, description, link, visibility, createdAt, level: evidenceLevel(attestation),
    })),
    hostedProjects: projects.map(({ title, summary, deliverable, topics, mode, location, effort, terms, open, createdAt }) => ({
      title, summary, deliverable, topics, mode, location, effort, terms, open, createdAt,
    })),
    projectParticipation: participation.map(({ projectTitle, status, note, updatedAt, history }) => ({ projectTitle, status, note, updatedAt, history })),
    matchingPreferences: preferences && {
      goals: preferences.goals, format: preferences.format, offering: preferences.offering,
      topics: preferences.topics, offerFormat: preferences.offerFormat, intro: preferences.intro, availability: preferences.availability, contact: preferences.contact,
    },
    applicationStatusHistory: applications.map(({ applicationId, opportunityId, title, company, status, appliedAt, checkedAt, history }) => ({
      applicationId, opportunityId, title, company, status, appliedAt, checkedAt, history: history.map(({ status, at }) => ({ status, at })),
    })),
    submittedReports: reports.map(({ kind, target, reason, details, createdAt, state }) => ({ kind, target, reason, details, createdAt, state })),
    blockedMembers: blocks.map(({ target, createdAt }) => ({ memberId: target.toHexString(), createdAt })),
    savedOpportunities: savedOpportunities.map(({ opportunityId, createdAt }) => ({ opportunityId, createdAt })),
    groupMemberships: groups.map(({ groupId, createdAt }) => ({ groupId: groupId.toHexString(), createdAt })),
    eventRsvps: events.map(({ eventId, createdAt }) => ({ eventId: eventId.toHexString(), createdAt })),
  }, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": "attachment; filename=\"internalumni-data.json\"",
    },
  });
}

"use server";

import { ObjectId } from "mongodb";
import { requireMember, requireVerifiedMember } from "@/lib/auth";
import type { Evidence } from "@/lib/alumni-models";
import { store } from "@/lib/db";
import { mentoringFormats, projectModes, projectTransition, tags, webLink } from "@/lib/alumni-policy";
import { back, canInteract, field, isDuplicate, notify, objectId } from "@/lib/alumni-server";

export async function saveEvidence(form: FormData) {
  const member = await requireMember();
  const db = await store();
  const rawId = field(form, "id", 30);
  const id = objectId(rawId);
  const title = field(form, "title", 120);
  const category = field(form, "category", 50);
  const description = field(form, "description", 1500);
  const visibility = form.get("visibility");
  const rawLink = field(form, "link", 1000);
  const link = rawLink ? webLink(rawLink) : undefined;
  if ((rawId && !id) || !title || !category || !description || (rawLink && !link) || (visibility !== "private" && visibility !== "community")) {
    back("passport", "Enter a title, category, description, valid visibility, and an HTTPS link if needed.");
  }
  if (visibility === "community" && !member.emailVerifiedAt) back("safety", "Verify your email before sharing evidence with the community.");
  const evidence: Pick<Evidence, "title" | "category" | "description" | "visibility" | "link"> = { title, category, description, ...(link ? { link } : {}), visibility };
  if (id) {
    const result = await db.evidence.updateOne(
      { _id: id, memberId: member._id, attestation: { $exists: false } },
      { $set: evidence, ...(!link ? { $unset: { link: "" } } : {}) },
    );
    if (!result.matchedCount) back("passport", "This evidence cannot be edited.");
  } else {
    await db.evidence.insertOne({ _id: new ObjectId(), memberId: member._id, ...evidence, createdAt: new Date() });
  }
  back("passport", "Self-declared evidence saved.");
}

export async function manageEvidence(form: FormData) {
  const member = await requireMember();
  const id = objectId(form.get("id"));
  const command = form.get("command");
  if (!id || (command !== "remove" && command !== "private" && command !== "community")) back("passport", "Invalid evidence action.");
  if (command === "community" && !member.emailVerifiedAt) back("safety", "Verify your email before sharing evidence with the community.");
  const db = await store();
  const filter = { _id: id, memberId: member._id };
  if (command === "remove") await db.evidence.deleteOne(filter);
  else await db.evidence.updateOne(filter, { $set: { visibility: command } });
  back("passport", command === "remove" ? "Evidence removed." : "Evidence visibility updated.");
}

export async function createProject(form: FormData) {
  const member = await requireVerifiedMember();
  const title = field(form, "title", 120);
  const summary = field(form, "summary", 1800);
  const deliverable = field(form, "deliverable", 1000);
  const topics = tags(field(form, "topics", 560));
  const mode = field(form, "mode", 20);
  const location = field(form, "location", 100);
  const effort = field(form, "effort", 100);
  const terms = field(form, "terms", 500);
  if (!title || !summary || !deliverable || !topics.length || !projectModes.some((value) => mode === value) || (!location && mode !== "Remote") || !effort || !terms) {
    back("projects", "Enter the brief, expected deliverable, skills, format, time commitment, and compensation terms. Include a location for hybrid or in-person work.");
  }
  const db = await store();
  const id = new ObjectId();
  await db.projects.insertOne({ _id: id, hostId: member._id, title, summary, deliverable, topics, mode, location, effort, terms, open: true, createdAt: new Date() });
  back("projects", "Your micro-project is open for applications.", id.toHexString());
}

export async function setProjectOpen(form: FormData) {
  const member = await requireMember();
  const id = objectId(form.get("id"));
  const command = form.get("command");
  if (!id || (command !== "close" && command !== "reopen")) back("projects", "Invalid project action.");
  if (command === "reopen" && !member.emailVerifiedAt) back("safety", "Verify your email before reopening a project.");
  const open = command === "reopen";
  const db = await store();
  const result = await db.projects.updateOne({ _id: id, hostId: member._id, hiddenByReport: { $exists: false } }, { $set: { open } });
  if (!result.matchedCount) back("projects", "Project not available.");
  back("projects", open ? "Applications reopened." : "Applications closed. Existing participants can still finish.", id.toHexString());
}

export async function applyProject(form: FormData) {
  const member = await requireVerifiedMember();
  const id = objectId(form.get("id"));
  if (!id) back("projects", "Project not found.");
  const key = id.toHexString();
  const db = await store();
  const project = await db.projects.findOne({ _id: id, open: true, hiddenByReport: { $exists: false } });
  if (!project || project.hostId.equals(member._id) || !await canInteract(db, member._id, project.hostId)) back("projects", "This project is not accepting your application.");
  const note = field(form, "note", 1500);
  if (!note) back("projects", "Tell the host why you would like to take part.", key);
  const at = new Date();
  try {
    await db.projectParticipants.insertOne({
      _id: new ObjectId(), projectId: id, memberId: member._id, hostId: project.hostId, projectTitle: project.title,
      note, status: "applied", updatedAt: at, history: [{ status: "applied", at }],
    });
  } catch (error) {
    if (isDuplicate(error)) back("projects", "You already have an application for this project.", key);
    throw error;
  }
  await notify(db, project.hostId, "New micro-project application", "An applicant is waiting for your review.", `/?view=projects&id=${key}`);
  back("projects", "Application sent to the project host.", key);
}

export async function updateParticipation(form: FormData) {
  const member = await requireMember();
  const participationId = objectId(form.get("participationId"));
  if (!participationId) back("projects", "Invalid participation.");
  const db = await store();
  const participation = await db.projectParticipants.findOne({
    _id: participationId, $or: [{ memberId: member._id }, { hostId: member._id }],
  });
  if (!participation) back("projects", "Participation not found.");
  const key = participation.projectId.toHexString();
  const actor = participation.hostId.equals(member._id) ? "host" : "participant";
  const recipient = actor === "host" ? participation.memberId : participation.hostId;
  const command = field(form, "command", 24);
  if (command !== "withdraw" && !member.emailVerifiedAt) back("safety", "Verify your email before updating project participation.");
  const outcome = projectTransition(command, actor, participation.status);
  const project = await db.projects.findOne({ _id: participation.projectId, hostId: participation.hostId, hiddenByReport: { $exists: false } });
  const canContact = await canInteract(db, member._id, recipient);
  if (!outcome || (outcome !== "withdrawn" && (!project || !canContact))) back("projects", "This action is not available for the current project or status.", key);
  const note = field(form, "note", 2000);
  const rawLink = field(form, "link", 1000);
  const link = command === "submit" && rawLink ? webLink(rawLink) : undefined;
  if (command === "submit" && ((!note && !link) || (rawLink && !link))) back("projects", "Add a submission note or a valid HTTPS deliverable link.", key);
  if ((command === "complete" || command === "request-changes") && !note) back("projects", "Include constructive feedback for the participant.", key);
  const at = new Date();
  const result = await db.projectParticipants.updateOne({
    _id: participationId, status: participation.status, updatedAt: participation.updatedAt,
  }, {
    $set: { status: outcome, updatedAt: at },
    $push: { history: { status: outcome, at, ...(note ? { note } : {}), ...(link ? { link } : {}) } },
  });
  if (!result.matchedCount) back("projects", "Participation changed. Review the latest status and try again.", key);
  if (canContact && project) await notify(db, recipient, "Micro-project update", "Your micro-project participation has a new status.", `/?view=projects&id=${key}`);
  back("projects", outcome === "completed" ? "Project participation completed and feedback recorded." : "Project participation updated.", project && canContact ? key : undefined);
}

export async function saveMentoring(form: FormData) {
  const member = await requireMember();
  const goals = tags(field(form, "goals", 560));
  const topics = tags(field(form, "topics", 560));
  const format = field(form, "format", 32);
  const offerFormat = field(form, "offerFormat", 32);
  const offering = form.get("offering") === "yes";
  const intro = field(form, "intro", 1000);
  const availability = field(form, "availability", 300);
  const rawContact = field(form, "contact", 1000);
  const contact = rawContact ? webLink(rawContact) : null;
  const validFormat = (value: string) => mentoringFormats.some((option) => option === value);
  if ((format && !validFormat(format)) || (offerFormat && !validFormat(offerFormat)) || (offering && (!topics.length || !intro || !offerFormat)) || (rawContact && !contact)) {
    back("matching", "To offer mentorship, add topics, a format and an introduction. Use an HTTPS scheduling link if you include one.");
  }
  if (offering && !member.emailVerifiedAt) back("safety", "Verify your email before offering mentorship.");
  const db = await store();
  await db.mentoringProfiles.updateOne({ memberId: member._id }, {
    $set: { goals, format, offering, topics, offerFormat, intro, availability, ...(contact ? { contact } : {}) },
    $setOnInsert: { _id: new ObjectId() },
    ...(!contact ? { $unset: { contact: "" } } : {}),
  }, { upsert: true });
  back("matching", "Matching preferences saved.");
}

export async function requestMentoring(form: FormData) {
  const member = await requireVerifiedMember();
  const mentorId = objectId(form.get("mentorId"));
  const note = field(form, "note", 1000);
  if (!mentorId || mentorId.equals(member._id) || !note) back("matching", "Choose a mentor and explain what you would like help with.");
  const db = await store();
  if (!await canInteract(db, member._id, mentorId) || !await db.mentoringProfiles.findOne({ memberId: mentorId, offering: true })) back("matching", "This mentor is not available.");
  const now = new Date();
  try {
    await db.mentorRequests.insertOne({ _id: new ObjectId(), requesterId: member._id, mentorId, note, status: "pending", createdAt: now, updatedAt: now });
  } catch (error) {
    if (isDuplicate(error)) back("matching", "You already have an active request with this mentor.");
    throw error;
  }
  await notify(db, mentorId, "New mentorship request", "An alumni member requested your guidance.", "/?view=matching", "mentorship-request");
  back("matching", "Mentorship request sent.");
}

export async function respondMentoring(form: FormData) {
  const member = await requireMember();
  const id = objectId(form.get("id"));
  const command = form.get("command");
  if (!id || (command !== "accept" && command !== "decline" && command !== "cancel" && command !== "end")) back("matching", "Invalid mentorship action.");
  if (command === "accept" && !member.emailVerifiedAt) back("safety", "Verify your email before accepting a mentorship request.");
  const db = await store();
  const request = await db.mentorRequests.findOne({
    _id: id, status: command === "end" ? "accepted" : "pending",
    ...(command === "end" ? { $or: [{ requesterId: member._id }, { mentorId: member._id }] } : command === "cancel" ? { requesterId: member._id } : { mentorId: member._id }),
  });
  const other = request && (request.requesterId.equals(member._id) ? request.mentorId : request.requesterId);
  if (!request || !other) back("matching", "This request is no longer available.");
  const canContact = await canInteract(db, member._id, other);
  if (command === "accept" && !canContact) back("matching", "This request is no longer available.");
  const status = command === "accept" ? "accepted" : command === "decline" ? "declined" : "cancelled";
  const response = command === "accept" ? field(form, "response", 1000) : "";
  const result = await db.mentorRequests.updateOne({ _id: id, status: request.status }, { $set: { status, updatedAt: new Date(), ...(response ? { response } : {}) } });
  if (!result.matchedCount) back("matching", "This request already changed.");
  if (canContact && command !== "cancel") await notify(db, other, "Mentorship request updated", "Check the outcome of your mentorship request.", "/?view=matching");
  back("matching", command === "end" ? "Mentorship ended. The scheduling link is no longer shared." : `Mentorship request ${status}.`);
}

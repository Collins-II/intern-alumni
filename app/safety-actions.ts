"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { hashPassword, requireMember, rotateSessions, verifyPassword } from "@/lib/auth";
import type { SafetyReport } from "@/lib/alumni-models";
import { bridgeReportReason, opportunityId, reportKinds, reportReasons, type ReportKind } from "@/lib/alumni-policy";
import { back, canInteract, field, isDuplicate, isModerator, notify, objectId, opportunityLabelFromProof } from "@/lib/alumni-server";
import { bridge, BridgeError } from "@/lib/bridge";
import { store } from "@/lib/db";
import { bridgeStudentId } from "@/lib/application-tracking";
import { deleteImage } from "@/lib/media";
import { endSession } from "@/lib/auth";

export async function changePassword(form: FormData) {
  const member = await requireMember();
  const current = form.get("current");
  const password = form.get("password");
  if (typeof current !== "string" || current.length > 128 || typeof password !== "string" || password.length < 12 || password.length > 128 || password !== form.get("confirmation")) {
    back("safety", "Enter your current password and matching new passwords of 12–128 characters.");
  }
  if (password === current) back("safety", "Choose a different password.");
  if (!await verifyPassword(current, member.password)) back("safety", "The current password is incorrect.");
  if (!await rotateSessions(member, await hashPassword(password))) back("safety", "Your account changed. Please sign in and try again.");
  back("login", "Password changed. All devices were signed out; sign in using your new password.");
}

export async function signOutEverywhere() {
  const member = await requireMember();
  await rotateSessions(member);
  back("login", "Your existing sessions are signed out. Sign in when you’re ready.");
}

export async function withdrawSharing() {
  const member = await requireMember();
  const consentUpdatedAt = new Date().toISOString();
  try {
    await bridge(`/api/v1/students/${encodeURIComponent(bridgeStudentId(member._id))}?consentUpdatedAt=${encodeURIComponent(consentUpdatedAt)}`, { method: "DELETE" });
  } catch (error) {
    if (error instanceof BridgeError) back("safety", `${error.message} InternBridge sharing was not withdrawn.`);
    throw error;
  }
  back("safety", "InternBridge sharing withdrawn. Applications and shared profile evidence cannot be re-enabled without a newer consent.");
}

export async function deleteAccount(form: FormData) {
  const member = await requireMember();
  const password = form.get("password");
  const confirmation = form.get("confirmation");
  if (typeof password !== "string" || typeof confirmation !== "string" || confirmation !== "DELETE" || !await verifyPassword(password, member.password)) {
    back("safety", "Enter the correct password and type DELETE to confirm account deletion.");
  }
  const db = await store();
  const claimed = await db.members.findOneAndUpdate({
    _id: member._id, password: member.password, sessionVersion: member.sessionVersion ?? { $exists: false },
    suspendedByReport: { $exists: false }, accountDeletionPending: { $ne: true },
    $or: [{ accountOperations: { $exists: false } }, { accountOperations: { $size: 0 } }],
  }, { $set: { accountDeletionPending: true } }, { returnDocument: "after" });
  if (!claimed) back("safety", "An account operation or account deletion is in progress, or your account changed. Try again later; if this persists, contact the operator.");
  try {
    try {
      await bridge(`/api/v1/students/${encodeURIComponent(bridgeStudentId(member._id))}`, { method: "DELETE" });
    } catch (error) {
      if (error instanceof BridgeError) back("safety", `${error.message} The account was not deleted because InternBridge could not confirm withdrawal.`);
      throw error;
    }
    try {
      if (claimed.photo) await deleteImage(claimed.photo.publicId);
      for await (const post of db.posts.find({ authorId: member._id, image: { $exists: true } }, { projection: { image: 1 } })) {
        if (post.image) await deleteImage(post.image.publicId);
      }
    } catch (error) {
      console.error("Account image cleanup failed:", error instanceof Error ? error.message : "Unknown error");
      back("safety", "InternBridge sharing was withdrawn, but your local account was not deleted because image cleanup failed. Some images may already be removed. Please retry deletion or contact the operator.");
    }
    for await (const post of db.posts.find({ authorId: member._id }, { projection: { _id: 1 } })) {
      await db.comments.deleteMany({ postId: post._id });
    }
    await Promise.all([
      db.posts.deleteMany({ authorId: member._id }),
      db.comments.deleteMany({ authorId: member._id }),
      db.connections.deleteMany({ $or: [{ from: member._id }, { to: member._id }] }),
      db.careers.deleteMany({ memberId: member._id }),
      db.documents.deleteMany({ memberId: member._id }),
      db.applicationConsents.deleteMany({ memberId: member._id }),
      db.sessions.deleteMany({ memberId: member._id }),
      db.accountTokens.deleteMany({ memberId: member._id }),
      db.savedOpportunities.deleteMany({ memberId: member._id }),
      db.groupMemberships.deleteMany({ memberId: member._id }),
      db.eventRsvps.deleteMany({ memberId: member._id }),
      db.dailyJobs.deleteMany({ memberId: member._id }),
      db.communityGroups.updateMany({ createdBy: member._id }, { $unset: { createdBy: "" } }),
      db.communityEvents.updateMany({ createdBy: member._id }, { $unset: { createdBy: "" } }),
      db.evidence.deleteMany({ memberId: member._id }),
      db.projects.deleteMany({ hostId: member._id }),
      db.projectParticipants.deleteMany({ memberId: member._id }),
      db.mentoringProfiles.deleteMany({ memberId: member._id }),
      db.mentorRequests.deleteMany({ $or: [{ requesterId: member._id }, { mentorId: member._id }] }),
      db.trackedApplications.deleteMany({ memberId: member._id }),
      db.notifications.deleteMany({ memberId: member._id }),
      db.reports.deleteMany({ $or: [{ reporterId: member._id }, { targetMemberId: member._id }] }),
      db.blocks.deleteMany({ $or: [{ by: member._id }, { target: member._id }] }),
    ]);
    const deleted = await db.members.deleteOne({ _id: member._id, accountDeletionPending: true });
    if (!deleted.deletedCount) throw new Error("Could not finalize account deletion.");
  } finally {
    await db.members.updateOne({ _id: member._id }, { $unset: { accountDeletionPending: "" } });
  }
  await endSession();
  redirect("/?view=login&message=Account%20deleted%20and%20shared%20InternBridge%20data%20withdrawn.");
}

export async function updateBlock(form: FormData) {
  const member = await requireMember();
  const target = objectId(form.get("memberId"));
  const command = form.get("command");
  if (!target || target.equals(member._id) || (command !== "block" && command !== "unblock")) back("safety", "Invalid block action.");
  const db = await store();
  if (command === "unblock") {
    await db.blocks.deleteOne({ by: member._id, target });
  } else {
    if (!await db.members.findOne({ _id: target }, { projection: { _id: 1 } })) back("safety", "Member not found.");
    try {
      await db.blocks.updateOne({ by: member._id, target }, { $setOnInsert: { _id: new ObjectId(), createdAt: new Date() } }, { upsert: true });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
    }
    await Promise.all([
      db.connections.deleteOne({ pair: [member._id.toHexString(), target.toHexString()].sort().join(":") }),
      db.mentorRequests.updateMany({
        status: { $in: ["pending", "accepted"] },
        $or: [{ requesterId: member._id, mentorId: target }, { requesterId: target, mentorId: member._id }],
      }, { $set: { status: "cancelled", updatedAt: new Date() } }),
    ]);
  }
  back("safety", command === "block" ? "Member blocked and active connections and mentorship requests removed." : "Member unblocked.");
}

export async function submitReport(form: FormData) {
  const member = await requireMember();
  const kind = field(form, "kind", 20) as ReportKind;
  const target = field(form, "target", 30);
  const reason = field(form, "reason", 50);
  const details = field(form, "details", 2000);
  if (!reportKinds.includes(kind) || !reportReasons.some((value) => reason === value)) back("safety", "Select a valid report reason.");
  const db = await store();
  const view = kind === "opportunity" ? (form.get("from") === "confidence" ? "confidence" : "opportunities") : kind === "member" ? "member" : kind === "project" ? "projects" : "feed";
  const object = objectId(target);
  const detailId = kind === "member" || kind === "project" ? object?.toHexString() : undefined;
  let targetLabel = "";
  let targetMemberId: ObjectId | undefined;
  let key = target;
  if (kind === "opportunity") {
    const id = opportunityId(target);
    if (!id) back(view, "Opportunity not found.");
    const known = await db.trackedApplications.findOne({ memberId: member._id, opportunityId: id });
    const label = opportunityLabelFromProof(member, id, field(form, "proof", 750));
    if (!known && !label) back(view, "Refresh the opportunity page before submitting a report.");
    targetLabel = `${known?.title ? `${known.title} · ${known.company}` : label || "InternBridge opportunity"} (#${id})`;
    key = String(id);
  } else {
    if (!object) back(view, "This item could not be found.");
    key = object.toHexString();
    if (kind === "member") {
      const targetMember = await db.members.findOne({ _id: object, suspendedByReport: { $exists: false } });
      if (targetMember) {
        targetLabel = targetMember.name;
        targetMemberId = targetMember._id;
      }
    } else if (kind === "project") {
      const project = await db.projects.findOne({ _id: object, hiddenByReport: { $exists: false } });
      if (project) {
        targetLabel = project.title;
        targetMemberId = project.hostId;
      }
    } else if (kind === "post") {
      const post = await db.posts.findOne({ _id: object, hiddenByReport: { $exists: false }, deletingAt: { $exists: false } });
      if (post) {
        targetLabel = post.content.slice(0, 160) || "Community image post";
        targetMemberId = post.authorId;
      }
    } else {
      const comment = await db.comments.findOne({ _id: object, hiddenByReport: { $exists: false } });
      const post = comment && await db.posts.findOne({ _id: comment.postId, hiddenByReport: { $exists: false }, deletingAt: { $exists: false } });
      if (comment && post && await canInteract(db, member._id, post.authorId)) {
        targetLabel = comment.content.slice(0, 160);
        targetMemberId = comment.authorId;
      }
    }
    if (!targetMemberId || targetMemberId.equals(member._id) || !await canInteract(db, member._id, targetMemberId)) {
      back(view, "This item is not available to report.", detailId);
    }
  }
  try {
    await db.reports.insertOne({
      _id: new ObjectId(), reporterId: member._id, kind, target: key, targetLabel,
      ...(targetMemberId ? { targetMemberId } : {}), reason, details, createdAt: new Date(), state: "open",
    });
  } catch (error) {
    if (isDuplicate(error)) back(view, "You already have an open report for this item.", detailId);
    throw error;
  }
  back(view, "Report sent privately to the moderation team. You can track it in Account safety.", detailId);
}

async function requireModerator() {
  const member = await requireMember();
  if (!isModerator(member._id)) back("safety", "This action is only available to moderators.");
  return member;
}

type Store = Awaited<ReturnType<typeof store>>;

async function restrictTarget(db: Store, report: SafetyReport) {
  if (report.kind === "opportunity") {
    await db.opportunityRestrictions.updateOne({ _id: Number(report.target) }, { $setOnInsert: { reportId: report._id } }, { upsert: true });
    return;
  }
  const id = objectId(report.target);
  if (!id) throw new Error("Invalid stored moderation target.");
  const hidden = { _id: id, hiddenByReport: { $exists: false } };
  const update = { $set: { hiddenByReport: report._id } };
  if (report.kind === "project") await db.projects.updateOne(hidden, update);
  if (report.kind === "post") await db.posts.updateOne(hidden, update);
  if (report.kind === "comment") await db.comments.updateOne(hidden, update);
  if (report.kind === "member" && !isModerator(id)) {
    await db.members.updateOne({ _id: id, suspendedByReport: { $exists: false } }, {
      $set: { suspendedByReport: report._id, sessionVersion: randomBytes(16).toString("hex") },
    });
  }
}

export async function reviewReport(form: FormData) {
  const member = await requireModerator();
  const id = objectId(form.get("id"));
  const decision = form.get("decision");
  const note = field(form, "note", 1500);
  if (!id || (decision !== "dismiss" && decision !== "restrict" && decision !== "resume")) back("moderation", "Invalid review action.");
  if (decision !== "resume" && !note) back("moderation", "Add an internal note explaining your decision.");
  const db = await store();
  const now = new Date();
  const lease = decision === "resume" ? { state: "reviewing" as const, reviewStartedAt: { $lt: new Date(now.getTime() - 60000) } } : { state: "open" as const };
  let report = await db.reports.findOne({ _id: id, ...lease });
  if (!report) back("moderation", "This report is no longer available for that review action.");
  const action = decision === "resume" ? report.decision : decision;
  if (!action) back("moderation", "No saved decision is available.");
  if (action === "restrict" && report.kind === "member" && report.targetMemberId && isModerator(report.targetMemberId)) back("moderation", "Moderator accounts must be managed by the operator.");
  const claimed = await db.reports.findOneAndUpdate({ _id: id, ...lease }, {
    $set: { state: "reviewing", decision: action, moderatorNote: note || report.moderatorNote, reviewedBy: member._id, reviewStartedAt: now },
  }, { returnDocument: "after" });
  if (!claimed) back("moderation", "Another moderator started reviewing this report.");
  report = claimed;
  if (action === "restrict") await restrictTarget(db, report);
  const saved = await db.reports.updateOne({ _id: id, state: "reviewing", reviewStartedAt: now }, { $set: { state: "resolved", resolvedAt: new Date() } });
  if (saved.matchedCount) await notify(db, report.reporterId, "Safety report reviewed", "Your submitted report has been reviewed. See Account safety for its status.", "/?view=safety");
  back("moderation", "Review recorded.");
}

export async function restoreTarget(form: FormData) {
  const member = await requireModerator();
  const reportId = objectId(form.get("id"));
  if (!reportId) back("moderation", "Invalid report.");
  const db = await store();
  const report = await db.reports.findOne({ _id: reportId, state: "resolved", decision: "restrict", restoredAt: { $exists: false } });
  if (!report) back("moderation", "This restriction cannot be restored.");
  if (report.kind === "opportunity") {
    await db.opportunityRestrictions.deleteOne({ _id: Number(report.target), reportId });
  } else {
    const id = objectId(report.target);
    if (!id) back("moderation", "Invalid stored target.");
    const hidden = { _id: id, hiddenByReport: reportId };
    const update = { $unset: { hiddenByReport: "" as const } };
    if (report.kind === "project") await db.projects.updateOne(hidden, update);
    if (report.kind === "post") await db.posts.updateOne(hidden, update);
    if (report.kind === "comment") await db.comments.updateOne(hidden, update);
    if (report.kind === "member") await db.members.updateOne({ _id: id, suspendedByReport: reportId }, { $unset: { suspendedByReport: "" } });
  }
  await db.reports.updateOne({ _id: reportId, restoredAt: { $exists: false } }, { $set: { restoredAt: new Date(), restoredBy: member._id } });
  back("moderation", "Restoration recorded. Any separate restriction remains in effect.");
}

export async function forwardOpportunityReport(form: FormData) {
  const member = await requireModerator();
  const id = objectId(form.get("id"));
  if (!id) back("moderation", "Invalid report.");
  const db = await store();
  const filter = { _id: id, kind: "opportunity" as const, forwardedAt: { $exists: false } };
  const report = await db.reports.findOneAndUpdate({ ...filter, bridgeReportId: { $exists: false } }, {
    $set: { bridgeReportId: randomUUID() },
  }, { returnDocument: "after" }) ?? await db.reports.findOne(filter);
  const target = report && opportunityId(report.target);
  if (!report?.bridgeReportId || !target) back("moderation", "This opportunity report is unavailable or has already been forwarded.");
  try {
    await bridge(`/api/v1/opportunities/${target}/reports`, {
      method: "POST",
      body: JSON.stringify({ reportId: report.bridgeReportId, reason: bridgeReportReason(report.reason) }),
    });
  } catch (error) {
    if (error instanceof BridgeError) back("moderation", "Forwarding could not be confirmed by InternBridge. The local report was preserved; you can retry.");
    throw error;
  }
  await db.reports.updateOne(filter, { $set: { forwardedAt: new Date(), forwardedBy: member._id } });
  back("moderation", "Anonymous opportunity report forwarded to InternBridge.");
}

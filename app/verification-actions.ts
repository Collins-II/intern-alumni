"use server";

import { requireMember } from "@/lib/auth";
import { back, field, isModerator, objectId } from "@/lib/alumni-server";
import { store } from "@/lib/db";

export async function requestAlumniVerification(form: FormData) {
  const member = await requireMember();
  const institution = field(form, "institution", 160);
  const graduationYear = field(form, "graduationYear", 4);
  const reference = field(form, "reference", 500);
  if (!institution || !/^(199[0-9]|20[0-9]{2}|2100)$/.test(graduationYear) || !reference) {
    back("safety", "Enter your institution, graduation year, and a reference moderators can check.");
  }
  const db = await store();
  const result = await db.members.updateOne({
    _id: member._id, name: member.name, "alumniVerification.status": { $nin: ["pending", "verified"] },
  }, { $set: { alumniVerification: { status: "pending", name: member.name, institution, graduationYear, reference, requestedAt: new Date() } } });
  if (!result.matchedCount) back("safety", "Your request is already pending or verified, or your profile changed. Refresh and try again.");
  back("safety", "Your request was submitted for independent review. It does not yet verify your alumni status.");
}

export async function reviewAlumniVerification(form: FormData) {
  const moderator = await requireMember();
  if (!isModerator(moderator._id)) back("safety", "Moderators only.");
  const id = objectId(form.get("memberId"));
  const decision = form.get("decision");
  const note = field(form, "note", 500);
  if (!id || id.equals(moderator._id) || (decision !== "verify" && decision !== "decline" && decision !== "revoke") || !note ||
    (decision === "verify" && form.get("confirmed") !== "yes")) {
    back("moderation", "Enter a review note and confirm independent verification before approving; moderators cannot review themselves.");
  }
  const db = await store();
  const target = await db.members.findOne({ _id: id, suspendedByReport: { $exists: false } });
  const verification = target?.alumniVerification;
  const expected = decision === "revoke" ? "verified" : "pending";
  if (!target || !verification || verification.status !== expected) back("moderation", "This verification request is no longer available.");
  if (decision === "verify" && target.name !== verification.name) back("moderation", "The member's name changed. Ask them to submit a new request.");
  const result = await db.members.updateOne({
    _id: id, name: target.name, "alumniVerification.status": expected, "alumniVerification.requestedAt": verification.requestedAt,
  }, { $set: {
    "alumniVerification.status": decision === "verify" ? "verified" : decision === "decline" ? "declined" : "revoked",
    "alumniVerification.reviewedAt": new Date(), "alumniVerification.reviewedBy": moderator._id, "alumniVerification.reviewNote": note,
  } });
  if (!result.matchedCount) back("moderation", "This verification request changed. Refresh and review it again.");
  back("moderation", "Alumni verification decision recorded.");
}

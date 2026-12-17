"use server";

import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { attemptKey, hashPassword, requireMember } from "@/lib/auth";
import { accountTokenHash, newAccountToken } from "@/lib/account-tokens";
import { store, type Member } from "@/lib/db";
import { EmailError, emailConfiguration, sendAccountEmail } from "@/lib/email";

function go(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ message })}`);
}

async function limitEmailRequests(email: string, purpose: "verify" | "reset") {
  const db = await store();
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const expiresAt = new Date((window + 2) * 15 * 60 * 1000);
  const keys = [`email:${purpose}:${attemptKey(email)}:${window}`, `email:global:${window}`];
  const counts = await Promise.all(keys.map((key) => db.attempts.findOneAndUpdate(
    { key }, { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true, returnDocument: "after" },
  )));
  if (counts.some((count) => !count)) throw new Error("Could not record email request.");
  return counts[0]!.count <= 3 && counts[1]!.count <= 200;
}

async function issueAccountEmail(member: Member, purpose: "verify" | "reset") {
  const { origin } = emailConfiguration();
  const token = newAccountToken();
  const tokenHash = accountTokenHash(token);
  if (!tokenHash) throw new Error("Could not create an account token.");
  const db = await store();
  await db.accountTokens.insertOne({
    _id: new ObjectId(), tokenHash, memberId: member._id, email: member.email, purpose,
    ...(member.sessionVersion ? { sessionVersion: member.sessionVersion } : {}),
    expiresAt: new Date(Date.now() + (purpose === "verify" ? 24 * 60 : 30) * 60 * 1000),
  });
  const link = `${origin}/${purpose === "verify" ? "verify-email" : "reset-password"}?${new URLSearchParams({ token })}`;
  try {
    await sendAccountEmail(member.email, purpose === "verify" ? "Verify your InternAlumni email" : "Reset your InternAlumni password",
      `Open this link to ${purpose === "verify" ? "verify your email" : "reset your password"}:\n\n${link}\n\nIf you did not request this, you can ignore this email.`);
  } catch (error) {
    await db.accountTokens.deleteOne({ tokenHash });
    throw error;
  }
}

export async function requestEmailVerification() {
  const member = await requireMember();
  if (member.emailVerifiedAt) go("/?view=safety", "Your email is already verified.");
  if (!await limitEmailRequests(member.email, "verify")) go("/?view=safety", "Too many email requests. Please try again later.");
  try {
    await issueAccountEmail(member, "verify");
  } catch (error) {
    if (error instanceof EmailError) go("/?view=safety", `${error.message} Your email is not verified.`);
    throw error;
  }
  go("/?view=safety", "Verification email requested. Check your inbox.");
}

export async function requestPasswordReset(form: FormData) {
  const value = form.get("email");
  const email = typeof value === "string" ? value.trim().toLowerCase().slice(0, 200) : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) go("/forgot-password", "Enter a valid email address.");
  try {
    emailConfiguration();
  } catch (error) {
    if (error instanceof EmailError) go("/forgot-password", error.message);
    throw error;
  }
  if (!await limitEmailRequests(email, "reset")) go("/forgot-password", "Too many email requests. Please try again later.");
  const member = await (await store()).members.findOne({ email, suspendedByReport: { $exists: false } });
  if (member) {
    try {
      await issueAccountEmail(member, "reset");
    } catch (error) {
      if (!(error instanceof EmailError)) throw error;
      console.error("Password recovery email delivery failed:", error.message);
    }
  }
  go("/forgot-password", "If the address is eligible, a reset email was requested. If it does not arrive, retry later or contact the operator.");
}

export async function verifyEmail(form: FormData) {
  const raw = form.get("token");
  const hash = typeof raw === "string" ? accountTokenHash(raw) : null;
  if (!hash) go("/verify-email", "The verification link is invalid or expired.");
  const db = await store();
  const token = await db.accountTokens.findOneAndDelete({ tokenHash: hash, purpose: "verify", expiresAt: { $gt: new Date() } });
  if (!token) go("/verify-email", "The verification link is invalid or expired.");
  const result = await db.members.updateOne({ _id: token.memberId, email: token.email, suspendedByReport: { $exists: false } }, { $set: { emailVerifiedAt: new Date() } });
  if (!result.matchedCount) go("/verify-email", "This email can no longer be verified. Please request a new link.");
  go("/?view=login", "Email verified.");
}

export async function resetPassword(form: FormData) {
  const raw = form.get("token");
  const hash = typeof raw === "string" ? accountTokenHash(raw) : null;
  if (!hash) go("/reset-password", "The reset link is invalid or expired.");
  const password = form.get("password");
  if (typeof password !== "string" || password.length < 12 || password.length > 128 || password !== form.get("confirmation")) {
    go(`/reset-password?${new URLSearchParams({ token: String(raw) })}`, "Enter matching passwords of 12–128 characters.");
  }
  const db = await store();
  const existing = await db.accountTokens.findOne({ tokenHash: hash, purpose: "reset", expiresAt: { $gt: new Date() } });
  if (!existing) go("/reset-password", "The reset link is invalid or expired.");
  const passwordHash = await hashPassword(password);
  const token = await db.accountTokens.findOneAndDelete({ _id: existing._id, expiresAt: { $gt: new Date() } });
  if (!token) go("/reset-password", "The reset link is invalid or expired.");
  const result = await db.members.updateOne({
    _id: token.memberId, email: token.email, suspendedByReport: { $exists: false },
    sessionVersion: token.sessionVersion ?? { $exists: false },
  }, { $set: { password: passwordHash, sessionVersion: randomBytes(16).toString("hex") } });
  if (!result.matchedCount) go("/reset-password", "This link is no longer valid. Request another reset email.");
  await db.sessions.deleteMany({ memberId: token.memberId, version: token.sessionVersion ?? { $exists: false } });
  go("/?view=login", "Password reset. Sign in with your new password.");
}

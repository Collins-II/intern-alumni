import "server-only";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { store, type Member } from "./db";

const scrypt = promisify(scryptCallback);
const cookieName = "internalumni_session";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, encoded] = stored.split(":");
  if (!salt || !encoded || !/^[a-f0-9]{128}$/.test(encoded)) return false;
  const key = await scrypt(password, salt, 64) as Buffer;
  return timingSafeEqual(key, Buffer.from(encoded, "hex"));
}

export async function createSession(memberId: ObjectId, version?: string) {
  const db = await store();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db.sessions.insertOne({ _id: new ObjectId(), tokenHash: hash(token), memberId, expiresAt, ...(version ? { version } : {}) });
  (await cookies()).set(cookieName, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt,
  });
}

export async function currentMember() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const db = await store();
  const session = await db.sessions.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  return db.members.findOne({ _id: session.memberId, suspendedByReport: { $exists: false }, sessionVersion: session.version ?? { $exists: false } });
}

export async function rotateSessions(member: Member, newPasswordHash?: string) {
  const db = await store();
  const sessionVersion = randomBytes(16).toString("hex");
  const result = await db.members.updateOne({
    _id: member._id, sessionVersion: member.sessionVersion ?? { $exists: false }, suspendedByReport: { $exists: false },
  }, { $set: { sessionVersion, ...(newPasswordHash ? { password: newPasswordHash } : {}) } });
  if (!result.matchedCount) return false;
  await db.sessions.deleteMany({ memberId: member._id, version: member.sessionVersion ?? { $exists: false } });
  (await cookies()).delete(cookieName);
  return true;
}

export async function requireMember() {
  const member = await currentMember();
  if (!member) redirect("/?view=login");
  return member;
}

export async function requireVerifiedMember() {
  const member = await requireMember();
  if (!member.emailVerifiedAt) {
    redirect(`/?view=safety&message=${encodeURIComponent("Verify your email before using this feature.")}`);
  }
  return member;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await (await store()).sessions.deleteOne({ tokenHash: hash(token) });
  jar.delete(cookieName);
}

export function attemptKey(email: string) {
  return hash(email);
}

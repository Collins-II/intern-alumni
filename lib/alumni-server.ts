import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { store } from "./db";
import type { Member } from "./db";

export function field(form: FormData, name: string, max: number) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function objectId(value: unknown) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value) ? new ObjectId(value) : null;
}

export function isDuplicate(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export function back(view: string, message: string, id?: string): never {
  revalidatePath("/");
  redirect(`/?${new URLSearchParams({ view, message, ...(id ? { id } : {}) })}`);
}

export function isModerator(id: ObjectId) {
  return (process.env.ALUMNI_MODERATOR_IDS || "").split(",").some((value) => value.trim().toLowerCase() === id.toHexString());
}

type Store = Awaited<ReturnType<typeof store>>;

export async function blockedIds(db: Store, memberId: ObjectId) {
  const blocks = await db.blocks.find({ $or: [{ by: memberId }, { target: memberId }] }).toArray();
  return blocks.map((entry) => entry.by.equals(memberId) ? entry.target : entry.by);
}

export async function excludedAuthors(db: Store, memberId: ObjectId) {
  const [blocked, suspended] = await Promise.all([
    blockedIds(db, memberId),
    db.members.find({ suspendedByReport: { $exists: true } }, { projection: { _id: 1 } }).toArray(),
  ]);
  return [...blocked, ...suspended.map((member) => member._id)];
}

export async function canInteract(db: Store, viewer: ObjectId, target: ObjectId) {
  if (viewer.equals(target)) return true;
  const [person, block] = await Promise.all([
    db.members.findOne({ _id: target, suspendedByReport: { $exists: false } }, { projection: { _id: 1 } }),
    db.blocks.findOne({ $or: [{ by: viewer, target }, { by: target, target: viewer }] }, { projection: { _id: 1 } }),
  ]);
  return Boolean(person && !block);
}

export async function notify(db: Store, memberId: ObjectId, title: string, detail: string, href: string, kind?: "mentorship-request") {
  await db.notifications.insertOne({ _id: new ObjectId(), memberId, title, detail, href, createdAt: new Date(), ...(kind ? { kind } : {}) });
}

function opportunitySignature(member: Member, id: number, expires: number, payload: string) {
  const key = process.env.INTERNBRIDGE_API_KEY;
  return key && createHmac("sha256", key).update(`intern-alumni-report:${member._id.toHexString()}:${id}:${expires}:${payload}`).digest("hex");
}

export function opportunityProof(member: Member, id: number, label: string) {
  const expires = Date.now() + 60 * 60 * 1000;
  const payload = Buffer.from(label.slice(0, 160)).toString("base64url");
  const mac = opportunitySignature(member, id, expires, payload);
  return mac ? `${expires}.${payload}.${mac}` : "";
}

export function opportunityLabelFromProof(member: Member, id: number, proof: string) {
  const [expires, payload, mac, extra] = proof.split(".");
  if (extra !== undefined || !/^\d{13}$/.test(expires || "") || !/^[A-Za-z0-9_-]{1,650}$/.test(payload || "") || !/^[0-9a-f]{64}$/.test(mac || "") || Number(expires) <= Date.now()) return null;
  const expected = opportunitySignature(member, id, Number(expires), payload);
  return expected && timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(mac, "hex")) ? Buffer.from(payload, "base64url").toString("utf8") : null;
}

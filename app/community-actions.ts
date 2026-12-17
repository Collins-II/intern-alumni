"use server";

import { ObjectId } from "mongodb";
import { requireMember, requireVerifiedMember } from "@/lib/auth";
import { back, field, isModerator, objectId } from "@/lib/alumni-server";
import { store } from "@/lib/db";

export async function createCommunityGroup(form: FormData) {
  const member = await requireVerifiedMember();
  if (!isModerator(member._id)) back("community", "Moderators only.");
  const name = field(form, "name", 100);
  const description = field(form, "description", 1000);
  if (!name || !description) back("community", "Enter a group name and description.");
  await (await store()).communityGroups.insertOne({ _id: new ObjectId(), name, description, active: true, createdAt: new Date(), createdBy: member._id });
  back("community", "Group created.");
}

export async function createCommunityEvent(form: FormData) {
  const member = await requireVerifiedMember();
  if (!isModerator(member._id)) back("community", "Moderators only.");
  const title = field(form, "title", 120);
  const description = field(form, "description", 1000);
  const location = field(form, "location", 200);
  const rawTime = field(form, "startsAt", 16);
  const startsAt = new Date(`${rawTime}:00Z`);
  if (!title || !description || !location || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(rawTime) || !Number.isFinite(startsAt.getTime()) || startsAt.toISOString().slice(0, 16) !== rawTime || startsAt <= new Date()) {
    back("community", "Enter the event details and a valid future start time in UTC.");
  }
  await (await store()).communityEvents.insertOne({ _id: new ObjectId(), title, description, location, startsAt, active: true, createdAt: new Date(), createdBy: member._id });
  back("community", "Event created.");
}

export async function manageCommunity(form: FormData) {
  const member = await requireMember();
  const id = objectId(form.get("id"));
  const kind = form.get("kind");
  const command = form.get("command");
  if (!id || (kind !== "group" && kind !== "event") || !["join", "leave", "close"].includes(String(command))) back("community", "Invalid community action.");
  if (command === "join" && !member.emailVerifiedAt) back("safety", "Verify your email before joining groups or events.");
  const db = await store();
  if (command === "close") {
    if (!isModerator(member._id)) back("community", "Moderators only.");
    const result = kind === "group" ? await db.communityGroups.updateOne({ _id: id, active: true }, { $set: { active: false } })
      : await db.communityEvents.updateOne({ _id: id, active: true }, { $set: { active: false } });
    if (!result.matchedCount) back("community", "This item is no longer available.");
    back("community", kind === "group" ? "Group closed." : "Event cancelled.");
  }
  if (kind === "group") {
    const key = { groupId: id, memberId: member._id };
    if (command === "leave") await db.groupMemberships.deleteOne(key);
    else {
      if (!await db.communityGroups.findOne({ _id: id, active: true })) back("community", "This group is no longer open.");
      await db.groupMemberships.updateOne(key, { $setOnInsert: { _id: new ObjectId(), ...key, createdAt: new Date() } }, { upsert: true });
    }
  } else {
    const key = { eventId: id, memberId: member._id };
    if (command === "leave") await db.eventRsvps.deleteOne(key);
    else {
      if (!await db.communityEvents.findOne({ _id: id, active: true, startsAt: { $gt: new Date() } })) back("community", "This event is no longer open.");
      await db.eventRsvps.updateOne(key, { $setOnInsert: { _id: new ObjectId(), ...key, createdAt: new Date() } }, { upsert: true });
    }
  }
  back("community", command === "leave" ? "Your participation was removed." : kind === "group" ? "You joined the group." : "Your attendance was saved.");
}

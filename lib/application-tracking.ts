import "server-only";
import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { bridge, BridgeError } from "./bridge";
import { isDuplicate } from "./alumni-server";
import type { BridgeApplication } from "./alumni-models";
import { opportunityId, statusObservation } from "./alumni-policy";
import { store } from "./db";

export function bridgeStudentId(memberId: ObjectId) {
  return `alumni.${createHash("sha256").update(memberId.toHexString()).digest("hex")}`;
}

export async function bridgeApplications(memberId: ObjectId) {
  const result = await bridge<{ data: BridgeApplication[] }>(`/api/v1/applications?studentId=${encodeURIComponent(bridgeStudentId(memberId))}`);
  if (!Array.isArray(result?.data) || result.data.some((item) =>
    !item || !opportunityId(String(item.id)) || !opportunityId(String(item.opportunityId))
    || typeof item.status !== "string" || !item.status.trim() || item.status.length > 80
    || typeof item.title !== "string" || typeof item.company !== "string"
    || typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt)),
  )) throw new BridgeError("InternBridge returned unreadable application data. Your local history has not been changed.");
  return result.data.map((item) => ({ ...item, id: Number(item.id), opportunityId: Number(item.opportunityId) }));
}

export async function saveObservation(db: Awaited<ReturnType<typeof store>>, memberId: ObjectId, item: BridgeApplication, checkedAt: Date) {
  const key = { memberId, applicationId: Number(item.id) };
  const values = {
    status: item.status.trim(), title: item.title.slice(0, 160), company: item.company.slice(0, 160),
    opportunityId: Number(item.opportunityId), appliedAt: new Date(item.createdAt), checkedAt,
  };
  for (;;) {
    const previous = await db.trackedApplications.findOne(key, { projection: { status: 1, checkedAt: 1 } });
    const outcome = statusObservation(previous, values.status, checkedAt);
    if (outcome === "stale") return false;
    if (!previous) {
      try {
        await db.trackedApplications.insertOne({ _id: new ObjectId(), ...key, ...values, history: [{ status: values.status, at: checkedAt, notify: false }] });
        return false;
      } catch (error) {
        if (!isDuplicate(error)) throw error;
        continue;
      }
    }
    const result = await db.trackedApplications.updateOne({ ...key, checkedAt: previous.checkedAt }, {
      $set: values,
      ...(outcome === "changed" ? { $push: { history: { status: values.status, at: checkedAt, notify: true } } } : {}),
    });
    if (result.matchedCount) return outcome === "changed";
  }
}

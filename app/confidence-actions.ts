"use server";

import { requireMember } from "@/lib/auth";
import { bridgeApplications, saveObservation } from "@/lib/application-tracking";
import { BridgeError } from "@/lib/bridge";
import { back } from "@/lib/alumni-server";
import { store } from "@/lib/db";

export async function refreshApplications() {
  const member = await requireMember();
  const checkedAt = new Date();
  let applications;
  try {
    applications = await bridgeApplications(member._id);
  } catch (error) {
    if (error instanceof BridgeError) back("confidence", error.message);
    throw error;
  }
  const db = await store();
  let changes = 0;
  for (const application of applications) {
    if (await saveObservation(db, member._id, application, checkedAt)) changes++;
  }
  back("confidence", changes ? `${changes} application status ${changes === 1 ? "change recorded" : "changes recorded"}.` : `Checked InternBridge: ${applications.length} ${applications.length === 1 ? "application" : "applications"} returned; no new status changes.`);
}

export async function markInboxRead() {
  const member = await requireMember();
  const db = await store();
  const now = new Date();
  await Promise.all([
    db.notifications.updateMany({ memberId: member._id, createdAt: { $lte: now }, readAt: { $exists: false } }, { $set: { readAt: now } }),
    db.trackedApplications.updateMany({
      memberId: member._id, history: { $elemMatch: { notify: true, readAt: { $exists: false }, at: { $lte: now } } },
    }, { $set: { "history.$[event].readAt": now } }, { arrayFilters: [{ "event.notify": true, "event.readAt": { $exists: false }, "event.at": { $lte: now } }] }),
  ]);
  back("notifications", "Inbox marked as read.");
}

export async function saveNotificationPreferences(form: FormData) {
  const member = await requireMember();
  const dailyApplicationChecks = form.get("dailyApplicationChecks") === "yes";
  const emailUpdates = form.get("emailUpdates") === "yes";
  const jobAlerts = form.get("jobAlerts") === "yes";
  if (emailUpdates && !member.emailVerifiedAt) back("notifications", "Verify your email in Account safety before enabling email updates.");
  const db = await store();
  const result = await db.members.updateOne({ _id: member._id, emailUpdates: member.emailUpdates ?? { $exists: false }, jobAlerts: member.jobAlerts ?? { $exists: false }, ...(emailUpdates ? { emailVerifiedAt: { $exists: true } } : {}) }, {
    $set: { dailyApplicationChecks, emailUpdates, jobAlerts, ...(emailUpdates && !member.emailUpdates ? { emailDigestCursor: new Date() } : {}), ...(jobAlerts && !member.jobAlerts ? { jobAlertCursor: new Date() } : {}) },
    ...(!emailUpdates || !jobAlerts ? { $unset: { ...(!emailUpdates ? { emailDigestCursor: "" } : {}), ...(!jobAlerts ? { jobAlertCursor: "" } : {}) } } : {}),
  });
  if (!result.matchedCount) back("notifications", "Your account changed. Refresh and try again.");
  back("notifications", "Notification preferences saved.");
}

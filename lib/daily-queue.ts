import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { send, sendBatch } from "@vercel/queue";
import { bridgeApplications, saveObservation } from "./application-tracking";
import { store } from "./db";
import { emailConfiguration, sendAccountEmail } from "./email";
import { signDailyMessage, validateCatalogPage, verifyDailyMessage, type DailyMessage } from "./daily-policy";
import { bridge, type Opportunity } from "./bridge";
import { normalizeTag } from "./alumni-policy";
import type { Member } from "./db";

const topic = "alumni-daily";
const retentionSeconds = 20 * 60 * 60;

function signed(job: DailyMessage) {
  return signDailyMessage(job, process.env.CRON_SECRET);
}

export async function scheduleDaily(day: string) {
  await send(topic, signed({ type: "scan", day }), { idempotencyKey: `scan/${day}/start`, retentionSeconds });
  if (await (await store()).members.findOne({ jobAlerts: true, suspendedByReport: { $exists: false } }, { projection: { _id: 1 } })) {
    await send(topic, signed({ type: "catalog", day, cutoff: new Date().toISOString() }), { idempotencyKey: `catalog/${day}/start`, retentionSeconds });
  }
}

async function catalog(day: string, cutoff: string, before?: number) {
  const query = new URLSearchParams({ page: "1", limit: "50", ...(before ? { before: String(before) } : {}) });
  const result = await bridge<{ data: Opportunity[]; meta: { cursorVersion?: number } }>(`/api/v1/opportunities?${query}`);
  if (result.meta?.cursorVersion !== 1 || !Array.isArray(result.data) || result.data.length > 50) throw new Error("InternBridge does not support the job-alert cursor.");
  const previous = validateCatalogPage(result.data, before);
  const snapshotAt = new Date();
  const records = result.data.map((item) => {
    return { day, opportunityId: item.id, createdAt: new Date(item.createdAt), skills: item.skills.map(normalizeTag).filter(Boolean), snapshotAt };
  });
  const db = await store();
  if (records.length) await db.opportunitySnapshots.bulkWrite(records.map((record) => ({
    updateOne: { filter: { day, opportunityId: record.opportunityId }, update: { $setOnInsert: { _id: new ObjectId(), ...record } }, upsert: true },
  })));
  if (records.length === 50) {
    await send(topic, signed({ type: "catalog", day, cutoff, before: previous }), { idempotencyKey: `catalog/${day}/${previous}`, retentionSeconds });
  } else {
    await send(topic, signed({ type: "scan", day, purpose: "jobs", cutoff }), { idempotencyKey: `scan/jobs/${day}/start`, retentionSeconds });
  }
}

async function scan(day: string, cursor?: string, purpose: "general" | "jobs" = "general", cutoff?: string) {
  const db = await store();
  const members = await db.members.find({
    ...(cursor ? { _id: { $gt: new ObjectId(cursor) } } : {}),
    suspendedByReport: { $exists: false }, ...(purpose === "jobs" ? { jobAlerts: true } : { $or: [{ dailyApplicationChecks: true }, { emailUpdates: true }] }),
  }, { projection: { _id: 1 } }).sort({ _id: 1 }).limit(50).toArray();
  if (!members.length) return;
  const entries = members.map(({ _id }) => ({
    payload: signed({ type: "member", day, memberId: _id.toHexString(), purpose, ...(cutoff ? { cutoff } : {}) }),
    idempotencyKey: `member/${purpose}/${day}/${_id.toHexString()}`, retentionSeconds,
  }));
  const results = await sendBatch(topic, entries);
  if (results.some((result) => result.status === "failed")) throw new Error("Some daily jobs could not be queued.");
  if (members.length === 50) {
    const next = members[members.length - 1]._id.toHexString();
    await send(topic, signed({ type: "scan", day, cursor: next, purpose, ...(cutoff ? { cutoff } : {}) }), { idempotencyKey: `scan/${purpose}/${day}/${next}`, retentionSeconds });
  }
}

async function withMemberLease(memberId: string, purpose: "general" | "jobs", work: (db: Awaited<ReturnType<typeof store>>, member: Member) => Promise<void>) {
  const db = await store();
  const id = new ObjectId(memberId);
  const lease = randomBytes(16).toString("hex");
  const now = new Date();
  const enabled = purpose === "jobs" ? { jobAlerts: true } : { $or: [{ dailyApplicationChecks: true }, { emailUpdates: true }] };
  const member = await db.members.findOneAndUpdate({
    _id: id, suspendedByReport: { $exists: false },
    $and: [
      enabled,
      { $or: [{ dailyJobLease: { $exists: false } }, { "dailyJobLease.until": { $lte: now } }] },
    ],
  }, { $set: { dailyJobLease: { token: lease, until: new Date(now.getTime() + 10 * 60 * 1000) } } }, { returnDocument: "after" });
  if (!member) {
    const active = await db.members.findOne({ _id: id, suspendedByReport: { $exists: false }, ...enabled }, { projection: { _id: 1 } });
    if (active) throw new Error("Daily job is already running.");
    return;
  }
  try {
    await work(db, member);
  } finally {
    await db.members.updateOne({ _id: id, "dailyJobLease.token": lease }, { $unset: { dailyJobLease: "" } });
  }
}

async function processMember(day: string, memberId: string) {
  await withMemberLease(memberId, "general", async (db, member) => {
    const id = member._id;
    const job = await db.dailyJobs.findOneAndUpdate({ memberId: id, day }, {
      $setOnInsert: { _id: new ObjectId(), memberId: id, day, observedAt: new Date() },
    }, { upsert: true, returnDocument: "after" });
    if (!job) throw new Error("Could not initialize daily job.");
    if (member.dailyApplicationChecks) {
      const applications = await bridgeApplications(id);
      for (const application of applications) await saveObservation(db, id, application, job.observedAt);
    }
    if (!member.emailUpdates || !member.emailVerifiedAt) return;
    if (!member.emailDigestCursor) throw new Error("Email digest preferences are incomplete.");
    if (member.emailDigestCursor >= job.observedAt) return;
    const range = { $gt: member.emailDigestCursor, $lte: job.observedAt };
    const [request, status, reminder] = await Promise.all([
      db.notifications.findOne({ memberId: id, kind: { $in: ["mentorship-request", "job-alert"] }, createdAt: range }, { projection: { _id: 1 } }),
      db.trackedApplications.findOne({ memberId: id, history: { $elemMatch: { notify: true, at: range } } }, { projection: { _id: 1 } }),
      job.observedAt.getUTCDay() === 1 ? db.mentorRequests.findOne({
        mentorId: id, status: "pending", createdAt: { $lte: new Date(job.observedAt.getTime() - 7 * 24 * 60 * 60 * 1000) },
      }, { projection: { _id: 1 } }) : null,
    ]);
    if ((request || status || reminder) && !job.emailSent) {
      const current = await db.members.findOne({ _id: id, email: member.email, emailUpdates: true, emailVerifiedAt: { $exists: true } });
      if (!current) return;
      const { origin } = emailConfiguration();
      const opaqueId = createHash("sha256").update(id.toHexString()).digest("hex");
      await sendAccountEmail(member.email, "Your InternAlumni updates", `You have updates or mentorship reminders in InternAlumni. Sign in to view them:\n\n${origin}/?view=notifications\nMentorship requests: ${origin}/?view=matching\n\nYou can disable email updates in your notification preferences.`, `daily/${day}/${opaqueId}`);
      const result = await db.dailyJobs.updateOne({ _id: job._id }, { $set: { emailSent: true } });
      if (!result.matchedCount) throw new Error("Could not record email delivery.");
    }
    await db.members.updateOne({ _id: id, email: member.email, emailUpdates: true }, { $max: { emailDigestCursor: job.observedAt } });
  });
}

async function processJobAlerts(day: string, memberId: string, cutoff: string) {
  await withMemberLease(memberId, "jobs", async (db, member) => {
    if (!member.jobAlertCursor) throw new Error("Job-alert preferences are incomplete.");
    const end = new Date(cutoff);
    if (member.jobAlertCursor >= end) return;
    const preferences = await db.mentoringProfiles.findOne({ memberId: member._id }, { projection: { goals: 1 } });
    const goals = preferences?.goals?.map(normalizeTag).filter(Boolean) || [];
    if (goals.length) {
      const matches = await db.opportunitySnapshots.aggregate<{ _id: ObjectId }>([
        { $match: { day, createdAt: { $gt: member.jobAlertCursor, $lte: end }, skills: { $in: goals } } },
        { $lookup: { from: "alumni_opportunity_restrictions", localField: "opportunityId", foreignField: "_id", as: "restrictions" } },
        { $match: { restrictions: { $eq: [] } } }, { $limit: 1 }, { $project: { _id: 1 } },
      ]).toArray();
      if (matches.length && await db.members.findOne({ _id: member._id, jobAlerts: true, jobAlertCursor: member.jobAlertCursor }, { projection: { _id: 1 } })) {
        const notificationId = new ObjectId(createHash("sha256").update(`job-alert:${day}:${memberId}`).digest("hex").slice(0, 24));
        await db.notifications.updateOne({ _id: notificationId }, { $setOnInsert: {
          _id: notificationId, memberId: member._id, kind: "job-alert", title: "New opportunity match",
          detail: "A newly created role matched your saved career topics. Availability may change.", href: "/?view=opportunities", createdAt: new Date(),
        } }, { upsert: true });
      }
    }
    await db.members.updateOne({ _id: member._id, jobAlerts: true, jobAlertCursor: member.jobAlertCursor }, { $max: { jobAlertCursor: end } });
  });
}

export async function processDailyMessage(input: unknown) {
  const message = verifyDailyMessage(input, process.env.CRON_SECRET);
  if (message.type === "catalog") await catalog(message.day, message.cutoff, message.before);
  else if (message.type === "scan") await scan(message.day, message.cursor, message.purpose, message.cutoff);
  else if (message.purpose === "jobs" && message.cutoff) await processJobAlerts(message.day, message.memberId, message.cutoff);
  else await processMember(message.day, message.memberId);
}

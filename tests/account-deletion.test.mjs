import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ObjectId } from "mongodb";

const moduleUrl = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const mocks = {
  "next/navigation": `export function redirect(url) { throw new Error("redirect:" + url); }`,
  "@/lib/auth": `
    export const requireMember = () => globalThis.accountDeletionTest.member;
    export const verifyPassword = async () => true;
    export const endSession = async () => { globalThis.accountDeletionTest.ended = true; };
    export const hashPassword = async () => "";
    export const rotateSessions = async () => true;
  `,
  "@/lib/alumni-policy": `
    export const bridgeReportReason = () => "";
    export const opportunityId = () => null;
    export const reportKinds = [];
    export const reportReasons = [];
  `,
  "@/lib/alumni-server": `
    export function back(view, message) { throw new Error("back:" + message); }
    export const canInteract = () => true;
    export const field = () => "";
    export const isDuplicate = () => false;
    export const isModerator = () => false;
    export const notify = async () => {};
    export const objectId = () => null;
    export const opportunityLabelFromProof = () => "";
  `,
  "@/lib/bridge": `
    export class BridgeError extends Error {}
    export async function bridge() { globalThis.accountDeletionTest.withdrawn = true; }
  `,
  "@/lib/db": `export const store = async () => globalThis.accountDeletionTest.db;`,
  "@/lib/application-tracking": `export const bridgeStudentId = () => "test";`,
  "@/lib/media": `
    export async function deleteImage(id) {
      globalThis.accountDeletionTest.images.push(id);
      if (id === globalThis.accountDeletionTest.failImage) throw new Error("Image service unavailable");
    }
  `,
};

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/app/safety-actions.ts") && mocks[specifier]) {
      return { url: moduleUrl(mocks[specifier]), shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { deleteAccount } = await import("../app/safety-actions.ts");

function setup({ failImage, busy = false } = {}) {
  const member = { _id: new ObjectId(), password: "hash", photo: { publicId: "profile" } };
  const posts = [{ _id: new ObjectId(), image: { publicId: "post" } }];
  const state = { member, failImage, images: [], withdrawn: false, deleted: [], released: false, ended: false };
  const collection = (name) => ({
    deleteMany: async () => { state.deleted.push(name); },
    updateMany: async () => {},
  });
  const db = Object.fromEntries([
    "comments", "connections", "careers", "documents", "applicationConsents", "sessions", "accountTokens",
    "savedOpportunities", "groupMemberships", "eventRsvps", "dailyJobs", "communityGroups", "communityEvents",
    "evidence", "projects", "projectParticipants", "mentoringProfiles", "mentorRequests",
    "trackedApplications", "notifications", "reports", "blocks",
  ].map((name) => [name, collection(name)]));
  db.posts = { ...collection("posts"), find: () => ({ async *[Symbol.asyncIterator]() { yield* posts; } }) };
  db.members = {
    findOneAndUpdate: async () => busy ? null : member,
    updateOne: async () => { state.released = true; },
    deleteOne: async () => { state.deleted.push("member"); return { deletedCount: 1 }; },
  };
  state.db = db;
  globalThis.accountDeletionTest = state;
  const form = new FormData();
  form.set("password", "password");
  form.set("confirmation", "DELETE");
  return { state, form };
}

test("image cleanup failure leaves the local account available for retry", async () => {
  const { state, form } = setup({ failImage: "post" });
  await assert.rejects(deleteAccount(form), /local account was not deleted.*retry/i);
  assert.equal(state.withdrawn, true);
  assert.deepEqual(state.images, ["profile", "post"]);
  assert.deepEqual(state.deleted, []);
  assert.equal(state.released, true);
});

test("account deletion removes images before local data and ends the session", async () => {
  const { state, form } = setup();
  await assert.rejects(deleteAccount(form), /redirect:.*Account%20deleted/);
  assert.deepEqual(state.images, ["profile", "post"]);
  assert.ok(state.deleted.includes("posts"));
  assert.equal(state.deleted.at(-1), "member");
  assert.equal(state.released, true);
  assert.equal(state.ended, true);
});

test("active image work prevents withdrawal and deletion", async () => {
  const { state, form } = setup({ busy: true });
  await assert.rejects(deleteAccount(form), /account operation.*in progress/i);
  assert.equal(state.withdrawn, false);
  assert.deepEqual(state.images, []);
});

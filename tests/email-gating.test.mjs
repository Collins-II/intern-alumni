import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ObjectId } from "mongodb";

const mocks = {
  "next/cache": `export function revalidatePath() {}`,
  "next/navigation": `export function redirect(url) { throw new Error("redirect:" + url); }`,
  "@/lib/auth": `
    export const requireMember = async () => globalThis.emailGate.member;
    export const requireVerifiedMember = async () => {
      if (!globalThis.emailGate.member.emailVerifiedAt) throw new Error("verification required");
      return globalThis.emailGate.member;
    };
    export const attemptKey = () => "";
    export const createSession = async () => {};
    export const endSession = async () => {};
    export const hashPassword = async () => "";
    export const verifyPassword = async () => false;
  `,
  "@/lib/alumni-policy": `export const opportunityId = () => 1;`,
  "@/lib/alumni-server": `export const canInteract = async () => true; export const notify = async () => {};`,
  "@/lib/application-tracking": `export const bridgeStudentId = () => "student";`,
  "@/lib/bridge": `export class BridgeError extends Error {}; export async function bridge() { globalThis.emailGate.shared++; }`,
  "@/lib/db": `export const store = async () => globalThis.emailGate.db;`,
  "@/lib/file-validation": `export const imageType = () => null; export const MAX_UPLOAD_SIZE = 5242880; export const validMonth = () => true;`,
  "@/lib/media": `export const deleteImage = async () => {}; export const uploadImage = async () => {};`,
  "@/lib/account-operations": `export class AccountOperationBlocked extends Error {}; export const withAccountOperation = async (_, operation) => operation();`,
};
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/app/actions.ts") && mocks[specifier]) {
      return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { updateProfile, apply, createPost } = await import("../app/actions.ts");

function setup(verified) {
  const state = {
    member: { _id: new ObjectId(), email: "member@example.test", ...(verified ? { emailVerifiedAt: new Date() } : {}) },
    shared: 0,
    saved: 0,
    db: { members: { updateOne: async () => { state.saved++; } } },
  };
  globalThis.emailGate = state;
  const form = new FormData();
  form.set("name", "Test Member");
  return { state, form };
}

test("unverified profile changes stay local while verified changes sync", async () => {
  for (const verified of [false, true]) {
    const { state, form } = setup(verified);
    await assert.rejects(updateProfile(form), /redirect:/);
    assert.equal(state.shared, verified ? 1 : 0);
    assert.equal(state.saved, 2);
  }
});

test("unverified members cannot post or submit an application", async () => {
  setup(false);
  await assert.rejects(createPost(new FormData()), /verification required/);
  await assert.rejects(apply(new FormData()), /verification required/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ObjectId } from "mongodb";

const moduleUrl = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/lib/account-operations.ts")) {
      if (specifier === "server-only") return { url: moduleUrl("export {};"), shortCircuit: true };
      if (specifier === "./db") return { url: moduleUrl("export const store = async () => globalThis.mediaOperationTest.db;"), shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { withAccountOperation, AccountOperationBlocked } = await import("../lib/account-operations.ts");

function setup(deleting = false) {
  const state = { deleting, tokens: [] };
  state.db = {
    members: {
      async updateOne(filter, update) {
        if (update.$addToSet) {
          if (state.deleting) return { matchedCount: 0 };
          state.tokens.push(update.$addToSet.accountOperations);
        } else {
          state.tokens = state.tokens.filter((token) => token !== update.$pull.accountOperations);
        }
        return { matchedCount: 1 };
      },
    },
  };
  globalThis.mediaOperationTest = state;
  return state;
}

test("image operations hold and release their marker even after failure", async () => {
  const state = setup();
  await assert.rejects(withAccountOperation(new ObjectId(), async () => {
    assert.equal(state.tokens.length, 1);
    throw new Error("upload failed");
  }), /upload failed/);
  assert.deepEqual(state.tokens, []);
});

test("account deletion prevents a new image operation", async () => {
  setup(true);
  let started = false;
  await assert.rejects(withAccountOperation(new ObjectId(), async () => { started = true; }), AccountOperationBlocked);
  assert.equal(started, false);
});

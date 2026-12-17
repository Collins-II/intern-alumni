import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/app/api/health/route.ts") && specifier === "next/server") {
      return { url: "data:text/javascript,export const connection = async () => {}", shortCircuit: true };
    }
    if (context.parentURL?.endsWith("/app/api/health/route.ts") && specifier === "@/lib/db") {
      return { url: `data:text/javascript,${encodeURIComponent("export const store = async () => ({ members: { db: { command: globalThis.healthCheck } } });")}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { GET } = await import("../app/api/health/route.ts");

test("health reports MongoDB availability without exposing failures", async () => {
  globalThis.healthCheck = async (command) => assert.deepEqual(command, { ping: 1 });
  let response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { status: "ok", checks: { database: "ok" } });
  globalThis.healthCheck = async () => { throw new Error("private diagnostic"); };
  const original = console.error;
  console.error = () => {};
  try { response = await GET(); } finally { console.error = original; }
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { status: "unavailable", checks: { database: "unavailable" } });
});

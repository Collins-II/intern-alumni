import test from "node:test";
import assert from "node:assert/strict";
import { sandboxBillingEnabled, subscriptionStatus } from "../lib/subscription.ts";

test("sandbox subscriptions renew on the original UTC calendar date", () => {
  const plan = { startedAt: new Date("2024-01-31T12:00:00Z") };
  assert.equal(subscriptionStatus(plan, true, new Date("2024-02-28T12:00:00Z")).renewsAt.toISOString(), "2024-02-29T12:00:00.000Z");
  assert.equal(subscriptionStatus(plan, true, new Date("2024-02-29T12:00:00Z")).renewsAt.toISOString(), "2024-03-31T12:00:00.000Z");
  assert.equal(subscriptionStatus(plan, true, new Date("2025-02-28T12:00:00Z")).renewsAt.toISOString(), "2025-03-31T12:00:00.000Z");
});

test("cancelled or disabled sandbox access expires safely", () => {
  const plan = { startedAt: new Date("2025-01-01T00:00:00Z"), endsAt: new Date("2025-02-01T00:00:00Z") };
  assert.equal(subscriptionStatus(plan, true, new Date("2025-01-31T23:59:59Z")).active, true);
  assert.equal(subscriptionStatus(plan, true, new Date("2025-02-01T00:00:00Z")).active, false);
  assert.equal(subscriptionStatus(plan, false, new Date("2025-01-15T00:00:00Z")).active, false);
  assert.equal(subscriptionStatus(undefined, true).active, false);
  assert.equal(subscriptionStatus(plan, true, new Date("2024-12-31T00:00:00Z")).active, false);
});

test("sandbox activation is explicitly enabled and never available in production", () => {
  const { NODE_ENV, ALUMNI_SANDBOX_BILLING } = process.env;
  try {
    process.env.NODE_ENV = "development";
    delete process.env.ALUMNI_SANDBOX_BILLING;
    assert.equal(sandboxBillingEnabled(), false);
    process.env.ALUMNI_SANDBOX_BILLING = "true";
    assert.equal(sandboxBillingEnabled(), true);
    process.env.NODE_ENV = "production";
    assert.equal(sandboxBillingEnabled(), false);
  } finally {
    if (NODE_ENV === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = NODE_ENV;
    if (ALUMNI_SANDBOX_BILLING === undefined) delete process.env.ALUMNI_SANDBOX_BILLING; else process.env.ALUMNI_SANDBOX_BILLING = ALUMNI_SANDBOX_BILLING;
  }
});

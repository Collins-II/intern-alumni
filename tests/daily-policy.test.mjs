import test from "node:test";
import assert from "node:assert/strict";
import { parseDailyMessage, signDailyMessage, validateCatalogPage, validCronAuthorization, verifyDailyMessage } from "../lib/daily-policy.ts";

test("cron requires a configured secret and the matching bearer token", () => {
  const secret = "a".repeat(32);
  assert.equal(validCronAuthorization(`Bearer ${secret}`, secret), true);
  assert.equal(validCronAuthorization(secret, secret), false);
  assert.equal(validCronAuthorization("Bearer wrong", secret), false);
  assert.equal(validCronAuthorization("Bearer short", "short"), false);
  assert.equal(validCronAuthorization(null, undefined), false);
});

test("daily jobs reject malformed dates, identifiers and message types", () => {
  assert.deepEqual(parseDailyMessage({ type: "scan", day: "2026-02-28" }), { type: "scan", day: "2026-02-28", purpose: "general" });
  assert.equal(parseDailyMessage({ type: "member", day: "2026-02-28", memberId: "a".repeat(24) }).type, "member");
  assert.equal(parseDailyMessage({ type: "catalog", day: "2026-02-28", cutoff: "2026-02-28T06:00:00.000Z", before: 12 }).type, "catalog");
  assert.equal(parseDailyMessage({ type: "scan", day: "2026-02-28", purpose: "jobs", cutoff: "2026-02-28T06:00:00.000Z" }).purpose, "jobs");
  for (const value of [
    { type: "scan", day: "2026-02-30" },
    { type: "scan", day: "2026-01-01", cursor: "bad" },
    { type: "member", day: "2026-01-01", memberId: "bad" },
    { type: "catalog", day: "2026-01-01", before: 0 },
    { type: "catalog", day: "2026-01-01", cutoff: "not-a-date" },
    { type: "scan", day: "2026-01-01", purpose: "jobs" },
    { type: "unknown", day: "2026-01-01" },
  ]) assert.throws(() => parseDailyMessage(value), /Invalid daily job/);
});

test("queue messages require an untampered signature", () => {
  const secret = "s".repeat(32);
  const job = { type: "scan", day: "2026-02-28", purpose: "jobs", cutoff: "2026-02-28T06:00:00.000Z" };
  const signed = signDailyMessage(job, secret);
  assert.deepEqual(verifyDailyMessage(signed, secret), job);
  assert.throws(() => verifyDailyMessage({ ...signed, job: { ...job, day: "2026-03-01" } }, secret), /signature/);
  assert.throws(() => verifyDailyMessage(signed, "x".repeat(32)), /signature/);
  assert.throws(() => verifyDailyMessage(job, secret), /signature/);
  assert.throws(() => signDailyMessage(job, undefined), /not configured/);
});

test("catalog pages require valid descending IDs, skills and timestamps", () => {
  const item = (id) => ({ id, skills: ["Research"], createdAt: "2026-02-28T06:00:00.000Z" });
  assert.equal(validateCatalogPage([item(Number.MAX_SAFE_INTEGER), item(3)]), 3);
  assert.equal(validateCatalogPage([item(2), item(1)], 3), 1);
  for (const items of [[item(3), item(3)], [item(2), item(3)], [{ ...item(1), skills: [null] }], [{ ...item(1), createdAt: "bad" }]]) {
    assert.throws(() => validateCatalogPage(items), /invalid job-alert data/);
  }
  assert.throws(() => validateCatalogPage([item(3)], 3), /invalid job-alert data/);
});

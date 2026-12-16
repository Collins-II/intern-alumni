import test from "node:test";
import assert from "node:assert/strict";
import { bridgeReportReason, evidenceLevel, matchReasons, opportunityId, projectTransition, rankMatches, statusObservation, tags, webLink } from "../lib/alumni-policy.ts";

test("evidence does not gain verification from a label or incomplete provenance", () => {
  const confirmedAt = new Date("2026-01-01T00:00:00Z");
  assert.equal(evidenceLevel(), "self-declared");
  assert.equal(evidenceLevel({ level: "employer-confirmed" }), "self-declared");
  assert.equal(evidenceLevel({ level: "institution-verified", issuer: "Institution", reference: " ", confirmedAt }), "self-declared");
  assert.equal(evidenceLevel({ level: "employer-confirmed", issuer: "Employer", reference: "ref", confirmedAt: "2026-01-01" }), "self-declared");
  assert.equal(evidenceLevel({ level: "institution-verified", issuer: "Institution", reference: "ref", confirmedAt }), "institution-verified");
  assert.equal(evidenceLevel({ level: "employer-confirmed", issuer: "Employer", reference: "ref", confirmedAt }), "employer-confirmed");
});

test("only the assigned role can move a micro-project through submission and review", () => {
  assert.equal(projectTransition("accept", "participant", "applied"), null);
  let status = projectTransition("accept", "host", "applied");
  assert.equal(status, "accepted");
  assert.equal(projectTransition("complete", "host", status), null);
  assert.equal(projectTransition("submit", "host", status), null);
  status = projectTransition("submit", "participant", status);
  assert.equal(status, "submitted");
  status = projectTransition("request-changes", "host", status);
  assert.equal(status, "changes-requested");
  status = projectTransition("submit", "participant", status);
  assert.equal(projectTransition("complete", "host", status), "completed");
  assert.equal(projectTransition("submit", "participant", "completed"), null);
  assert.equal(projectTransition("withdraw", "participant", "declined"), null);
  assert.equal(projectTransition("toString", "host", "applied"), null);
});

test("matching explains normalized overlap, ignores duplicate topics and never uses prestige for ties", () => {
  const goals = tags("  ＵＸ research, ux  research; accessibility\n Research  ");
  assert.deepEqual(goals, ["ux research", "accessibility", "research"]);
  const entries = [
    { id: "b", topics: ["ux research", "ux research"], format: "Working session", institution: "Prestigious University" },
    { id: "a", topics: ["UX Research"], format: "Working session", institution: "Unknown School" },
    { id: "c", topics: ["Research", "accessibility"], format: "Portfolio review", institution: "Another School" },
  ];
  const results = rankMatches(entries, goals, "Working session", (entry) => ({ key: entry.id, topics: entry.topics, format: entry.format }));
  assert.deepEqual(results.map(({ item }) => item.id), ["c", "a", "b"]);
  assert.deepEqual(results[1].reasons, ["Shared topics: ux research", "Preferred format: Working session"]);
  assert.deepEqual(matchReasons(["Java"], ["JavaScript"], "Portfolio review", "Working session"), { score: 0, reasons: [] });
});

test("status snapshots distinguish baseline, repeats, genuine reversion and stale refreshes", () => {
  const first = new Date("2026-04-01T12:00:00Z");
  const newer = new Date("2026-04-01T12:01:00Z");
  const latest = new Date("2026-04-01T12:02:00Z");
  assert.equal(statusObservation(null, "submitted", first), "first");
  assert.equal(statusObservation({ status: "submitted", checkedAt: first }, "submitted", newer), "unchanged");
  assert.equal(statusObservation({ status: "submitted", checkedAt: first }, "in-review", newer), "changed");
  assert.equal(statusObservation({ status: "in-review", checkedAt: newer }, "submitted", first), "stale");
  assert.equal(statusObservation({ status: "in-review", checkedAt: newer }, "submitted", latest), "changed");
});

test("external evidence and deliverables require HTTPS without embedded credentials", () => {
  assert.equal(webLink("https://portfolio.example"), "https://portfolio.example/");
  for (const value of ["javascript:alert(1)", "http://example.org", "//example.org", "https://user:pass@example.org", "not a URL"]) {
    assert.equal(webLink(value), null);
  }
});

test("opportunity references only accept positive safe integer IDs", () => {
  assert.equal(opportunityId("42"), 42);
  for (const input of ["0", "-1", "1e2", "4.2", "9007199254740992", ""]) assert.equal(opportunityId(input), null);
});

test("forwarded report reasons use the bridge's fixed vocabulary", () => {
  assert.equal(bridgeReportReason("Harassment or discrimination"), "inappropriate");
  assert.equal(bridgeReportReason("Misleading or fraudulent"), "misleading");
  assert.equal(bridgeReportReason("unsanitized free text"), "other");
});

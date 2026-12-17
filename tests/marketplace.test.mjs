import test from "node:test";
import assert from "node:assert/strict";
import { directoryPage, escapeSearch, opportunityFilters } from "../lib/marketplace.ts";

test("directory search treats user input as literal text", () => {
  const regex = new RegExp(escapeSearch("  C++ (AI).*  "), "i");
  assert.equal(regex.test("C++ (AI).* researcher"), true);
  assert.equal(regex.test("C (AI) anything"), false);
});

test("directory pages clamp to the available results", () => {
  assert.equal(directoryPage(999, 25, 24), 2);
  assert.equal(directoryPage(2, 0, 24), 1);
  assert.equal(directoryPage(2, 48, 24), 2);
});

test("opportunity filters preserve valid values and reject unsupported ones", () => {
  const valid = opportunityFilters(" C++ & design ", "graduate-program", "remote");
  assert.equal(valid.get("q"), "C++ & design");
  assert.equal(valid.get("type"), "graduate-program");
  assert.equal(valid.get("workMode"), "remote");
  assert.equal(new URLSearchParams(valid.toString()).get("q"), "C++ & design");
  const invalid = opportunityFilters("x".repeat(120), "unknown", "unknown");
  assert.equal(invalid.get("q").length, 100);
  assert.equal(invalid.get("type"), "");
  assert.equal(invalid.get("workMode"), "");
});

test("additional opportunity filters validate categories and preserve literal locations", () => {
  const filters = opportunityFilters("", "", "", "  Lusaka, Zambia  ", "paid", "entry");
  assert.equal(filters.get("location"), "Lusaka, Zambia");
  assert.equal(filters.get("compensation"), "paid");
  assert.equal(filters.get("experience"), "entry");
  const invalid = opportunityFilters("", "", "", "x".repeat(150), "anything", "unknown");
  assert.equal(invalid.get("location").length, 100);
  assert.equal(invalid.get("compensation"), "");
  assert.equal(invalid.get("experience"), "");
});

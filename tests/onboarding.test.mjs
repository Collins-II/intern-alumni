import test from "node:test";
import assert from "node:assert/strict";
import { onboardingProgress } from "../lib/onboarding.ts";

test("onboarding does not count missing or blank profile details and interests", () => {
  assert.deepEqual(onboardingProgress({ headline: "Designer", bio: "  " }, ["", "  "], false), {
    profile: false, interests: false, connection: false,
  });
  assert.deepEqual(onboardingProgress({}, undefined, false), {
    profile: false, interests: false, connection: false,
  });
});

test("onboarding counts saved profile details, interests and an accepted connection", () => {
  assert.deepEqual(onboardingProgress({ headline: "Designer", bio: "My story" }, ["", "Research"], true), {
    profile: true, interests: true, connection: true,
  });
  assert.equal(onboardingProgress({ headline: "Designer", bio: "My story" }, ["Research"], false).connection, false);
});

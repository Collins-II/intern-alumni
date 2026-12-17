import test from "node:test";
import assert from "node:assert/strict";
import { accountTokenHash, newAccountToken } from "../lib/account-tokens.ts";

test("account tokens use independent secrets and only their hashes are persisted", () => {
  const first = newAccountToken();
  const second = newAccountToken();
  assert.notEqual(first, second);
  assert.notEqual(accountTokenHash(first), first);
  assert.notEqual(accountTokenHash(first), accountTokenHash(second));
  assert.equal(accountTokenHash(first), accountTokenHash(first));
});

test("invalid account tokens cannot be hashed for lookup", () => {
  for (const token of ["", "a".repeat(63), "g".repeat(64), "a".repeat(65)]) {
    assert.equal(accountTokenHash(token), null);
  }
});

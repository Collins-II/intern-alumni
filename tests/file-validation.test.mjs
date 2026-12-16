import test from "node:test";
import assert from "node:assert/strict";
import { imageType, isPdf, validMonth } from "../lib/file-validation.ts";

test("accepts only supported image signatures", () => {
  assert.equal(imageType(Uint8Array.from([0xff, 0xd8, 0xff])), "image/jpeg");
  assert.equal(imageType(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.equal(imageType(Buffer.from("RIFF0000WEBP")), "image/webp");
  assert.equal(imageType(Buffer.from("<svg></svg>")), null);
  assert.equal(imageType(Buffer.from("RIFF")), null);
});

test("recognizes PDF signatures and valid career months", () => {
  assert.equal(isPdf(Buffer.from("%PDF-1.7")), true);
  assert.equal(isPdf(Buffer.from("not a PDF")), false);
  assert.equal(validMonth("2025-12"), true);
  assert.equal(validMonth("2025-00"), false);
  assert.equal(validMonth("2025-13"), false);
  assert.equal(validMonth("2025-1"), false);
  assert.equal(validMonth("0000-01"), false);
});

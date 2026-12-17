import { createHash, randomBytes } from "node:crypto";

export function newAccountToken() {
  return randomBytes(32).toString("hex");
}

export function accountTokenHash(token: string) {
  return /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}

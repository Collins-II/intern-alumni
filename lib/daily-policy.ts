import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type DailyMessage =
  | { type: "scan"; day: string; cursor?: string; purpose?: "general" | "jobs"; cutoff?: string }
  | { type: "member"; day: string; memberId: string; purpose?: "general" | "jobs"; cutoff?: string }
  | { type: "catalog"; day: string; cutoff: string; before?: number };

export function validCronAuthorization(header: string | null, secret: string | undefined) {
  if (!secret || secret.length < 32 || !header) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

export function parseDailyMessage(input: unknown): DailyMessage {
  if (!input || typeof input !== "object" || !("type" in input) || !("day" in input) || typeof input.day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.day)) throw new Error("Invalid daily job.");
  const date = new Date(`${input.day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.day) throw new Error("Invalid daily job.");
  const cutoff = "cutoff" in input && typeof input.cutoff === "string" ? input.cutoff : undefined;
  const validCutoff = !!cutoff && Number.isFinite(Date.parse(cutoff)) && new Date(cutoff).toISOString() === cutoff;
  if (input.type === "catalog" && cutoff && validCutoff && (!("before" in input) || (typeof input.before === "number" && Number.isSafeInteger(input.before) && input.before > 0))) {
    return { type: "catalog", day: input.day, cutoff, ...("before" in input && typeof input.before === "number" ? { before: input.before } : {}) };
  }
  const purpose = "purpose" in input ? input.purpose : "general";
  if (purpose !== "general" && purpose !== "jobs") throw new Error("Invalid daily job.");
  if (purpose === "jobs" && !validCutoff) throw new Error("Invalid daily job.");
  if (input.type === "scan" && (!("cursor" in input) || (typeof input.cursor === "string" && /^[a-f\d]{24}$/i.test(input.cursor)))) {
    return { type: "scan", day: input.day, purpose, ...(cutoff ? { cutoff } : {}), ...("cursor" in input && typeof input.cursor === "string" ? { cursor: input.cursor } : {}) };
  }
  if (input.type === "member" && "memberId" in input && typeof input.memberId === "string" && /^[a-f\d]{24}$/i.test(input.memberId)) {
    return { type: "member", day: input.day, memberId: input.memberId, purpose, ...(cutoff ? { cutoff } : {}) };
  }
  throw new Error("Invalid daily job.");
}

export function signDailyMessage(job: DailyMessage, secret: string | undefined) {
  if (!secret || secret.length < 32) throw new Error("Daily queue secret is not configured.");
  return { job, signature: createHmac("sha256", secret).update(JSON.stringify(job)).digest("hex") };
}

export function verifyDailyMessage(input: unknown, secret: string | undefined): DailyMessage {
  if (!secret || secret.length < 32) throw new Error("Daily queue secret is not configured.");
  if (!input || typeof input !== "object" || !("job" in input) || !input.job || typeof input.job !== "object" || !("signature" in input) ||
    typeof input.signature !== "string" || !/^[a-f\d]{64}$/.test(input.signature)) throw new Error("Invalid daily queue signature.");
  const expected = createHmac("sha256", secret).update(JSON.stringify(input.job)).digest();
  if (!timingSafeEqual(expected, Buffer.from(input.signature, "hex"))) throw new Error("Invalid daily queue signature.");
  return parseDailyMessage(input.job);
}

export function validateCatalogPage(items: { id: number; skills: string[]; createdAt: string }[], before?: number) {
  let previous = before ?? Infinity;
  for (const item of items) {
    if (!item || !Number.isSafeInteger(item.id) || item.id < 1 || item.id >= previous || !Array.isArray(item.skills) ||
      item.skills.some((skill) => typeof skill !== "string") || typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt))) {
      throw new Error("InternBridge returned invalid job-alert data.");
    }
    previous = item.id;
  }
  return previous;
}

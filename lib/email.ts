import "server-only";

export class EmailError extends Error {}

export function emailConfiguration() {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const rawOrigin = process.env.APP_ORIGIN;
  if (!key || !from || !rawOrigin) throw new EmailError("Email is not configured. Contact the site operator.");
  let origin: URL;
  try {
    origin = new URL(rawOrigin);
  } catch {
    throw new EmailError("The email link origin is not configured correctly.");
  }
  if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
    (origin.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname)))) {
    throw new EmailError("The email link origin is not configured correctly.");
  }
  return { key, from, origin: origin.origin };
}

export async function sendAccountEmail(to: string, subject: string, text: string, idempotencyKey?: string) {
  const { key, from } = emailConfiguration();
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    throw new EmailError("Email delivery could not be reached.");
  }
  if (!response.ok) throw new EmailError(`Email delivery failed (${response.status}).`);
}

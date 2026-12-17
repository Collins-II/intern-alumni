import { handleCallback } from "@vercel/queue";
import { processDailyMessage } from "@/lib/daily-queue";

export const maxDuration = 300;

const callback = handleCallback(async (message: unknown) => {
  await processDailyMessage(message);
});

export async function POST(request: Request) {
  if (process.env.VERCEL !== "1" || !["production", "preview"].includes(process.env.VERCEL_ENV || "")) {
    return new Response("Queue consumer unavailable outside a Vercel deployment.", { status: 403 });
  }
  return callback(request);
}

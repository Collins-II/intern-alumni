import { scheduleDaily } from "@/lib/daily-queue";
import { validCronAuthorization } from "@/lib/daily-policy";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return new Response("Scheduled checks are not configured.", { status: 503 });
  if (!validCronAuthorization(request.headers.get("authorization"), process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });
  await scheduleDaily(new Date().toISOString().slice(0, 10));
  return Response.json({ accepted: true }, { headers: { "Cache-Control": "no-store" } });
}

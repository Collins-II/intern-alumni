import { store } from "@/lib/db";
import { connection } from "next/server";

export async function GET() {
  await connection();
  try {
    const db = await store();
    await db.members.db.command({ ping: 1 });
    return Response.json({ status: "ok", checks: { database: "ok" } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("InternAlumni readiness check failed:", error);
    return Response.json({ status: "unavailable", checks: { database: "unavailable" } }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

"use server";

import { requireMember } from "@/lib/auth";
import { back, isModerator } from "@/lib/alumni-server";
import { bridge, BridgeError } from "@/lib/bridge";

export async function checkBridgeConnection() {
  const member = await requireMember();
  if (!isModerator(member._id)) back("safety", "Moderators only.");
  let result: { data?: unknown; meta?: { total?: unknown } };
  try {
    result = await bridge("/api/v1/opportunities?limit=1&page=1");
  } catch (error) {
    if (error instanceof BridgeError) back("moderation", `InternBridge listing check failed: ${error.message}`);
    throw error;
  }
  if (!Array.isArray(result.data) || typeof result.meta?.total !== "number") back("moderation", "InternBridge returned an invalid listing response.");
  back("moderation", "InternBridge authenticated listing check succeeded. Other endpoints were not checked.");
}

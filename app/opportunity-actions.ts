"use server";

import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { opportunityId } from "@/lib/alumni-policy";
import { opportunityLabelFromProof } from "@/lib/alumni-server";
import { store } from "@/lib/db";
import { opportunityFilters } from "@/lib/marketplace";

export async function saveOpportunity(form: FormData) {
  const member = await requireMember();
  const id = opportunityId(String(form.get("opportunityId") || ""));
  const command = form.get("command");
  const view = form.get("returnView") === "saved" ? "saved" : "opportunities";
  const rawPage = Number(form.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const value = (key: string) => typeof form.get(key) === "string" ? String(form.get(key)) : "";
  const params = new URLSearchParams({ view, page: String(page), ...(view === "opportunities" ? Object.fromEntries(opportunityFilters(value("q"), value("type"), value("workMode"), value("location"), value("compensation"), value("experience"))) : {}) });
  const finish = (message: string): never => {
    revalidatePath("/");
    params.set("message", message);
    redirect(`/?${params}`);
  };
  if (!id || (command !== "save" && command !== "remove")) return finish("Invalid saved opportunity.");
  const db = await store();
  const key = { memberId: member._id, opportunityId: id };
  if (command === "save") {
    if (!opportunityLabelFromProof(member, id, value("proof"))) finish("The listing has expired. Refresh the page before saving.");
    if (await db.opportunityRestrictions.findOne({ _id: id })) finish("This opportunity is unavailable.");
    await db.savedOpportunities.updateOne(key, { $setOnInsert: { _id: new ObjectId(), ...key, createdAt: new Date() } }, { upsert: true });
  } else {
    await db.savedOpportunities.deleteOne(key);
  }
  finish(command === "save" ? "Opportunity saved." : "Opportunity removed from saved jobs.");
}

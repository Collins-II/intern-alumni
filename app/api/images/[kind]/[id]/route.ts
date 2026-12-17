import { ObjectId } from "mongodb";
import { currentMember } from "@/lib/auth";
import { canInteract, isModerator, objectId } from "@/lib/alumni-server";
import { store } from "@/lib/db";
import { imageDeliveryUrl } from "@/lib/media";

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const viewer = await currentMember();
  if (!viewer) return new Response("Sign in required.", { status: 401 });
  const { kind, id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id) || (kind !== "profile" && kind !== "post")) return new Response("Image not found.", { status: 404 });
  const db = await store();
  const targetId = new ObjectId(id);
  const reportId = objectId(new URL(request.url).searchParams.get("report"));
  const review = kind === "post" && reportId && isModerator(viewer._id) && await db.reports.findOne({ _id: reportId, kind: "post", target: targetId.toHexString() }, { projection: { _id: 1 } });
  const post = kind === "post" ? await db.posts.findOne({ _id: targetId, deletingAt: { $exists: false }, ...(review ? {} : { hiddenByReport: { $exists: false } }) }, { projection: { image: 1, authorId: 1 } }) : null;
  const authorId = kind === "profile" ? targetId : post?.authorId;
  if (!authorId || (!review && !await canInteract(db, viewer._id, authorId))) return new Response("Image not found.", { status: 404 });
  const asset = kind === "profile" ? (await db.members.findOne({ _id: targetId }, { projection: { photo: 1 } }))?.photo : post?.image;
  if (!asset) return new Response("Image not found.", { status: 404 });
  let response: Response;
  try {
    response = await fetch(imageDeliveryUrl(asset.publicId), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
  } catch (error) {
    console.error("Cloudinary image delivery failed:", error instanceof Error ? error.name : "Unknown error");
    return new Response("Image service unavailable.", { status: 502 });
  }
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !response.body || !type || !["image/jpeg", "image/png", "image/webp"].includes(type)) {
    console.error("Cloudinary image delivery returned an unexpected response:", response.status);
    return new Response("Image service unavailable.", { status: 502 });
  }
  return new Response(response.body, {
    headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

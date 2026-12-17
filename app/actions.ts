"use server";

import { Binary, ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attemptKey, createSession, endSession, hashPassword, requireMember, verifyPassword } from "@/lib/auth";
import { opportunityId as parseOpportunityId } from "@/lib/alumni-policy";
import { canInteract, notify } from "@/lib/alumni-server";
import { bridgeStudentId } from "@/lib/application-tracking";
import { bridge, BridgeError } from "@/lib/bridge";
import { store, type CareerEntry } from "@/lib/db";
import { imageType, isPdf, MAX_UPLOAD_SIZE, validMonth } from "@/lib/file-validation";
import { deleteImage, uploadImage } from "@/lib/media";
import { AccountOperationBlocked, withAccountOperation } from "@/lib/account-operations";

function text(form: FormData, key: string, max: number) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function message(view: string, value: string): never {
  redirect(`/?view=${view}&message=${encodeURIComponent(value)}`);
}

function id(value: string) {
  return /^[a-f\d]{24}$/i.test(value) ? new ObjectId(value) : null;
}

function duplicate(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

async function fileBytes(form: FormData, key: string, view: string, required = false) {
  const file = form.get(key);
  if (!(file instanceof File) || !file.size) {
    if (required) message(view, "Choose a file to upload.");
    return null;
  }
  if (file.size > MAX_UPLOAD_SIZE) message(view, "Files must be 5 MB or smaller.");
  return { file, bytes: Buffer.from(await file.arrayBuffer()) };
}

async function picture(form: FormData, key: string, view: string, required = false) {
  const data = await fileBytes(form, key, view, required);
  if (!data) return null;
  if (!imageType(data.bytes)) message(view, "Choose a JPEG, PNG, or WebP image.");
  try {
    return await uploadImage(data.bytes);
  } catch (error) {
    console.error("Cloudinary upload failed:", error instanceof Error ? error.message : "Unknown error");
    message(view, "Image upload failed. Check Cloudinary configuration and try again.");
  }
}

async function removeImage(publicId: string) {
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error("Cloudinary image deletion failed:", error instanceof Error ? error.message : "Unknown error");
    throw new Error("Image could not be removed from Cloudinary.");
  }
}

export async function register(form: FormData) {
  const name = text(form, "name", 120);
  const email = text(form, "email", 200).toLowerCase();
  const password = typeof form.get("password") === "string" ? String(form.get("password")) : "";
  if (name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 12 || password.length > 128) {
    message("signup", "Enter your name, a valid email, and a password of 12–128 characters.");
  }
  const db = await store();
  const passwordHash = await hashPassword(password);
  let memberId: ObjectId;
  try {
    const result = await db.members.insertOne({ _id: new ObjectId(), name, email, password: passwordHash, headline: "", university: "", graduationYear: "", location: "", bio: "", createdAt: new Date() });
    memberId = result.insertedId;
  } catch (error) {
    if (duplicate(error)) message("login", "This email is already registered. Please sign in.");
    throw error;
  }
  await createSession(memberId);
  redirect("/?view=profile&message=Welcome%20to%20InternAlumni.%20Complete%20your%20profile%20to%20get%20started.");
}

export async function login(form: FormData) {
  const email = text(form, "email", 200).toLowerCase();
  const password = typeof form.get("password") === "string" ? String(form.get("password")) : "";
  const db = await store();
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const key = `${attemptKey(email)}:${window}`;
  const attempt = await db.attempts.findOneAndUpdate(
    { key }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 2) * 15 * 60 * 1000) } },
    { upsert: true, returnDocument: "after" },
  );
  if (!attempt) throw new Error("Could not record sign-in attempt.");
  if (attempt.count > 10) message("login", "Too many sign-in attempts. Please try again later.");
  const member = await db.members.findOne({ email });
  if (!member || password.length > 128 || !await verifyPassword(password, member.password) || member.suspendedByReport) {
    message("login", "Invalid email or password.");
  }
  await createSession(member._id, member.sessionVersion);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function updateProfile(form: FormData) {
  const member = await requireMember();
  const name = text(form, "name", 120);
  const graduationYear = text(form, "graduationYear", 4);
  if (name.length < 2 || (graduationYear && (!/^\d{4}$/.test(graduationYear) || Number(graduationYear) < 1990 || Number(graduationYear) > 2100))) {
    message("profile", "Enter a name and a graduation year between 1990 and 2100.");
  }
  const profile = {
    name, graduationYear, headline: text(form, "headline", 120), university: text(form, "university", 160),
    location: text(form, "location", 120), bio: text(form, "bio", 1000),
  };
  try {
    await withAccountOperation(member._id, async () => {
      try {
        await bridge(`/api/v1/students/${encodeURIComponent(bridgeStudentId(member._id))}`, {
          method: "PUT",
          body: JSON.stringify({
            consent: true, consentUpdatedAt: new Date().toISOString(),
            name, email: member.email,
            university: profile.university || null,
            graduationYear: profile.graduationYear ? Number(profile.graduationYear) : null,
            bio: profile.bio || null,
          }),
        });
      } catch (error) {
        if (error instanceof BridgeError) message("profile", `${error.message} Profile changes were not saved because InternBridge did not confirm sharing.`);
        throw error;
      }
      const db = await store();
      await db.members.updateOne({ _id: member._id }, { $set: {
        name, graduationYear, headline: profile.headline, university: profile.university,
        location: profile.location, bio: profile.bio,
      } });
      await db.members.updateOne({ _id: member._id, "alumniVerification.status": { $in: ["pending", "verified"] }, "alumniVerification.name": { $ne: name } }, {
        $set: { "alumniVerification.status": "revoked", "alumniVerification.reviewedAt": new Date(), "alumniVerification.reviewNote": "Profile name changed; a new review is required." },
      });
    });
  } catch (error) {
    if (error instanceof AccountOperationBlocked) message("profile", "Account deletion is in progress. Try again later.");
    throw error;
  }
  revalidatePath("/");
  message("profile", "Profile updated and shared with InternBridge with your consent.");
}

export async function createPost(form: FormData) {
  const member = await requireMember();
  const content = text(form, "content", 3000);
  const file = form.get("image");
  const hasImage = file instanceof File && file.size > 0;
  const imageAlt = text(form, "imageAlt", 200);
  if (!content && !hasImage) message("feed", "Write something or add an image before posting.");
  if (hasImage && !imageAlt) message("feed", "Add a description of your image for accessibility.");
  try {
    await withAccountOperation(member._id, async () => {
      const image = await picture(form, "image", "feed");
      try {
        await (await store()).posts.insertOne({ _id: new ObjectId(), authorId: member._id, content, ...(image ? { image, imageAlt } : {}), createdAt: new Date() });
      } catch (error) {
        if (image) await removeImage(image.publicId);
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof AccountOperationBlocked) message("feed", "Account deletion is in progress. Try again later.");
    throw error;
  }
  revalidatePath("/");
  redirect("/?view=feed");
}

export async function uploadPhoto(form: FormData) {
  const member = await requireMember();
  try {
    await withAccountOperation(member._id, async () => {
      const image = await picture(form, "photo", "profile", true);
      if (!image) throw new Error("Image upload did not return an image.");
      let previous;
      try {
        previous = await (await store()).members.findOneAndUpdate({ _id: member._id }, { $set: { photo: image } }, { returnDocument: "before" });
        if (!previous) throw new Error("Member no longer exists.");
      } catch (error) {
        await removeImage(image.publicId);
        throw error;
      }
      if (previous.photo) await removeImage(previous.photo.publicId);
    });
  } catch (error) {
    if (error instanceof AccountOperationBlocked) message("profile", "Account deletion is in progress. Try again later.");
    throw error;
  }
  revalidatePath("/");
  message("profile", "Profile photo updated.");
}

export async function removePhoto() {
  const member = await requireMember();
  if (!member.photo) message("profile", "There is no profile photo to remove.");
  await removeImage(member.photo.publicId);
  const result = await (await store()).members.updateOne(
    { _id: member._id, "photo.publicId": member.photo.publicId }, { $unset: { photo: "" } },
  );
  if (!result.matchedCount) message("profile", "Your photo changed. Please refresh and try again.");
  revalidatePath("/");
  message("profile", "Profile photo removed.");
}

export async function uploadDocument(form: FormData) {
  const member = await requireMember();
  const data = await fileBytes(form, "document", "profile", true);
  if (!data || !isPdf(data.bytes)) message("profile", "Choose a valid PDF document.");
  const name = data.file.name.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 160) || "Academic document.pdf";
  await (await store()).documents.insertOne({ _id: new ObjectId(), memberId: member._id, name, data: new Binary(data.bytes), createdAt: new Date() });
  revalidatePath("/");
  message("profile", "Academic document uploaded privately.");
}

export async function deleteDocument(form: FormData) {
  const member = await requireMember();
  const documentId = id(text(form, "documentId", 24));
  if (!documentId) message("profile", "Invalid document.");
  const result = await (await store()).documents.deleteOne({ _id: documentId, memberId: member._id });
  if (!result.deletedCount) message("profile", "Document not found.");
  revalidatePath("/");
  message("profile", "Document deleted.");
}

export async function saveCareer(form: FormData) {
  const member = await requireMember();
  const careerIdValue = text(form, "careerId", 24);
  const careerId = careerIdValue ? id(careerIdValue) : null;
  const title = text(form, "title", 120);
  const organization = text(form, "organization", 160);
  const start = text(form, "start", 7);
  const end = text(form, "end", 7);
  const visibility = text(form, "visibility", 10);
  if ((careerIdValue && !careerId) || !title || !organization || !validMonth(start) || (end && (!validMonth(end) || end < start)) || (visibility !== "private" && visibility !== "community")) {
    message("profile", "Enter a role, organization, valid dates, and visibility. End date must not precede start date.");
  }
  const values: Pick<CareerEntry, "title" | "organization" | "start" | "end" | "description" | "visibility"> = {
    title, organization, start, end, description: text(form, "description", 1000), visibility,
  };
  const db = await store();
  if (careerId) {
    const result = await db.careers.updateOne({ _id: careerId, memberId: member._id }, { $set: values });
    if (!result.matchedCount) message("profile", "Career entry not found.");
  } else {
    await db.careers.insertOne({ _id: new ObjectId(), memberId: member._id, ...values, createdAt: new Date() });
  }
  revalidatePath("/");
  message("profile", "Career entry saved.");
}

export async function deleteCareer(form: FormData) {
  const member = await requireMember();
  const careerId = id(text(form, "careerId", 24));
  if (!careerId) message("profile", "Invalid career entry.");
  const result = await (await store()).careers.deleteOne({ _id: careerId, memberId: member._id });
  if (!result.deletedCount) message("profile", "Career entry not found.");
  revalidatePath("/");
  message("profile", "Career entry deleted.");
}

export async function comment(form: FormData) {
  const member = await requireMember();
  const postId = id(text(form, "postId", 24));
  const content = text(form, "content", 1000);
  if (!postId || !content) message("feed", "Enter a comment.");
  const db = await store();
  const post = await db.posts.findOne({ _id: postId, hiddenByReport: { $exists: false }, deletingAt: { $exists: false } });
  if (!post || !await canInteract(db, member._id, post.authorId)) message("feed", "This post is no longer available.");
  const commentId = new ObjectId();
  await db.comments.insertOne({ _id: commentId, postId, authorId: member._id, content, createdAt: new Date() });
  if (!await db.posts.findOne({ _id: postId, deletingAt: { $exists: false } }, { projection: { _id: 1 } })) {
    await db.comments.deleteOne({ _id: commentId, authorId: member._id });
    message("feed", "This post is no longer available.");
  }
  revalidatePath("/");
  redirect("/?view=feed");
}

export async function editPost(form: FormData) {
  const member = await requireMember();
  const postId = id(text(form, "postId", 24));
  if (!postId) message("feed", "Invalid post.");
  const db = await store();
  const filter = { _id: postId, authorId: member._id, hiddenByReport: { $exists: false }, deletingAt: { $exists: false } };
  const post = await db.posts.findOne(filter, { projection: { image: 1 } });
  if (!post) message("feed", "Post not available.");
  const content = text(form, "content", 3000);
  if (!content && !post.image) message("feed", "Write something before saving your post.");
  const result = await db.posts.updateOne(filter, { $set: { content } });
  if (!result.matchedCount) message("feed", "Post not available.");
  revalidatePath("/");
  message("feed", "Post updated.");
}

export async function deletePost(form: FormData) {
  const member = await requireMember();
  const postId = id(text(form, "postId", 24));
  if (!postId) message("feed", "Invalid post.");
  const db = await store();
  const post = await db.posts.findOneAndUpdate({ _id: postId, authorId: member._id }, { $set: { deletingAt: new Date() } }, { returnDocument: "after" });
  if (!post) message("feed", "Post no longer available.");
  if (post.image) {
    try {
      await removeImage(post.image.publicId);
    } catch {
      revalidatePath("/");
      message("feed", "The post is hidden, but its image could not be removed. Retry deletion below.");
    }
  }
  await db.comments.deleteMany({ postId });
  await db.posts.deleteOne({ _id: postId, authorId: member._id, deletingAt: { $exists: true } });
  revalidatePath("/");
  message("feed", "Post deleted.");
}

export async function connect(form: FormData) {
  const member = await requireMember();
  const otherId = id(text(form, "memberId", 24));
  const note = text(form, "note", 500);
  if (!otherId || otherId.equals(member._id)) message("directory", "Invalid member.");
  const db = await store();
  if (!await canInteract(db, member._id, otherId)) message("directory", "Member not available.");
  const pair = [member._id.toHexString(), otherId.toHexString()].sort().join(":");
  try {
    await db.connections.insertOne({ _id: new ObjectId(), pair, from: member._id, to: otherId, status: "pending", ...(note ? { note } : {}), createdAt: new Date() });
  } catch (error) {
    if (duplicate(error)) message("directory", "A connection already exists or is pending.");
    throw error;
  }
  await notify(db, otherId, "New connection request", "An alumni member requested to connect.", "/?view=network");
  revalidatePath("/");
  message("directory", "Connection request sent.");
}

export async function respondConnection(form: FormData) {
  const member = await requireMember();
  const connectionId = id(text(form, "connectionId", 24));
  const response = text(form, "response", 10);
  if (!connectionId || !["accept", "decline"].includes(response)) message("network", "Invalid request.");
  const db = await store();
  const filter = { _id: connectionId, to: member._id, status: "pending" as const };
  const existing = await db.connections.findOne(filter);
  if (!existing || !await canInteract(db, member._id, existing.from)) message("network", "Request no longer available.");
  const result = response === "accept"
    ? await db.connections.updateOne(filter, { $set: { status: "accepted" } })
    : await db.connections.deleteOne(filter);
  if (!result.acknowledged || ("matchedCount" in result ? !result.matchedCount : !result.deletedCount)) message("network", "Request no longer available.");
  if (response === "accept") await notify(db, existing.from, "Connection accepted", "Your alumni network has a new connection.", "/?view=network");
  revalidatePath("/");
  message("network", response === "accept" ? "Connection accepted." : "Request declined.");
}

export async function apply(form: FormData) {
  const member = await requireMember();
  const opportunityId = parseOpportunityId(text(form, "opportunityId", 20));
  if (!opportunityId) message("opportunities", "Invalid opportunity.");
  if (form.get("consent") !== "yes") message("opportunities", "Please consent to sharing your profile before applying.");
  try {
    await withAccountOperation(member._id, async () => {
      const studentId = bridgeStudentId(member._id);
      const db = await store();
      if (await db.opportunityRestrictions.findOne({ _id: opportunityId })) message("opportunities", "This listing is unavailable in InternAlumni.");
      const consentId = new ObjectId();
      await db.applicationConsents.insertOne({ _id: consentId, memberId: member._id, opportunityId, createdAt: new Date(), status: "pending" });
      let failure: string | undefined;
      try {
        const result = await bridge<{ data: { id: number } }>("/api/v1/applications", {
          method: "POST",
          body: JSON.stringify({
            opportunityId, studentId, coverNote: text(form, "coverNote", 2000),
            consent: true,
            student: { name: member.name, email: member.email, university: member.university || null,
              graduationYear: member.graduationYear ? Number(member.graduationYear) : null, bio: member.bio || null },
          }),
        });
        if (!Number.isSafeInteger(result.data?.id) || result.data.id < 1) throw new Error("InternBridge returned an invalid application receipt.");
        const recorded = await db.applicationConsents.updateOne({ _id: consentId, memberId: member._id }, { $set: { status: "confirmed", applicationId: result.data.id } });
        if (!recorded.matchedCount) throw new Error("Application was submitted but its consent record could not be updated. Check application status.");
      } catch (error) {
        if (!(error instanceof BridgeError)) throw error;
        const recorded = await db.applicationConsents.updateOne({ _id: consentId, memberId: member._id }, { $set: { status: "not-confirmed" } });
        if (!recorded.matchedCount) throw new Error("Application consent record could not be updated. Check application status.");
        failure = error.message;
      }
      if (failure) message("opportunities", `${failure} Check your application status before retrying.`);
      await notify(db, member._id, "Application receipt recorded", `InternBridge confirmed delivery for opportunity #${opportunityId}.`, "/?view=confidence");
    });
  } catch (error) {
    if (error instanceof AccountOperationBlocked) message("opportunities", "Account deletion is in progress. Try again later.");
    throw error;
  }
  revalidatePath("/");
  message("confidence", "Application sent to InternBridge. Check for updates to see its current status.");
}

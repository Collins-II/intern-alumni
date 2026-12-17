import "server-only";
import { randomUUID } from "node:crypto";
import type { ObjectId } from "mongodb";
import { store } from "./db";

export class AccountOperationBlocked extends Error {}

export async function withAccountOperation<T>(memberId: ObjectId, operation: () => Promise<T>): Promise<T> {
  const db = await store();
  const token = randomUUID();
  const result = await db.members.updateOne(
    { _id: memberId, accountDeletionPending: { $ne: true } },
    { $addToSet: { accountOperations: token } },
  );
  if (!result.matchedCount) throw new AccountOperationBlocked("Account deletion is in progress.");
  try {
    return await operation();
  } finally {
    await db.members.updateOne({ _id: memberId }, { $pull: { accountOperations: token } });
  }
}

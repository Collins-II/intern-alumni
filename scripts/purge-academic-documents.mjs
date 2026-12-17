import { MongoClient } from "mongodb";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
if (args.some((arg) => !["--apply", "--confirm-delete-alumni-documents"].includes(arg)) ||
    (apply !== args.includes("--confirm-delete-alumni-documents"))) {
  throw new Error("Dry run: no arguments. To delete, supply both --apply and --confirm-delete-alumni-documents.");
}
const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
const database = process.env.MONGODB_DB;
if (!uri || !database) throw new Error("Set MONGODB_URI (or MONGODB_URL) and an explicit MONGODB_DB.");
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  const documents = client.db(database).collection("alumni_documents");
  const count = await documents.countDocuments({});
  console.log(`Database ${database}: ${count} academic document(s).`);
  if (apply) {
    const result = await documents.deleteMany({});
    console.log(`Deleted ${result.deletedCount} academic document(s). Backups require separate retention handling.`);
  } else {
    console.log("Dry run only; no documents deleted.");
  }
} finally {
  await client.close();
}

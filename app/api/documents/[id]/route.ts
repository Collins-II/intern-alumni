import { ObjectId } from "mongodb";
import { currentMember } from "@/lib/auth";
import { store } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await currentMember();
  if (!member) return new Response("Sign in required.", { status: 401 });
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) return new Response("Document not found.", { status: 404 });
  const document = await (await store()).documents.findOne({ _id: new ObjectId(id), memberId: member._id });
  if (!document) return new Response("Document not found.", { status: 404 });
  return new Response(Uint8Array.from(document.data.buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="academic-document.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });
}

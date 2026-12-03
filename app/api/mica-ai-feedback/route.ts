import { rateLimit } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { MongoClient } from "mongodb";

const MONGO_URI =
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const DB_NAME = "logicology";
const COLLECTION = "ba-test-result";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "mica-ai-feedback-post", { limit: 20, windowMs: 15 * 60_000 });
  if (limited) return limited;

  const data = await req.json();
  try {
    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);
    await col.insertOne({ ...data, createdAt: new Date() });
    await client.close();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[api/mica-ai-feedback]", err);
    return NextResponse.json({ success: false, error: "DB error" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { MongoClient } from "mongodb";
import { rateLimit } from "@/lib/security";

const MONGO_URI =
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const DB_NAME = "logicology";
const COLLECTION = "community";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "community-user-check", { limit: 20, windowMs: 15 * 60_000 });
  if (limited) return limited;

  const { phone } = await req.json();
  if (typeof phone !== "string" || !/^\d{10}$/.test(phone)) {
    return NextResponse.json({ success: false, message: "Invalid phone number" }, { status: 400 });
  }

  try {
    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);

    const user = await col.findOne({ phone });
    await client.close();

    return NextResponse.json({ exists: !!user });
  } catch (error: any) {
    console.error("[api/check-community-user]", error);
    return NextResponse.json({ exists: false, error: "Something went wrong" }, { status: 500 });
  }
}

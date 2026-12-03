export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/security";
import { MongoClient } from "mongodb";

const MONGO_URI =
  process.env.MONGO_URI ||
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";

const DB_NAME = process.env.MONGO_DB_NAME || "logicology";
const COLLECTION = "orders";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, "get-order", { limit: 30, windowMs: 15 * 60_000 });
  if (limited) return limited;

  try {
    const { searchParams } = new URL(req.url);
    const paymentId = searchParams.get("paymentId");

    if (!paymentId || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) {
      return NextResponse.json({ success: false, message: "Missing paymentId" }, { status: 400 });
    }

    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);

    const order = await col.findOne({ paymentId });
    await client.close();

    if (!order) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, order });
  } catch (err: any) {
    console.error("Error fetching order:", err);
    return NextResponse.json({ success: false, error: "Unknown error" }, { status: 500 });
  }
}

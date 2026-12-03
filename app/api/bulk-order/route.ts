import { NextRequest, NextResponse } from "next/server";
import { MongoClient, ObjectId } from "mongodb";
import crypto from "crypto";
import { razorpay } from "@/lib/razorpay";
import { safeEqual, rateLimit } from "@/lib/security";

const MONGO_URI =
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const DB_NAME = "logicology";
const COLLECTION = "bulk_orders";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "bulk-order-post", { limit: 10, windowMs: 15 * 60_000 });
  if (limited) return limited;

  try {
    const data = await req.json();
    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);
    const result = await col.insertOne({ ...data, paid: false, createdAt: new Date() });
    await client.close();
    return NextResponse.json({ success: true, _id: result.insertedId });
  } catch (err: any) {
    console.error("[api/bulk-order]", err);
    return NextResponse.json({ success: false, error: "Unknown error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { _id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    if (
      typeof _id !== "string" ||
      !ObjectId.isValid(_id) ||
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string"
    ) {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    // Only mark as paid when Razorpay's signature proves the payment, and the order is for this record.
    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "")
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    if (!process.env.RAZORPAY_KEY_SECRET || !safeEqual(expected, razorpay_signature)) {
      return NextResponse.json(
        { success: false, error: "Payment verification failed" },
        { status: 400 }
      );
    }
    const order: any = await razorpay.orders.fetch(razorpay_order_id);
    if (order?.receipt !== _id) {
      return NextResponse.json(
        { success: false, error: "Payment verification failed" },
        { status: 400 }
      );
    }

    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);
    await col.updateOne(
      { _id: new ObjectId(_id) },
      { $set: { paid: true, paymentId: razorpay_payment_id, orderId: razorpay_order_id } }
    );
    await client.close();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[api/bulk-order]", err);
    return NextResponse.json({ success: false, error: "Unknown error" }, { status: 500 });
  }
}

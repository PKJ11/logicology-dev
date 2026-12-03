import { rateLimit } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "razorpay-order-post", { limit: 20, windowMs: 15 * 60_000 });
  if (limited) return limited;

  const { amount, currency, receipt } = await req.json();

  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || "rzp_live_RNIwt54hh7eqmk",
    key_secret: process.env.RAZORPAY_KEY_SECRET || "t8NMj5PKyi0Af2b15uARbtLl",
  });

  const options = {
    amount: Math.round(amount * 100), // amount in paise
    currency: currency || "INR",
    receipt: receipt || "receipt#1",
  };

  try {
    const order = await razorpay.orders.create(options);
    return NextResponse.json({ order });
  } catch (error: any) {
    console.error("[api/razorpay-order]", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}

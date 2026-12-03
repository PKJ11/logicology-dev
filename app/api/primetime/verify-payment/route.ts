// app/api/primetime/verify-payment/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import dbConnect from "@/lib/dbConnect";
import User from "@/app/models/User";
import { PRIMETIME_FEE_PAISE } from "@/lib/primetime-fee";
import { safeEqual } from "@/lib/security";

const RAZORPAY_KEY_ID = "rzp_live_RNIwt54hh7eqmk";
const RAZORPAY_KEY_SECRET = "t8NMj5PKyi0Af2b15uARbtLl";

const razorpayInstance = new Razorpay({
  key_id: RAZORPAY_KEY_ID,
  key_secret: RAZORPAY_KEY_SECRET,
});

export async function POST(request: NextRequest) {
  try {
    await dbConnect();

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, userId } =
      await request.json();

    // An order created by /api/primetime/create-order is required: it is what ties the
    // payment to this user and to the fixed fee.
    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string" ||
      typeof userId !== "string" ||
      !/^[a-f0-9]{24}$/i.test(userId)
    ) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    // 1. Signature proves Razorpay issued this payment for this order.
    const expectedSignature = crypto
      .createHmac("sha256", RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (!safeEqual(expectedSignature, razorpay_signature)) {
      return NextResponse.json(
        { success: false, error: "Payment verification failed" },
        { status: 400 }
      );
    }

    // 2. The order must belong to this user and be for the full fee.
    const order: any = await razorpayInstance.orders.fetch(razorpay_order_id);
    if (
      String(order?.notes?.userId ?? "") !== userId ||
      Number(order?.amount) !== PRIMETIME_FEE_PAISE
    ) {
      return NextResponse.json(
        { success: false, error: "Payment verification failed" },
        { status: 400 }
      );
    }

    // Update user payment status
    const user = await User.findByIdAndUpdate(
      userId,
      {
        paymentStatus: "completed",
        paymentId: razorpay_payment_id,
        amountPaid: Number(order.amount) / 100, // Convert from paise to rupees
        isVerified: true,
      },
      { new: true }
    );

    if (!user) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Payment verified successfully",
      paymentId: razorpay_payment_id,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
      },
    });
  } catch (error: any) {
    console.error("Verify payment error:", error);
    return NextResponse.json(
      { success: false, error: "Payment verification failed" },
      { status: 500 }
    );
  }
}

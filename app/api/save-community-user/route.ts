import { NextRequest, NextResponse } from "next/server";
import { MongoClient } from "mongodb";
import jwt from "jsonwebtoken";
import { verifyFirebasePhoneToken } from "@/lib/firebase-token";
import { rateLimit } from "@/lib/security";

const MONGO_URI =
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const DB_NAME = "logicology";
const COLLECTION = "community";
const JWT_SECRET = process.env.JWT_SECRET || "your-jwt-secret";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "community-signup", { limit: 10, windowMs: 15 * 60_000 });
  if (limited) return limited;

  const { name, email, phone, idToken } = await req.json();

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof phone !== "string" ||
    !name.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\d{10}$/.test(phone)
  ) {
    return NextResponse.json({ success: false, error: "Invalid details" }, { status: 400 });
  }

  // The phone number must have been verified with the Firebase OTP.
  const verifiedPhone = await verifyFirebasePhoneToken(idToken);
  if (verifiedPhone !== `+91${phone}`) {
    return NextResponse.json(
      { success: false, error: "Phone verification failed. Please verify the OTP again." },
      { status: 401 }
    );
  }

  try {
    const client = new MongoClient(MONGO_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);

    // Check if user already exists
    const existingUser = await col.findOne({ phone });
    if (existingUser) {
      await client.close();
      return NextResponse.json(
        {
          success: false,
          error: "User already exists",
        },
        { status: 400 }
      );
    }

    // Insert new user
    const result = await col.insertOne({
      name,
      email,
      phone,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: result.insertedId,
        phone: phone,
        name: name,
      },
      JWT_SECRET,
      { expiresIn: "30d" }
    );

    await client.close();

    return NextResponse.json({
      success: true,
      token,
      user: {
        id: result.insertedId.toString(),
        name,
        email,
        phone,
      },
    });
  } catch (error: any) {
    console.error("save-community-user error:", error);
    return NextResponse.json({ success: false, error: "Registration failed" }, { status: 500 });
  }
}

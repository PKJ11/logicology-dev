import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "../../lib/db/models";
import { setAdminCookie } from "@/app/lib/admin-auth";
import { rateLimit, getClientIp } from "@/lib/security";

const JWT_SECRET = process.env.JWT_SECRET || "your-super-secret-jwt-key-change-this";

export async function POST(req: NextRequest) {
  try {
    // Slow down password guessing: 10 attempts per IP per 15 minutes.
    const limited = rateLimit(req, "admin-login", { limit: 10, windowMs: 15 * 60_000 });
    if (limited) return limited;

    const { email, password } = await req.json();

    // Only accept plain strings (blocks NoSQL operator injection like {"$ne": null}).
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return NextResponse.json({ success: false, error: "Invalid credentials" }, { status: 401 });
    }

    const { db } = await connectToDatabase();
    const admin = await db.collection("admin_users").findOne({ email: email.trim() });

    if (!admin) {
      return NextResponse.json({ success: false, error: "Invalid credentials" }, { status: 401 });
    }

    const isValidPassword = await bcrypt.compare(password, admin.password);
    if (!isValidPassword) {
      return NextResponse.json({ success: false, error: "Invalid credentials" }, { status: 401 });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        adminId: admin._id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Log activity
    await db.collection("admin_activities").insertOne({
      adminId: admin._id,
      action: "login",
      timestamp: new Date(),
      ip: getClientIp(req),
    });

    const res = NextResponse.json({
      success: true,
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
    setAdminCookie(res, token);
    return res;
  } catch (error: any) {
    console.error("Login error:", error);
    return NextResponse.json({ success: false, error: "Login failed" }, { status: 500 });
  }
}

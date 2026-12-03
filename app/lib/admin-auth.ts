import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "../api/lib/db/models";

const JWT_SECRET = process.env.JWT_SECRET || "your-super-secret-jwt-key-change-this";

/** httpOnly cookie set by /api/admin/login so admin pages outside /admin (and uploads) are authenticated too. */
export const ADMIN_COOKIE = "admin_session";
const ADMIN_COOKIE_MAX_AGE = 7 * 24 * 60 * 60; // matches the 7d JWT expiry

export type AdminUser = { id: string; name: string; email: string; role: string };

function getAdminToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    if (token && token !== "null" && token !== "undefined") return token;
  }
  return req.cookies.get(ADMIN_COOKIE)?.value || null;
}

/** Verifies a raw admin JWT and checks the admin still exists. */
export async function verifyAdminToken(
  token: string | null | undefined
): Promise<AdminUser | null> {
  try {
    if (!token) return null;

    const decoded: any = jwt.verify(token, JWT_SECRET);
    if (!decoded?.adminId || !ObjectId.isValid(String(decoded.adminId))) return null;

    const { db } = await connectToDatabase();
    const admin = await db
      .collection("admin_users")
      .findOne({ _id: new ObjectId(String(decoded.adminId)) }, { projection: { password: 0 } });

    if (!admin) {
      return null;
    }

    return {
      id: admin._id.toString(),
      name: admin.name,
      email: admin.email,
      role: admin.role,
    };
  } catch (error) {
    return null;
  }
}

/** Reads the admin from the Authorization: Bearer header or the admin_session cookie. */
export async function verifyAdmin(req: NextRequest): Promise<AdminUser | null> {
  return verifyAdminToken(getAdminToken(req));
}

/**
 * Guard for admin-only route handlers:
 *   const guard = await requireAdmin(req);
 *   if (guard instanceof NextResponse) return guard;
 */
export async function requireAdmin(
  req: NextRequest,
  opts: { superAdmin?: boolean } = {}
): Promise<AdminUser | NextResponse> {
  const admin = await verifyAdmin(req);
  if (!admin) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (opts.superAdmin && admin.role !== "super_admin") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }
  return admin;
}

export function setAdminCookie(res: NextResponse, token: string) {
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  });
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

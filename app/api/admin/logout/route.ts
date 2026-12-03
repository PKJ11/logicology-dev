import { NextResponse } from "next/server";
import { clearAdminCookie } from "@/app/lib/admin-auth";

/** POST /api/admin/logout — clears the httpOnly admin_session cookie. */
export async function POST() {
  const res = NextResponse.json({ success: true });
  clearAdminCookie(res);
  return res;
}

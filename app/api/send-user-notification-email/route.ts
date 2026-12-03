import { NextRequest, NextResponse } from "next/server";
import { sendEmail } from "@/lib/notifications/email";
import { escapeHtml, rateLimit } from "@/lib/security";

/**
 * POST /api/send-user-notification-email  body: { to, name }
 * Sends the fixed Foldax welcome email. The subject and body are built here on the server, so
 * this public endpoint cannot be used to send arbitrary content (spam / phishing) or attachments.
 */
export async function POST(req: NextRequest) {
  // At most 5 emails per IP per hour, and 3 per recipient per day.
  const limited = rateLimit(req, "foldax-welcome-email", { limit: 5, windowMs: 60 * 60_000 });
  if (limited) return limited;

  try {
    const { to, name } = await req.json();

    if (typeof to !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
      return NextResponse.json({ success: false, error: "Invalid email" }, { status: 400 });
    }
    if (typeof name !== "string" || !name.trim() || name.length > 100) {
      return NextResponse.json({ success: false, error: "Invalid name" }, { status: 400 });
    }

    const recipient = to.trim().toLowerCase();
    const perRecipient = rateLimit(req, "foldax-welcome-email-to", {
      limit: 3,
      windowMs: 24 * 60 * 60_000,
      key: recipient,
    });
    if (perRecipient) return perRecipient;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto;">
        <div style="background: #0A8A80; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 32px;">Hi ${escapeHtml(name.trim())},</h1>
          <p style="margin: 10px 0 0; font-size: 18px; opacity: 0.9;">We're pleased to have you as a Foldax user! 🎉</p>
        </div>
        <div style="padding: 25px; background: #F5F6F7; margin: 20px; border-radius: 10px; text-align: center;">
          <h3 style="color: #0B3F44; margin-bottom: 15px;">Thank you for registering.</h3>
          <p style="color: #333;">If you have any questions, reply to this email or contact our support team.</p>
        </div>
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px; border-top: 1px solid #ddd;">
          <p style="margin: 0;">Logicology - Learn To Play. Play To Learn</p>
        </div>
      </div>
    `;

    await sendEmail({
      to: recipient,
      subject: "Welcome to Foldax!",
      html,
      cc: ["orders@logicology.in"],
    });
    return NextResponse.json({ success: true, status: "paid" });
  } catch (err: any) {
    console.error("Email error:", err);
    return NextResponse.json({ success: false, error: "Failed to send email" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/notifications/email";
import { escapeHtml, rateLimit } from "@/lib/security";

const ALLOWED_ORIGINS = [
  "https://stellardesignmfg.com",
  "https://www.stellardesignmfg.com",
  "https://steller-med.netlify.app",
  "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:3000",
];

export async function POST(req: Request) {
  try {
    // Allow CORS from your React site
    const origin = req.headers.get("origin") || "";
    const isAllowed = ALLOWED_ORIGINS.includes(origin);

    // Contact form: 5 submissions per IP per hour.
    const limited = rateLimit(req, "sdm-contact", { limit: 5, windowMs: 60 * 60_000 });
    if (limited) return limited;

    const body = await req.json();
    const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const rawName = str(body.name, 100);
    const rawEmail = str(body.email, 200);
    const rawSubject = str(body.subject, 200);

    if (!rawName || !rawEmail || !str(body.message, 5000)) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400, headers: corsHeaders(isAllowed ? origin : "") }
      );
    }

    // Escape everything the visitor typed before it goes into the HTML email.
    const name = escapeHtml(rawName);
    const email = escapeHtml(rawEmail);
    const company = escapeHtml(str(body.company, 200));
    const subject = escapeHtml(rawSubject);
    const message = escapeHtml(str(body.message, 5000));

    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto;">
        <div style="background: #0a1628; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 28px; color: #00aeef;">New Contact Form Submission</h1>
          <p style="margin: 10px 0 0; font-size: 16px; opacity: 0.8;">Stellar Design & Manufacturing</p>
        </div>

        <div style="padding: 25px; background: #f5f6f7; margin: 20px; border-radius: 10px;">
          <h3 style="color: #0a1628; margin-bottom: 15px; border-bottom: 2px solid #00aeef; padding-bottom: 10px;">
            Contact Details
          </h3>
          <div style="margin-bottom: 10px;"><strong>Name:</strong> ${name}</div>
          <div style="margin-bottom: 10px;"><strong>Email:</strong> ${email}</div>
          <div style="margin-bottom: 10px;"><strong>Company:</strong> ${company || "—"}</div>
          <div style="margin-bottom: 10px;"><strong>Subject:</strong> ${subject || "—"}</div>
        </div>

        <div style="padding: 25px; background: #e8f4fb; margin: 20px; border-radius: 10px;">
          <h3 style="color: #0a1628; margin-bottom: 12px;">Message</h3>
          <p style="color: #374151; line-height: 1.8; white-space: pre-wrap;">${message}</p>
        </div>

        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px; border-top: 1px solid #ddd;">
          <p style="margin: 0;">Sent from the SDM website contact form.<br/>
          <strong>Stellar Design & Manufacturing</strong></p>
        </div>
      </div>
    `;

    try {
      await sendEmail({
        to: ["pratikkumarjha2002@gmail.com"],
        cc: ["kartikgvyas@outlook.com"],
        subject: `[SDM Enquiry] ${rawSubject.replace(/[\r\n]/g, " ") || "New Message"} — ${rawName.replace(/[\r\n]/g, " ")}`,
        html: emailHtml,
      });
    } catch (mailError) {
      console.error("SDM contact email error:", mailError);
      return NextResponse.json(
        { success: false, error: "Failed to send email" },
        { status: 500, headers: corsHeaders(isAllowed ? origin : "") }
      );
    }

    return NextResponse.json({ success: true }, { headers: corsHeaders(isAllowed ? origin : "") });
  } catch (error: any) {
    console.error("SDM contact error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// Handle preflight OPTIONS request
export async function OPTIONS(req: Request) {
  const origin = req.headers.get("origin") || "";
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(ALLOWED_ORIGINS.includes(origin) ? origin : ""),
  });
}

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

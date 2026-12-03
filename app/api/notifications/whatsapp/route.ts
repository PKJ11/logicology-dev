import { NextRequest, NextResponse } from "next/server";
import { sendWhatsAppTemplate } from "@/lib/notifications/whatsapp-service";
import { WHATSAPP_TEMPLATES } from "@/lib/notifications/whatsapp-templates";
import { WhatsAppTemplateKey } from "@/lib/notifications/types";
import { verifyAdmin } from "@/app/lib/admin-auth";
import { rateLimit } from "@/lib/security";

/** Templates the public site may trigger from the browser. Every other template is admin/server only. */
const PUBLIC_TEMPLATES = new Set<string>(["COMMUNITY_INVITE", "FOLDAX_WELCOME"]);

export async function POST(req: NextRequest) {
  try {
    const { templateKey, phoneNumber, variables } = await req.json();

    if (typeof templateKey !== "string" || !(templateKey in WHATSAPP_TEMPLATES)) {
      return NextResponse.json(
        { success: false, messageId: null, error: "Invalid or missing templateKey" },
        { status: 400 }
      );
    }

    if (
      typeof phoneNumber !== "string" ||
      !/^\+?\d{10,13}$/.test(phoneNumber.replace(/[\s-]/g, ""))
    ) {
      return NextResponse.json(
        { success: false, messageId: null, error: "Invalid phoneNumber" },
        { status: 400 }
      );
    }

    const isPublic = PUBLIC_TEMPLATES.has(templateKey);
    if (!isPublic && !(await verifyAdmin(req))) {
      return NextResponse.json(
        { success: false, messageId: null, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (isPublic) {
      // Each message costs money: 10 per IP per hour, 3 per phone number per day.
      const limited =
        rateLimit(req, "whatsapp-ip", { limit: 10, windowMs: 60 * 60_000 }) ||
        rateLimit(req, "whatsapp-phone", {
          limit: 3,
          windowMs: 24 * 60 * 60_000,
          key: phoneNumber.replace(/\D/g, "").slice(-10),
        });
      if (limited) return limited;
    }

    // Only plain short strings as template variables.
    const safeVars: Record<string, string> = {};
    if (variables && typeof variables === "object") {
      for (const [k, v] of Object.entries(variables)) {
        if (typeof v === "string" || typeof v === "number") safeVars[k] = String(v).slice(0, 100);
      }
    }

    const result = await sendWhatsAppTemplate(
      templateKey as WhatsAppTemplateKey,
      phoneNumber,
      safeVars
    );

    return NextResponse.json(result, { status: result.success ? 200 : 502 });
  } catch (error: any) {
    console.error("WhatsApp notification error:", error);
    return NextResponse.json(
      { success: false, messageId: null, error: "Failed to send message" },
      { status: 500 }
    );
  }
}

import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";

/** Best-effort client IP (Vercel / proxies put the real client first in x-forwarded-for). */
export function getClientIp(req: NextRequest | Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

/**
 * Simple fixed-window rate limiter kept in memory.
 * NOTE: memory is per server instance, so on serverless it limits per instance only.
 * Pair it with a Vercel Firewall rate-limit rule for a hard global limit.
 *
 * Returns a 429 response when the limit is exceeded, otherwise null.
 */
export function rateLimit(
  req: NextRequest | Request,
  name: string,
  { limit, windowMs, key }: { limit: number; windowMs: number; key?: string }
): NextResponse | null {
  const now = Date.now();

  if (now - lastSweep > 60_000) {
    buckets.forEach((b, k) => {
      if (b.resetAt <= now) buckets.delete(k);
    });
    lastSweep = now;
  }

  const id = `${name}:${key ?? getClientIp(req)}`;
  const bucket = buckets.get(id);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(id, { count: 1, resetAt: now + windowMs });
    return null;
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return NextResponse.json(
      { success: false, error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }
  return null;
}

/** Escape text before putting it inside an HTML email/template. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Constant-time comparison of two hex/utf8 strings (e.g. Razorpay signatures). */
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Generic 500 response that does not leak internal error details to the client. */
export function serverError(error: unknown, context: string, status = 500) {
  console.error(`[${context}]`, error);
  return NextResponse.json({ success: false, error: "Something went wrong" }, { status });
}

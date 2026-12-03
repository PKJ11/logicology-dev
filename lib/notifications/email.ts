/**
 * Server-only: sends mail through the Hostinger SMTP account.
 * Used by /api/send-invoice and by order fulfillment (lib/orders/fulfillment.ts).
 */
import nodemailer from "nodemailer";

const HOSTINGER_EMAIL = process.env.HOSTINGER_EMAIL || "orders@logicology.in";
const HOSTINGER_PASSWORD = process.env.HOSTINGER_PASSWORD || "Raha@1ogic$$$";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  cc?: string[];
  pdfUrl?: string;
}

/** SMTP errors worth retrying: the connection dropped or timed out, not a bad login or address. */
const RETRYABLE_SMTP_CODES = new Set(["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ECONNRESET"]);
const MAX_ATTEMPTS = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function createTransporter() {
  return nodemailer.createTransport({
    host: "smtp.hostinger.com", // Hostinger SMTP server
    port: 465, // SSL port
    secure: true, // Use SSL
    auth: {
      user: HOSTINGER_EMAIL,
      pass: HOSTINGER_PASSWORD,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/**
 * Sends one email. Hostinger sometimes drops the connection ("Connection closed unexpectedly"),
 * so connection-level failures are retried on a fresh connection. Returns the number of attempts used.
 */
export async function sendEmail({ to, subject, html, cc, pdfUrl }: EmailMessage): Promise<number> {
  const mailOptions: any = {
    from: HOSTINGER_EMAIL,
    to,
    subject,
    html,
  };
  if (cc && cc.length > 0) {
    mailOptions.cc = cc;
  }

  // Attach PDF if available. Only https URLs: nodemailer's `path` would otherwise read local server files.
  if (pdfUrl && /^https:\/\//i.test(pdfUrl)) {
    mailOptions.attachments = [
      {
        filename: "GST-Invoice.pdf",
        path: pdfUrl,
      },
    ];
  }

  for (let attempt = 1; ; attempt++) {
    const transporter = createTransporter();
    try {
      await transporter.sendMail(mailOptions);
      return attempt;
    } catch (err: any) {
      const retryable = RETRYABLE_SMTP_CODES.has(err?.code);
      if (!retryable || attempt >= MAX_ATTEMPTS) {
        if (err && typeof err === "object") err.attempts = attempt;
        throw err;
      }
      console.warn(`Email attempt ${attempt} failed (${err.code}), retrying`);
      await sleep(1000 * attempt);
    } finally {
      transporter.close();
    }
  }
}

/**
 * Server-only order fulfillment.
 *
 * Checkout stores everything needed to complete an order (the DB record, the invoice email and the
 * WhatsApp message) as a "pending order" keyed by the Razorpay order id BEFORE the customer pays.
 * After payment, fulfillOrder() is called from both the browser (/api/checkout/confirm) and the
 * Razorpay webhook (/api/razorpay/webhook). Whichever arrives first does the work exactly once, so an
 * order is still saved and notified when the customer's browser never returns from Razorpay.
 */
import { Collection, MongoClient, ObjectId } from "mongodb";
import { sendEmail } from "@/lib/notifications/email";
import { sendWhatsAppTemplate } from "@/lib/notifications/whatsapp-service";
import { PAYMENT_ID_PLACEHOLDER } from "./checkout-client";

const MONGO_URI =
  process.env.MONGO_URI ||
  "mongodb+srv://pratikkumarjhavnit:pratik11@cluster0.2gksooz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const DB_NAME = process.env.MONGO_DB_NAME || "logicology";
const SUMMER_CAMP_DB_NAME = "summer-camp-2026";

/** A "processing" claim older than this is assumed to have crashed and may be taken over. */
const STALE_CLAIM_MS = 2 * 60 * 1000;

export type PendingOrderKind = "order" | "summer_camp";

export interface PendingOrderInput {
  kind: PendingOrderKind;
  /** The document saved today by /api/save-order-info or /api/save-summer-camp-registration, minus payment ids. */
  record: Record<string, any>;
  email: { to: string[]; cc?: string[]; subject: string; html: string };
  whatsapp: { phone: string; variables: Record<string, string> } | null;
}

export type NotificationChannel = "email" | "whatsapp";

/** Outcome of one channel's latest send, stored on the pending order and on the saved order record. */
export interface NotificationStatus {
  sent: boolean;
  /** Not attempted because there was nothing to send to (e.g. no phone number). */
  skipped?: boolean;
  at: Date;
  attempts: number;
  error?: string;
}

export type OrderNotifications = Partial<Record<NotificationChannel, NotificationStatus>>;

interface PendingOrder extends PendingOrderInput {
  _id: string; // Razorpay order id
  amount: number; // paise
  status: "pending" | "processing" | "fulfilled";
  createdAt: Date;
  processingAt?: Date;
  paymentId?: string;
  recordId?: string;
  emailSent?: boolean;
  whatsappSent?: boolean;
  notifications?: OrderNotifications;
  fulfilledAt?: Date;
}

export type FulfillResult =
  | { status: "fulfilled" | "already_fulfilled"; recordId: string }
  | { status: "in_progress" }
  | { status: "not_found" };

// Reuse one client per server instance instead of connecting on every request.
let clientPromise: Promise<MongoClient> | null = null;

function getClient(): Promise<MongoClient> {
  if (!clientPromise) {
    clientPromise = new MongoClient(MONGO_URI).connect().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

async function pendingOrders(): Promise<Collection<PendingOrder>> {
  const client = await getClient();
  return client.db(DB_NAME).collection<PendingOrder>("pending_orders");
}

export async function createPendingOrder(
  razorpayOrderId: string,
  amount: number,
  input: PendingOrderInput
): Promise<void> {
  const col = await pendingOrders();
  await col.insertOne({
    _id: razorpayOrderId,
    amount,
    status: "pending",
    createdAt: new Date(),
    kind: input.kind,
    record: input.record,
    email: input.email,
    whatsapp: input.whatsapp,
  });
}

const fillPaymentId = (text: string, paymentId: string) =>
  text.split(PAYMENT_ID_PLACEHOLDER).join(paymentId);

/** Saves the order/registration document and returns its id. Safe to repeat for the same payment. */
async function saveRecord(order: PendingOrder, paymentId: string): Promise<string> {
  const client = await getClient();
  const orderId = order._id;

  if (order.kind === "summer_camp") {
    const col = client.db(SUMMER_CAMP_DB_NAME).collection("registrations");
    const existing = await col.findOne({ "paymentInfo.paymentId": paymentId });
    if (existing) return existing._id.toString();

    const result = await col.insertOne({
      ...order.record,
      paymentInfo: { ...(order.record.paymentInfo || {}), paymentId, orderId },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return result.insertedId.toString();
  }

  const db = client.db(DB_NAME);
  const col = db.collection("orders");
  const existing = await col.findOne({ paymentId });
  if (existing) return existing._id.toString();

  const result = await col.insertOne({
    ...order.record,
    paymentId,
    orderId,
    createdAt: new Date(),
    rzpDeviceId: order.record.rzpDeviceId ?? null,
  });

  // Mark the matching cart_events record as converted (same as /api/save-order-info)
  if (order.record.rzpDeviceId) {
    await db.collection("cart_events").updateOne(
      { rzpDeviceId: order.record.rzpDeviceId },
      {
        $set: {
          convertedToOrder: true,
          paymentId,
          orderId,
          convertedAt: new Date(),
        },
      }
    );
  }

  return result.insertedId.toString();
}

export async function fulfillOrder(razorpayOrderId: string, paymentId: string): Promise<FulfillResult> {
  const col = await pendingOrders();
  const now = new Date();

  const claimed = await col.findOneAndUpdate(
    {
      _id: razorpayOrderId,
      $or: [
        { status: "pending" },
        { status: "processing", processingAt: { $lt: new Date(now.getTime() - STALE_CLAIM_MS) } },
      ],
    },
    { $set: { status: "processing", processingAt: now, paymentId } },
    { returnDocument: "after" }
  );

  if (!claimed) {
    const current = await col.findOne({ _id: razorpayOrderId });
    if (!current) return { status: "not_found" };
    if (current.status === "fulfilled" && current.recordId) {
      return { status: "already_fulfilled", recordId: current.recordId };
    }
    return { status: "in_progress" };
  }

  const recordId = await saveRecord(claimed, paymentId);
  await col.updateOne({ _id: razorpayOrderId }, { $set: { recordId } });

  const [email, whatsapp] = await Promise.all([
    sendOrderEmail(claimed, paymentId),
    sendOrderWhatsApp(claimed, paymentId),
  ]);
  const notifications: OrderNotifications = { email, whatsapp };
  await saveNotifications(claimed, recordId, notifications);

  await col.updateOne(
    { _id: razorpayOrderId },
    { $set: { status: "fulfilled", fulfilledAt: new Date() } }
  );

  return { status: "fulfilled", recordId };
}

const errorMessage = (err: unknown) =>
  (err instanceof Error ? err.message : String(err ?? "Unknown error")).slice(0, 500);

async function sendOrderEmail(order: PendingOrder, paymentId: string): Promise<NotificationStatus> {
  if (!order.email?.to?.length) {
    return { sent: false, skipped: true, at: new Date(), attempts: 0, error: "No email address" };
  }
  try {
    const attempts = await sendEmail({
      to: order.email.to,
      cc: order.email.cc,
      subject: fillPaymentId(order.email.subject, paymentId),
      html: fillPaymentId(order.email.html, paymentId),
    });
    return { sent: true, at: new Date(), attempts };
  } catch (err: any) {
    console.error(`Order ${order._id}: invoice email failed`, err);
    return { sent: false, at: new Date(), attempts: err?.attempts ?? 1, error: errorMessage(err) };
  }
}

async function sendOrderWhatsApp(order: PendingOrder, paymentId: string): Promise<NotificationStatus> {
  if (!order.whatsapp?.phone) {
    return { sent: false, skipped: true, at: new Date(), attempts: 0, error: "No phone number" };
  }
  const variables: Record<string, string> = {};
  Object.entries(order.whatsapp.variables).forEach(([key, value]) => {
    variables[key] = fillPaymentId(String(value ?? ""), paymentId);
  });
  const result = await sendWhatsAppTemplate("ORDER_CONFIRMATION", order.whatsapp.phone, variables);
  if (!result.success) {
    console.error(`Order ${order._id}: WhatsApp failed`, result.error);
  }
  return {
    sent: result.success,
    at: new Date(),
    attempts: 1,
    error: result.success ? undefined : (result.error || "Unknown error").slice(0, 500),
  };
}

/** Writes notification outcomes to the pending order and to the saved order/registration record. */
async function saveNotifications(
  order: PendingOrder,
  recordId: string,
  notifications: OrderNotifications
): Promise<void> {
  const set: Record<string, any> = {};
  for (const [channel, status] of Object.entries(notifications)) {
    set[`notifications.${channel}`] = status;
  }
  // Legacy flags, kept for anything already reading them.
  if (notifications.email) set.emailSent = notifications.email.sent;
  if (notifications.whatsapp) set.whatsappSent = notifications.whatsapp.sent;

  const col = await pendingOrders();
  await col.updateOne({ _id: order._id }, { $set: set });

  if (!ObjectId.isValid(recordId)) return;
  const client = await getClient();
  const records =
    order.kind === "summer_camp"
      ? client.db(SUMMER_CAMP_DB_NAME).collection("registrations")
      : client.db(DB_NAME).collection("orders");
  const recordSet: Record<string, any> = {};
  for (const [channel, status] of Object.entries(notifications)) {
    recordSet[`notifications.${channel}`] = status;
  }
  await records.updateOne({ _id: new ObjectId(recordId) }, { $set: recordSet });
}

export type ResendResult =
  | { status: "sent" | "failed"; notification: NotificationStatus }
  | { status: "not_found" | "not_paid" };

/** Re-sends one channel's confirmation for an already-paid order (used from the admin orders page). */
export async function resendOrderNotification(
  razorpayOrderId: string,
  channel: NotificationChannel
): Promise<ResendResult> {
  const col = await pendingOrders();
  const order = await col.findOne({ _id: razorpayOrderId });
  if (!order) return { status: "not_found" };
  if (!order.paymentId || !order.recordId) return { status: "not_paid" };

  const previousAttempts = order.notifications?.[channel]?.attempts ?? 0;
  const result =
    channel === "email"
      ? await sendOrderEmail(order, order.paymentId)
      : await sendOrderWhatsApp(order, order.paymentId);
  const notification = { ...result, attempts: previousAttempts + result.attempts };

  await saveNotifications(order, order.recordId, { [channel]: notification });
  return { status: notification.sent ? "sent" : "failed", notification };
}

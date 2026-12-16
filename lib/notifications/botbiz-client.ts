/**
 * Low-level Botbiz WhatsApp API client (new dashboard, app.botbiz.io Workspace API).
 * Server-only — holds the API key. Never import this from a "use client" component;
 * go through whatsapp-client.ts instead.
 *
 * Docs: app.botbiz.io → account menu → Developer → API Reference → /whatsapp/templates/send
 */

const BOTBIZ_SEND_TEMPLATE_URL = "https://app.botbiz.io/api/workspace/v1/whatsapp/templates/send";

interface BotbizSendParams {
  /** Template NAME as synced in the new dashboard (e.g. "purchase"), not the old numeric ID. */
  templateId: string;
  /** Full number with country code, e.g. 917756916144 */
  phoneNumber: string;
  /** Ordered map of variable name -> value; position N fills {{N}} in the template body. */
  variables: Record<string, string>;
}

interface BotbizConfig {
  apiKey: string;
  channelId?: string;
}

function getBotbizConfig(): BotbizConfig {
  const apiKey = process.env.BOTBIZ_API_KEY;
  const channelId = process.env.BOTBIZ_CHANNEL_ID || undefined;

  if (!apiKey) {
    throw new Error("Botbiz is not configured: set BOTBIZ_API_KEY (app.botbiz.io → Developer → API Keys)");
  }

  return { apiKey, channelId };
}

/**
 * The API takes body variables as one comma-separated string, so a comma inside a value
 * (addresses, item lists) would shift every later {{N}}. Swap commas for a look-alike
 * character and strip newlines/tabs, which WhatsApp rejects in template parameters.
 */
function cleanVariable(value: string): string {
  return String(value ?? "")
    .replace(/,/g, "‚")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {4,}/g, "   ")
    .trim();
}

export async function sendBotbizTemplateMessage({
  templateId,
  phoneNumber,
  variables,
}: BotbizSendParams): Promise<{ success: boolean; messageId: string | null; error?: string }> {
  const { apiKey, channelId } = getBotbizConfig();

  const values = Object.values(variables).map(cleanVariable);
  const payload: Record<string, string> = {
    to: phoneNumber,
    templateName: templateId,
  };
  if (values.length > 0) payload.variables = values.join(",");
  if (channelId) payload.channelId = channelId;

  const body = JSON.stringify(payload);
  let lastError = "";

  // One retry, only when Botbiz could not have accepted the message: a network error/timeout or a 5xx/429.
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Response;
    try {
      res = await fetch(BOTBIZ_SEND_TEMPLATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      lastError = `Network error: ${err instanceof Error ? err.message : String(err)}`;
      continue;
    }

    // Read as text first: an empty or non-JSON body should not be logged as "{}".
    const raw = await res.text().catch(() => "");
    let result: any = {};
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      result = {};
    }

    const messageId = result.data?.messages?.[0]?.id || result.data?.message_id || result.id || null;
    const success = res.ok && (result.success === true || !!messageId);
    if (success) return { success: true, messageId };

    lastError = `HTTP ${res.status}: ${(raw || "(empty response)").slice(0, 300)}`;
    if (res.status < 500 && res.status !== 429) break;
  }

  return { success: false, messageId: null, error: lastError };
}

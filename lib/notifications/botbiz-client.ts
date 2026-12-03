/**
 * Low-level Botbiz WhatsApp API client. Server-only — holds the API token.
 * Never import this from a "use client" component; go through whatsapp-client.ts instead.
 */

const BOTBIZ_SEND_TEMPLATE_URL = "https://dash.botbiz.io/api/v1/whatsapp/send/template";

interface BotbizSendParams {
  templateId: string;
  /** Full number with country code, e.g. 917756916144 */
  phoneNumber: string;
  /** Ordered map of variable name -> value; position determines the templateVariable-<name>-N index. */
  variables: Record<string, string>;
}

interface BotbizConfig {
  apiToken: string;
  phoneNumberId: string;
}

function getBotbizConfig(): BotbizConfig {
  const apiToken =
    process.env.BOTBIZ_API_TOKEN || "22772|IKy6S1FQBF6RJewFjiAqkzSMV5dElqPYas0M53Xa244e9a7e";
  const phoneNumberId = process.env.BOTBIZ_PHONE_NUMBER_ID || "1109076355631500";

  if (!apiToken || !phoneNumberId) {
    throw new Error("Botbiz is not configured: set BOTBIZ_API_TOKEN and BOTBIZ_PHONE_NUMBER_ID");
  }

  return { apiToken, phoneNumberId };
}

export async function sendBotbizTemplateMessage({
  templateId,
  phoneNumber,
  variables,
}: BotbizSendParams): Promise<{ success: boolean; messageId: string | null; error?: string }> {
  const { apiToken, phoneNumberId } = getBotbizConfig();

  const params = new URLSearchParams({
    apiToken,
    phone_number_id: phoneNumberId,
    template_id: templateId,
    phone_number: phoneNumber,
  });

  Object.entries(variables).forEach(([name, value], index) => {
    params.set(`templateVariable-${name}-${index + 1}`, value);
  });

  const body = params.toString();
  let lastError = "";

  // One retry, only when Botbiz could not have accepted the message: a network error/timeout or a 5xx/429.
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Response;
    try {
      res = await fetch(BOTBIZ_SEND_TEMPLATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      lastError = `Network error: ${err instanceof Error ? err.message : String(err)}`;
      continue;
    }

    // Read as text first: Botbiz sometimes answers with an empty or non-JSON body, which used to be logged as "{}".
    const raw = await res.text().catch(() => "");
    let result: any = {};
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      result = {};
    }

    const messageId = result.id || result.message_id || result.data?.message_id || null;
    const success = res.ok && (result.success || result.status === "success" || !!messageId);
    if (success) return { success: true, messageId };

    lastError = `HTTP ${res.status}: ${(raw || "(empty response)").slice(0, 300)}`;
    if (res.status < 500 && res.status !== 429) break;
  }

  return { success: false, messageId: null, error: lastError };
}

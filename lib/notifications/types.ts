export type WhatsAppTemplateKey =
  | "ORDER_CONFIRMATION"
  | "COMMUNITY_INVITE"
  | "FOLDAX_WELCOME"
  | "ANALYTICS_REPORT";

export interface WhatsAppTemplateDefinition<V extends string = string> {
  /** Botbiz template name (as synced on app.botbiz.io). Empty string means the template hasn't been created in Botbiz yet. */
  templateId: string;
  description: string;
  /** Ordered variable names — position N fills {{N}} in the template body. */
  variables: readonly V[];
  /** Extra numbers that get a copy of every send of this template (e.g. an internal order alert). */
  ccPhoneNumbers?: readonly string[];
}

export interface SendWhatsAppResult {
  success: boolean;
  messageId: string | null;
  error?: string;
}

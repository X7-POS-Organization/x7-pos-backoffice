// Tipos de Marketing Automation Actions (entidad MarketingAutomationAction del back-end,
// src/growth/marketing/marketing-automation-actions). El back-end responde en camelCase
// (automationId, actionType, delaySeconds…); internamente se usa el binding snake_case de las
// historias (id, automation_id, sequence, action_type, target_id, payload, delay_seconds,
// status, created_at). La normalización vive en marketing-automation-actions-api.ts.

/** Valores del enum MarketingAutomationActionType del back-end (mismo orden). */
export const MARKETING_AUTOMATION_ACTION_TYPES = [
  'send_email',
  'send_sms',
  'send_push',
  'assign_coupon',
  'remove_coupon',
  'add_to_segment',
  'remove_from_segment',
  'add_loyalty_points',
  'notify_manager',
  'webhook',
] as const;

export type MarketingAutomationActionType = (typeof MARKETING_AUTOMATION_ACTION_TYPES)[number];

/** Enum MarketingAutomationActionStatus: la baja es lógica (status = deleted). */
export type MarketingAutomationActionStatus = 'active' | 'deleted';

export interface MarketingAutomationAction {
  id: number;
  automation_id: number;
  /** Nombre de la automatización (relación `automation` de la respuesta); null si no viene. */
  automation_name: string | null;
  sequence: number;
  action_type: MarketingAutomationActionType;
  target_id: number | null;
  /** Texto JSON con los datos dinámicos de la acción (columna text). */
  payload: string | null;
  /** Ejecución diferida en segundos; null o 0 = inmediata. */
  delay_seconds: number | null;
  status: MarketingAutomationActionStatus;
  created_at: string | null;
}

/** Cuerpo de POST /marketing-automation-actions (CreateMarketingAutomationActionDto, camelCase). */
export interface CreateMarketingAutomationActionPayload {
  automationId: number;
  sequence: number;
  actionType: MarketingAutomationActionType;
  targetId?: number;
  /** String con JSON válido (el DTO valida IsString y el servicio hace JSON.parse). */
  payload?: string;
  delaySeconds?: number;
}

/** Automatización padre para el selector del alta (GET /marketing-automations, sin las borradas). */
export interface MarketingAutomationOption {
  id: number;
  name: string;
  trigger: string | null;
  /** Flag `active` de la automatización (pausada si es false). */
  active: boolean;
}

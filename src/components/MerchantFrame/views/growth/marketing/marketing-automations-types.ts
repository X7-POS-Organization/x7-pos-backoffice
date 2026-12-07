/**
 * Tipos de Marketing Automations (entidad MarketingAutomation del back-end,
 * módulo growth/marketing/marketing-automations).
 */

/** Eventos que disparan una automatización (enum MarketingAutomationTrigger). */
export const MARKETING_AUTOMATION_TRIGGERS = ['on_order_paid', 'on_new_customer', 'inactivity', 'birthday'] as const;
export type MarketingAutomationTrigger = (typeof MARKETING_AUTOMATION_TRIGGERS)[number];

/** Acción que ejecuta la automatización (enum MarketingAutomationAction). */
export const MARKETING_AUTOMATION_ACTIONS = ['send_email', 'send_sms', 'assign_coupon', 'move_segment'] as const;
export type MarketingAutomationAction = (typeof MARKETING_AUTOMATION_ACTIONS)[number];

/** Estado del registro: `deleted` es la baja lógica de DELETE /marketing-automations/:id. */
export type MarketingAutomationStatus = 'active' | 'deleted';

/**
 * Automatización normalizada con los campos que enlaza la Historia 10 (snake_case). El back-end
 * responde en camelCase (merchantId, actionPayload, createdAt, updatedAt); la capa de API acepta
 * ambas formas.
 */
export interface MarketingAutomation {
  id: number;
  merchant_id: number;
  name: string;
  trigger: MarketingAutomationTrigger;
  action: MarketingAutomationAction;
  /** Texto JSON con los detalles de la acción (plantilla, cupón, segmento…) o null. */
  action_payload: string | null;
  /** Interruptor de ejecución: false = pausada. */
  active: boolean;
  status: MarketingAutomationStatus;
  created_at: string;
  updated_at: string;
}

/** Campos que acepta `sortBy` en GET /marketing-automations. */
export type MarketingAutomationSortBy = 'name' | 'trigger' | 'action' | 'createdAt' | 'updatedAt';

/** Query de GET /marketing-automations (limit entre 1 y 100). */
export interface MarketingAutomationListQuery {
  page?: number;
  limit?: number;
  name?: string;
  trigger?: MarketingAutomationTrigger | '';
  action?: MarketingAutomationAction | '';
  sortBy?: MarketingAutomationSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedMarketingAutomations {
  data: MarketingAutomation[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Cuerpo de POST /marketing-automations (CreateMarketingAutomationDto): name, trigger y action
 * obligatorios; actionPayload (texto JSON) y active (por defecto true) opcionales. El merchant lo
 * toma el back-end del usuario autenticado.
 */
export interface CreateMarketingAutomationPayload {
  name: string;
  trigger: MarketingAutomationTrigger;
  action: MarketingAutomationAction;
  actionPayload?: string;
  active?: boolean;
}

/**
 * Cuerpo de PUT /marketing-automations/:id (UpdateMarketingAutomationDto, todo opcional). El
 * back-end rechaza propiedades fuera del DTO (forbidNonWhitelisted): status y merchant no se envían.
 * `actionPayload: null` borra el payload.
 */
export interface UpdateMarketingAutomationPayload {
  name?: string;
  trigger?: MarketingAutomationTrigger;
  action?: MarketingAutomationAction;
  actionPayload?: string | null;
  active?: boolean;
}

// Tipos de Marketing Campaign Audience (back-end: src/growth/marketing/marketing-campaing-audience).

/**
 * Estados de seguimiento del enum MarketingCampaignAudienceStatus del back-end. `deleted` es la
 * baja lógica de DELETE /marketing-campaign-audience/:id: el listado lo excluye por defecto.
 */
export type MarketingCampaignAudienceStatus =
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'clicked'
  | 'failed'
  | 'deleted';

export const MARKETING_CAMPAIGN_AUDIENCE_STATUSES: readonly MarketingCampaignAudienceStatus[] = [
  'pending',
  'sent',
  'delivered',
  'opened',
  'clicked',
  'failed',
  'deleted',
];

/**
 * Entrada de audiencia (un cliente dentro de una campaña). Los campos siguen los bindings de la
 * historia (snake_case); la capa de API normaliza la respuesta camelCase del back-end.
 */
export interface MarketingCampaignAudience {
  id: number;
  marketing_campaign_id: number;
  customer_id: number;
  status: MarketingCampaignAudienceStatus;
  /** Timestamps de cada fase de entrega (ISO 8601) o null si la fase no ocurrió. */
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  error_message: string | null;
  /** Contexto de las relaciones que adjunta el back-end (marketingCampaign / customer). */
  campaign_name: string | null;
  campaign_channel: string | null;
  customer_name: string | null;
  customer_email: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** Campos de ordenación que acepta GET /marketing-campaign-audience (sortBy). */
export type MarketingCampaignAudienceSortBy =
  | 'createdAt'
  | 'updatedAt'
  | 'sentAt'
  | 'deliveredAt'
  | 'openedAt'
  | 'clickedAt'
  | 'status';

export interface MarketingCampaignAudienceListQuery {
  page?: number;
  /** 1–100 (el back-end rechaza más de 100). */
  limit?: number;
  marketingCampaignId?: number;
  customerId?: number;
  status?: MarketingCampaignAudienceStatus;
  sortBy?: MarketingCampaignAudienceSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

/**
 * Cuerpo de PUT /marketing-campaign-audience/:id (UpdateMarketingCampaignAudienceDto). El back-end
 * valida con whitelist + forbidNonWhitelisted: solo acepta estos campos (los timestamps de cada
 * fase no se pueden escribir desde la API). `errorMessage: null` (o '') borra el mensaje.
 */
export interface UpdateMarketingCampaignAudiencePayload {
  marketingCampaignId?: number;
  customerId?: number;
  status?: Exclude<MarketingCampaignAudienceStatus, 'deleted'>;
  errorMessage?: string | null;
}

/** Resultado de una acción masiva: ids actualizados y fallos con su mensaje. */
export interface BulkAudienceResult {
  succeeded: number[];
  failed: Array<{ id: number; message: string }>;
}

export interface PaginatedMarketingCampaignAudience {
  data: MarketingCampaignAudience[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

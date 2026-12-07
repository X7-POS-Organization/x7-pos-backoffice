// Tipos de Marketing Campaigns (Growth / Marketing System). La entidad del back-end es
// MarketingCampaign (tabla marketing_campaigns); el formateador del servicio responde en camelCase
// (merchantId, scheduledAt, createdAt, updatedAt) y la API la normaliza a estos campos snake_case,
// que son los que enumeran las historias (id, merchant_id, name, channel, content, status,
// scheduled_at, created_at, updated_at).

/** Estados visibles de una campaña (el back-end excluye `deleted` de los listados por defecto). */
export const MARKETING_CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sent', 'cancelled'] as const;
export type MarketingCampaignVisibleStatus = (typeof MARKETING_CAMPAIGN_STATUSES)[number];
/** `deleted` es la baja lógica del DELETE /marketing-campaigns/:id. */
export type MarketingCampaignStatus = MarketingCampaignVisibleStatus | 'deleted';

/** Canales del enum MarketingCampaignChannel del back-end (valores en minúsculas). */
export const MARKETING_CAMPAIGN_CHANNELS = ['email', 'sms', 'push', 'inapp', 'popup'] as const;
export type MarketingCampaignChannel = (typeof MARKETING_CAMPAIGN_CHANNELS)[number];

export interface MarketingCampaign {
  id: number;
  merchant_id: number;
  name: string;
  channel: MarketingCampaignChannel;
  content: string;
  status: MarketingCampaignStatus;
  /** ISO 8601 o null si la campaña no tiene fecha de envío. */
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Campos por los que ordena GET /marketing-campaigns (MarketingCampaignSortBy). */
export type MarketingCampaignSortBy = 'name' | 'channel' | 'status' | 'scheduledAt' | 'createdAt' | 'updatedAt';

export interface MarketingCampaignListQuery {
  page?: number;
  /** 1..100 (el back-end responde 400 fuera de rango). */
  limit?: number;
  status?: MarketingCampaignStatus;
  channel?: MarketingCampaignChannel;
  /** Coincidencia parcial (ILIKE). */
  name?: string;
  /** YYYY-MM-DD */
  createdDate?: string;
  sortBy?: MarketingCampaignSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedMarketingCampaigns {
  data: MarketingCampaign[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/** Cuerpo de POST /marketing-campaigns (CreateMarketingCampaignDto: el back-end crea en DRAFT). */
export interface CreateMarketingCampaignPayload {
  name: string;
  channel: MarketingCampaignChannel;
  content: string;
  /** ISO 8601 (IsDateString). */
  scheduledAt?: string;
}

/** Cuerpo de PUT /marketing-campaigns/:id (UpdateMarketingCampaignDto: todo opcional). */
export interface UpdateMarketingCampaignPayload {
  name?: string;
  channel?: MarketingCampaignChannel;
  content?: string;
  /** null borra la fecha programada. */
  scheduledAt?: string | null;
  status?: MarketingCampaignStatus;
}

/**
 * Métricas del header calculadas sobre TODAS las campañas del merchant (no solo la página
 * visible): cada conteo sale del `paginationMeta.total` de una consulta filtrada.
 */
export interface MarketingCampaignMetrics {
  /** Campañas no eliminadas (suma de los cuatro estados). */
  total: number;
  /** Campañas activas: todas salvo las canceladas (DRAFT + SCHEDULED + SENT). */
  active: number;
  by_status: Record<MarketingCampaignVisibleStatus, number>;
  by_channel: Record<MarketingCampaignChannel, number>;
  /** scheduled_at más próximo entre las campañas SCHEDULED (null si no hay). */
  next_scheduled_at: string | null;
}

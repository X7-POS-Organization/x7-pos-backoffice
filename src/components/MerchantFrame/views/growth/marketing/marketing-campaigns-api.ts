import { apiRequest } from '@/shared/api/http';
import {
  MARKETING_CAMPAIGN_CHANNELS,
  MARKETING_CAMPAIGN_STATUSES,
  type CreateMarketingCampaignPayload,
  type MarketingCampaign,
  type MarketingCampaignChannel,
  type MarketingCampaignListQuery,
  type MarketingCampaignMetrics,
  type MarketingCampaignStatus,
  type PaginatedMarketingCampaigns,
  type UpdateMarketingCampaignPayload,
} from './marketing-campaigns-types';

// API de Marketing Campaigns: controlador `marketing-campaigns` del back-end (prefijo global /api).
// Respuestas con sobre { statusCode, message, data, paginationMeta }.

const BASE = '/marketing-campaigns';

/** Límite máximo por página que acepta GET /marketing-campaigns (1..100). */
export const MARKETING_CAMPAIGNS_MAX_LIMIT = 100;

/** Campaña tal como puede llegar del back-end: camelCase (formateador actual) o snake_case. */
export interface RawMarketingCampaign {
  id?: number | string;
  merchantId?: number | string | null;
  merchant_id?: number | string | null;
  merchant?: { id?: number | string | null; name?: string | null } | null;
  name?: string | null;
  channel?: string | null;
  content?: string | null;
  status?: string | null;
  scheduledAt?: string | null;
  scheduled_at?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

interface PaginationMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
}

interface ListEnvelope {
  statusCode?: number;
  message?: string;
  data?: RawMarketingCampaign[];
  paginationMeta?: PaginationMeta;
}

interface ItemEnvelope {
  statusCode?: number;
  message?: string;
  data: RawMarketingCampaign;
}

const toDateString = (value: string | null | undefined): string | null =>
  value === undefined || value === null || value === '' ? null : String(value);

/** Normaliza una campaña a los campos snake_case de la entidad (acepta ambas convenciones). */
export function normalizeMarketingCampaign(raw: RawMarketingCampaign): MarketingCampaign {
  const merchantId = raw.merchant_id ?? raw.merchantId ?? raw.merchant?.id ?? 0;
  return {
    id: Number(raw.id ?? 0),
    merchant_id: Number(merchantId ?? 0),
    name: String(raw.name ?? ''),
    channel: String(raw.channel ?? '').toLowerCase() as MarketingCampaignChannel,
    content: String(raw.content ?? ''),
    status: String(raw.status ?? 'draft').toLowerCase() as MarketingCampaignStatus,
    scheduled_at: toDateString(raw.scheduled_at ?? raw.scheduledAt),
    created_at: toDateString(raw.created_at ?? raw.createdAt) ?? '',
    updated_at: toDateString(raw.updated_at ?? raw.updatedAt) ?? '',
  };
}

/** Query string sin parámetros vacíos (forbidNonWhitelisted / IsEnum rechazan valores vacíos). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/** GET /marketing-campaigns — página de campañas del merchant (excluye las eliminadas). */
export async function listMarketingCampaigns(
  query: MarketingCampaignListQuery = {},
): Promise<PaginatedMarketingCampaigns> {
  const json = await apiRequest<ListEnvelope>(
    `${BASE}${toQueryString({
      page: query.page,
      limit: query.limit,
      status: query.status,
      channel: query.channel,
      name: query.name?.trim(),
      createdDate: query.createdDate,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load marketing campaigns.',
  );
  const meta = json?.paginationMeta ?? {};
  const data = (json?.data ?? []).map(normalizeMarketingCampaign);
  const limit = meta.limit ?? query.limit ?? 10;
  const total = meta.total ?? data.length;
  const page = meta.page ?? query.page ?? 1;
  const totalPages = meta.totalPages ?? Math.ceil(total / Math.max(1, limit));
  return {
    data,
    page,
    limit,
    total,
    totalPages,
    hasNext: meta.hasNext ?? page < totalPages,
    hasPrev: meta.hasPrev ?? page > 1,
  };
}

/** Total de campañas que cumplen un filtro (paginationMeta.total de una página de 1 elemento). */
async function countMarketingCampaigns(query: MarketingCampaignListQuery): Promise<PaginatedMarketingCampaigns> {
  return listMarketingCampaigns({ ...query, page: 1, limit: 1 });
}

/**
 * Métricas del header sobre TODAS las campañas del merchant: un conteo por estado y otro por
 * canal (paginationMeta.total), en paralelo. La consulta de SCHEDULED se ordena por scheduledAt
 * ascendente para obtener además el próximo envío programado.
 */
export async function getMarketingCampaignMetrics(): Promise<MarketingCampaignMetrics> {
  const [statusPages, channelPages] = await Promise.all([
    Promise.all(
      MARKETING_CAMPAIGN_STATUSES.map((status) =>
        countMarketingCampaigns(
          status === 'scheduled' ? { status, sortBy: 'scheduledAt', sortOrder: 'ASC' } : { status },
        ),
      ),
    ),
    Promise.all(MARKETING_CAMPAIGN_CHANNELS.map((channel) => countMarketingCampaigns({ channel }))),
  ]);

  const byStatus = Object.fromEntries(
    MARKETING_CAMPAIGN_STATUSES.map((status, index) => [status, statusPages[index].total]),
  ) as MarketingCampaignMetrics['by_status'];
  const byChannel = Object.fromEntries(
    MARKETING_CAMPAIGN_CHANNELS.map((channel, index) => [channel, channelPages[index].total]),
  ) as MarketingCampaignMetrics['by_channel'];
  const scheduledPage = statusPages[MARKETING_CAMPAIGN_STATUSES.indexOf('scheduled')];

  return {
    total: byStatus.draft + byStatus.scheduled + byStatus.sent + byStatus.cancelled,
    active: byStatus.draft + byStatus.scheduled + byStatus.sent,
    by_status: byStatus,
    by_channel: byChannel,
    next_scheduled_at: scheduledPage.data[0]?.scheduled_at ?? null,
  };
}

/** POST /marketing-campaigns — el back-end la crea siempre en DRAFT para el merchant del token. */
export async function createMarketingCampaign(payload: CreateMarketingCampaignPayload): Promise<MarketingCampaign> {
  const json = await apiRequest<ItemEnvelope>(
    BASE,
    { method: 'POST', body: JSON.stringify(payload) },
    'Failed to create the marketing campaign.',
  );
  return normalizeMarketingCampaign(json.data);
}

/** PUT /marketing-campaigns/:id — edición parcial (todos los campos opcionales, incluido status). */
export async function updateMarketingCampaign(
  id: number,
  payload: UpdateMarketingCampaignPayload,
): Promise<MarketingCampaign> {
  const json = await apiRequest<ItemEnvelope>(
    `${BASE}/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Failed to update the marketing campaign.',
  );
  return normalizeMarketingCampaign(json.data);
}

/**
 * Todas las campañas que cumplen un filtro: recorre las páginas de 100 (máximo del back-end).
 * La primera página da el total; las demás se piden en paralelo. Sin duplicados por id.
 */
export async function listAllMarketingCampaigns(
  query: Omit<MarketingCampaignListQuery, 'page' | 'limit'> = {},
): Promise<MarketingCampaign[]> {
  const first = await listMarketingCampaigns({ ...query, page: 1, limit: MARKETING_CAMPAIGNS_MAX_LIMIT });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) =>
      listMarketingCampaigns({ ...query, page: i + 2, limit: MARKETING_CAMPAIGNS_MAX_LIMIT }),
    ),
  );
  const seen = new Set<number>();
  return [first, ...rest]
    .flatMap((page) => page.data)
    .filter((campaign) => !seen.has(campaign.id) && Boolean(seen.add(campaign.id)));
}

/** Campañas que BULK RESCHEDULE puede reprogramar: SCHEDULED (próximas primero) y DRAFT. */
export async function listReschedulableCampaigns(): Promise<MarketingCampaign[]> {
  const [scheduled, drafts] = await Promise.all([
    listAllMarketingCampaigns({ status: 'scheduled', sortBy: 'scheduledAt', sortOrder: 'ASC' }),
    listAllMarketingCampaigns({ status: 'draft', sortBy: 'createdAt', sortOrder: 'DESC' }),
  ]);
  return [...scheduled, ...drafts];
}

/** La campaña se creó, pero el PUT que la marca como enviada falló: queda en DRAFT. */
export class BroadcastIncompleteError extends Error {
  readonly campaign: MarketingCampaign;

  constructor(campaign: MarketingCampaign, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : 'Unknown error.';
    super(`Campaign "${campaign.name}" was saved as draft but could not be marked as sent: ${reason}`);
    this.name = 'BroadcastIncompleteError';
    this.campaign = campaign;
  }
}

/**
 * BROADCAST INSTANT CAMPAIGN. El back-end no tiene un endpoint de envío inmediato, así que se
 * compone con los existentes: POST /marketing-campaigns con scheduledAt = ahora (el alta queda
 * en DRAFT) y PUT /marketing-campaigns/:id { status: 'sent' }, que registra el envío.
 */
export async function broadcastInstantCampaign(
  payload: Omit<CreateMarketingCampaignPayload, 'scheduledAt'>,
  now: Date = new Date(),
): Promise<MarketingCampaign> {
  const created = await createMarketingCampaign({ ...payload, scheduledAt: now.toISOString() });
  try {
    return await updateMarketingCampaign(created.id, { status: 'sent' });
  } catch (err) {
    throw new BroadcastIncompleteError(created, err);
  }
}

export interface BulkRescheduleResult {
  updated: MarketingCampaign[];
  failed: Array<{ campaign: MarketingCampaign; message: string }>;
}

/** Peticiones simultáneas como máximo durante BULK RESCHEDULE. */
const BULK_CONCURRENCY = 5;

/**
 * BULK RESCHEDULE. Sin endpoint masivo en el back-end: un PUT /marketing-campaigns/:id
 * { scheduledAt, status: 'scheduled' } por campaña (de 5 en 5). Devuelve las actualizadas y
 * las que fallaron con su mensaje; un fallo no detiene al resto.
 */
export async function bulkRescheduleCampaigns(
  campaigns: MarketingCampaign[],
  scheduledAt: string,
): Promise<BulkRescheduleResult> {
  const result: BulkRescheduleResult = { updated: [], failed: [] };
  for (let i = 0; i < campaigns.length; i += BULK_CONCURRENCY) {
    const batch = campaigns.slice(i, i + BULK_CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((campaign) => updateMarketingCampaign(campaign.id, { scheduledAt, status: 'scheduled' })),
    );
    settled.forEach((outcome, index) => {
      if (outcome.status === 'fulfilled') result.updated.push(outcome.value);
      else
        result.failed.push({
          campaign: batch[index],
          message: outcome.reason instanceof Error ? outcome.reason.message : 'The campaign could not be rescheduled.',
        });
    });
  }
  return result;
}

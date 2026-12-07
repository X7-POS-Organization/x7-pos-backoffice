import { apiRequest } from '@/shared/api/http';
import {
  MARKETING_CAMPAIGN_AUDIENCE_STATUSES,
  type BulkAudienceResult,
  type MarketingCampaignAudience,
  type MarketingCampaignAudienceListQuery,
  type MarketingCampaignAudienceStatus,
  type PaginatedMarketingCampaignAudience,
  type UpdateMarketingCampaignAudiencePayload,
} from './marketing-campaign-audience-types';

/** Controller `marketing-campaign-audience` (prefijo global /api lo pone apiRequest). */
export const MARKETING_CAMPAIGN_AUDIENCE_PATH = '/marketing-campaign-audience';

/** Tamaño de página máximo que acepta el back-end (limit 1–100). */
export const AUDIENCE_MAX_PAGE_SIZE = 100;

/** Peticiones simultáneas al recorrer páginas o aplicar acciones masivas. */
const CONCURRENCY = 4;

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Primer valor definido entre varias claves (acepta camelCase y snake_case). */
function pick(raw: RawRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toText = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value);
  return text.trim() === '' ? null : text;
};

const toTimestamp = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return toText(value);
};

const toStatus = (value: unknown): MarketingCampaignAudienceStatus => {
  const status = String(value ?? '').toLowerCase() as MarketingCampaignAudienceStatus;
  return MARKETING_CAMPAIGN_AUDIENCE_STATUSES.includes(status) ? status : 'pending';
};

/**
 * Normaliza una entrada de audiencia al tipo interno (snake_case). El back-end responde en
 * camelCase (formatMarketingCampaignAudienceResponse: marketingCampaignId, customerId, sentAt,
 * deliveredAt, openedAt, clickedAt, errorMessage…) con las relaciones `marketingCampaign` y
 * `customer`; también se aceptan las claves snake_case de la entidad.
 */
export function normalizeMarketingCampaignAudience(raw: unknown): MarketingCampaignAudience {
  const record = isRecord(raw) ? raw : {};
  const campaign = pick(record, 'marketingCampaign', 'marketing_campaign');
  const customer = pick(record, 'customer');
  const campaignRecord = isRecord(campaign) ? campaign : {};
  const customerRecord = isRecord(customer) ? customer : {};

  return {
    id: toNumber(pick(record, 'id')),
    marketing_campaign_id: toNumber(
      pick(record, 'marketingCampaignId', 'marketing_campaign_id') ?? pick(campaignRecord, 'id'),
    ),
    customer_id: toNumber(pick(record, 'customerId', 'customer_id') ?? pick(customerRecord, 'id')),
    status: toStatus(pick(record, 'status')),
    sent_at: toTimestamp(pick(record, 'sentAt', 'sent_at')),
    delivered_at: toTimestamp(pick(record, 'deliveredAt', 'delivered_at')),
    opened_at: toTimestamp(pick(record, 'openedAt', 'opened_at')),
    clicked_at: toTimestamp(pick(record, 'clickedAt', 'clicked_at')),
    error_message: toText(pick(record, 'errorMessage', 'error_message')),
    campaign_name: toText(pick(campaignRecord, 'name')),
    campaign_channel: toText(pick(campaignRecord, 'channel')),
    customer_name: toText(pick(customerRecord, 'name')),
    customer_email: toText(pick(customerRecord, 'email')),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    updated_at: toTimestamp(pick(record, 'updatedAt', 'updated_at')),
  };
}

/** Query string sin parámetros vacíos (el back-end valida enums y rechaza valores vacíos). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/** Ejecuta `task` sobre cada elemento con como mucho `size` peticiones en vuelo. */
export async function mapInBatches<T, R>(
  items: readonly T[],
  size: number,
  task: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let start = 0; start < items.length; start += size) {
    const batch = items.slice(start, start + size);
    results.push(...(await Promise.allSettled(batch.map(task))));
  }
  return results;
}

/**
 * GET /marketing-campaign-audience — una página de la audiencia del merchant. El back-end
 * responde `{ statusCode, message, data, paginationMeta: { page, limit, total, totalPages,
 * hasNext, hasPrev } }` y excluye las filas `deleted` salvo que se pida status=deleted.
 */
export async function listMarketingCampaignAudience(
  query: MarketingCampaignAudienceListQuery = {},
): Promise<PaginatedMarketingCampaignAudience> {
  const json = await apiRequest<unknown>(
    `${MARKETING_CAMPAIGN_AUDIENCE_PATH}${toQueryString({
      page: query.page,
      limit: query.limit,
      marketingCampaignId: query.marketingCampaignId,
      customerId: query.customerId,
      status: query.status,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load the campaign audience.',
  );

  const body = isRecord(json) ? json : {};
  const list = Array.isArray(json) ? json : Array.isArray(body.data) ? body.data : [];
  const metaSource = pick(body, 'paginationMeta', 'pagination_meta', 'meta');
  const meta = isRecord(metaSource) ? metaSource : body;
  const data = list.map(normalizeMarketingCampaignAudience);
  const limit = toNumber(pick(meta, 'limit')) || query.limit || data.length || 10;
  const total = meta.total !== undefined ? toNumber(meta.total) : data.length;
  const totalPages =
    pick(meta, 'totalPages', 'total_pages') !== undefined
      ? toNumber(pick(meta, 'totalPages', 'total_pages'))
      : Math.ceil(total / Math.max(1, limit));
  const page = toNumber(pick(meta, 'page')) || query.page || 1;

  return {
    data,
    page,
    limit,
    total,
    totalPages,
    hasNext: meta.hasNext !== undefined ? Boolean(meta.hasNext) : page < totalPages,
    hasPrev: meta.hasPrev !== undefined ? Boolean(meta.hasPrev) : page > 1,
  };
}

/**
 * Toda la audiencia del merchant: recorre todas las páginas con el tamaño máximo (100) para que
 * las métricas del header cubran el total y no solo la página visible. Orden: creación DESC.
 * Las filas repetidas entre páginas (si la tabla cambia mientras se recorre) se descartan por id.
 */
export async function listAllMarketingCampaignAudience(
  query: Omit<MarketingCampaignAudienceListQuery, 'page' | 'limit'> = {},
): Promise<MarketingCampaignAudience[]> {
  const base = { sortBy: 'createdAt' as const, sortOrder: 'DESC' as const, ...query, limit: AUDIENCE_MAX_PAGE_SIZE };
  const first = await listMarketingCampaignAudience({ ...base, page: 1 });
  const remainingPages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => i + 2);
  const rest = await mapInBatches(remainingPages, CONCURRENCY, (page) =>
    listMarketingCampaignAudience({ ...base, page }),
  );

  const rows = [...first.data];
  for (const result of rest) {
    if (result.status === 'rejected') throw result.reason;
    rows.push(...result.value.data);
  }

  const seen = new Set<number>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

type Envelope = { data?: unknown };

/** PUT /marketing-campaign-audience/:id — actualización parcial (status, errorMessage…). */
export async function updateMarketingCampaignAudience(
  id: number,
  payload: UpdateMarketingCampaignAudiencePayload,
): Promise<MarketingCampaignAudience> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_CAMPAIGN_AUDIENCE_PATH}/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Failed to update the audience entry.',
  );
  return normalizeMarketingCampaignAudience(json?.data ?? json);
}

/**
 * DELETE /marketing-campaign-audience/:id — baja lógica: el back-end pone status `deleted` y la
 * fila deja de aparecer en el listado (y en las métricas). Devuelve la fila ya dada de baja.
 */
export async function deleteMarketingCampaignAudience(id: number): Promise<MarketingCampaignAudience> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_CAMPAIGN_AUDIENCE_PATH}/${id}`,
    { method: 'DELETE' },
    'Failed to delete the audience entry.',
  );
  return normalizeMarketingCampaignAudience(json?.data ?? json);
}

async function settleBulk(
  rows: readonly MarketingCampaignAudience[],
  task: (row: MarketingCampaignAudience) => Promise<unknown>,
): Promise<BulkAudienceResult> {
  const results = await mapInBatches(rows, CONCURRENCY, task);
  const outcome: BulkAudienceResult = { succeeded: [], failed: [] };
  results.forEach((result, index) => {
    const id = rows[index].id;
    if (result.status === 'fulfilled') {
      outcome.succeeded.push(id);
    } else {
      const reason: unknown = result.reason;
      outcome.failed.push({ id, message: reason instanceof Error ? reason.message : String(reason) });
    }
  });
  return outcome;
}

/**
 * RETRY FAILED DISPATCHES (Historia 15). No hay endpoint de reintento: se construye sobre
 * PUT /marketing-campaign-audience/:id devolviendo cada fila a la cola (status `pending`) y
 * borrando su mensaje de error (`errorMessage: null`), para que el despachador la vuelva a enviar.
 */
export function retryAudienceDispatches(rows: readonly MarketingCampaignAudience[]): Promise<BulkAudienceResult> {
  return settleBulk(rows, (row) => updateMarketingCampaignAudience(row.id, { status: 'pending', errorMessage: null }));
}

/** CLEAR BOUNCED (Historia 15): baja lógica de cada fila con DELETE /marketing-campaign-audience/:id. */
export function deleteAudienceRows(rows: readonly MarketingCampaignAudience[]): Promise<BulkAudienceResult> {
  return settleBulk(rows, (row) => deleteMarketingCampaignAudience(row.id));
}

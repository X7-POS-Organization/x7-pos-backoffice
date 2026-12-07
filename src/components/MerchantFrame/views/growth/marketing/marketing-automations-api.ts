import { apiRequest } from '@/shared/api/http';
import type {
  CreateMarketingAutomationPayload,
  MarketingAutomation,
  MarketingAutomationAction,
  MarketingAutomationListQuery,
  MarketingAutomationStatus,
  MarketingAutomationTrigger,
  PaginatedMarketingAutomations,
  UpdateMarketingAutomationPayload,
} from './marketing-automations-types';

const BASE = '/marketing-automations';

/** Máximo de `limit` que acepta GET /marketing-automations. */
export const MARKETING_AUTOMATIONS_MAX_LIMIT = 100;

type Envelope<T> = { data: T };

/** Registro tal como puede llegar: camelCase (formatter del back-end) o snake_case. */
type RawMarketingAutomation = Partial<{
  id: number | string;
  merchant_id: number | string;
  merchantId: number | string;
  merchant: { id?: number | string | null } | null;
  name: string;
  trigger: string;
  action: string;
  action_payload: string | null;
  actionPayload: string | null;
  active: boolean | string;
  status: string;
  created_at: string;
  createdAt: string;
  updated_at: string;
  updatedAt: string;
}>;

type PaginationMeta = Partial<{
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}>;

type RawPaginatedResponse = PaginationMeta & {
  data?: RawMarketingAutomation[];
  paginationMeta?: PaginationMeta;
  meta?: PaginationMeta;
};

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Normaliza una automatización a los campos de la Historia 10 (snake_case). Los bigint de
 * Postgres (id, merchant_id) pueden llegar como string: siempre a number.
 */
export function normalizeMarketingAutomation(raw: RawMarketingAutomation): MarketingAutomation {
  const status = String(raw.status ?? 'active').toLowerCase() as MarketingAutomationStatus;
  return {
    id: toNumber(raw.id),
    merchant_id: toNumber(raw.merchant_id ?? raw.merchantId ?? raw.merchant?.id),
    name: raw.name ?? '',
    trigger: String(raw.trigger ?? '') as MarketingAutomationTrigger,
    action: String(raw.action ?? '') as MarketingAutomationAction,
    action_payload: raw.action_payload ?? raw.actionPayload ?? null,
    active: raw.active === true || raw.active === 'true',
    status,
    created_at: raw.created_at ?? raw.createdAt ?? '',
    updated_at: raw.updated_at ?? raw.updatedAt ?? '',
  };
}

/** Query string sin parámetros vacíos (el back-end valida los enums y rechaza valores vacíos). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/**
 * GET /marketing-automations — listado paginado del merchant (el back-end excluye las
 * automatizaciones con status deleted). Filtros: name (parcial), trigger y action.
 */
export async function listMarketingAutomations(
  query: MarketingAutomationListQuery = {},
): Promise<PaginatedMarketingAutomations> {
  const json = await apiRequest<RawPaginatedResponse>(
    `${BASE}${toQueryString({
      page: query.page,
      limit: query.limit,
      name: query.name?.trim(),
      trigger: query.trigger,
      action: query.action,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load marketing automations.',
  );
  const meta: PaginationMeta = json?.paginationMeta ?? json?.meta ?? json ?? {};
  const data = (json?.data ?? []).map(normalizeMarketingAutomation);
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

/** Tope de páginas de listAllMarketingAutomations (100 × 50 = 5000 automatizaciones). */
const MAX_PAGES = 50;

/**
 * Todas las automatizaciones del merchant (no borradas), recorriendo GET /marketing-automations
 * con el límite máximo (100) hasta la última página. Ordenadas por ID y sin duplicados aunque el
 * listado cambie entre páginas. Lo usan las acciones del Quick Launch (Historia 9).
 */
export async function listAllMarketingAutomations(): Promise<MarketingAutomation[]> {
  const byId = new Map<number, MarketingAutomation>();
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await listMarketingAutomations({
      page,
      limit: MARKETING_AUTOMATIONS_MAX_LIMIT,
      sortBy: 'createdAt',
      sortOrder: 'ASC',
    });
    for (const automation of result.data) byId.set(automation.id, automation);
    if (!result.hasNext || result.data.length === 0) break;
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

/** POST /marketing-automations — alta de una automatización del merchant autenticado. */
export async function createMarketingAutomation(
  payload: CreateMarketingAutomationPayload,
): Promise<MarketingAutomation> {
  const json = await apiRequest<Envelope<RawMarketingAutomation>>(
    BASE,
    { method: 'POST', body: JSON.stringify(payload) },
    'Failed to create the marketing automation.',
  );
  return normalizeMarketingAutomation(json.data);
}

/** PUT /marketing-automations/:id — actualización parcial (name, trigger, action, actionPayload, active). */
export async function updateMarketingAutomation(
  id: number,
  payload: UpdateMarketingAutomationPayload,
): Promise<MarketingAutomation> {
  const json = await apiRequest<Envelope<RawMarketingAutomation>>(
    `${BASE}/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Failed to update the marketing automation.',
  );
  return normalizeMarketingAutomation(json.data);
}

/** Interruptor `active` (PUT con solo ese campo): true = en ejecución, false = pausada. */
export async function setMarketingAutomationActive(id: number, active: boolean): Promise<MarketingAutomation> {
  const json = await apiRequest<Envelope<RawMarketingAutomation>>(
    `${BASE}/${id}`,
    { method: 'PUT', body: JSON.stringify({ active }) },
    active ? 'Failed to activate the marketing automation.' : 'Failed to pause the marketing automation.',
  );
  return normalizeMarketingAutomation(json.data);
}

/** DELETE /marketing-automations/:id — baja lógica: el back-end devuelve el registro con status deleted. */
export async function deleteMarketingAutomation(id: number): Promise<MarketingAutomation> {
  const json = await apiRequest<Envelope<RawMarketingAutomation>>(
    `${BASE}/${id}`,
    { method: 'DELETE' },
    'Failed to delete the marketing automation.',
  );
  return normalizeMarketingAutomation(json.data);
}

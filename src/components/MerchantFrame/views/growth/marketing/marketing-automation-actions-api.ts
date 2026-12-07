import { apiRequest } from '@/shared/api/http';
import type {
  CreateMarketingAutomationActionPayload,
  MarketingAutomationAction,
  MarketingAutomationActionType,
  MarketingAutomationOption,
} from './marketing-automation-actions-types';

// Cliente de /marketing-automation-actions (NestJS, prefijo global /api). Contrato real:
// - GET    /marketing-automation-actions?page&limit(≤100)&automationId&actionType&targetId&createdDate&sortBy&sortOrder
//          → { statusCode, message, data: [...], paginationMeta: { page, limit, total, totalPages, hasNext, hasPrev } }.
//          El listado excluye SIEMPRE las acciones borradas (status = deleted) y no admite un
//          filtro de estado (ValidationPipe con forbidNonWhitelisted: un ?status= responde 400).
// - POST   /marketing-automation-actions  (CreateMarketingAutomationActionDto, camelCase) → { data }.
// - DELETE /marketing-automation-actions/:id → baja lógica; responde la acción con status = deleted.
// Las columnas bigint (id, automation_id, target_id) pueden llegar como string desde Postgres.

const BASE = '/marketing-automation-actions';
const AUTOMATIONS_BASE = '/marketing-automations';

/** Máximo de filas por página que acepta el back-end (@Max(100)). */
export const MAX_PAGE_SIZE = 100;
/** Tope de páginas al cargar el conjunto completo (100 × 100 = 10.000 acciones). */
const MAX_PAGES = 100;

type RawRecord = Record<string, unknown>;

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface PageResult<T> extends PaginationMeta {
  data: T[];
}

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Primer valor definido entre las claves dadas (acepta camelCase y snake_case). */
function pick(raw: RawRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined) return raw[key];
  }
  return undefined;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Respuesta del back-end (camelCase) o fila ya en snake_case → MarketingAutomationAction. */
export function normalizeMarketingAutomationAction(input: unknown): MarketingAutomationAction {
  const raw = isRecord(input) ? input : {};
  const automation = isRecord(raw.automation) ? raw.automation : null;
  const actionType = String(pick(raw, 'actionType', 'action_type') ?? '');
  const payload = pick(raw, 'payload');
  const createdAt = pick(raw, 'createdAt', 'created_at');
  const automationName = pick(raw, 'automationName', 'automation_name') ?? automation?.name;
  return {
    id: toNumber(raw.id),
    automation_id: toNumber(pick(raw, 'automationId', 'automation_id') ?? automation?.id),
    automation_name: typeof automationName === 'string' && automationName ? automationName : null,
    sequence: toNumber(raw.sequence),
    // Un tipo fuera del enum se conserva tal cual (la etiqueta lo humaniza).
    action_type: actionType as MarketingAutomationActionType,
    target_id: toNullableNumber(pick(raw, 'targetId', 'target_id')),
    payload:
      payload === null || payload === undefined
        ? null
        : typeof payload === 'string'
          ? payload
          : JSON.stringify(payload),
    delay_seconds: toNullableNumber(pick(raw, 'delaySeconds', 'delay_seconds')),
    status: String(raw.status ?? 'active').toLowerCase() === 'deleted' ? 'deleted' : 'active',
    created_at: createdAt === null || createdAt === undefined ? null : String(createdAt),
  };
}

/** Query string sin parámetros vacíos (el back-end rechaza propiedades desconocidas o vacías). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/** paginationMeta del back-end (o page/total en la raíz, por tolerancia). */
function readPagination(json: unknown, page: number, limit: number, rows: number): PaginationMeta {
  const root = isRecord(json) ? json : {};
  const meta = isRecord(root.paginationMeta) ? root.paginationMeta : root;
  const total = toNumber(meta.total, rows);
  const resolvedLimit = toNumber(meta.limit, limit) || limit;
  return {
    page: toNumber(meta.page, page) || page,
    limit: resolvedLimit,
    total,
    totalPages: toNumber(meta.totalPages, Math.ceil(total / resolvedLimit)),
  };
}

function readRows(json: unknown): unknown[] {
  const root = isRecord(json) ? json : {};
  return Array.isArray(root.data) ? root.data : [];
}

/** Recorre todas las páginas (limit 100) de un listado paginado y devuelve las filas sin repetir. */
async function loadAllPages<T extends { id: number }>(
  loadPage: (page: number) => Promise<PageResult<T>>,
): Promise<T[]> {
  const first = await loadPage(1);
  const pages = Math.min(Math.max(first.totalPages, 1), MAX_PAGES);
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => loadPage(i + 2)));
  const byId = new Map<number, T>();
  for (const row of [first, ...rest].flatMap((result) => result.data)) byId.set(row.id, row);
  return [...byId.values()];
}

export interface MarketingAutomationActionsPageQuery {
  page?: number;
  limit?: number;
  automationId?: number;
  actionType?: MarketingAutomationActionType;
}

/** GET /marketing-automation-actions — una página, ordenada por sequence ascendente. */
export async function listMarketingAutomationActionsPage(
  query: MarketingAutomationActionsPageQuery = {},
): Promise<PageResult<MarketingAutomationAction>> {
  const page = query.page ?? 1;
  const limit = Math.min(query.limit ?? MAX_PAGE_SIZE, MAX_PAGE_SIZE);
  const json = await apiRequest<unknown>(
    `${BASE}${toQueryString({
      page,
      limit,
      automationId: query.automationId,
      actionType: query.actionType,
      sortBy: 'sequence',
      sortOrder: 'ASC',
    })}`,
    { method: 'GET' },
    'Failed to load the automation actions.',
  );
  const rows = readRows(json).map(normalizeMarketingAutomationAction);
  return { data: rows, ...readPagination(json, page, limit, rows.length) };
}

/**
 * Todas las acciones activas del merchant (todas las páginas de 100). El header calcula sus
 * métricas sobre este conjunto completo, no solo sobre la página visible del grid.
 */
export function listAllMarketingAutomationActions(): Promise<MarketingAutomationAction[]> {
  return loadAllPages((page) => listMarketingAutomationActionsPage({ page, limit: MAX_PAGE_SIZE }));
}

/** POST /marketing-automation-actions */
export async function createMarketingAutomationAction(
  payload: CreateMarketingAutomationActionPayload,
): Promise<MarketingAutomationAction> {
  const json = await apiRequest<{ data?: unknown }>(
    BASE,
    { method: 'POST', body: JSON.stringify(payload) },
    'Failed to create the automation action.',
  );
  return normalizeMarketingAutomationAction(json?.data);
}

/**
 * DELETE /marketing-automation-actions/:id — baja lógica: el back-end pone status = deleted y
 * devuelve la acción (null si la respuesta llegara sin cuerpo). Desde entonces el listado ya
 * no la incluye.
 */
export async function deleteMarketingAutomationAction(id: number): Promise<MarketingAutomationAction | null> {
  const json = await apiRequest<{ data?: unknown }>(
    `${BASE}/${id}`,
    { method: 'DELETE' },
    'Failed to delete the automation action.',
  );
  return isRecord(json?.data) ? normalizeMarketingAutomationAction(json.data) : null;
}

function normalizeAutomationOption(input: unknown): MarketingAutomationOption {
  const raw = isRecord(input) ? input : {};
  const trigger = raw.trigger;
  return {
    id: toNumber(raw.id),
    name: typeof raw.name === 'string' && raw.name ? raw.name : `Automation #${toNumber(raw.id)}`,
    trigger: typeof trigger === 'string' && trigger ? trigger : null,
    active: raw.active === undefined ? true : Boolean(raw.active),
  };
}

/**
 * GET /marketing-automations (solo lectura, todas las páginas): automatizaciones no borradas
 * del merchant para el selector del alta. El back-end exige que la automatización exista, sea
 * del merchant y no esté borrada.
 */
export function listAllMarketingAutomations(): Promise<MarketingAutomationOption[]> {
  return loadAllPages(async (page) => {
    const json = await apiRequest<unknown>(
      `${AUTOMATIONS_BASE}${toQueryString({ page, limit: MAX_PAGE_SIZE, sortBy: 'name', sortOrder: 'ASC' })}`,
      { method: 'GET' },
      'Failed to load the automations.',
    );
    const rows = readRows(json).map(normalizeAutomationOption);
    return { data: rows, ...readPagination(json, page, MAX_PAGE_SIZE, rows.length) };
  });
}

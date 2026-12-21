import {
  apiRequest,
  unwrapItem,
  unwrapList,
  type MaybeEnvelopedItem,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  normalizeOrderTax,
  roundRate,
  type OrderTaxLookupMaps,
} from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import type {
  CreateOrderTaxPayload,
  MerchantTaxRulePreset,
  OrderTaxCatalogOptions,
  OrderTaxesPage,
  OrderTaxesPaginationMeta,
  OrderTaxesQuery,
  OrderTaxOrderRef,
  PosOrderTax,
  RawPosOrderTax,
  UpdateOrderTaxPayload,
} from '@/modules/restaurant-operations/pos/types/order-taxes';

interface OrderTaxesEnvelope {
  data?: RawPosOrderTax[];
  items?: RawPosOrderTax[];
  paginationMeta?: Partial<OrderTaxesPaginationMeta>;
  meta?: Partial<OrderTaxesPaginationMeta>;
}

const BASE = '/order-taxes';
const FALLBACK = '/order-tax';

async function requestWithFallback<T>(
  suffix: string,
  init: RequestInit,
  fallbackMessage: string,
): Promise<T> {
  try {
    return await apiRequest<T>(`${BASE}${suffix}`, init, fallbackMessage);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return apiRequest<T>(`${FALLBACK}${suffix}`, init, fallbackMessage);
    }
    throw err;
  }
}

/** Lists applied order tax records (`GET /order-taxes`). */
export async function listOrderTaxes(
  query: OrderTaxesQuery = {},
  lookups?: OrderTaxLookupMaps,
): Promise<OrderTaxesPage> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 50));
  if (query.orderId) params.set('orderId', String(query.orderId));
  if (query.name) params.set('name', query.name);

  const json = await requestWithFallback<OrderTaxesEnvelope | RawPosOrderTax[]>(
    `?${params.toString()}`,
    { method: 'GET' },
    'Failed to load order taxes. Please verify the backend connection.',
  );

  const rawRows = Array.isArray(json) ? json : unwrapList(json);
  const data = rawRows.map((row) => normalizeOrderTax(row, lookups));

  const rawMeta = !Array.isArray(json) ? (json?.paginationMeta ?? json?.meta) : undefined;
  const limit = Number(rawMeta?.limit ?? query.limit ?? 50);
  const total = Number(rawMeta?.total ?? data.length);
  const page = Number(rawMeta?.page ?? query.page ?? 1);
  const totalPages = Math.max(
    1,
    Number(rawMeta?.totalPages ?? Math.ceil(total / Math.max(1, limit))),
  );

  return {
    data,
    paginationMeta: { page, limit, total, totalPages },
  };
}

/**
 * Builds the whitelisted `POST /order-taxes` body accepted by NestJS `CreateOrderTaxDto`
 * (`forbidNonWhitelisted: true`): omits UI-only `rateType`.
 */
function buildCreateOrderTaxBody(payload: CreateOrderTaxPayload): Record<string, unknown> {
  return {
    orderId: payload.orderId,
    name: payload.name,
    rate: payload.rate,
    amount: payload.amount,
  };
}

/** Builds a whitelisted `PUT/PATCH /order-taxes/:id` body omitting UI-only `rateType`. */
function buildUpdateOrderTaxBody(payload: UpdateOrderTaxPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (payload.orderId != null && payload.orderId > 0) body.orderId = payload.orderId;
  if (payload.name !== undefined) body.name = payload.name;
  if (payload.rate !== undefined && Number.isFinite(payload.rate)) body.rate = payload.rate;
  if (payload.amount !== undefined && Number.isFinite(payload.amount)) body.amount = payload.amount;
  return body;
}

/** Applies a new tax entry to a parent order (`POST /order-taxes`). */
export async function createOrderTax(
  payload: CreateOrderTaxPayload,
  lookups?: OrderTaxLookupMaps,
): Promise<PosOrderTax> {
  const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderTax>>(
    '',
    { method: 'POST', body: JSON.stringify(buildCreateOrderTaxBody(payload)) },
    'Failed to apply tax to order.',
  );
  return normalizeOrderTax(unwrapItem(json), lookups);
}

/** Updates an applied order tax entry (`PUT` with `PATCH` fallback). */
export async function updateOrderTax(
  id: number,
  payload: UpdateOrderTaxPayload,
  lookups?: OrderTaxLookupMaps,
): Promise<PosOrderTax> {
  const serialized = JSON.stringify(buildUpdateOrderTaxBody(payload));
  try {
    const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderTax>>(
      `/${id}`,
      { method: 'PUT', body: serialized },
      `Failed to update order tax #${id}.`,
    );
    return normalizeOrderTax(unwrapItem(json), lookups);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderTax>>(
        `/${id}`,
        { method: 'PATCH', body: serialized },
        `Failed to update order tax #${id}.`,
      );
      return normalizeOrderTax(unwrapItem(json), lookups);
    }
    throw err;
  }
}

/** Removes an applied tax entry (`DELETE /order-taxes/:id`). */
export function deleteOrderTax(id: number): Promise<void> {
  return requestWithFallback<void>(
    `/${id}`,
    { method: 'DELETE' },
    `Failed to remove order tax #${id}.`,
  );
}

async function fetchOptionalList<T>(path: string): Promise<T[]> {
  try {
    const json = await apiRequest<MaybeEnvelopedList<T>>(path, { method: 'GET' }, '');
    return unwrapList(json);
  } catch {
    return [];
  }
}

/**
 * Loads active Orders and Merchant Tax Rules presets in parallel for relational binding
 * (`order_id`) and fiscal rule auto-fill.
 */
export async function loadOrderTaxCatalogs(): Promise<OrderTaxCatalogOptions> {
  const [rawOrders, rawRules] = await Promise.all([
    fetchOptionalList<Record<string, unknown>>('/orders?limit=100&status=active'),
    fetchOptionalList<Record<string, unknown>>('/merchant-tax-rule?limit=100'),
  ]);

  const orders: OrderTaxOrderRef[] = rawOrders
    .filter((o) => String(o.status ?? 'active').toLowerCase() !== 'deleted')
    .map((o) => {
      const id = Number(o.id);
      return {
        id,
        orderNumber: String(o.orderNumber ?? o.order_number ?? String(id).padStart(4, '0')),
        subtotal: roundMoney(o.subtotal ?? 0),
        taxTotal: roundMoney(o.taxTotal ?? o.tax_total ?? 0),
        total: roundMoney(o.total ?? 0),
        businessStatus:
          o.businessStatus != null
            ? String(o.businessStatus)
            : o.status != null
            ? String(o.status)
            : null,
        type: o.type != null ? String(o.type) : null,
        logicalStatus: 'active' as const,
      };
    })
    .filter((o) => Number.isInteger(o.id) && o.id > 0);

  const taxRules: MerchantTaxRulePreset[] = rawRules
    .filter((r) => r.isActive !== false && String(r.status ?? 'active').toLowerCase() !== 'deleted')
    .map((r) => {
      const rawType = String(r.taxType ?? r.tax_type ?? 'percentage').toLowerCase();
      const taxType: MerchantTaxRulePreset['taxType'] =
        rawType === 'fixed' ? 'fixed' : rawType === 'compound' ? 'compound' : 'percentage';
      return {
        id: Number(r.id),
        name: String(r.name ?? `Tax Rule #${r.id}`),
        taxType,
        rate: roundRate(r.rate ?? 0),
        isActive: r.isActive !== false,
      };
    })
    .filter((r) => Number.isInteger(r.id) && r.id > 0);

  return { orders, taxRules };
}

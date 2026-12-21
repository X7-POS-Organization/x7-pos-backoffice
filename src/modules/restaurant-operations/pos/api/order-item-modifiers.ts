import {
  apiRequest,
  unwrapItem,
  unwrapList,
  type MaybeEnvelopedItem,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import { computeOrderItemTotals } from '@/modules/restaurant-operations/pos/lib/order-items-format';
import {
  normalizeOrderItemModifier,
  type OrderItemModifierLookupMaps,
} from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import type {
  CreateOrderItemModifierPayload,
  ModifierCatalogRef,
  OrderItemModifierCatalogOptions,
  OrderItemModifierParentRef,
  OrderItemModifiersPage,
  OrderItemModifiersPaginationMeta,
  OrderItemModifiersQuery,
  PosOrderItemModifier,
  RawPosOrderItemModifier,
  UpdateOrderItemModifierPayload,
} from '@/modules/restaurant-operations/pos/types/order-item-modifiers';

interface OrderItemModifiersEnvelope {
  data?: RawPosOrderItemModifier[];
  items?: RawPosOrderItemModifier[];
  paginationMeta?: Partial<OrderItemModifiersPaginationMeta>;
  meta?: Partial<OrderItemModifiersPaginationMeta>;
}

const BASE = '/order-item-modifiers';
const FALLBACK = '/order-item-modifier';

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

/** Lists modifier attachments (`GET /order-item-modifiers`). */
export async function listOrderItemModifiers(
  query: OrderItemModifiersQuery = {},
  lookups?: OrderItemModifierLookupMaps,
): Promise<OrderItemModifiersPage> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 50));
  if (query.orderItemId) params.set('orderItemId', String(query.orderItemId));
  if (query.modifierId) params.set('modifierId', String(query.modifierId));

  const json = await requestWithFallback<OrderItemModifiersEnvelope | RawPosOrderItemModifier[]>(
    `?${params.toString()}`,
    { method: 'GET' },
    'Failed to load order item modifiers. Please verify the backend connection.',
  );

  const rawRows = Array.isArray(json) ? json : unwrapList(json);
  const data = rawRows.map((row) => normalizeOrderItemModifier(row, lookups));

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

/** Attaches a modifier to an order item (`POST /order-item-modifiers`). */
export async function createOrderItemModifier(
  payload: CreateOrderItemModifierPayload,
  lookups?: OrderItemModifierLookupMaps,
): Promise<PosOrderItemModifier> {
  const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderItemModifier>>(
    '',
    { method: 'POST', body: JSON.stringify(payload) },
    'Failed to attach modifier to order item.',
  );
  return normalizeOrderItemModifier(unwrapItem(json), lookups);
}

/** Updates an attached modifier or its surcharge price (`PUT` with `PATCH` fallback). */
export async function updateOrderItemModifier(
  id: number,
  payload: UpdateOrderItemModifierPayload,
  lookups?: OrderItemModifierLookupMaps,
): Promise<PosOrderItemModifier> {
  try {
    const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderItemModifier>>(
      `/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      `Failed to update modifier attachment #${id}.`,
    );
    return normalizeOrderItemModifier(unwrapItem(json), lookups);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderItemModifier>>(
        `/${id}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        `Failed to update modifier attachment #${id}.`,
      );
      return normalizeOrderItemModifier(unwrapItem(json), lookups);
    }
    throw err;
  }
}

/** Detaches/deletes a modifier record (`DELETE /order-item-modifiers/:id`). */
export function deleteOrderItemModifier(id: number): Promise<void> {
  return requestWithFallback<void>(
    `/${id}`,
    { method: 'DELETE' },
    `Failed to remove modifier attachment #${id}.`,
  );
}

async function fetchOptionalList<T>(paths: string | string[]): Promise<T[]> {
  const candidates = Array.isArray(paths) ? paths : [paths];
  for (const path of candidates) {
    try {
      const json = await apiRequest<MaybeEnvelopedList<T>>(path, { method: 'GET' }, '');
      return unwrapList(json);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        continue;
      }
      return [];
    }
  }
  return [];
}

/**
 * Loads active OrderItems and Modifier catalog options in parallel for relational binding
 * (`order_item_id`, `modifier_id`) and price surcharge auto-population.
 */
export async function loadOrderItemModifierCatalogs(): Promise<OrderItemModifierCatalogOptions> {
  const [rawOrderItems, rawModifiers, rawProducts] = await Promise.all([
    fetchOptionalList<Record<string, unknown>>([
      '/order-item?limit=100&status=active',
      '/order-items?limit=100&status=active',
    ]),
    fetchOptionalList<Record<string, unknown>>('/modifiers?limit=100'),
    fetchOptionalList<Record<string, unknown>>('/products?limit=100'),
  ]);

  const productNames = new Map<number, string>();
  for (const p of rawProducts) {
    const pid = Number(p.id);
    if (Number.isInteger(pid) && pid > 0) {
      productNames.set(pid, String(p.name ?? `Product #${pid}`));
    }
  }

  const orderItems: OrderItemModifierParentRef[] = rawOrderItems
    .filter((oi) => String(oi.status ?? 'active').toLowerCase() !== 'deleted')
    .map((oi) => {
      const id = Number(oi.id);
      const orderObj = oi.order as { id?: number; orderNumber?: string; order_number?: string } | null | undefined;
      const productObj = oi.product as { id?: number; name?: string } | null | undefined;
      const variantObj = oi.variant as { id?: number; name?: string } | null | undefined;
      const orderId = Number(oi.orderId ?? oi.order_id ?? orderObj?.id ?? 0);
      const productId = Number(oi.productId ?? oi.product_id ?? productObj?.id ?? 0);
      const quantity = Math.max(1, Math.round(Number(oi.quantity ?? 1) || 1));
      const unitPrice = roundMoney(oi.price ?? oi.unitPrice ?? oi.unit_price ?? 0);
      const discount = roundMoney(oi.discount ?? 0);
      const computed = computeOrderItemTotals({ quantity, price: unitPrice, discount });
      const rawTotal = oi.totalPrice ?? oi.total_price;
      const baseTotalPrice =
        rawTotal !== null && rawTotal !== undefined && rawTotal !== ''
          ? roundMoney(rawTotal)
          : computed.totalPrice;

      return {
        id,
        orderId,
        orderNumber:
          orderObj?.orderNumber ??
          orderObj?.order_number ??
          (orderId > 0 ? String(orderId).padStart(4, '0') : null),
        productId,
        productName:
          productObj?.name ?? productNames.get(productId) ?? `Product #${productId || id}`,
        variantName: variantObj?.name ?? null,
        quantity,
        unitPrice,
        discount,
        baseTotalPrice,
        status: 'active' as const,
      };
    })
    .filter((oi) => Number.isInteger(oi.id) && oi.id > 0);

  const modifiers: ModifierCatalogRef[] = rawModifiers
    .filter((m) => m.isActive !== false && String(m.status ?? 'active').toLowerCase() !== 'deleted')
    .map((m) => {
      const id = Number(m.id);
      const prodObj = m.product as { id?: number; name?: string } | null | undefined;
      const rawProdId = m.productId ?? m.product_id ?? prodObj?.id ?? null;
      const productId = rawProdId != null && Number(rawProdId) > 0 ? Number(rawProdId) : null;
      return {
        id,
        name: String(m.name ?? `Modifier #${id}`),
        priceDelta: roundMoney(m.priceDelta ?? m.price_delta ?? m.price ?? 0),
        isActive: m.isActive !== false,
        productId,
        productName: prodObj?.name ?? (productId ? productNames.get(productId) ?? null : null),
      };
    })
    .filter((m) => Number.isInteger(m.id) && m.id > 0);

  return { orderItems, modifiers };
}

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
  normalizeOrderItem,
  type OrderItemLookupMaps,
} from '@/modules/restaurant-operations/pos/lib/order-items-format';
import type {
  CreateOrderItemPayload,
  OrderItemCatalogOptions,
  OrderItemOrderRef,
  OrderItemProductRef,
  OrderItemsPage,
  OrderItemsPaginationMeta,
  OrderItemsQuery,
  OrderItemVariantRef,
  PosOrderItem,
  RawPosOrderItem,
  UpdateOrderItemPayload,
} from '@/modules/restaurant-operations/pos/types/order-items';

interface OrderItemsEnvelope {
  data?: RawPosOrderItem[];
  items?: RawPosOrderItem[];
  paginationMeta?: Partial<OrderItemsPaginationMeta>;
  meta?: Partial<OrderItemsPaginationMeta>;
}

const ORDER_ITEMS_BASE = '/order-item';
const ORDER_ITEMS_FALLBACK = '/order-items';

async function requestWithPluralFallback<T>(
  suffix: string,
  init: RequestInit,
  fallbackMessage: string,
): Promise<T> {
  try {
    return await apiRequest<T>(`${ORDER_ITEMS_BASE}${suffix}`, init, fallbackMessage);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return apiRequest<T>(`${ORDER_ITEMS_FALLBACK}${suffix}`, init, fallbackMessage);
    }
    throw err;
  }
}

/** Lists POS order line items (`GET /order-item`). */
export async function listOrderItems(
  query: OrderItemsQuery = {},
  lookups?: OrderItemLookupMaps,
): Promise<OrderItemsPage> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 50));
  if (query.status) params.set('status', query.status);
  if (query.orderId) params.set('orderId', String(query.orderId));
  if (query.productId) params.set('productId', String(query.productId));
  if (query.kitchenStatus) {
    params.set('kitchenStatus', toBackendKitchenStatus(query.kitchenStatus));
  }

  const json = await requestWithPluralFallback<OrderItemsEnvelope | RawPosOrderItem[]>(
    `?${params.toString()}`,
    { method: 'GET' },
    'Failed to load order line items. Please verify the backend connection.',
  );

  const rawRows = Array.isArray(json) ? json : unwrapList(json);
  const data = rawRows.map((row) => normalizeOrderItem(row, lookups));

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

let cachedCancelKitchenStatus = 'canceled';

function toBackendKitchenStatus(status: string, cancelOverride?: string): string {
  if (status === 'preparing') return 'in_preparation';
  if (status === 'cancelled' || status === 'canceled') {
    return cancelOverride ?? cachedCancelKitchenStatus;
  }
  return status;
}

/** Parses `must be one of the following values: a, b, c` from NestJS ValidationPipe errors. */
function findMatchingCancelEnum(errorMessage: string, alreadyTried: string): string | null {
  const match = errorMessage.match(/must be one of the following values:\s*([^.;\n]+)/i);
  if (!match) return null;
  const allowed = match[1]
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  const cancelCandidates = ['canceled', 'cancelled', 'voided', 'void', 'CANCELED', 'CANCELLED', 'VOIDED'];
  for (const candidate of cancelCandidates) {
    const found = allowed.find((v) => v.toLowerCase() === candidate.toLowerCase());
    if (found && found !== alreadyTried) {
      return found;
    }
  }
  return null;
}

/**
 * Builds the whitelisted `POST /order-item` body accepted by NestJS `CreateOrderItemDto`
 * (`forbidNonWhitelisted: true`): omits server-computed `totalPrice` and `tax`, and null `variantId`.
 */
function buildCreateOrderItemBody(
  payload: CreateOrderItemPayload,
  cancelOverride?: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    orderId: payload.orderId,
    productId: payload.productId,
    quantity: payload.quantity,
    price: payload.price,
  };
  if (payload.variantId != null && Number.isInteger(payload.variantId) && payload.variantId > 0) {
    body.variantId = payload.variantId;
  }
  if (payload.discount != null && Number.isFinite(payload.discount)) {
    body.discount = payload.discount;
  }
  if (payload.kitchenStatus) {
    body.kitchenStatus = toBackendKitchenStatus(payload.kitchenStatus, cancelOverride);
  }
  if (payload.notes?.trim()) body.notes = payload.notes.trim();
  return body;
}

/** Builds a whitelisted `PUT/PATCH /order-item/:id` body omitting server-computed `totalPrice` and `tax`. */
function buildUpdateOrderItemBody(
  payload: UpdateOrderItemPayload,
  cancelOverride?: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (payload.orderId != null && payload.orderId > 0) body.orderId = payload.orderId;
  if (payload.productId != null && payload.productId > 0) body.productId = payload.productId;
  if (payload.variantId != null && payload.variantId > 0) body.variantId = payload.variantId;
  if (payload.quantity != null && Number.isFinite(payload.quantity)) body.quantity = payload.quantity;
  if (payload.price != null && Number.isFinite(payload.price)) body.price = payload.price;
  if (payload.discount != null && Number.isFinite(payload.discount)) body.discount = payload.discount;
  if (payload.kitchenStatus) {
    body.kitchenStatus = toBackendKitchenStatus(payload.kitchenStatus, cancelOverride);
  }
  if (payload.notes !== undefined && payload.notes !== null) body.notes = payload.notes;
  return body;
}

/** Creates a new order line item (`POST /order-item`). */
export async function createOrderItem(
  payload: CreateOrderItemPayload,
  lookups?: OrderItemLookupMaps,
): Promise<PosOrderItem> {
  const body = buildCreateOrderItemBody(payload);
  try {
    const json = await requestWithPluralFallback<MaybeEnvelopedItem<RawPosOrderItem>>(
      '',
      { method: 'POST', body: JSON.stringify(body) },
      'Failed to add line item to order.',
    );
    return normalizeOrderItem(unwrapItem(json), lookups);
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status === 400 &&
      payload.kitchenStatus === 'cancelled'
    ) {
      const alt = findMatchingCancelEnum(err.message, String(body.kitchenStatus ?? ''));
      if (alt) {
        cachedCancelKitchenStatus = alt;
        const retryJson = await requestWithPluralFallback<MaybeEnvelopedItem<RawPosOrderItem>>(
          '',
          { method: 'POST', body: JSON.stringify(buildCreateOrderItemBody(payload, alt)) },
          'Failed to add line item to order.',
        );
        return normalizeOrderItem(unwrapItem(retryJson), lookups);
      }
    }
    throw err;
  }
}

async function sendUpdateOrderItemRequest(
  id: number,
  serialized: string,
): Promise<MaybeEnvelopedItem<RawPosOrderItem>> {
  try {
    return await requestWithPluralFallback<MaybeEnvelopedItem<RawPosOrderItem>>(
      `/${id}`,
      { method: 'PUT', body: serialized },
      `Failed to update order line item #${id}.`,
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return requestWithPluralFallback<MaybeEnvelopedItem<RawPosOrderItem>>(
        `/${id}`,
        { method: 'PATCH', body: serialized },
        `Failed to update order line item #${id}.`,
      );
    }
    throw err;
  }
}

/** Updates an existing order line item (`PUT /order-item/:id`, with `PATCH` fallback). */
export async function updateOrderItem(
  id: number,
  payload: UpdateOrderItemPayload,
  lookups?: OrderItemLookupMaps,
): Promise<PosOrderItem> {
  const body = buildUpdateOrderItemBody(payload);
  try {
    const json = await sendUpdateOrderItemRequest(id, JSON.stringify(body));
    return normalizeOrderItem(unwrapItem(json), lookups);
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status === 400 &&
      payload.kitchenStatus === 'cancelled'
    ) {
      const alt = findMatchingCancelEnum(err.message, String(body.kitchenStatus ?? ''));
      if (alt) {
        cachedCancelKitchenStatus = alt;
        const retryJson = await sendUpdateOrderItemRequest(
          id,
          JSON.stringify(buildUpdateOrderItemBody(payload, alt)),
        );
        return normalizeOrderItem(unwrapItem(retryJson), lookups);
      }
    }
    throw err;
  }
}

/** Deletes or logically removes an order line item (`DELETE /order-item/:id`). */
export function deleteOrderItem(id: number): Promise<void> {
  return requestWithPluralFallback<void>(
    `/${id}`,
    { method: 'DELETE' },
    `Failed to remove order line item #${id}.`,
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
 * Loads Order, Product, and Variant lookup catalogs in parallel for relational binding
 * (`order_id`, `product_id`, `variant_id`) and unit-price auto-fill.
 */
export async function loadOrderItemCatalogs(): Promise<OrderItemCatalogOptions> {
  const [rawOrders, rawProducts, rawVariants] = await Promise.all([
    fetchOptionalList<Record<string, unknown>>('/orders?limit=100&status=active'),
    fetchOptionalList<Record<string, unknown>>('/products?limit=100'),
    fetchOptionalList<Record<string, unknown>>('/variants?limit=100'),
  ]);

  const orders: OrderItemOrderRef[] = rawOrders
    .filter((o) => String(o.status ?? '').toLowerCase() !== 'deleted')
    .map((o) => {
      const id = Number(o.id);
      const tableObj = o.table as { number?: string | number | null } | null | undefined;
      return {
        id,
        orderNumber: String(o.orderNumber ?? o.order_number ?? String(id).padStart(4, '0')),
        type: o.type != null ? String(o.type) : null,
        businessStatus:
          o.businessStatus != null
            ? String(o.businessStatus)
            : o.status != null
            ? String(o.status)
            : null,
        tableNumber: tableObj?.number != null ? String(tableObj.number) : null,
      };
    })
    .filter((o) => Number.isInteger(o.id) && o.id > 0);

  const products: OrderItemProductRef[] = rawProducts
    .filter((p) => p.isActive !== false && String(p.status ?? '').toLowerCase() !== 'deleted')
    .map((p) => {
      const cat = p.category as { name?: string | null } | null | undefined;
      return {
        id: Number(p.id),
        name: String(p.name ?? `Product #${p.id}`),
        sku: p.sku != null ? String(p.sku) : null,
        basePrice: roundMoney(p.basePrice ?? p.base_price ?? p.price ?? 0),
        categoryName: cat?.name ?? null,
      };
    })
    .filter((p) => Number.isInteger(p.id) && p.id > 0);

  const variants: OrderItemVariantRef[] = rawVariants
    .filter((v) => v.isActive !== false && String(v.status ?? '').toLowerCase() !== 'deleted')
    .map((v) => {
      const prod = v.product as { id?: number } | null | undefined;
      const productIdRaw = v.productId ?? v.product_id ?? prod?.id ?? null;
      const productId = productIdRaw != null ? Number(productIdRaw) : null;
      return {
        id: Number(v.id),
        name: String(v.name ?? `Variant #${v.id}`),
        sku: v.sku != null ? String(v.sku) : null,
        price: roundMoney(v.price ?? 0),
        productId: productId && Number.isInteger(productId) && productId > 0 ? productId : null,
      };
    })
    .filter((v) => Number.isInteger(v.id) && v.id > 0);

  return { orders, products, variants };
}

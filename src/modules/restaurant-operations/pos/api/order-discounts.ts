import {
  apiRequest,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import {
  computeOrderFinancials,
  roundMoney,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  normalizeOrderDiscount,
  type OrderDiscountLookupMaps,
} from '@/modules/restaurant-operations/pos/lib/order-discounts-format';
import type {
  CreateOrderDiscountPayload,
  OrderDiscountCatalogOptions,
  OrderDiscountOrderRef,
  OrderDiscountsPage,
  OrderDiscountsQuery,
  OrderDiscountType,
  PosOrderDiscount,
  PromoCodeCatalogRef,
  UpdateOrderDiscountPayload,
} from '@/modules/restaurant-operations/pos/types/order-discounts';

const STORAGE_KEY = 'x7_pos_order_discounts_meta_v1';

interface StoredDiscountEntry {
  id: number;
  orderId: number;
  name: string;
  discountType: OrderDiscountType;
  value: number;
  amount: number;
  promoCode?: string | null;
  reason?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

function readStoredDiscounts(): StoredDiscountEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredDiscountEntry[]) : [];
  } catch {
    return [];
  }
}

function writeStoredDiscounts(entries: StoredDiscountEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

/** Clears cached discount breakdown metadata (used in tests). */
export function resetStoredOrderDiscounts(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function nextLocalDiscountId(entries: StoredDiscountEntry[]): number {
  const maxId = entries.reduce((max, e) => (e.id > max ? e.id : max), 1000);
  return maxId + 1;
}

function parseRawOrdersToRefs(rawOrders: Array<Record<string, unknown>>): OrderDiscountOrderRef[] {
  return rawOrders
    .filter((o) => String(o.status ?? 'active').toLowerCase() !== 'deleted')
    .map((o) => {
      const id = Number(o.id);
      const subtotal = roundMoney(o.subtotal ?? 0);
      const taxTotal = roundMoney(o.taxTotal ?? o.tax_total ?? 0);
      const discountTotal = roundMoney(o.discountTotal ?? o.discount_total ?? 0);
      const tipTotal = roundMoney(o.tipTotal ?? o.tip_total ?? 0);
      const paidTotal = roundMoney(o.paidTotal ?? o.paid_total ?? 0);
      const financials = computeOrderFinancials({
        subtotal,
        taxTotal,
        discountTotal,
        tipTotal,
        paidTotal,
      });
      return {
        id,
        orderNumber: String(o.orderNumber ?? o.order_number ?? String(id).padStart(4, '0')),
        subtotal,
        taxTotal,
        discountTotal,
        tipTotal,
        total: o.total != null && o.total !== '' ? roundMoney(o.total) : financials.total,
        paidTotal,
        balanceDue:
          o.balanceDue != null || o.balance_due != null
            ? roundMoney(o.balanceDue ?? o.balance_due)
            : financials.balanceDue,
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
}

/**
 * Lists active order discounts directly backed by the `orders` entity (`GET /orders`),
 * hydrated with itemized discount metadata (promo codes, percentage/fixed breakdown, reasons).
 *
 * The backend stores discounts directly in `orders.discount_total` (there is no separate
 * `/order-discounts` endpoint), so querying `/orders` avoids 404 errors and reflects live DB totals.
 */
export async function listOrderDiscounts(
  query: OrderDiscountsQuery = {},
  lookups?: OrderDiscountLookupMaps,
): Promise<OrderDiscountsPage> {
  const params = new URLSearchParams();
  params.set('limit', '100');
  params.set('status', 'active');
  params.set('sortBy', 'createdAt');
  params.set('sortOrder', 'DESC');

  const json = await apiRequest<MaybeEnvelopedList<Record<string, unknown>>>(
    `/orders?${params.toString()}`,
    { method: 'GET' },
    'Failed to load orders for discount management. Please check if the backend is running.',
  );

  const orders = parseRawOrdersToRefs(unwrapList(json));
  const orderMap = new Map<number, OrderDiscountOrderRef>(orders.map((o) => [o.id, o]));
  const mergedLookups: OrderDiscountLookupMaps = {
    orders: new Map([...(lookups?.orders ?? new Map()), ...orderMap]),
  };

  const stored = readStoredDiscounts();
  const storedByOrderId = new Map<number, StoredDiscountEntry[]>();
  for (const entry of stored) {
    const list = storedByOrderId.get(entry.orderId) ?? [];
    list.push(entry);
    storedByOrderId.set(entry.orderId, list);
  }

  const derived: PosOrderDiscount[] = [];

  for (const order of orders) {
    const metaList = storedByOrderId.get(order.id) ?? [];
    const metaSum = roundMoney(metaList.reduce((sum, e) => sum + roundMoney(e.amount), 0));

    if (metaList.length > 0 && Math.abs(metaSum - order.discountTotal) <= 0.01) {
      for (const entry of metaList) {
        derived.push(
          normalizeOrderDiscount(
            {
              ...entry,
              order,
            },
            mergedLookups,
          ),
        );
      }
    } else if (order.discountTotal > 0) {
      // Backend order already has a persisted discount_total (e.g. created outside this screen)
      derived.push(
        normalizeOrderDiscount(
          {
            id: order.id,
            orderId: order.id,
            name: `Order #${order.orderNumber} Discount`,
            discountType: 'fixed',
            value: order.discountTotal,
            amount: order.discountTotal,
            reason: 'Applied to order bill',
            order,
          },
          mergedLookups,
        ),
      );
    }
  }

  // Apply query filters
  let filtered = derived;
  if (query.orderId) {
    filtered = filtered.filter((d) => d.orderId === query.orderId);
  }
  if (query.discountType) {
    filtered = filtered.filter((d) => d.discountType === query.discountType);
  }

  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, query.limit ?? 20);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const pagedData = filtered.slice(start, start + limit);

  return {
    data: pagedData,
    paginationMeta: { page, limit, total, totalPages },
  };
}

/** Records a discount entry in local itemized metadata (parent order `discount_total` is synced via `syncOrderDiscountTotals`). */
export async function createOrderDiscount(
  payload: CreateOrderDiscountPayload,
  lookups?: OrderDiscountLookupMaps,
): Promise<PosOrderDiscount> {
  const existing = readStoredDiscounts();
  const now = new Date().toISOString();
  const nextEntries = [...existing];

  // If the parent order already had a persisted discount_total with no itemized metadata yet,
  // preserve it as a baseline entry so stacked discounts stay reconciled after refresh.
  const hasStoredForOrder = nextEntries.some((e) => e.orderId === payload.orderId);
  const parentOrder = lookups?.orders?.get(payload.orderId);
  if (!hasStoredForOrder && parentOrder && parentOrder.discountTotal > 0) {
    nextEntries.push({
      id: parentOrder.id,
      orderId: parentOrder.id,
      name: `Order #${parentOrder.orderNumber} Discount`,
      discountType: 'fixed',
      value: parentOrder.discountTotal,
      amount: parentOrder.discountTotal,
      promoCode: null,
      reason: 'Applied to order bill',
      createdAt: now,
      updatedAt: now,
    });
  }

  const entry: StoredDiscountEntry = {
    id: nextLocalDiscountId(nextEntries),
    orderId: payload.orderId,
    name: payload.name,
    discountType: payload.discountType,
    value: roundMoney(payload.value),
    amount: roundMoney(payload.amount),
    promoCode: payload.promoCode ?? null,
    reason: payload.reason ?? null,
    createdAt: now,
    updatedAt: now,
  };
  writeStoredDiscounts([entry, ...nextEntries]);
  return normalizeOrderDiscount(entry, lookups);
}

/** Updates an itemized discount entry in local metadata (parent order `discount_total` is synced via `syncOrderDiscountTotals`). */
export async function updateOrderDiscount(
  id: number,
  payload: UpdateOrderDiscountPayload,
  lookups?: OrderDiscountLookupMaps,
): Promise<PosOrderDiscount> {
  const existing = readStoredDiscounts();
  const now = new Date().toISOString();
  const found = existing.find((e) => e.id === id);

  let updatedEntry: StoredDiscountEntry;
  if (found) {
    updatedEntry = {
      ...found,
      orderId: payload.orderId ?? found.orderId,
      name: payload.name ?? found.name,
      discountType: payload.discountType ?? found.discountType,
      value: payload.value !== undefined ? roundMoney(payload.value) : found.value,
      amount: payload.amount !== undefined ? roundMoney(payload.amount) : found.amount,
      promoCode: payload.promoCode !== undefined ? payload.promoCode : found.promoCode,
      reason: payload.reason !== undefined ? payload.reason : found.reason,
      updatedAt: now,
    };
    writeStoredDiscounts(existing.map((e) => (e.id === id ? updatedEntry : e)));
  } else {
    // Editing a discount synthesized directly from an order's pre-existing `discount_total`
    const targetOrderId = payload.orderId ?? id;
    updatedEntry = {
      id,
      orderId: targetOrderId,
      name: payload.name ?? `Order Discount`,
      discountType: payload.discountType ?? 'fixed',
      value: roundMoney(payload.value ?? payload.amount ?? 0),
      amount: roundMoney(payload.amount ?? 0),
      promoCode: payload.promoCode ?? null,
      reason: payload.reason ?? null,
      createdAt: now,
      updatedAt: now,
    };
    writeStoredDiscounts([updatedEntry, ...existing]);
  }

  return normalizeOrderDiscount(updatedEntry, lookups);
}

/** Removes an itemized discount entry from local metadata (parent order `discount_total` is synced via `syncOrderDiscountTotals`). */
export async function deleteOrderDiscount(id: number): Promise<void> {
  const existing = readStoredDiscounts();
  writeStoredDiscounts(existing.filter((e) => e.id !== id));
}

/**
 * Synchronizes the parent `orders` entity's `discount_total`, `total`, and `balance_due`
 * right after a discount is applied, edited, or removed (`PUT /orders/:id` with `PATCH` fallback).
 */
export async function syncOrderDiscountTotals(
  orderId: number,
  financials: { discountTotal: number; total: number; balanceDue: number },
): Promise<void> {
  const fullBody = JSON.stringify({
    discountTotal: roundMoney(financials.discountTotal),
    total: roundMoney(financials.total),
    balanceDue: roundMoney(financials.balanceDue),
  });
  const minimalBody = JSON.stringify({
    discountTotal: roundMoney(financials.discountTotal),
  });
  try {
    await apiRequest<void>(
      `/orders/${orderId}`,
      { method: 'PUT', body: fullBody },
      `Failed to sync discount_total on order #${orderId}.`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      await apiRequest<void>(
        `/orders/${orderId}`,
        { method: 'PUT', body: minimalBody },
        `Failed to sync discount_total on order #${orderId}.`,
      );
      return;
    }
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      await apiRequest<void>(
        `/orders/${orderId}`,
        { method: 'PATCH', body: minimalBody },
        `Failed to sync discount_total on order #${orderId}.`,
      );
      return;
    }
    throw err;
  }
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
 * Loads active Orders and promotional coupon presets in parallel for relational binding
 * (`order_id`) and promotional code validation.
 */
export async function loadOrderDiscountCatalogs(): Promise<OrderDiscountCatalogOptions> {
  const [rawOrders, rawMarketingCoupons] = await Promise.all([
    fetchOptionalList<Record<string, unknown>>('/orders?limit=100&status=active'),
    fetchOptionalList<Record<string, unknown>>('/marketing-coupons?limit=100'),
  ]);

  const orders = parseRawOrdersToRefs(rawOrders);

  const promoCodes: PromoCodeCatalogRef[] = rawMarketingCoupons
    .filter((c) => c.isActive !== false && String(c.status ?? 'active').toLowerCase() !== 'deleted')
    .map((c) => {
      const id = Number(c.id);
      const rawType = String(c.discountType ?? c.discount_type ?? c.type ?? 'percentage').toLowerCase();
      const discountType: 'percentage' | 'fixed' =
        rawType.includes('percent') ? 'percentage' : 'fixed';
      const rawVal = roundMoney(c.value ?? c.discountValue ?? c.discount_value ?? c.amount ?? 0);
      return {
        id,
        code: String(c.code ?? `PROMO-${id}`).toUpperCase(),
        name: String(c.name ?? c.title ?? c.code ?? `Promo #${id}`),
        discountType,
        value: rawVal,
        minSubtotal:
          c.minSubtotal != null || c.min_subtotal != null
            ? roundMoney(c.minSubtotal ?? c.min_subtotal)
            : null,
        isActive: c.isActive !== false,
      };
    })
    .filter((c) => Number.isInteger(c.id) && c.id > 0);

  return { orders, promoCodes };
}

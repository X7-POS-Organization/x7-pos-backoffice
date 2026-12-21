import {
  computeOrderFinancials,
  formatCurrency,
  roundMoney,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  OrderDiscountCatalogOptions,
  OrderDiscountOrderRef,
  OrderDiscountsSummaryMetrics,
  OrderDiscountType,
  PosOrderDiscount,
  RawPosOrderDiscount,
} from '@/modules/restaurant-operations/pos/types/order-discounts';

export const DISCOUNT_TYPE_LABELS: Record<OrderDiscountType, string> = {
  percentage: 'Percentage',
  fixed: 'Fixed Amount',
  promo_code: 'Promo Code',
};

export const DISCOUNT_TYPE_BADGE_CLASSES: Record<OrderDiscountType, string> = {
  percentage: 'bg-blue-500/10 text-blue-700 border border-blue-200',
  fixed: 'bg-amber-500/10 text-amber-800 border border-amber-200',
  promo_code: 'bg-purple-500/10 text-purple-700 border border-purple-200',
};

export const DISCOUNT_TYPE_FILTER_OPTIONS: Array<{
  value: '' | OrderDiscountType;
  label: string;
}> = [
  { value: '', label: 'All Types' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'fixed', label: 'Fixed Amount' },
  { value: 'promo_code', label: 'Promo Code' },
];

/**
 * Computes the monetary discount amount with 2-decimal precision.
 * - `percentage`: `subtotal * (value / 100)`
 * - `fixed`: `roundMoney(value)`
 * - `promo_code`: uses `promoMode` (`percentage` or `fixed`, defaulting to `fixed`)
 */
export function computeOrderDiscountAmount(input: {
  subtotal: number;
  discountType: OrderDiscountType;
  value: number;
  promoValueMode?: 'percentage' | 'fixed';
}): number {
  const cleanSubtotal = Math.max(0, roundMoney(input.subtotal));
  const cleanValue = Math.max(0, roundMoney(input.value));
  const mode =
    input.discountType === 'promo_code'
      ? input.promoValueMode ?? 'fixed'
      : input.discountType;

  if (mode === 'percentage') {
    return roundMoney(cleanSubtotal * (cleanValue / 100));
  }
  return roundMoney(cleanValue);
}

/**
 * Validates business rules for an order discount:
 * - Value must be > 0 (and <= 100 for percentage mode)
 * - Promo codes require a non-empty code
 * - Total discounts on the order (`existingOtherDiscounts + amount`) MUST NOT exceed `subtotal`
 */
export function validateOrderDiscount(input: {
  subtotal: number;
  existingOtherDiscounts?: number;
  discountType: OrderDiscountType;
  value: number;
  amount: number;
  promoCode?: string | null;
  promoValueMode?: 'percentage' | 'fixed';
}): { valid: boolean; error: string | null } {
  const cleanSubtotal = Math.max(0, roundMoney(input.subtotal));
  const cleanExisting = Math.max(0, roundMoney(input.existingOtherDiscounts ?? 0));
  const cleanAmount = roundMoney(input.amount);
  const mode =
    input.discountType === 'promo_code'
      ? input.promoValueMode ?? 'fixed'
      : input.discountType;

  if (!Number.isFinite(input.value) || input.value <= 0) {
    return { valid: false, error: 'Discount value must be greater than 0.' };
  }

  if (mode === 'percentage' && input.value > 100) {
    return { valid: false, error: 'Percentage discount cannot exceed 100%.' };
  }

  if (input.discountType === 'promo_code' && !(input.promoCode ?? '').trim()) {
    return { valid: false, error: 'A promotional code is required for promo code discounts.' };
  }

  if (cleanSubtotal <= 0) {
    return {
      valid: false,
      error: 'Cannot apply a discount to an order with a $0.00 subtotal.',
    };
  }

  if (cleanAmount > cleanSubtotal + 0.001) {
    return {
      valid: false,
      error: `Discount amount (${formatCurrency(cleanAmount)}) cannot exceed the order subtotal (${formatCurrency(cleanSubtotal)}).`,
    };
  }

  const combinedDiscount = roundMoney(cleanExisting + cleanAmount);
  if (combinedDiscount > cleanSubtotal + 0.001) {
    const remainingCap = Math.max(0, roundMoney(cleanSubtotal - cleanExisting));
    return {
      valid: false,
      error: `Combined order discounts (${formatCurrency(combinedDiscount)}) exceed the order subtotal (${formatCurrency(cleanSubtotal)}). Maximum allowed: ${formatCurrency(remainingCap)}.`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Recalculates an order's `discountTotal`, final `total`, and `balanceDue` immediately
 * when a discount is applied, modified, or removed.
 */
export function recalculateOrderAfterDiscount(
  order: OrderDiscountOrderRef,
  nextDiscountTotal: number,
): OrderDiscountOrderRef {
  const clampedDiscount = Math.min(
    Math.max(0, roundMoney(order.subtotal)),
    Math.max(0, roundMoney(nextDiscountTotal)),
  );
  const financials = computeOrderFinancials({
    subtotal: order.subtotal,
    taxTotal: order.taxTotal,
    discountTotal: clampedDiscount,
    tipTotal: order.tipTotal,
    paidTotal: order.paidTotal,
  });

  return {
    ...order,
    discountTotal: financials.discountTotal,
    total: financials.total,
    balanceDue: financials.balanceDue,
  };
}

/** Formats the discount value cleanly (e.g. `15%` or `$6.00`). */
export function formatDiscountValue(
  record: Pick<PosOrderDiscount, 'discountType' | 'value' | 'amount' | 'promoCode'>,
  currency = 'USD',
): string {
  if (record.discountType === 'percentage') {
    const pct = Math.round((record.value + Number.EPSILON) * 100) / 100;
    return `${pct}%`;
  }
  return formatCurrency(record.amount, currency);
}

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseDiscountType(raw: RawPosOrderDiscount): OrderDiscountType {
  const candidate = String(raw.discountType ?? raw.discount_type ?? raw.type ?? '')
    .toLowerCase()
    .trim();
  if (candidate === 'percentage' || candidate === 'percent') return 'percentage';
  if (candidate === 'promo_code' || candidate === 'promo' || candidate === 'coupon') {
    return 'promo_code';
  }
  if (raw.promoCode || raw.promo_code || raw.couponCode || raw.coupon_code) {
    return 'promo_code';
  }
  return 'fixed';
}

export interface OrderDiscountLookupMaps {
  orders?: Map<number, OrderDiscountOrderRef>;
}

export function buildOrderDiscountLookupMaps(
  catalog: OrderDiscountCatalogOptions,
): OrderDiscountLookupMaps {
  return {
    orders: new Map(catalog.orders.map((o) => [o.id, o])),
  };
}

/** Normalizes any raw `order_discounts` record with parent Order binding. */
export function normalizeOrderDiscount(
  raw: RawPosOrderDiscount,
  lookups?: OrderDiscountLookupMaps,
): PosOrderDiscount {
  const id = Number(raw.id);
  const orderId = toNullableId(raw.orderId ?? raw.order_id ?? raw.order?.id) ?? 0;

  let order: OrderDiscountOrderRef | null = null;
  if (raw.order && raw.order.id) {
    const oId = Number(raw.order.id);
    const subtotal = roundMoney(raw.order.subtotal ?? 0);
    const taxTotal = roundMoney(raw.order.taxTotal ?? raw.order.tax_total ?? 0);
    const discountTotal = roundMoney(raw.order.discountTotal ?? raw.order.discount_total ?? 0);
    const tipTotal = roundMoney(raw.order.tipTotal ?? raw.order.tip_total ?? 0);
    const paidTotal = roundMoney(raw.order.paidTotal ?? raw.order.paid_total ?? 0);
    const financials = computeOrderFinancials({
      subtotal,
      taxTotal,
      discountTotal,
      tipTotal,
      paidTotal,
    });
    order = {
      id: oId,
      orderNumber: String(
        raw.order.orderNumber ?? raw.order.order_number ?? String(oId).padStart(4, '0'),
      ),
      subtotal,
      taxTotal,
      discountTotal,
      tipTotal,
      total:
        raw.order.total != null && raw.order.total !== ''
          ? roundMoney(raw.order.total)
          : financials.total,
      paidTotal,
      balanceDue:
        raw.order.balanceDue != null || raw.order.balance_due != null
          ? roundMoney(raw.order.balanceDue ?? raw.order.balance_due)
          : financials.balanceDue,
      businessStatus: raw.order.businessStatus ?? raw.order.status ?? null,
      type: raw.order.type ?? null,
      logicalStatus:
        String(raw.order.status ?? 'active').toLowerCase() === 'deleted' ? 'deleted' : 'active',
    };
  } else if (orderId > 0) {
    order =
      lookups?.orders?.get(orderId) ?? {
        id: orderId,
        orderNumber: String(orderId).padStart(4, '0'),
        subtotal: 0,
        taxTotal: 0,
        discountTotal: 0,
        tipTotal: 0,
        total: 0,
        paidTotal: 0,
        balanceDue: 0,
        logicalStatus: 'active',
      };
  }

  const discountType = parseDiscountType(raw);
  const promoCode = (raw.promoCode ?? raw.promo_code ?? raw.couponCode ?? raw.coupon_code ?? null) || null;
  const rawValue = raw.value ?? raw.percentage ?? raw.amount ?? raw.discountAmount ?? raw.discount_amount ?? 0;
  const value = Math.max(0, roundMoney(rawValue));

  const rawAmount = raw.amount ?? raw.discountAmount ?? raw.discount_amount;
  const hasExplicitAmount = rawAmount !== null && rawAmount !== undefined && rawAmount !== '';
  const amount = hasExplicitAmount
    ? Math.max(0, roundMoney(rawAmount))
    : computeOrderDiscountAmount({
        subtotal: order?.subtotal ?? 0,
        discountType,
        value,
      });

  const name = String(
    raw.name ??
      raw.title ??
      (promoCode ? `Promo ${promoCode}` : `${DISCOUNT_TYPE_LABELS[discountType]} Reduction`),
  ).trim();

  return {
    id,
    orderId,
    name,
    discountType,
    value,
    amount,
    promoCode,
    reason: raw.reason ?? null,
    order,
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

/** Hydrates parent Order metadata on discount entries once the orders catalog resolves. */
export function hydrateOrderDiscountRelations(
  rows: PosOrderDiscount[],
  lookups: OrderDiscountLookupMaps,
): PosOrderDiscount[] {
  return rows.map((row) => ({
    ...row,
    order: row.orderId > 0 ? lookups.orders?.get(row.orderId) ?? row.order : row.order,
  }));
}

/** Removes discount records associated with a deleted parent order. */
export function cascadeRemoveDiscountsForOrder(
  rows: PosOrderDiscount[],
  deletedOrderId: number,
): PosOrderDiscount[] {
  return rows.filter((row) => row.orderId !== deletedOrderId);
}

/** Sums all discount amounts currently applied to a given order (optionally excluding one record ID). */
export function sumOrderDiscounts(
  rows: PosOrderDiscount[],
  orderId: number,
  excludeDiscountId?: number,
): number {
  return roundMoney(
    rows
      .filter((r) => r.orderId === orderId && r.id !== excludeDiscountId)
      .reduce((sum, r) => sum + roundMoney(r.amount), 0),
  );
}

/** Computes real-time promotional KPI metrics across visible discounts. */
export function calculateOrderDiscountsSummary(
  rows: PosOrderDiscount[],
): OrderDiscountsSummaryMetrics {
  const uniqueOrders = new Set<number>();
  let totalSavingsAmount = 0;
  let pctSum = 0;
  let pctCount = 0;

  for (const row of rows) {
    if (row.orderId > 0) uniqueOrders.add(row.orderId);
    totalSavingsAmount += row.amount;
    if (row.order && row.order.subtotal > 0) {
      pctSum += (row.amount / row.order.subtotal) * 100;
      pctCount += 1;
    } else if (row.discountType === 'percentage') {
      pctSum += row.value;
      pctCount += 1;
    }
  }

  const averageDiscountPct =
    pctCount > 0 ? Math.round((pctSum / pctCount + Number.EPSILON) * 100) / 100 : 0;

  return {
    totalDiscountsCount: rows.length,
    discountedOrdersCount: uniqueOrders.size,
    totalSavingsAmount: roundMoney(totalSavingsAmount),
    averageDiscountPct,
  };
}

/** Filters discount entries locally by search query, parent order, and discount type. */
export function filterOrderDiscountsLocally(
  rows: PosOrderDiscount[],
  filters: { search: string; orderId: string; discountType: '' | OrderDiscountType },
): PosOrderDiscount[] {
  const term = filters.search.trim().toLowerCase();
  const normalizedTerm = term.replace(/^#/, '');

  return rows.filter((row) => {
    if (row.order?.logicalStatus === 'deleted') return false;
    if (filters.orderId && String(row.orderId) !== filters.orderId) return false;
    if (filters.discountType && row.discountType !== filters.discountType) return false;

    if (term) {
      const haystack = [
        String(row.id),
        String(row.orderId),
        row.name,
        row.promoCode ?? '',
        row.reason ?? '',
        row.order?.orderNumber ?? '',
        `#${row.order?.orderNumber ?? ''}`,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(term) && !haystack.includes(normalizedTerm)) {
        return false;
      }
    }
    return true;
  });
}

export function formatDiscountOrderLabel(
  row: Pick<PosOrderDiscount, 'orderId' | 'order'>,
): string {
  const num = row.order?.orderNumber?.trim();
  if (!num) return `#${String(row.orderId).padStart(4, '0')}`;
  return num.startsWith('#') ? num : `#${num}`;
}

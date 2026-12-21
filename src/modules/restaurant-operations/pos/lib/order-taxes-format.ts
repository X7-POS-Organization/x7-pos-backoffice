import { formatCurrency, roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  OrderTaxCatalogOptions,
  OrderTaxOrderRef,
  OrderTaxRateType,
  OrderTaxesSummaryMetrics,
  PosOrderTax,
  RawPosOrderTax,
} from '@/modules/restaurant-operations/pos/types/order-taxes';

export const ORDER_DELETED_EVENT = 'x7:order-deleted';

/** Rounds a tax rate to exact 4-decimal precision (matches Postgres `decimal(6,4)` / `decimal(10,4)`). */
export function roundRate(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed =
    typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(parsed)) return 0;
  return Math.round((parsed + Number.EPSILON) * 10000) / 10000;
}

/**
 * Converts a rate value into its fractional multiplier:
 * - Fractional input (`0.0825`) stays `0.0825` (8.25%).
 * - Percentage-point input (`8.25`, i.e. > 1) becomes `0.0825` (8.25%).
 */
export function toFractionalRate(rate: number): number {
  const clean = Math.max(0, roundRate(rate));
  return clean > 1 ? roundRate(clean / 100) : clean;
}

/**
 * Computes monetary tax `amount` with 2-decimal precision from order subtotal & rate.
 * - `percentage`: `subtotal * fractionalRate`
 * - `fixed`: `roundMoney(rate)`
 */
export function computeOrderTaxAmount(
  subtotal: number,
  rate: number,
  rateType: OrderTaxRateType = 'percentage',
): number {
  const cleanRate = Math.max(0, roundRate(rate));
  if (rateType === 'fixed') {
    return roundMoney(cleanRate);
  }
  const cleanSubtotal = Math.max(0, roundMoney(subtotal));
  const multiplier = toFractionalRate(cleanRate);
  return roundMoney(cleanSubtotal * multiplier);
}

/** Formats a tax rate for display with clean decimal precision (`8.25%` or `$2.50 Fixed`). */
export function formatTaxRate(
  rate: number,
  rateType: OrderTaxRateType = 'percentage',
  currency = 'USD',
): string {
  const clean = Math.max(0, roundRate(rate));
  if (rateType === 'fixed') {
    return `${formatCurrency(clean, currency)} Fixed`;
  }
  const pct = clean <= 1 ? clean * 100 : clean;
  const roundedPct = Math.round((pct + Number.EPSILON) * 100) / 100;
  return `${roundedPct.toFixed(2)}%`;
}

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseRateType(raw: RawPosOrderTax): OrderTaxRateType {
  const candidate = String(raw.rateType ?? raw.rate_type ?? raw.taxType ?? raw.tax_type ?? '')
    .toLowerCase()
    .trim();
  if (candidate === 'fixed') return 'fixed';
  return 'percentage';
}

export interface OrderTaxLookupMaps {
  orders?: Map<number, OrderTaxOrderRef>;
}

export function buildOrderTaxLookupMaps(catalog: OrderTaxCatalogOptions): OrderTaxLookupMaps {
  return {
    orders: new Map(catalog.orders.map((o) => [o.id, o])),
  };
}

/** Normalizes any raw `order_taxes` record with parent Order binding and exact decimal precision. */
export function normalizeOrderTax(
  raw: RawPosOrderTax,
  lookups?: OrderTaxLookupMaps,
): PosOrderTax {
  const id = Number(raw.id);
  const orderId = toNullableId(raw.orderId ?? raw.order_id ?? raw.order?.id) ?? 0;

  let order: OrderTaxOrderRef | null = null;
  if (raw.order && raw.order.id) {
    const oId = Number(raw.order.id);
    order = {
      id: oId,
      orderNumber: String(
        raw.order.orderNumber ?? raw.order.order_number ?? String(oId).padStart(4, '0'),
      ),
      subtotal: roundMoney(raw.order.subtotal ?? 0),
      taxTotal: roundMoney(raw.order.taxTotal ?? raw.order.tax_total ?? 0),
      total: roundMoney(raw.order.total ?? 0),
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
        total: 0,
        logicalStatus: 'active',
      };
  }

  const name = String(raw.name ?? raw.taxName ?? raw.tax_name ?? `Tax #${id}`).trim();
  const rateType = parseRateType(raw);
  const rate = Math.max(0, roundRate(raw.rate ?? raw.taxRate ?? raw.tax_rate ?? 0));

  const rawAmount = raw.amount ?? raw.taxAmount ?? raw.tax_amount;
  const hasExplicitAmount = rawAmount !== null && rawAmount !== undefined && rawAmount !== '';
  const amount = hasExplicitAmount
    ? Math.max(0, roundMoney(rawAmount))
    : computeOrderTaxAmount(order?.subtotal ?? 0, rate, rateType);

  return {
    id,
    orderId,
    name,
    rate,
    rateType,
    amount,
    order,
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

/** Hydrates parent Order metadata on already-loaded tax entries once the orders catalog resolves. */
export function hydrateOrderTaxRelations(
  rows: PosOrderTax[],
  lookups: OrderTaxLookupMaps,
): PosOrderTax[] {
  return rows.map((row) => ({
    ...row,
    order: row.orderId > 0 ? lookups.orders?.get(row.orderId) ?? row.order : row.order,
  }));
}

/** Enforces cascading deletion (`ON DELETE CASCADE`) when a parent Order is deleted. */
export function cascadeRemoveTaxesForOrder(
  rows: PosOrderTax[],
  deletedOrderId: number,
): PosOrderTax[] {
  return rows.filter((row) => row.orderId !== deletedOrderId);
}

/** Computes real-time fiscal KPI aggregates across visible tax entries. */
export function calculateOrderTaxesSummary(rows: PosOrderTax[]): OrderTaxesSummaryMetrics {
  const uniqueOrderIds = new Set<number>();
  let totalTaxAmount = 0;
  let pctRateSum = 0;
  let pctRateCount = 0;

  for (const row of rows) {
    if (row.orderId > 0) uniqueOrderIds.add(row.orderId);
    totalTaxAmount += row.amount;
    if (row.rateType === 'percentage') {
      const pct = row.rate <= 1 ? row.rate * 100 : row.rate;
      pctRateSum += pct;
      pctRateCount += 1;
    }
  }

  const averageEffectiveRatePct =
    pctRateCount > 0 ? Math.round((pctRateSum / pctRateCount + Number.EPSILON) * 100) / 100 : 0;

  return {
    totalEntries: rows.length,
    taxedOrdersCount: uniqueOrderIds.size,
    totalTaxAmount: roundMoney(totalTaxAmount),
    averageEffectiveRatePct,
  };
}

/** Filters order tax rows locally by search query, parent order ID, and tax name. */
export function filterOrderTaxesLocally(
  rows: PosOrderTax[],
  filters: { search: string; orderId: string; taxName: string },
): PosOrderTax[] {
  const term = filters.search.trim().toLowerCase();
  const normalizedTerm = term.replace(/^#/, '');

  return rows.filter((row) => {
    if (row.order?.logicalStatus === 'deleted') return false;
    if (filters.orderId && String(row.orderId) !== filters.orderId) return false;
    if (filters.taxName && row.name.toLowerCase() !== filters.taxName.toLowerCase()) return false;

    if (term) {
      const haystack = [
        String(row.id),
        String(row.orderId),
        row.name,
        row.order?.orderNumber ?? '',
        `#${row.order?.orderNumber ?? ''}`,
        formatTaxRate(row.rate, row.rateType),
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

export function formatTaxOrderLabel(row: Pick<PosOrderTax, 'orderId' | 'order'>): string {
  const num = row.order?.orderNumber?.trim();
  if (!num) return `#${String(row.orderId).padStart(4, '0')}`;
  return num.startsWith('#') ? num : `#${num}`;
}

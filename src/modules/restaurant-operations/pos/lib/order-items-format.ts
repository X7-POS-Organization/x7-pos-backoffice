import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  OrderItemCatalogOptions,
  OrderItemKitchenStatus,
  OrderItemLogicalStatus,
  OrderItemOrderRef,
  OrderItemProductRef,
  OrderItemsSummaryMetrics,
  OrderItemVariantRef,
  PosOrderItem,
  RawPosOrderItem,
} from '@/modules/restaurant-operations/pos/types/order-items';

const KNOWN_KITCHEN_STATUSES = new Set<OrderItemKitchenStatus>([
  'pending',
  'held',
  'preparing',
  'in_preparation',
  'ready',
  'served',
  'cancelled',
]);

export const KITCHEN_STATUS_LABELS: Record<OrderItemKitchenStatus, string> = {
  pending: 'Pending',
  held: 'Held',
  preparing: 'Preparing',
  in_preparation: 'In Preparation',
  ready: 'Ready',
  served: 'Served',
  cancelled: 'Cancelled',
};

export const KITCHEN_STATUS_BADGE_CLASSES: Record<OrderItemKitchenStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-800 border border-amber-200',
  held: 'bg-zinc-500/15 text-zinc-700 border border-zinc-300',
  preparing: 'bg-blue-500/10 text-blue-700 border border-blue-200',
  in_preparation: 'bg-indigo-500/10 text-indigo-700 border border-indigo-200',
  ready: 'bg-emerald-500/10 text-emerald-700 border border-emerald-200',
  served: 'bg-green-500/10 text-green-700 border border-green-200',
  cancelled: 'bg-red-500/10 text-[#ae001a] border border-red-200',
};

export const KITCHEN_STATUS_ICONS: Record<OrderItemKitchenStatus, string> = {
  pending: 'schedule',
  held: 'pause_circle',
  preparing: 'skillet',
  in_preparation: 'local_fire_department',
  ready: 'room_service',
  served: 'check_circle',
  cancelled: 'cancel',
};

export const KITCHEN_STATUS_FILTER_OPTIONS: Array<{
  value: '' | OrderItemKitchenStatus;
  label: string;
}> = [
  { value: '', label: 'All Kitchen Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_preparation', label: 'In Preparation' },
  { value: 'ready', label: 'Ready' },
  { value: 'served', label: 'Served' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const KITCHEN_WORKFLOW_STATUSES: OrderItemKitchenStatus[] = [
  'pending',
  'in_preparation',
  'ready',
  'served',
  'cancelled',
];

/**
 * Computes line item totals strictly following the business rule:
 *   `lineSubtotal = quantity * price`
 *   `totalPrice = (quantity * price) - discount`
 * Rounded to 2 decimal places and clamped at >= 0.
 */
export function computeOrderItemTotals(input: {
  quantity: number;
  price: number;
  discount: number;
  tax?: number;
}): {
  quantity: number;
  price: number;
  discount: number;
  tax: number;
  lineSubtotal: number;
  totalPrice: number;
} {
  const parsedQty = Number.isFinite(input.quantity) ? Math.max(0, Math.round(input.quantity)) : 0;
  const price = Math.max(0, roundMoney(input.price));
  const discount = Math.max(0, roundMoney(input.discount));
  const tax = Math.max(0, roundMoney(input.tax ?? 0));
  const lineSubtotal = roundMoney(parsedQty * price);
  const totalPrice = Math.max(0, roundMoney(lineSubtotal - discount));

  return {
    quantity: parsedQty,
    price,
    discount,
    tax,
    lineSubtotal,
    totalPrice,
  };
}

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseKitchenStatus(raw: RawPosOrderItem): OrderItemKitchenStatus {
  const candidates = [
    raw.kitchenStatus,
    raw.kitchen_status,
    raw.preparationStatus,
    raw.preparation_status,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = String(candidate).toLowerCase().trim();
    if (normalized === 'canceled' || normalized === 'voided' || normalized === 'void') {
      return 'cancelled';
    }
    if (KNOWN_KITCHEN_STATUSES.has(normalized as OrderItemKitchenStatus)) {
      return normalized as OrderItemKitchenStatus;
    }
  }
  return 'pending';
}

function parseLogicalStatus(value?: string | null): OrderItemLogicalStatus {
  return String(value ?? 'active').toLowerCase().trim() === 'deleted' ? 'deleted' : 'active';
}

export interface OrderItemLookupMaps {
  orders?: Map<number, OrderItemOrderRef>;
  products?: Map<number, OrderItemProductRef>;
  variants?: Map<number, OrderItemVariantRef>;
}

export function buildOrderItemLookupMaps(catalog: OrderItemCatalogOptions): OrderItemLookupMaps {
  return {
    orders: new Map(catalog.orders.map((o) => [o.id, o])),
    products: new Map(catalog.products.map((p) => [p.id, p])),
    variants: new Map(catalog.variants.map((v) => [v.id, v])),
  };
}

/** Normalizes any raw `order_item` payload into a strongly typed `PosOrderItem`. */
export function normalizeOrderItem(
  raw: RawPosOrderItem,
  lookups?: OrderItemLookupMaps,
): PosOrderItem {
  const id = Number(raw.id);
  const orderId = toNullableId(raw.orderId ?? raw.order_id ?? raw.order?.id) ?? 0;
  const productId = toNullableId(raw.productId ?? raw.product_id ?? raw.product?.id) ?? 0;
  const variantId = toNullableId(raw.variantId ?? raw.variant_id ?? raw.variant?.id);

  const order: OrderItemOrderRef | null =
    raw.order && raw.order.id
      ? {
          id: Number(raw.order.id),
          orderNumber: String(
            raw.order.orderNumber ??
              raw.order.order_number ??
              String(raw.order.id).padStart(4, '0'),
          ),
          type: raw.order.type ?? null,
          businessStatus: raw.order.businessStatus ?? raw.order.status ?? null,
          tableNumber: raw.order.table?.number != null ? String(raw.order.table.number) : null,
        }
      : orderId > 0
      ? lookups?.orders?.get(orderId) ?? {
          id: orderId,
          orderNumber: String(orderId).padStart(4, '0'),
        }
      : null;

  const product: OrderItemProductRef | null =
    raw.product && raw.product.id
      ? {
          id: Number(raw.product.id),
          name: String(raw.product.name ?? `Product #${raw.product.id}`),
          sku: raw.product.sku ?? null,
          basePrice: roundMoney(
            raw.product.basePrice ?? raw.product.base_price ?? raw.product.price ?? 0,
          ),
          categoryName: raw.product.category?.name ?? null,
        }
      : productId > 0
      ? lookups?.products?.get(productId) ?? {
          id: productId,
          name: `Product #${productId}`,
          basePrice: 0,
        }
      : null;

  const variant: OrderItemVariantRef | null =
    raw.variant && raw.variant.id
      ? {
          id: Number(raw.variant.id),
          name: String(raw.variant.name ?? `Variant #${raw.variant.id}`),
          sku: raw.variant.sku ?? null,
          price: roundMoney(raw.variant.price ?? 0),
          productId: toNullableId(
            raw.variant.productId ?? raw.variant.product_id ?? raw.variant.product?.id ?? productId,
          ),
        }
      : variantId
      ? lookups?.variants?.get(variantId) ?? {
          id: variantId,
          name: `Variant #${variantId}`,
          price: 0,
          productId,
        }
      : null;

  const rawQty = Number(raw.quantity ?? 1);
  const rawPrice = raw.price ?? raw.unitPrice ?? raw.unit_price ?? variant?.price ?? product?.basePrice ?? 0;
  const rawDiscount = raw.discount ?? raw.discountAmount ?? raw.discount_amount ?? 0;
  const rawTax = raw.tax ?? raw.taxAmount ?? raw.tax_amount ?? raw.taxTotal ?? raw.tax_total ?? 0;

  const computed = computeOrderItemTotals({
    quantity: Number.isFinite(rawQty) ? rawQty : 1,
    price: roundMoney(rawPrice),
    discount: roundMoney(rawDiscount),
    tax: roundMoney(rawTax),
  });

  const hasExplicitTotal =
    (raw.totalPrice !== null && raw.totalPrice !== undefined && raw.totalPrice !== '') ||
    (raw.total_price !== null && raw.total_price !== undefined && raw.total_price !== '');

  // Prefer the canonical formula `(quantity * price) - discount` unless backend returned a valid matching value
  const explicitTotal = hasExplicitTotal ? roundMoney(raw.totalPrice ?? raw.total_price) : computed.totalPrice;
  const totalPrice =
    hasExplicitTotal && Math.abs(explicitTotal - computed.totalPrice) <= 0.01
      ? explicitTotal
      : computed.totalPrice;

  return {
    id,
    orderId,
    productId,
    variantId,
    quantity: computed.quantity,
    price: computed.price,
    discount: computed.discount,
    tax: computed.tax,
    lineSubtotal: computed.lineSubtotal,
    totalPrice,
    kitchenStatus: parseKitchenStatus(raw),
    status: parseLogicalStatus(raw.status),
    notes: raw.notes ?? null,
    order,
    product,
    variant,
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

/** Enriches already-loaded order items with Order, Product, and Variant metadata once lookups resolve. */
export function hydrateOrderItemRelations(
  items: PosOrderItem[],
  lookups: OrderItemLookupMaps,
): PosOrderItem[] {
  return items.map((item) => ({
    ...item,
    order: item.orderId > 0 ? lookups.orders?.get(item.orderId) ?? item.order : item.order,
    product:
      item.productId > 0 ? lookups.products?.get(item.productId) ?? item.product : item.product,
    variant:
      item.variantId !== null
        ? lookups.variants?.get(item.variantId) ?? item.variant
        : item.variant,
  }));
}

/** Calculates real-time operational & financial KPI totals across order line items. */
export function calculateOrderItemsSummary(items: PosOrderItem[]): OrderItemsSummaryMetrics {
  let totalUnits = 0;
  let inKitchenCount = 0;
  let readyCount = 0;
  let grossSubtotal = 0;
  let totalDiscounts = 0;
  let totalTax = 0;
  let netTotal = 0;

  for (const item of items) {
    if (item.kitchenStatus === 'pending' || item.kitchenStatus === 'preparing' || item.kitchenStatus === 'in_preparation') {
      inKitchenCount += 1;
    }
    if (item.kitchenStatus === 'ready') {
      readyCount += 1;
    }
    if (item.kitchenStatus !== 'cancelled') {
      totalUnits += item.quantity;
      grossSubtotal += item.lineSubtotal;
      totalDiscounts += item.discount;
      totalTax += item.tax;
      netTotal += item.totalPrice;
    }
  }

  return {
    totalLines: items.length,
    totalUnits,
    inKitchenCount,
    readyCount,
    grossSubtotal: roundMoney(grossSubtotal),
    totalDiscounts: roundMoney(totalDiscounts),
    totalTax: roundMoney(totalTax),
    netTotal: roundMoney(netTotal),
  };
}

/** Filters order items client-side by search query, parent order ID, and kitchen prep status. */
export function filterOrderItemsLocally(
  items: PosOrderItem[],
  filters: {
    search: string;
    orderId: string;
    kitchenStatus: '' | OrderItemKitchenStatus;
  },
): PosOrderItem[] {
  const term = filters.search.trim().toLowerCase();
  const normalizedTerm = term.replace(/^#/, '');

  return items.filter((item) => {
    if (item.status === 'deleted') return false;
    if (filters.orderId && String(item.orderId) !== filters.orderId) return false;
    if (filters.kitchenStatus && item.kitchenStatus !== filters.kitchenStatus) return false;
    if (term) {
      const haystack = [
        String(item.id),
        String(item.orderId),
        item.order?.orderNumber ?? '',
        item.product?.name ?? '',
        item.product?.sku ?? '',
        item.variant?.name ?? '',
        item.variant?.sku ?? '',
        item.notes ?? '',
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

export function formatLineOrderLabel(item: Pick<PosOrderItem, 'orderId' | 'order'>): string {
  const num = item.order?.orderNumber?.trim();
  if (!num) return `#${String(item.orderId).padStart(4, '0')}`;
  return num.startsWith('#') ? num : `#${num}`;
}

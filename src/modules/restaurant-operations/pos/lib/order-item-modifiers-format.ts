import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import { computeOrderItemTotals } from '@/modules/restaurant-operations/pos/lib/order-items-format';
import type {
  AdjustedOrderItemCalculation,
  ModifierCatalogRef,
  OrderItemModifierCatalogOptions,
  OrderItemModifierParentRef,
  OrderItemModifiersSummaryMetrics,
  PosOrderItemModifier,
  RawPosOrderItemModifier,
} from '@/modules/restaurant-operations/pos/types/order-item-modifiers';

export const ORDER_ITEM_DELETED_EVENT = 'x7:order-item-deleted';

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export interface OrderItemModifierLookupMaps {
  orderItems?: Map<number, OrderItemModifierParentRef>;
  modifiers?: Map<number, ModifierCatalogRef>;
}

export function buildOrderItemModifierLookupMaps(
  catalog: OrderItemModifierCatalogOptions,
): OrderItemModifierLookupMaps {
  return {
    orderItems: new Map(catalog.orderItems.map((oi) => [oi.id, oi])),
    modifiers: new Map(catalog.modifiers.map((m) => [m.id, m])),
  };
}

/** Normalizes a raw `order_item_modifiers` record with OrderItem and Modifier bindings. */
export function normalizeOrderItemModifier(
  raw: RawPosOrderItemModifier,
  lookups?: OrderItemModifierLookupMaps,
): PosOrderItemModifier {
  const id = Number(raw.id);
  const rawOrderItem = raw.orderItem ?? raw.order_item ?? null;
  const orderItemId = toNullableId(raw.orderItemId ?? raw.order_item_id ?? rawOrderItem?.id) ?? 0;
  const modifierId = toNullableId(raw.modifierId ?? raw.modifier_id ?? raw.modifier?.id) ?? 0;

  let orderItem: OrderItemModifierParentRef | null = null;
  if (rawOrderItem && rawOrderItem.id) {
    const qty = Math.max(1, Math.round(Number(rawOrderItem.quantity ?? 1) || 1));
    const unitPrice = roundMoney(rawOrderItem.price ?? 0);
    const discount = roundMoney(rawOrderItem.discount ?? 0);
    const computed = computeOrderItemTotals({ quantity: qty, price: unitPrice, discount });
    const rawTotal = rawOrderItem.totalPrice ?? rawOrderItem.total_price;
    const baseTotalPrice =
      rawTotal !== null && rawTotal !== undefined && rawTotal !== ''
        ? roundMoney(rawTotal)
        : computed.totalPrice;
    const parentOrderId =
      toNullableId(rawOrderItem.orderId ?? rawOrderItem.order_id ?? rawOrderItem.order?.id) ?? 0;

    orderItem = {
      id: Number(rawOrderItem.id),
      orderId: parentOrderId,
      orderNumber:
        rawOrderItem.order?.orderNumber ??
        rawOrderItem.order?.order_number ??
        (parentOrderId > 0 ? String(parentOrderId).padStart(4, '0') : null),
      productId:
        toNullableId(
          rawOrderItem.productId ?? rawOrderItem.product_id ?? rawOrderItem.product?.id,
        ) ?? 0,
      productName: String(
        rawOrderItem.product?.name ?? `Item #${rawOrderItem.id}`,
      ),
      variantName: rawOrderItem.variant?.name ?? null,
      quantity: qty,
      unitPrice,
      discount,
      baseTotalPrice,
      status:
        String(rawOrderItem.status ?? 'active').toLowerCase() === 'deleted' ? 'deleted' : 'active',
    };
  } else if (orderItemId > 0) {
    orderItem =
      lookups?.orderItems?.get(orderItemId) ?? {
        id: orderItemId,
        orderId: 0,
        productId: 0,
        productName: `Order Item #${orderItemId}`,
        quantity: 1,
        unitPrice: 0,
        discount: 0,
        baseTotalPrice: 0,
        status: 'active',
      };
  }

  let modifier: ModifierCatalogRef | null = null;
  if (raw.modifier && raw.modifier.id) {
    const prodId = toNullableId(
      raw.modifier.productId ?? raw.modifier.product_id ?? raw.modifier.product?.id,
    );
    modifier = {
      id: Number(raw.modifier.id),
      name: String(raw.modifier.name ?? `Modifier #${raw.modifier.id}`),
      priceDelta: roundMoney(raw.modifier.priceDelta ?? raw.modifier.price_delta ?? 0),
      isActive: raw.modifier.isActive ?? raw.modifier.is_active ?? true,
      productId: prodId,
      productName: raw.modifier.product?.name ?? null,
    };
  } else if (modifierId > 0) {
    modifier =
      lookups?.modifiers?.get(modifierId) ?? {
        id: modifierId,
        name: `Modifier #${modifierId}`,
        priceDelta: 0,
        isActive: true,
        productId: null,
      };
  }

  const price = Math.max(
    0,
    roundMoney(raw.price ?? raw.priceDelta ?? raw.price_delta ?? modifier?.priceDelta ?? 0),
  );

  return {
    id,
    orderItemId,
    modifierId,
    price,
    orderItem,
    modifier,
    createdAt: raw.createdAt ?? raw.created_at ?? null,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

/** Re-hydrates OrderItem and Modifier references once lookup catalogs resolve. */
export function hydrateOrderItemModifiers(
  rows: PosOrderItemModifier[],
  lookups: OrderItemModifierLookupMaps,
): PosOrderItemModifier[] {
  return rows.map((row) => ({
    ...row,
    orderItem:
      row.orderItemId > 0
        ? lookups.orderItems?.get(row.orderItemId) ?? row.orderItem
        : row.orderItem,
    modifier:
      row.modifierId > 0
        ? lookups.modifiers?.get(row.modifierId) ?? row.modifier
        : row.modifier,
  }));
}

/**
 * Simulates & enforces cascading deletion (`ON DELETE CASCADE`):
 * removes all modifier attachment records belonging to the deleted parent `OrderItem`.
 */
export function cascadeRemoveModifiersForOrderItem(
  rows: PosOrderItemModifier[],
  deletedOrderItemId: number,
): PosOrderItemModifier[] {
  return rows.filter((row) => row.orderItemId !== deletedOrderItemId);
}

/**
 * Calculates the overall order item price including all attached modifier surcharges:
 *   `unitModifierSurcharge = sum(modifier.price)`
 *   `totalModifierSurcharge = unitModifierSurcharge * orderItem.quantity`
 *   `overallItemTotal = orderItem.baseTotalPrice + totalModifierSurcharge`
 */
export function computeItemTotalWithModifiers(
  orderItem: Pick<OrderItemModifierParentRef, 'id' | 'quantity' | 'baseTotalPrice'>,
  allModifiers: PosOrderItemModifier[],
): AdjustedOrderItemCalculation {
  const attached = allModifiers.filter((m) => m.orderItemId === orderItem.id);
  const unitModifierSurcharge = roundMoney(
    attached.reduce((sum, m) => sum + roundMoney(m.price), 0),
  );
  const quantity = Math.max(1, Math.round(orderItem.quantity || 1));
  const totalModifierSurcharge = roundMoney(unitModifierSurcharge * quantity);
  const baseTotalPrice = roundMoney(orderItem.baseTotalPrice);
  const overallItemTotal = roundMoney(baseTotalPrice + totalModifierSurcharge);

  return {
    orderItemId: orderItem.id,
    quantity,
    baseTotalPrice,
    unitModifierSurcharge,
    totalModifierSurcharge,
    overallItemTotal,
    modifierCount: attached.length,
  };
}

/** Builds a lookup map of adjusted item totals keyed by `orderItemId`. */
export function buildAdjustedItemTotalsMap(
  rows: PosOrderItemModifier[],
): Map<number, AdjustedOrderItemCalculation> {
  const map = new Map<number, AdjustedOrderItemCalculation>();
  for (const row of rows) {
    if (map.has(row.orderItemId)) continue;
    const parent = row.orderItem ?? {
      id: row.orderItemId,
      quantity: 1,
      baseTotalPrice: 0,
    };
    map.set(row.orderItemId, computeItemTotalWithModifiers(parent, rows));
  }
  return map;
}

/** Computes KPI aggregates across visible modifier attachments. */
export function calculateModifiersSummary(
  rows: PosOrderItemModifier[],
): OrderItemModifiersSummaryMetrics {
  const uniqueItems = new Set<number>();
  let totalUnitSurcharge = 0;
  let totalLineSurcharge = 0;

  for (const row of rows) {
    uniqueItems.add(row.orderItemId);
    const qty = Math.max(1, Math.round(row.orderItem?.quantity ?? 1));
    totalUnitSurcharge += row.price;
    totalLineSurcharge += roundMoney(row.price * qty);
  }

  const averageSurcharge =
    rows.length > 0 ? roundMoney(totalUnitSurcharge / rows.length) : 0;

  return {
    totalAttachments: rows.length,
    customizedItemCount: uniqueItems.size,
    totalUnitSurcharge: roundMoney(totalUnitSurcharge),
    totalLineSurcharge: roundMoney(totalLineSurcharge),
    averageSurcharge,
  };
}

/** Filters modifier attachments locally by search query, parent OrderItem, or Modifier, excluding cascaded deleted items. */
export function filterOrderItemModifiersLocally(
  rows: PosOrderItemModifier[],
  filters: { search: string; orderItemId: string; modifierId: string },
): PosOrderItemModifier[] {
  const term = filters.search.trim().toLowerCase();
  const normalizedTerm = term.replace(/^#/, '');

  return rows.filter((row) => {
    // Respect CASCADE deletion if parent item is logically deleted
    if (row.orderItem?.status === 'deleted') return false;
    if (filters.orderItemId && String(row.orderItemId) !== filters.orderItemId) return false;
    if (filters.modifierId && String(row.modifierId) !== filters.modifierId) return false;

    if (term) {
      const haystack = [
        String(row.id),
        String(row.orderItemId),
        `item #${row.orderItemId}`,
        row.modifier?.name ?? '',
        row.orderItem?.productName ?? '',
        row.orderItem?.variantName ?? '',
        row.orderItem?.orderNumber ?? '',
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

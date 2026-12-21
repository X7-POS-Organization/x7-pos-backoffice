import { describe, expect, it } from 'vitest';
import {
  buildOrderItemModifierLookupMaps,
  calculateModifiersSummary,
  cascadeRemoveModifiersForOrderItem,
  computeItemTotalWithModifiers,
  filterOrderItemModifiersLocally,
  hydrateOrderItemModifiers,
  normalizeOrderItemModifier,
} from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import type {
  OrderItemModifierCatalogOptions,
  RawPosOrderItemModifier,
} from '@/modules/restaurant-operations/pos/types/order-item-modifiers';

const CATALOG: OrderItemModifierCatalogOptions = {
  orderItems: [
    {
      id: 101,
      orderId: 1,
      orderNumber: '0001',
      productId: 10,
      productName: 'Classic Burger',
      variantName: 'Double Patty',
      quantity: 2,
      unitPrice: 15.0,
      discount: 2.0,
      baseTotalPrice: 28.0,
      status: 'active',
    },
    {
      id: 102,
      orderId: 1,
      orderNumber: '0001',
      productId: 11,
      productName: 'Fresh Lemonade',
      quantity: 1,
      unitPrice: 4.0,
      discount: 0,
      baseTotalPrice: 4.0,
      status: 'active',
    },
  ],
  modifiers: [
    { id: 20, name: 'Extra Bacon', priceDelta: 2.5, isActive: true, productId: 10, productName: 'Classic Burger' },
    { id: 21, name: 'Avocado Slice', priceDelta: 1.75, isActive: true, productId: 10, productName: 'Classic Burger' },
    { id: 22, name: 'Mint Infusion', priceDelta: 0.75, isActive: true, productId: null },
  ],
};

describe('order-item-modifiers-format surcharge & cascading deletion logic', () => {
  it('normalizes snake_case API rows and binds OrderItem and Modifier references', () => {
    const lookups = buildOrderItemModifierLookupMaps(CATALOG);
    const raw: RawPosOrderItemModifier = {
      id: 1,
      order_item_id: 101,
      modifier_id: 20,
      price: '3.00',
    };

    const record = normalizeOrderItemModifier(raw, lookups);
    expect(record.orderItemId).toBe(101);
    expect(record.modifierId).toBe(20);
    expect(record.price).toBe(3);
    expect(record.orderItem?.productName).toBe('Classic Burger');
    expect(record.modifier?.name).toBe('Extra Bacon');
  });

  it('applies modifier price surcharges accurately to the overall item calculation', () => {
    const lookups = buildOrderItemModifierLookupMaps(CATALOG);
    const attachments = [
      normalizeOrderItemModifier({ id: 1, orderItemId: 101, modifierId: 20, price: 2.5 }, lookups),
      normalizeOrderItemModifier({ id: 2, orderItemId: 101, modifierId: 21, price: 1.75 }, lookups),
      normalizeOrderItemModifier({ id: 3, orderItemId: 102, modifierId: 22, price: 0.75 }, lookups),
    ];

    // Item #101: baseTotalPrice = 28.00, qty = 2, unit modifiers = 2.50 + 1.75 = 4.25
    // Total modifier surcharge = 4.25 * 2 = 8.50 -> Overall item total = 28.00 + 8.50 = 36.50
    const calc101 = computeItemTotalWithModifiers(CATALOG.orderItems[0], attachments);
    expect(calc101).toEqual({
      orderItemId: 101,
      quantity: 2,
      baseTotalPrice: 28,
      unitModifierSurcharge: 4.25,
      totalModifierSurcharge: 8.5,
      overallItemTotal: 36.5,
      modifierCount: 2,
    });

    // Item #102: baseTotalPrice = 4.00, qty = 1, unit modifier = 0.75 -> Overall = 4.75
    const calc102 = computeItemTotalWithModifiers(CATALOG.orderItems[1], attachments);
    expect(calc102.overallItemTotal).toBe(4.75);
  });

  it('cascades deletion of a parent OrderItem by removing all associated modifier records', () => {
    const lookups = buildOrderItemModifierLookupMaps(CATALOG);
    const attachments = [
      normalizeOrderItemModifier({ id: 1, orderItemId: 101, modifierId: 20, price: 2.5 }, lookups),
      normalizeOrderItemModifier({ id: 2, orderItemId: 101, modifierId: 21, price: 1.75 }, lookups),
      normalizeOrderItemModifier({ id: 3, orderItemId: 102, modifierId: 22, price: 0.75 }, lookups),
    ];

    const afterCascade = cascadeRemoveModifiersForOrderItem(attachments, 101);
    expect(afterCascade).toHaveLength(1);
    expect(afterCascade[0].id).toBe(3);
    expect(afterCascade[0].orderItemId).toBe(102);

    // Filtering also excludes rows whose parent item is logically deleted
    const withDeletedParent = [
      ...attachments,
      normalizeOrderItemModifier({
        id: 4,
        orderItemId: 999,
        modifierId: 22,
        price: 1.0,
        orderItem: { id: 999, status: 'deleted' },
      }),
    ];
    expect(
      filterOrderItemModifiersLocally(withDeletedParent, {
        search: '',
        orderItemId: '',
        modifierId: '',
      }),
    ).toHaveLength(3);
  });

  it('hydrates relations and computes KPI summary metrics', () => {
    const bare = [
      normalizeOrderItemModifier({ id: 1, orderItemId: 101, modifierId: 20, price: 2.5 }),
      normalizeOrderItemModifier({ id: 2, orderItemId: 102, modifierId: 22, price: 0.75 }),
    ];
    const hydrated = hydrateOrderItemModifiers(bare, buildOrderItemModifierLookupMaps(CATALOG));
    expect(hydrated[0].modifier?.name).toBe('Extra Bacon');
    expect(hydrated[0].orderItem?.quantity).toBe(2);

    const summary = calculateModifiersSummary(hydrated);
    expect(summary).toEqual({
      totalAttachments: 2,
      customizedItemCount: 2,
      totalUnitSurcharge: 3.25,
      totalLineSurcharge: 5.75, // (2.50 * 2) + (0.75 * 1)
      averageSurcharge: 1.63,
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildOrderItemLookupMaps,
  calculateOrderItemsSummary,
  computeOrderItemTotals,
  filterOrderItemsLocally,
  formatLineOrderLabel,
  hydrateOrderItemRelations,
  normalizeOrderItem,
} from '@/modules/restaurant-operations/pos/lib/order-items-format';
import type {
  OrderItemCatalogOptions,
  RawPosOrderItem,
} from '@/modules/restaurant-operations/pos/types/order-items';

const CATALOG: OrderItemCatalogOptions = {
  orders: [
    { id: 1, orderNumber: '0001', type: 'dine_in', businessStatus: 'in_progress', tableNumber: 'T-04' },
    { id: 2, orderNumber: '0002', type: 'take_out', businessStatus: 'pending' },
  ],
  products: [
    { id: 10, name: 'Classic Wagyu Burger', sku: 'BRG-001', basePrice: 12.5 },
    { id: 11, name: 'Fresh Lemonade', sku: 'DRK-003', basePrice: 4.0 },
  ],
  variants: [
    { id: 100, name: 'Double Patty', sku: 'BRG-001-DBL', price: 16.5, productId: 10 },
    { id: 101, name: 'Large Pitcher', sku: 'DRK-003-LG', price: 11.0, productId: 11 },
  ],
};

describe('order-items-format calculation accuracy & relational binding', () => {
  it('computes total_price strictly as (quantity * price) - discount with 2-decimal precision', () => {
    expect(
      computeOrderItemTotals({ quantity: 3, price: 12.5, discount: 6, tax: 2.52 }),
    ).toEqual({
      quantity: 3,
      price: 12.5,
      discount: 6,
      tax: 2.52,
      lineSubtotal: 37.5,
      totalPrice: 31.5,
    });

    // Clamps total_price at 0 when discount exceeds gross subtotal
    const clamped = computeOrderItemTotals({ quantity: 1, price: 5, discount: 10 });
    expect(clamped.lineSubtotal).toBe(5);
    expect(clamped.totalPrice).toBe(0);
  });

  it('normalizes snake_case API payloads and binds Order, Product, and optional Variant', () => {
    const lookups = buildOrderItemLookupMaps(CATALOG);
    const raw: RawPosOrderItem = {
      id: 50,
      order_id: 1,
      product_id: 10,
      variant_id: 100,
      quantity: 2,
      price: '16.50',
      discount: '3.00',
      tax_amount: '2.40',
      total_price: '30.00',
      kitchen_status: 'preparing',
      status: 'active',
      notes: 'Medium rare',
      created_at: '2026-12-15T13:00:00Z',
    };

    const item = normalizeOrderItem(raw, lookups);
    expect(item.order?.orderNumber).toBe('0001');
    expect(formatLineOrderLabel(item)).toBe('#0001');
    expect(item.product?.name).toBe('Classic Wagyu Burger');
    expect(item.variant?.name).toBe('Double Patty');
    expect(item.lineSubtotal).toBe(33);
    expect(item.discount).toBe(3);
    expect(item.tax).toBe(2.4);
    expect(item.totalPrice).toBe(30);
    expect(item.kitchenStatus).toBe('preparing');
  });

  it('hydrates missing Order, Product, and Variant references once catalogs load', () => {
    const bare = normalizeOrderItem({
      id: 51,
      orderId: 2,
      productId: 11,
      variantId: 101,
      quantity: 2,
      price: 11,
      discount: 1,
      kitchenStatus: 'ready',
    });
    expect(bare.product?.name).toBe('Product #11');
    expect(bare.variant?.name).toBe('Variant #101');

    const [hydrated] = hydrateOrderItemRelations([bare], buildOrderItemLookupMaps(CATALOG));
    expect(hydrated.order?.orderNumber).toBe('0002');
    expect(hydrated.product?.name).toBe('Fresh Lemonade');
    expect(hydrated.variant?.name).toBe('Large Pitcher');
    expect(hydrated.totalPrice).toBe(21);
  });

  it('computes summary metrics and filters by search, orderId, and kitchenStatus', () => {
    const lookups = buildOrderItemLookupMaps(CATALOG);
    const items = [
      normalizeOrderItem(
        {
          id: 1,
          orderId: 1,
          productId: 10,
          variantId: 100,
          quantity: 2,
          price: 16.5,
          discount: 3,
          tax: 2.4,
          kitchenStatus: 'preparing',
        },
        lookups,
      ),
      normalizeOrderItem(
        {
          id: 2,
          orderId: 2,
          productId: 11,
          variantId: null,
          quantity: 3,
          price: 4,
          discount: 0,
          tax: 0.96,
          kitchenStatus: 'ready',
        },
        lookups,
      ),
      normalizeOrderItem(
        {
          id: 3,
          orderId: 2,
          productId: 10,
          quantity: 1,
          price: 12.5,
          discount: 0,
          kitchenStatus: 'cancelled',
        },
        lookups,
      ),
    ];

    const summary = calculateOrderItemsSummary(items);
    expect(summary.totalLines).toBe(3);
    expect(summary.totalUnits).toBe(5);
    expect(summary.inKitchenCount).toBe(1);
    expect(summary.readyCount).toBe(1);
    expect(summary.grossSubtotal).toBe(45);
    expect(summary.totalDiscounts).toBe(3);
    expect(summary.totalTax).toBe(3.36);
    expect(summary.netTotal).toBe(42);

    expect(filterOrderItemsLocally(items, { search: 'wagyu', orderId: '', kitchenStatus: '' })).toHaveLength(2);
    expect(filterOrderItemsLocally(items, { search: '', orderId: '1', kitchenStatus: '' })).toHaveLength(1);
    expect(filterOrderItemsLocally(items, { search: '', orderId: '', kitchenStatus: 'ready' })).toHaveLength(1);
  });
});

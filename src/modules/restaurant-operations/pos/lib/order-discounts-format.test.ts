import { describe, expect, it } from 'vitest';
import {
  buildOrderDiscountLookupMaps,
  calculateOrderDiscountsSummary,
  computeOrderDiscountAmount,
  filterOrderDiscountsLocally,
  normalizeOrderDiscount,
  recalculateOrderAfterDiscount,
  sumOrderDiscounts,
  validateOrderDiscount,
} from '@/modules/restaurant-operations/pos/lib/order-discounts-format';
import type {
  OrderDiscountCatalogOptions,
  OrderDiscountOrderRef,
  RawPosOrderDiscount,
} from '@/modules/restaurant-operations/pos/types/order-discounts';

const ORDER_1: OrderDiscountOrderRef = {
  id: 1,
  orderNumber: '0001',
  subtotal: 40.0,
  taxTotal: 3.2,
  discountTotal: 6.0,
  tipTotal: 0,
  total: 37.2,
  paidTotal: 0,
  balanceDue: 37.2,
  logicalStatus: 'active',
};

const ORDER_2: OrderDiscountOrderRef = {
  id: 2,
  orderNumber: '0002',
  subtotal: 100.0,
  taxTotal: 8.0,
  discountTotal: 0,
  tipTotal: 5.0,
  total: 113.0,
  paidTotal: 50.0,
  balanceDue: 63.0,
  logicalStatus: 'active',
};

const CATALOG: OrderDiscountCatalogOptions = {
  orders: [ORDER_1, ORDER_2],
  promoCodes: [
    { id: 10, code: 'HAPPY15', name: 'Happy Hour 15%', discountType: 'percentage', value: 15, isActive: true },
  ],
};

describe('order-discounts-format validation & instant total recalculation', () => {
  it('computes percentage, fixed, and promo code discount amounts with 2-decimal precision', () => {
    expect(
      computeOrderDiscountAmount({ subtotal: 40, discountType: 'percentage', value: 15 }),
    ).toBe(6);
    expect(
      computeOrderDiscountAmount({ subtotal: 40, discountType: 'fixed', value: 7.25 }),
    ).toBe(7.25);
    expect(
      computeOrderDiscountAmount({
        subtotal: 80,
        discountType: 'promo_code',
        value: 12.5,
        promoValueMode: 'percentage',
      }),
    ).toBe(10);
  });

  it('rejects discounts that exceed the order subtotal or violate type constraints', () => {
    // Fixed amount exceeding subtotal
    const tooLarge = validateOrderDiscount({
      subtotal: 40,
      discountType: 'fixed',
      value: 45,
      amount: 45,
    });
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.error).toMatch(/cannot exceed the order subtotal/i);

    // Combined discounts exceeding subtotal
    const combinedTooLarge = validateOrderDiscount({
      subtotal: 40,
      existingOtherDiscounts: 30,
      discountType: 'fixed',
      value: 15,
      amount: 15,
    });
    expect(combinedTooLarge.valid).toBe(false);
    expect(combinedTooLarge.error).toMatch(/exceed the order subtotal/i);

    // Percentage > 100%
    const over100 = validateOrderDiscount({
      subtotal: 40,
      discountType: 'percentage',
      value: 120,
      amount: 48,
    });
    expect(over100.valid).toBe(false);

    // Missing promo code
    const missingCode = validateOrderDiscount({
      subtotal: 40,
      discountType: 'promo_code',
      value: 5,
      amount: 5,
      promoCode: '   ',
    });
    expect(missingCode.valid).toBe(false);

    // Valid discount within subtotal
    const valid = validateOrderDiscount({
      subtotal: 40,
      existingOtherDiscounts: 6,
      discountType: 'fixed',
      value: 10,
      amount: 10,
    });
    expect(valid.valid).toBe(true);
    expect(valid.error).toBeNull();
  });

  it('recalculates order discount_total, final total, and balance_due accurately', () => {
    // Applying a $20 discount on ORDER_2 (sub 100, tax 8, tip 5, paid 50):
    // total = 100 + 8 + 5 - 20 = 93.00; balanceDue = 93 - 50 = 43.00
    const discounted = recalculateOrderAfterDiscount(ORDER_2, 20);
    expect(discounted.discountTotal).toBe(20);
    expect(discounted.total).toBe(93);
    expect(discounted.balanceDue).toBe(43);

    // Removing the $6 discount from ORDER_1 restores total to 40 + 3.20 = 43.20
    const restored = recalculateOrderAfterDiscount(ORDER_1, 0);
    expect(restored.discountTotal).toBe(0);
    expect(restored.total).toBe(43.2);
    expect(restored.balanceDue).toBe(43.2);
  });

  it('normalizes snake_case rows, aggregates KPIs, and filters locally', () => {
    const lookups = buildOrderDiscountLookupMaps(CATALOG);
    const raw: RawPosOrderDiscount = {
      id: 1,
      order_id: 1,
      name: 'Happy Hour 15%',
      discount_type: 'percentage',
      value: '15',
      discount_amount: '6.00',
      promo_code: null,
      reason: 'Bar promo',
    };
    const row1 = normalizeOrderDiscount(raw, lookups);
    const row2 = normalizeOrderDiscount(
      {
        id: 2,
        orderId: 2,
        name: 'VIP Coupon',
        discountType: 'promo_code',
        promoCode: 'VIP10',
        value: 10,
        amount: 10,
      },
      lookups,
    );

    expect(row1.amount).toBe(6);
    expect(row1.order?.orderNumber).toBe('0001');
    expect(sumOrderDiscounts([row1, row2], 1)).toBe(6);

    const summary = calculateOrderDiscountsSummary([row1, row2]);
    expect(summary).toEqual({
      totalDiscountsCount: 2,
      discountedOrdersCount: 2,
      totalSavingsAmount: 16,
      averageDiscountPct: 12.5, // avg of 15% and 10%
    });

    expect(filterOrderDiscountsLocally([row1, row2], { search: 'VIP10', orderId: '', discountType: '' })).toHaveLength(1);
    expect(filterOrderDiscountsLocally([row1, row2], { search: '', orderId: '', discountType: 'percentage' })).toHaveLength(1);
  });
});

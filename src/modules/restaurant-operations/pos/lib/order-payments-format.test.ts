import { describe, expect, it } from 'vitest';
import {
  calculateOrderPaymentsSummary,
  cascadeRemovePaymentsForOrder,
  filterOrderPaymentsLocally,
  formatPaymentOrderLabel,
  normalizeOrderPayment,
  recalculateOrderAfterPayment,
} from '@/modules/restaurant-operations/pos/lib/order-payments-format';
import type {
  OrderPaymentOrderRef,
  RawPosOrderPayment,
} from '@/modules/restaurant-operations/pos/types/order-payments';

const OPEN_ORDER: OrderPaymentOrderRef = {
  id: 42,
  orderNumber: '0042',
  subtotal: 20.0,
  taxTotal: 2.0,
  discountTotal: 0,
  tipTotal: 0,
  total: 22.0,
  paidTotal: 0,
  balanceDue: 22.0,
  isPaid: false,
  type: 'dine_in',
  businessStatus: 'in_progress',
};

describe('order-payments-format balance update, tip tracking & refund logic', () => {
  it('updates paid_total, balance_due, tip_total, and is_paid on full settlement with tip', () => {
    // Paying $22.00 tender + $3.50 tip on a $22.00 order:
    // tipTotal -> 3.50, total -> 25.50, paidTotal -> 25.50, balanceDue -> 0.00, isPaid -> true
    const settled = recalculateOrderAfterPayment(OPEN_ORDER, {
      amount: 22.0,
      tipAmount: 3.5,
      isRefund: false,
    });

    expect(settled.tipTotal).toBe(3.5);
    expect(settled.total).toBe(25.5);
    expect(settled.paidTotal).toBe(25.5);
    expect(settled.balanceDue).toBe(0);
    expect(settled.isPaid).toBe(true);
    expect(settled.businessStatus).toBe('paid');
  });

  it('keeps remaining food balance accurate on partial payment with tip', () => {
    // Paying $10.00 tender + $2.00 tip on a $22.00 order:
    // tipTotal -> 2.00, total -> 24.00, paidTotal -> 12.00, balanceDue -> 12.00, isPaid -> false
    const partial = recalculateOrderAfterPayment(OPEN_ORDER, {
      amount: 10.0,
      tipAmount: 2.0,
      isRefund: false,
    });

    expect(partial.tipTotal).toBe(2);
    expect(partial.total).toBe(24);
    expect(partial.paidTotal).toBe(12);
    expect(partial.balanceDue).toBe(12);
    expect(partial.isPaid).toBe(false);
    expect(partial.businessStatus).toBe('partially_paid');
  });

  it('reverses paid_total and reopens balance_due when recording a refund (is_refund = true)', () => {
    const settled = recalculateOrderAfterPayment(OPEN_ORDER, {
      amount: 22.0,
      tipAmount: 3.0,
      isRefund: false,
    });

    const refunded = recalculateOrderAfterPayment(settled, {
      amount: 10.0,
      tipAmount: 0,
      isRefund: true,
    });

    expect(refunded.paidTotal).toBe(15);
    expect(refunded.balanceDue).toBe(10);
    expect(refunded.isPaid).toBe(false);
    expect(refunded.businessStatus).toBe('partially_paid');
  });

  it('normalizes snake_case order_payments rows, computes KPIs, filters, and cascades deletion', () => {
    const lookup = new Map<number, OrderPaymentOrderRef>([[42, OPEN_ORDER]]);
    const rawList: RawPosOrderPayment[] = [
      {
        id: 1,
        order_id: 42,
        amount: '22.00',
        method: 'card',
        provider: 'stripe',
        reference: 'pi_3Px123',
        tip_amount: '3.50',
        is_refund: false,
        status: 'completed',
      },
      {
        id: 2,
        order_id: 42,
        amount: '5.00',
        method: 'cash',
        provider: null,
        reference: 'REG-01',
        tip_amount: '0.00',
        is_refund: true,
        status: 'refunded',
      },
      {
        id: 3,
        order_id: 99,
        amount: '15.00',
        method: 'qr',
        provider: 'clover',
        reference: 'QR-990',
        tip_amount: '2.00',
        is_refund: false,
        status: 'completed',
      },
    ];

    const normalized = rawList.map((r) => normalizeOrderPayment(r, lookup));
    expect(formatPaymentOrderLabel(normalized[0])).toBe('#0042');
    expect(normalized[0].tipAmount).toBe(3.5);
    expect(normalized[1].isRefund).toBe(true);
    expect(normalized[2].method).toBe('qr');

    const summary = calculateOrderPaymentsSummary(normalized, [{ balanceDue: 12 }]);
    expect(summary).toEqual({
      totalPaymentsCount: 3,
      grossCollected: 37,
      tipsCollected: 5.5,
      refundsIssued: 5,
      netSettled: 37.5,
      openOrdersBalanceDue: 12,
    });

    expect(
      filterOrderPaymentsLocally(normalized, { search: 'clover', method: '', kind: '', orderId: '' }),
    ).toHaveLength(1);
    expect(
      filterOrderPaymentsLocally(normalized, { search: '', method: '', kind: 'refund', orderId: '' }),
    ).toHaveLength(1);

    const afterCascade = cascadeRemovePaymentsForOrder(normalized, 42);
    expect(afterCascade).toHaveLength(1);
    expect(afterCascade[0].orderId).toBe(99);
  });
});

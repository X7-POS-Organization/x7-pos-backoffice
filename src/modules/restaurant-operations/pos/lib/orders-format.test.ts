import { describe, expect, it } from 'vitest';
import {
  buildRelationLookupMaps,
  calculateOrdersSummary,
  computeOrderFinancials,
  filterOrdersLocally,
  formatCurrency,
  formatOrderNumber,
  hydrateOrderRelations,
  normalizeOrder,
  roundMoney,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import type { OrderRelationOptions, RawPosOrder } from '@/modules/restaurant-operations/pos/types/orders';

const RELATIONS: OrderRelationOptions = {
  merchants: [{ id: 2, name: 'Harbor Bistro Downtown' }],
  tables: [{ id: 10, number: 'T-04', capacity: 4, location: 'Main Dining' }],
  collaborators: [{ id: 5, name: 'Elena Server', role: 'waiter' }],
  customers: [{ id: 8, name: 'Acme Catering SpA', email: 'billing@acme.test' }],
  cashShifts: [{ id: 3, status: 'Open', cashDrawerId: 1 }],
};

describe('orders-format financial precision & relational binding', () => {
  it('rounds and formats monetary amounts strictly to 2 decimal places', () => {
    expect(roundMoney('28.005')).toBe(28.01);
    expect(roundMoney(19.994)).toBe(19.99);
    expect(roundMoney(null)).toBe(0);
    expect(formatCurrency(30.66)).toBe('$30.66');
    expect(formatCurrency(1200)).toBe('$1,200.00');
    expect(formatCurrency(0)).toBe('$0.00');
  });

  it('calculates total and balance_due with 2-decimal precision', () => {
    const result = computeOrderFinancials({
      subtotal: 40,
      taxTotal: 3.2,
      discountTotal: 6,
      tipTotal: 4.5,
      paidTotal: 20,
    });
    expect(result).toEqual({
      subtotal: 40,
      taxTotal: 3.2,
      discountTotal: 6,
      tipTotal: 4.5,
      total: 41.7,
      paidTotal: 20,
      balanceDue: 21.7,
      isPaid: false,
    });

    const settled = computeOrderFinancials({
      subtotal: 28,
      taxTotal: 2.66,
      discountTotal: 0,
      tipTotal: 0,
      paidTotal: 30.66,
    });
    expect(settled.total).toBe(30.66);
    expect(settled.balanceDue).toBe(0);
    expect(settled.isPaid).toBe(true);
  });

  it('normalizes snake_case and camelCase API payloads and binds all 5 relational entities', () => {
    const lookups = buildRelationLookupMaps(RELATIONS);
    const raw: RawPosOrder = {
      id: 101,
      order_number: '0101',
      type: 'dine_in',
      status: 'partially_paid',
      subtotal: '67.00',
      tax_total: '5.36',
      discount_total: '0.00',
      tip_total: '5.00',
      total: '77.36',
      paid_total: '40.00',
      balance_due: '37.36',
      merchant_id: 2,
      table_id: 10,
      collaborator_id: 5,
      customer_id: 8,
      cash_shift_id: 3,
      created_at: '2026-12-15T12:00:00Z',
    };

    const normalized = normalizeOrder(raw, lookups);
    expect(normalized.orderNumber).toBe('0101');
    expect(formatOrderNumber(normalized)).toBe('#0101');
    expect(normalized.status).toBe('partially_paid');
    expect(normalized.merchant).toEqual({ id: 2, name: 'Harbor Bistro Downtown' });
    expect(normalized.table?.number).toBe('T-04');
    expect(normalized.collaborator?.name).toBe('Elena Server');
    expect(normalized.customer?.name).toBe('Acme Catering SpA');
    expect(normalized.cashShift?.id).toBe(3);
    expect(normalized.total).toBe(77.36);
    expect(normalized.balanceDue).toBe(37.36);
    expect(normalized.isPaid).toBe(false);
  });

  it('hydrates missing relation names once lookup maps arrive', () => {
    const order = normalizeOrder({
      id: 2,
      orderNumber: '0002',
      type: 'dine_in',
      businessStatus: 'in_progress',
      merchantId: 2,
      tableId: 10,
      collaboratorId: 5,
      customerId: 8,
      cashShiftId: 3,
      subtotal: 10,
      total: 10,
      paidTotal: 0,
      balanceDue: 10,
    });
    expect(order.customer?.name).toBe('Customer #8');

    const [hydrated] = hydrateOrderRelations([order], buildRelationLookupMaps(RELATIONS));
    expect(hydrated.customer?.name).toBe('Acme Catering SpA');
    expect(hydrated.table?.number).toBe('T-04');
    expect(hydrated.collaborator?.name).toBe('Elena Server');
    expect(hydrated.merchant?.name).toBe('Harbor Bistro Downtown');
    expect(hydrated.cashShift?.status).toBe('Open');
  });

  it('computes summary metrics excluding cancelled orders from financial revenue', () => {
    const orders = [
      normalizeOrder({
        id: 1,
        orderNumber: '0001',
        type: 'dine_in',
        businessStatus: 'in_progress',
        subtotal: 20,
        taxTotal: 2,
        discountTotal: 0,
        tipTotal: 3,
        total: 25,
        paidTotal: 10,
        balanceDue: 15,
      }),
      normalizeOrder({
        id: 2,
        orderNumber: '0002',
        type: 'take_out',
        businessStatus: 'paid',
        subtotal: 15,
        taxTotal: 1.5,
        discountTotal: 1.5,
        tipTotal: 0,
        total: 15,
        paidTotal: 15,
        balanceDue: 0,
      }),
      normalizeOrder({
        id: 3,
        orderNumber: '0003',
        type: 'delivery',
        businessStatus: 'cancelled',
        subtotal: 50,
        total: 50,
        paidTotal: 0,
        balanceDue: 50,
      }),
    ];

    const summary = calculateOrdersSummary(orders);
    expect(summary.totalOrders).toBe(3);
    expect(summary.activeOrders).toBe(1);
    expect(summary.grossTotal).toBe(40);
    expect(summary.paidTotal).toBe(25);
    expect(summary.balanceDueTotal).toBe(15);
    expect(summary.taxTotal).toBe(3.5);
    expect(summary.discountTotal).toBe(1.5);
    expect(summary.tipTotal).toBe(3);
  });

  it('filters locally by order_number, status, and type', () => {
    const lookups = buildRelationLookupMaps(RELATIONS);
    const orders = [
      normalizeOrder(
        { id: 1, orderNumber: 'ORD-0010', type: 'dine_in', businessStatus: 'in_progress', customerId: 8 },
        lookups,
      ),
      normalizeOrder(
        { id: 2, orderNumber: 'ORD-0020', type: 'take_out', businessStatus: 'paid' },
        lookups,
      ),
    ];

    expect(filterOrdersLocally(orders, { search: '0010', status: '', type: '' })).toHaveLength(1);
    expect(filterOrdersLocally(orders, { search: '', status: 'paid', type: '' })).toHaveLength(1);
    expect(filterOrdersLocally(orders, { search: '', status: '', type: 'take_out' })).toHaveLength(1);
    expect(filterOrdersLocally(orders, { search: 'acme', status: '', type: '' })).toHaveLength(1);
  });
});

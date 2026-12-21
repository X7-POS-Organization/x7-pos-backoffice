import { describe, expect, it } from 'vitest';
import {
  buildOrderTaxLookupMaps,
  calculateOrderTaxesSummary,
  cascadeRemoveTaxesForOrder,
  computeOrderTaxAmount,
  filterOrderTaxesLocally,
  formatTaxOrderLabel,
  formatTaxRate,
  hydrateOrderTaxRelations,
  normalizeOrderTax,
  roundRate,
  toFractionalRate,
} from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import type {
  OrderTaxCatalogOptions,
  RawPosOrderTax,
} from '@/modules/restaurant-operations/pos/types/order-taxes';

const CATALOG: OrderTaxCatalogOptions = {
  orders: [
    { id: 1, orderNumber: '0001', subtotal: 28.0, taxTotal: 2.66, total: 30.66, logicalStatus: 'active' },
    { id: 2, orderNumber: '0002', subtotal: 40.0, taxTotal: 3.3, total: 43.3, logicalStatus: 'active' },
  ],
  taxRules: [
    { id: 10, name: 'Sales Tax', taxType: 'percentage', rate: 0.08, isActive: true },
    { id: 11, name: 'City Hospitality Fee', taxType: 'fixed', rate: 2.5, isActive: true },
  ],
};

describe('order-taxes-format precision standards & relational binding', () => {
  it('stores rates with 4-decimal precision and computes monetary amounts with 2-decimal precision', () => {
    expect(roundRate('0.08256')).toBe(0.0826);
    expect(toFractionalRate(0.0825)).toBe(0.0825);
    expect(toFractionalRate(8.25)).toBe(0.0825);

    // Fractional percentage rate: 40.00 * 0.0825 = 3.30
    expect(computeOrderTaxAmount(40, 0.0825, 'percentage')).toBe(3.3);
    // Percentage-point input: 28.00 * (8 / 100) = 2.24
    expect(computeOrderTaxAmount(28, 8, 'percentage')).toBe(2.24);
    // Fixed tax rate: $2.50 regardless of subtotal
    expect(computeOrderTaxAmount(40, 2.5, 'fixed')).toBe(2.5);

    expect(formatTaxRate(0.0825, 'percentage')).toBe('8.25%');
    expect(formatTaxRate(0.015, 'percentage')).toBe('1.50%');
    expect(formatTaxRate(2.5, 'fixed')).toBe('$2.50 Fixed');
  });

  it('normalizes snake_case payloads and binds parent Order records', () => {
    const lookups = buildOrderTaxLookupMaps(CATALOG);
    const raw: RawPosOrderTax = {
      id: 1,
      order_id: 1,
      tax_name: 'Sales Tax',
      tax_rate: '0.0800',
      tax_amount: '2.24',
    };

    const record = normalizeOrderTax(raw, lookups);
    expect(record.orderId).toBe(1);
    expect(record.name).toBe('Sales Tax');
    expect(record.rate).toBe(0.08);
    expect(record.amount).toBe(2.24);
    expect(formatTaxOrderLabel(record)).toBe('#0001');
    expect(record.order?.subtotal).toBe(28);
  });

  it('cascades deletion of parent Order and computes fiscal KPI summary', () => {
    const lookups = buildOrderTaxLookupMaps(CATALOG);
    const rows = [
      normalizeOrderTax({ id: 1, orderId: 1, name: 'Sales Tax', rate: 0.08, amount: 2.24 }, lookups),
      normalizeOrderTax({ id: 2, orderId: 1, name: 'City Tax', rate: 0.015, amount: 0.42 }, lookups),
      normalizeOrderTax(
        { id: 3, orderId: 2, name: 'Local Fee', rate: 2.5, rateType: 'fixed', amount: 2.5 },
        lookups,
      ),
    ];

    const summary = calculateOrderTaxesSummary(rows);
    expect(summary).toEqual({
      totalEntries: 3,
      taxedOrdersCount: 2,
      totalTaxAmount: 5.16,
      averageEffectiveRatePct: 4.75, // average of 8.00% and 1.50%
    });

    const afterCascade = cascadeRemoveTaxesForOrder(rows, 1);
    expect(afterCascade).toHaveLength(1);
    expect(afterCascade[0].orderId).toBe(2);

    expect(filterOrderTaxesLocally(rows, { search: 'city', orderId: '', taxName: '' })).toHaveLength(1);
    expect(filterOrderTaxesLocally(rows, { search: '', orderId: '1', taxName: '' })).toHaveLength(2);
  });

  it('hydrates parent Order references once the orders catalog arrives', () => {
    const bare = [normalizeOrderTax({ id: 1, orderId: 2, name: 'VAT', rate: 0.1, amount: 4 })];
    expect(bare[0].order?.subtotal).toBe(0);

    const [hydrated] = hydrateOrderTaxRelations(bare, buildOrderTaxLookupMaps(CATALOG));
    expect(hydrated.order?.orderNumber).toBe('0002');
    expect(hydrated.order?.subtotal).toBe(40);
  });
});

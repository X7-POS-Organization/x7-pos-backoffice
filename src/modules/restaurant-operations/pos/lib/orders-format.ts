import type {
  OrderBusinessStatus,
  OrderCashShiftRef,
  OrderCollaboratorRef,
  OrderCustomerRef,
  OrderFinancialAggregates,
  OrderLogicalStatus,
  OrderMerchantRef,
  OrderRelationOptions,
  OrdersSummaryMetrics,
  OrderTableRef,
  OrderType,
  PosOrder,
  RawPosOrder,
} from '@/modules/restaurant-operations/pos/types/orders';

const LOGICAL_STATUSES = new Set<string>(['active', 'deleted']);

const KNOWN_BUSINESS_STATUSES = new Set<OrderBusinessStatus>([
  'pending',
  'open',
  'in_progress',
  'preparing',
  'ready',
  'completed',
  'partially_paid',
  'paid',
  'closed',
  'cancelled',
]);

const KNOWN_ORDER_TYPES = new Set<OrderType>(['dine_in', 'take_out', 'delivery']);

const ACTIVE_BUSINESS_STATUSES = new Set<OrderBusinessStatus>([
  'pending',
  'open',
  'in_progress',
  'preparing',
  'ready',
  'partially_paid',
]);

/** Rounds a numeric or decimal-string value to exact 2-decimal precision. */
export function roundMoney(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(parsed)) return 0;
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

/** Formats a monetary value strictly to 2 decimal places (e.g. `$1,234.50`). */
export function formatCurrency(amount: number, currency = 'USD'): string {
  const safe = roundMoney(amount);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

/** Formats an order's display number consistently without duplicate leading `#`. */
export function formatOrderNumber(order: Pick<PosOrder, 'id' | 'orderNumber' | 'displayId'>): string {
  const raw = (order.displayId || order.orderNumber || '').trim();
  if (!raw) return `#${String(order.id).padStart(4, '0')}`;
  return raw.startsWith('#') ? raw : `#${raw}`;
}

/** Computes `total` and `balanceDue` deterministically with 2-decimal precision. */
export function computeOrderFinancials(input: {
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  tipTotal: number;
  paidTotal: number;
}): OrderFinancialAggregates & { isPaid: boolean } {
  const subtotal = Math.max(0, roundMoney(input.subtotal));
  const taxTotal = Math.max(0, roundMoney(input.taxTotal));
  const discountTotal = Math.max(0, roundMoney(input.discountTotal));
  const tipTotal = Math.max(0, roundMoney(input.tipTotal));
  const paidTotal = Math.max(0, roundMoney(input.paidTotal));

  const total = Math.max(0, roundMoney(subtotal + taxTotal + tipTotal - discountTotal));
  const balanceDue = Math.max(0, roundMoney(total - paidTotal));
  const isPaid = total > 0 ? balanceDue === 0 : paidTotal > 0;

  return {
    subtotal,
    taxTotal,
    discountTotal,
    tipTotal,
    total,
    paidTotal,
    balanceDue,
    isPaid,
  };
}

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  dine_in: 'Dine In',
  take_out: 'Take Out',
  delivery: 'Delivery',
};

export const ORDER_TYPE_ICONS: Record<OrderType, string> = {
  dine_in: 'restaurant',
  take_out: 'takeout_dining',
  delivery: 'delivery_dining',
};

export const ORDER_TYPE_BADGE_CLASSES: Record<OrderType, string> = {
  dine_in: 'bg-blue-500/10 text-blue-700 border border-blue-200',
  take_out: 'bg-amber-500/10 text-amber-800 border border-amber-200',
  delivery: 'bg-purple-500/10 text-purple-700 border border-purple-200',
};

export const ORDER_STATUS_LABELS: Record<OrderBusinessStatus, string> = {
  pending: 'Pending',
  open: 'Open',
  in_progress: 'In Progress',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Completed',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export const ORDER_STATUS_BADGE_CLASSES: Record<OrderBusinessStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-800 border border-amber-200',
  open: 'bg-sky-500/10 text-sky-700 border border-sky-200',
  in_progress: 'bg-blue-500/10 text-blue-700 border border-blue-200',
  preparing: 'bg-indigo-500/10 text-indigo-700 border border-indigo-200',
  ready: 'bg-teal-500/10 text-teal-700 border border-teal-200',
  partially_paid: 'bg-orange-500/10 text-orange-700 border border-orange-200',
  completed: 'bg-emerald-500/10 text-emerald-700 border border-emerald-200',
  paid: 'bg-green-500/10 text-green-700 border border-green-200',
  closed: 'bg-[#5f5e5e]/15 text-[#5f5e5e] border border-[#d5cfc4]',
  cancelled: 'bg-red-500/10 text-[#ae001a] border border-red-200',
};

export const ORDER_STATUS_FILTER_OPTIONS: Array<{ value: '' | OrderBusinessStatus; label: string }> = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'partially_paid', label: 'Partially Paid' },
  { value: 'completed', label: 'Completed' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const ORDER_TYPE_FILTER_OPTIONS: Array<{ value: '' | OrderType; label: string }> = [
  { value: '', label: 'All Types' },
  { value: 'dine_in', label: 'Dine In' },
  { value: 'take_out', label: 'Take Out' },
  { value: 'delivery', label: 'Delivery' },
];

function parseOrderType(value?: string | null): OrderType {
  const normalized = String(value ?? 'dine_in').toLowerCase().trim();
  if (KNOWN_ORDER_TYPES.has(normalized as OrderType)) {
    return normalized as OrderType;
  }
  if (normalized === 'takeaway' || normalized === 'pickup') return 'take_out';
  return 'dine_in';
}

function parseBusinessStatus(raw: RawPosOrder): OrderBusinessStatus {
  const candidates = [raw.businessStatus, raw.business_status, raw.status];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = String(candidate).toLowerCase().trim();
    if (LOGICAL_STATUSES.has(normalized)) continue;
    if (normalized === 'canceled') return 'cancelled';
    if (KNOWN_BUSINESS_STATUSES.has(normalized as OrderBusinessStatus)) {
      return normalized as OrderBusinessStatus;
    }
  }
  return 'pending';
}

function parseLogicalStatus(raw: RawPosOrder): OrderLogicalStatus {
  const candidate = String(raw.logicalStatus ?? raw.logical_status ?? raw.status ?? 'active')
    .toLowerCase()
    .trim();
  return candidate === 'deleted' ? 'deleted' : 'active';
}

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export interface RelationLookupMaps {
  merchants?: Map<number, OrderMerchantRef>;
  tables?: Map<number, OrderTableRef>;
  collaborators?: Map<number, OrderCollaboratorRef>;
  customers?: Map<number, OrderCustomerRef>;
  cashShifts?: Map<number, OrderCashShiftRef>;
}

export function buildRelationLookupMaps(relations: OrderRelationOptions): RelationLookupMaps {
  return {
    merchants: new Map(relations.merchants.map((m) => [m.id, m])),
    tables: new Map(relations.tables.map((t) => [t.id, t])),
    collaborators: new Map(relations.collaborators.map((c) => [c.id, c])),
    customers: new Map(relations.customers.map((c) => [c.id, c])),
    cashShifts: new Map(relations.cashShifts.map((s) => [s.id, s])),
  };
}

/** Normalizes any backend `GET /orders` payload into a strict `PosOrder` with bound relations and 2-decimal financials. */
export function normalizeOrder(raw: RawPosOrder, lookups?: RelationLookupMaps): PosOrder {
  const id = Number(raw.id);

  const merchantId = toNullableId(raw.merchantId ?? raw.merchant_id ?? raw.merchant?.id) ?? 0;
  const tableId = toNullableId(raw.tableId ?? raw.table_id ?? raw.table?.id);
  const collaboratorId = toNullableId(raw.collaboratorId ?? raw.collaborator_id ?? raw.collaborator?.id);
  const customerId = toNullableId(raw.customerId ?? raw.customer_id ?? raw.customer?.id);
  const rawShift = raw.cashShift ?? raw.cash_shift ?? null;
  const cashShiftId = toNullableId(raw.cashShiftId ?? raw.cash_shift_id ?? rawShift?.id);

  const merchant: OrderMerchantRef | null =
    raw.merchant && raw.merchant.id
      ? { id: Number(raw.merchant.id), name: String(raw.merchant.name ?? `Merchant #${raw.merchant.id}`) }
      : merchantId > 0
      ? lookups?.merchants?.get(merchantId) ?? { id: merchantId, name: `Merchant #${merchantId}` }
      : null;

  const table: OrderTableRef | null =
    raw.table && raw.table.id
      ? {
          id: Number(raw.table.id),
          number: String(raw.table.number ?? raw.table.name ?? raw.table.id),
          capacity: raw.table.capacity ?? null,
          status: raw.table.status ?? null,
          location: raw.table.location ?? null,
        }
      : tableId
      ? lookups?.tables?.get(tableId) ?? { id: tableId, number: String(tableId) }
      : null;

  const collaborator: OrderCollaboratorRef | null =
    raw.collaborator && raw.collaborator.id
      ? {
          id: Number(raw.collaborator.id),
          name: String(raw.collaborator.name ?? `Staff #${raw.collaborator.id}`),
          role: raw.collaborator.role ?? null,
          status: raw.collaborator.status ?? null,
        }
      : collaboratorId
      ? lookups?.collaborators?.get(collaboratorId) ?? {
          id: collaboratorId,
          name: `Staff #${collaboratorId}`,
        }
      : null;

  const customer: OrderCustomerRef | null =
    raw.customer && raw.customer.id
      ? {
          id: Number(raw.customer.id),
          name: String(raw.customer.name ?? `Customer #${raw.customer.id}`),
          email: raw.customer.email ?? null,
          phone: raw.customer.phone ?? null,
        }
      : customerId
      ? lookups?.customers?.get(customerId) ?? { id: customerId, name: `Customer #${customerId}` }
      : null;

  const cashShift: OrderCashShiftRef | null =
    rawShift && rawShift.id
      ? {
          id: Number(rawShift.id),
          status: rawShift.status ?? null,
          cashDrawerId: rawShift.cashDrawerId ?? rawShift.cash_drawer_id ?? null,
          openedAt: rawShift.openedAt ?? rawShift.opened_at ?? null,
        }
      : cashShiftId
      ? lookups?.cashShifts?.get(cashShiftId) ?? { id: cashShiftId }
      : null;

  const subtotal = roundMoney(raw.subtotal);
  const taxTotal = roundMoney(raw.taxTotal ?? raw.tax_total);
  const discountTotal = roundMoney(raw.discountTotal ?? raw.discount_total);
  const tipTotal = roundMoney(raw.tipTotal ?? raw.tip_total);
  const paidTotal = roundMoney(raw.paidTotal ?? raw.paid_total);

  const hasExplicitTotal = raw.total !== null && raw.total !== undefined && raw.total !== '';
  const computedTotal = Math.max(0, roundMoney(subtotal + taxTotal + tipTotal - discountTotal));
  const total = hasExplicitTotal ? roundMoney(raw.total) : computedTotal;

  const hasExplicitBalance =
    (raw.balanceDue !== null && raw.balanceDue !== undefined && raw.balanceDue !== '') ||
    (raw.balance_due !== null && raw.balance_due !== undefined && raw.balance_due !== '');
  const balanceDue = hasExplicitBalance
    ? roundMoney(raw.balanceDue ?? raw.balance_due)
    : Math.max(0, roundMoney(total - paidTotal));

  const isPaid =
    typeof raw.isPaid === 'boolean'
      ? raw.isPaid
      : typeof raw.is_paid === 'boolean'
      ? raw.is_paid
      : total > 0 && balanceDue === 0;

  const orderNumber = String(
    raw.orderNumber ?? raw.order_number ?? raw.displayId ?? raw.display_id ?? String(id).padStart(4, '0'),
  );

  return {
    id,
    orderNumber,
    displayId: raw.displayId ?? raw.display_id ?? null,
    type: parseOrderType(raw.type),
    status: parseBusinessStatus(raw),
    logicalStatus: parseLogicalStatus(raw),
    kitchenStatus: raw.kitchenStatus ?? raw.kitchen_status ?? null,
    subtotal,
    taxTotal,
    discountTotal,
    tipTotal,
    total,
    paidTotal,
    balanceDue,
    isPaid,
    deliveryAddress: raw.deliveryAddress ?? raw.delivery_address ?? null,
    notes: raw.notes ?? null,
    merchantId,
    tableId,
    collaboratorId,
    customerId,
    cashShiftId,
    merchant,
    table,
    collaborator,
    customer,
    cashShift,
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
    closedAt: raw.closedAt ?? raw.closed_at ?? null,
    readyAt: raw.readyAt ?? raw.ready_at ?? null,
  };
}

/** Re-binds missing relational display entities on already-normalized orders once lookups finish loading. */
export function hydrateOrderRelations(orders: PosOrder[], lookups: RelationLookupMaps): PosOrder[] {
  return orders.map((order) => ({
    ...order,
    merchant:
      order.merchantId > 0
        ? lookups.merchants?.get(order.merchantId) ?? order.merchant
        : order.merchant,
    table:
      order.tableId !== null
        ? lookups.tables?.get(order.tableId) ?? order.table
        : order.table,
    collaborator:
      order.collaboratorId !== null
        ? lookups.collaborators?.get(order.collaboratorId) ?? order.collaborator
        : order.collaborator,
    customer:
      order.customerId !== null
        ? lookups.customers?.get(order.customerId) ?? order.customer
        : order.customer,
    cashShift:
      order.cashShiftId !== null
        ? lookups.cashShifts?.get(order.cashShiftId) ?? order.cashShift
        : order.cashShift,
  }));
}

export function isActiveOrder(order: Pick<PosOrder, 'status'>): boolean {
  return ACTIVE_BUSINESS_STATUSES.has(order.status);
}

/** Computes real-time financial and operational KPI metrics across a list of orders. */
export function calculateOrdersSummary(orders: PosOrder[]): OrdersSummaryMetrics {
  let activeOrders = 0;
  let grossTotal = 0;
  let paidTotal = 0;
  let balanceDueTotal = 0;
  let subtotalTotal = 0;
  let taxTotal = 0;
  let discountTotal = 0;
  let tipTotal = 0;

  for (const order of orders) {
    if (isActiveOrder(order)) activeOrders += 1;
    if (order.status !== 'cancelled') {
      grossTotal += order.total;
      paidTotal += order.paidTotal;
      balanceDueTotal += order.balanceDue;
      subtotalTotal += order.subtotal;
      taxTotal += order.taxTotal;
      discountTotal += order.discountTotal;
      tipTotal += order.tipTotal;
    }
  }

  return {
    totalOrders: orders.length,
    activeOrders,
    grossTotal: roundMoney(grossTotal),
    paidTotal: roundMoney(paidTotal),
    balanceDueTotal: roundMoney(balanceDueTotal),
    subtotalTotal: roundMoney(subtotalTotal),
    taxTotal: roundMoney(taxTotal),
    discountTotal: roundMoney(discountTotal),
    tipTotal: roundMoney(tipTotal),
  };
}

/** Client-side matcher for search by order number, ID, customer, table, or collaborator. */
export function filterOrdersLocally(
  orders: PosOrder[],
  filters: { search: string; status: '' | OrderBusinessStatus; type: '' | OrderType },
): PosOrder[] {
  const term = filters.search.trim().toLowerCase();
  return orders.filter((order) => {
    if (order.logicalStatus === 'deleted') return false;
    if (filters.status && order.status !== filters.status) return false;
    if (filters.type && order.type !== filters.type) return false;
    if (term) {
      const normalizedTerm = term.replace(/^#/, '');
      const haystack = [
        order.orderNumber,
        order.displayId ?? '',
        String(order.id),
        formatOrderNumber(order),
        order.customer?.name ?? 'walk-in guest',
        order.table ? `table ${order.table.number}` : '',
        order.collaborator?.name ?? '',
        order.merchant?.name ?? '',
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

import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  OrderPaymentMethod,
  OrderPaymentOrderRef,
  OrderPaymentsSummaryMetrics,
  OrderPaymentStatus,
  PosOrderPayment,
  RawPosOrderPayment,
} from '@/modules/restaurant-operations/pos/types/order-payments';

const KNOWN_METHODS = new Set<OrderPaymentMethod>(['cash', 'card', 'online', 'qr']);
const KNOWN_STATUSES = new Set<OrderPaymentStatus>([
  'completed',
  'pending',
  'failed',
  'refunded',
  'voided',
]);

export const ORDER_PAYMENT_METHOD_LABELS: Record<OrderPaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  online: 'Online',
  qr: 'QR Payment',
};

export const ORDER_PAYMENT_METHOD_ICONS: Record<OrderPaymentMethod, string> = {
  cash: 'payments',
  card: 'credit_card',
  online: 'language',
  qr: 'qr_code_2',
};

export const ORDER_PAYMENT_METHOD_BADGE_CLASSES: Record<OrderPaymentMethod, string> = {
  cash: 'bg-emerald-500/10 text-emerald-700 border border-emerald-200',
  card: 'bg-blue-500/10 text-blue-700 border border-blue-200',
  online: 'bg-purple-500/10 text-purple-700 border border-purple-200',
  qr: 'bg-amber-500/10 text-amber-800 border border-amber-200',
};

export const ORDER_PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  completed: 'Completed',
  pending: 'Pending',
  failed: 'Failed',
  refunded: 'Refunded',
  voided: 'Voided',
};

export const ORDER_PAYMENT_STATUS_BADGE_CLASSES: Record<OrderPaymentStatus, string> = {
  completed: 'bg-green-500/10 text-green-700 border border-green-200',
  pending: 'bg-amber-500/10 text-amber-800 border border-amber-200',
  failed: 'bg-red-500/10 text-[#ae001a] border border-red-200',
  refunded: 'bg-purple-500/10 text-purple-700 border border-purple-200',
  voided: 'bg-[#5f5e5e]/15 text-[#5f5e5e] border border-[#d5cfc4]',
};

export const PAYMENT_PROVIDER_SUGGESTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'None / Direct Cash Register' },
  { value: 'stripe', label: 'Stripe' },
  { value: 'clover', label: 'Clover' },
  { value: 'cardpointe', label: 'CardPointe' },
  { value: 'square', label: 'Square' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'apple_pay', label: 'Apple Pay' },
];

export function formatProviderName(provider: string | null | undefined): string {
  if (!provider || !provider.trim()) return 'Direct / Register';
  const map: Record<string, string> = {
    stripe: 'Stripe',
    clover: 'Clover',
    cardpointe: 'CardPointe',
    square: 'Square',
    paypal: 'PayPal',
    apple_pay: 'Apple Pay',
    cash_register: 'Cash Register',
  };
  const key = provider.trim().toLowerCase();
  return map[key] ?? provider.trim();
}

function parseMethod(raw: RawPosOrderPayment): OrderPaymentMethod {
  const candidate = String(raw.method ?? raw.paymentMethod ?? raw.payment_method ?? 'cash')
    .toLowerCase()
    .trim();
  if (KNOWN_METHODS.has(candidate as OrderPaymentMethod)) {
    return candidate as OrderPaymentMethod;
  }
  if (candidate.includes('qr')) return 'qr';
  if (candidate.includes('online') || candidate.includes('web')) return 'online';
  if (candidate.includes('card') || candidate.includes('credit') || candidate.includes('debit')) {
    return 'card';
  }
  return 'cash';
}

function parseStatus(raw: RawPosOrderPayment, isRefund: boolean): OrderPaymentStatus {
  const candidate = String(raw.status ?? (isRefund ? 'refunded' : 'completed'))
    .toLowerCase()
    .trim();
  if (KNOWN_STATUSES.has(candidate as OrderPaymentStatus)) {
    return candidate as OrderPaymentStatus;
  }
  if (candidate === 'paid' || candidate === 'succeeded') return 'completed';
  return isRefund ? 'refunded' : 'completed';
}

function toNullableId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Recalculates an order's `paidTotal`, `tipTotal`, `total`, `balanceDue`, `isPaid`, and `businessStatus`
 * after recording a payment (`isRefund: false`) or refund (`isRefund: true`).
 *
 * - Payment: adds `tipAmount` to `tipTotal` and `total`, adds `amount + tipAmount` to `paidTotal`,
 *   reduces `balanceDue` by `amount`, and marks `isPaid = true` when `balanceDue === 0`.
 * - Refund: deducts `amount` from `paidTotal`, deducts `tipAmount` from `tipTotal`/`total`,
 *   recomputes `balanceDue`, and updates `isPaid` accordingly.
 */
export function recalculateOrderAfterPayment(
  order: OrderPaymentOrderRef,
  payment: { amount: number; tipAmount: number; isRefund: boolean },
): OrderPaymentOrderRef {
  const cleanAmount = Math.max(0, roundMoney(payment.amount));
  const cleanTip = Math.max(0, roundMoney(payment.tipAmount));

  if (payment.isRefund) {
    const nextTipTotal = Math.max(0, roundMoney(order.tipTotal - cleanTip));
    const nextTotal = Math.max(0, roundMoney(order.total - cleanTip));
    const nextPaidTotal = Math.max(0, roundMoney(order.paidTotal - cleanAmount - cleanTip));
    const nextBalanceDue = Math.max(0, roundMoney(nextTotal - nextPaidTotal));
    const nextIsPaid = nextTotal > 0 && nextBalanceDue === 0;

    return {
      ...order,
      tipTotal: nextTipTotal,
      total: nextTotal,
      paidTotal: nextPaidTotal,
      balanceDue: nextBalanceDue,
      isPaid: nextIsPaid,
      businessStatus: nextIsPaid
        ? 'paid'
        : nextPaidTotal > 0
        ? 'partially_paid'
        : order.businessStatus ?? 'in_progress',
    };
  }

  const nextTipTotal = roundMoney(order.tipTotal + cleanTip);
  const nextTotal = roundMoney(order.total + cleanTip);
  const nextPaidTotal = roundMoney(order.paidTotal + cleanAmount + cleanTip);
  const nextBalanceDue = Math.max(0, roundMoney(nextTotal - nextPaidTotal));
  const nextIsPaid = nextTotal > 0 && nextBalanceDue === 0;

  return {
    ...order,
    tipTotal: nextTipTotal,
    total: nextTotal,
    paidTotal: nextPaidTotal,
    balanceDue: nextBalanceDue,
    isPaid: nextIsPaid,
    businessStatus: nextIsPaid ? 'paid' : nextPaidTotal > 0 ? 'partially_paid' : order.businessStatus,
  };
}

/** Normalizes any raw `order_payments` payload into a typed `PosOrderPayment`. */
export function normalizeOrderPayment(
  raw: RawPosOrderPayment,
  orderLookup?: Map<number, OrderPaymentOrderRef>,
): PosOrderPayment {
  const id = Number(raw.id);
  const orderId = toNullableId(raw.orderId ?? raw.order_id ?? raw.order?.id) ?? 0;
  const isRefund = Boolean(raw.isRefund ?? raw.is_refund ?? false);
  const amount = Math.max(0, roundMoney(raw.amount ?? 0));
  const tipAmount = Math.max(0, roundMoney(raw.tipAmount ?? raw.tip_amount ?? 0));
  const method = parseMethod(raw);
  const provider =
    (raw.provider ?? raw.paymentProvider ?? raw.payment_provider ?? null)?.trim() || null;
  const reference =
    (raw.reference ?? raw.transactionReference ?? raw.transaction_reference ?? null)?.trim() || null;
  const status = parseStatus(raw, isRefund);

  let order: OrderPaymentOrderRef | null = null;
  if (raw.order && raw.order.id) {
    const oId = Number(raw.order.id);
    const total = roundMoney(raw.order.total ?? 0);
    const paidTotal = roundMoney(raw.order.paidTotal ?? raw.order.paid_total ?? 0);
    const balanceDue =
      raw.order.balanceDue != null || raw.order.balance_due != null
        ? roundMoney(raw.order.balanceDue ?? raw.order.balance_due)
        : Math.max(0, roundMoney(total - paidTotal));
    order = {
      id: oId,
      orderNumber: String(
        raw.order.orderNumber ?? raw.order.order_number ?? String(oId).padStart(4, '0'),
      ),
      subtotal: roundMoney(raw.order.subtotal ?? 0),
      taxTotal: roundMoney(raw.order.taxTotal ?? raw.order.tax_total ?? 0),
      discountTotal: roundMoney(raw.order.discountTotal ?? raw.order.discount_total ?? 0),
      tipTotal: roundMoney(raw.order.tipTotal ?? raw.order.tip_total ?? 0),
      total,
      paidTotal,
      balanceDue,
      isPaid: Boolean(raw.order.isPaid ?? raw.order.is_paid ?? (total > 0 && balanceDue === 0)),
      type: raw.order.type ?? null,
      businessStatus: raw.order.businessStatus ?? raw.order.status ?? null,
    };
  } else if (orderId > 0) {
    order = orderLookup?.get(orderId) ?? null;
  }

  return {
    id,
    orderId,
    amount,
    method,
    provider,
    reference,
    tipAmount,
    isRefund,
    status,
    order,
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

/** Enforces cascading deletion (`ON DELETE CASCADE`) when a parent Order is deleted. */
export function cascadeRemovePaymentsForOrder(
  payments: PosOrderPayment[],
  deletedOrderId: number,
): PosOrderPayment[] {
  return payments.filter((p) => p.orderId !== deletedOrderId);
}

/** Computes real-time settlement KPI metrics across payments and open orders. */
export function calculateOrderPaymentsSummary(
  payments: PosOrderPayment[],
  openOrders: Array<{ balanceDue: number }>,
): OrderPaymentsSummaryMetrics {
  let grossCollected = 0;
  let tipsCollected = 0;
  let refundsIssued = 0;

  for (const p of payments) {
    if (p.status === 'failed' || p.status === 'voided') continue;
    if (p.isRefund) {
      refundsIssued += p.amount;
    } else {
      grossCollected += p.amount;
      tipsCollected += p.tipAmount;
    }
  }

  const openOrdersBalanceDue = openOrders.reduce(
    (sum, o) => sum + Math.max(0, roundMoney(o.balanceDue)),
    0,
  );

  return {
    totalPaymentsCount: payments.length,
    grossCollected: roundMoney(grossCollected),
    tipsCollected: roundMoney(tipsCollected),
    refundsIssued: roundMoney(refundsIssued),
    netSettled: roundMoney(grossCollected + tipsCollected - refundsIssued),
    openOrdersBalanceDue: roundMoney(openOrdersBalanceDue),
  };
}

/** Filters order payment rows locally by search query, method, refund flag, and order ID. */
export function filterOrderPaymentsLocally(
  payments: PosOrderPayment[],
  filters: {
    search: string;
    method: '' | OrderPaymentMethod;
    kind: '' | 'payment' | 'refund';
    orderId: string;
  },
): PosOrderPayment[] {
  const term = filters.search.trim().toLowerCase();
  const normalizedTerm = term.replace(/^#/, '');

  return payments.filter((p) => {
    if (filters.method && p.method !== filters.method) return false;
    if (filters.kind === 'payment' && p.isRefund) return false;
    if (filters.kind === 'refund' && !p.isRefund) return false;
    if (filters.orderId && String(p.orderId) !== filters.orderId) return false;

    if (term) {
      const haystack = [
        String(p.id),
        String(p.orderId),
        p.order?.orderNumber ?? '',
        p.method,
        ORDER_PAYMENT_METHOD_LABELS[p.method],
        p.provider ?? '',
        p.reference ?? '',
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

export function formatPaymentOrderLabel(
  payment: Pick<PosOrderPayment, 'orderId' | 'order'>,
): string {
  const num = payment.order?.orderNumber?.trim();
  if (!num) return `#${String(payment.orderId).padStart(4, '0')}`;
  return num.startsWith('#') ? num : `#${num}`;
}

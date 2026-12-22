import {
  LoyaltyPointsSource,
  LoyaltyPointsSourceFilter,
  LoyaltyPointTransactionStatusFilter,
  type LoyaltyPointTransaction,
  type LoyaltyPointTransactionCustomerSummary,
  type LoyaltyPointTransactionsMetrics,
} from './types';
import { formatPoints, parseNumericValue } from './loyalty-customers-helpers';

export const LOYALTY_POINTS_SOURCE_OPTIONS: readonly LoyaltyPointsSource[] = [
  LoyaltyPointsSource.ORDER,
  LoyaltyPointsSource.PAYMENT,
  LoyaltyPointsSource.REFERRAL,
  LoyaltyPointsSource.PROMOTION,
  LoyaltyPointsSource.MANUAL_ADJUST,
  LoyaltyPointsSource.REDEMPTION,
  LoyaltyPointsSource.ORDER_REVERSAL,
  LoyaltyPointsSource.REFUND_REVERSAL,
] as const;

export const LOYALTY_POINTS_SOURCE_LABELS: Record<LoyaltyPointsSource, string> = {
  [LoyaltyPointsSource.ORDER]: 'Order',
  [LoyaltyPointsSource.PAYMENT]: 'Payment',
  [LoyaltyPointsSource.REFERRAL]: 'Referral',
  [LoyaltyPointsSource.PROMOTION]: 'Promotion',
  [LoyaltyPointsSource.MANUAL_ADJUST]: 'Manual Adjust',
  [LoyaltyPointsSource.REDEMPTION]: 'Redemption',
  [LoyaltyPointsSource.ORDER_REVERSAL]: 'Order Reversal',
  [LoyaltyPointsSource.REFUND_REVERSAL]: 'Refund Reversal',
};

export function getPointTransactionSourceLabel(
  source: LoyaltyPointsSource | string,
): string {
  if (source in LOYALTY_POINTS_SOURCE_LABELS) {
    return LOYALTY_POINTS_SOURCE_LABELS[source as LoyaltyPointsSource];
  }
  return String(source).replace(/_/g, ' ');
}

/**
 * Returns distinct Tailwind badge pill classes for each LoyaltyPointsSource value.
 */
export function getPointTransactionSourceBadgeClasses(
  source: LoyaltyPointsSource,
): string {
  switch (source) {
    case LoyaltyPointsSource.ORDER:
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case LoyaltyPointsSource.PAYMENT:
      return 'bg-sky-100 text-sky-800 border border-sky-200';
    case LoyaltyPointsSource.REFERRAL:
      return 'bg-violet-100 text-violet-800 border border-violet-200';
    case LoyaltyPointsSource.PROMOTION:
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case LoyaltyPointsSource.MANUAL_ADJUST:
      return 'bg-indigo-100 text-indigo-800 border border-indigo-200';
    case LoyaltyPointsSource.REDEMPTION:
      return 'bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200';
    case LoyaltyPointsSource.ORDER_REVERSAL:
      return 'bg-orange-100 text-orange-800 border border-orange-200';
    case LoyaltyPointsSource.REFUND_REVERSAL:
      return 'bg-red-100 text-red-800 border border-red-200';
    default:
      return 'bg-zinc-100 text-zinc-700 border border-zinc-200';
  }
}

export function getPointTransactionPoints(
  transaction: LoyaltyPointTransaction,
): number {
  return parseNumericValue(transaction.points);
}

/**
 * Formats signed points with explicit "+" or "-" sign and US comma separators.
 */
export function formatSignedPoints(
  value: number | string | null | undefined,
): string {
  const num = parseNumericValue(value);
  if (num > 0) return `+${formatPoints(num)}`;
  if (num < 0) return `-${formatPoints(Math.abs(num))}`;
  return '0';
}

export function getPointTransactionDescription(
  transaction: LoyaltyPointTransaction,
): string {
  const raw = transaction.description?.trim();
  return raw && raw.length > 0 ? raw : '—';
}

export function getPointTransactionCustomerSummary(
  transaction: LoyaltyPointTransaction,
): LoyaltyPointTransactionCustomerSummary | null {
  return transaction.loyaltyCustomer ?? transaction.loyalty_customer ?? null;
}

export function getPointTransactionLoyaltyCustomerId(
  transaction: LoyaltyPointTransaction,
): string | number | null {
  const customer = getPointTransactionCustomerSummary(transaction);
  const raw =
    customer?.id ??
    transaction.loyaltyCustomerId ??
    transaction.loyalty_customer_id;
  return raw !== undefined && raw !== null && String(raw).trim() !== ''
    ? raw
    : null;
}

export function getPointTransactionOrderId(
  transaction: LoyaltyPointTransaction,
): string | number | null {
  const raw =
    transaction.order?.id ?? transaction.orderId ?? transaction.order_id;
  return raw !== undefined && raw !== null && String(raw).trim() !== ''
    ? raw
    : null;
}

export function getPointTransactionPaymentId(
  transaction: LoyaltyPointTransaction,
): string | number | null {
  const raw =
    transaction.payment?.id ?? transaction.paymentId ?? transaction.payment_id;
  return raw !== undefined && raw !== null && String(raw).trim() !== ''
    ? raw
    : null;
}

export function getPointTransactionCreatedAt(
  transaction: LoyaltyPointTransaction,
): string | Date | null {
  return transaction.createdAt ?? transaction.created_at ?? null;
}

export function isPointTransactionActive(
  transaction: LoyaltyPointTransaction,
): boolean {
  if (typeof transaction.is_active === 'boolean') return transaction.is_active;
  if (typeof transaction.isActive === 'boolean') return transaction.isActive;
  return true;
}

/**
 * Formats a transaction timestamp into a concise readable English date & time.
 */
export function formatPointTransactionDate(
  value: string | Date | null | undefined,
): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Computes summary metrics for the Loyalty Point Transactions Audit Hub Header:
 * - Points Issued: SUM(points) where points > 0
 * - Points Redeemed / Deducted: SUM(points) where points < 0
 * - Total Transactions: record count
 * - Net Points Balance: pointsIssued + pointsDeducted
 */
export function calculateLoyaltyPointTransactionMetrics(
  transactions: LoyaltyPointTransaction[],
): LoyaltyPointTransactionsMetrics {
  let pointsIssued = 0;
  let pointsDeducted = 0;

  for (const tx of transactions) {
    const pts = getPointTransactionPoints(tx);
    if (pts > 0) {
      pointsIssued += pts;
    } else if (pts < 0) {
      pointsDeducted += pts;
    }
  }

  return {
    pointsIssued,
    pointsDeducted,
    totalTransactions: transactions.length,
    netPointsBalance: pointsIssued + pointsDeducted,
  };
}

/**
 * Filters transactions in real time by transaction ID, description, loyalty customer ID,
 * order ID, payment ID, and source, combined with source filter.
 */
export function filterLoyaltyPointTransactions(
  transactions: LoyaltyPointTransaction[],
  searchQuery: string,
  sourceFilter: LoyaltyPointsSourceFilter = LoyaltyPointsSourceFilter.ALL,
  statusFilter: LoyaltyPointTransactionStatusFilter = LoyaltyPointTransactionStatusFilter.ALL,
): LoyaltyPointTransaction[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (
      sourceFilter !== LoyaltyPointsSourceFilter.ALL &&
      tx.source !== sourceFilter
    ) {
      return false;
    }

    if (statusFilter !== LoyaltyPointTransactionStatusFilter.ALL) {
      const isActive = isPointTransactionActive(tx);
      if (statusFilter === LoyaltyPointTransactionStatusFilter.ACTIVE && !isActive) {
        return false;
      }
      if (statusFilter === LoyaltyPointTransactionStatusFilter.INACTIVE && isActive) {
        return false;
      }
    }

    if (!normalizedQuery) return true;

    const customerSummary = getPointTransactionCustomerSummary(tx);
    const searchableFields = [
      String(tx.id ?? ''),
      tx.description ?? '',
      String(getPointTransactionLoyaltyCustomerId(tx) ?? ''),
      customerSummary?.customer?.name ?? '',
      customerSummary?.customer?.email ?? '',
      String(getPointTransactionOrderId(tx) ?? ''),
      String(getPointTransactionPaymentId(tx) ?? ''),
      tx.source ?? '',
      getPointTransactionSourceLabel(tx.source),
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalizedQuery),
    );
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV audit export for LoyaltyPointTransaction records.
 */
export function buildLoyaltyPointTransactionsCsv(
  transactions: LoyaltyPointTransaction[],
): string {
  const headers = [
    'ID',
    'Description',
    'Source',
    'Points',
    'Loyalty Customer ID',
    'Order ID',
    'Payment ID',
    'Created At',
    'Status',
  ];

  const rows = transactions.map((tx) => [
    escapeCsvCell(tx.id),
    escapeCsvCell(tx.description?.trim() ?? ''),
    escapeCsvCell(getPointTransactionSourceLabel(tx.source)),
    escapeCsvCell(getPointTransactionPoints(tx)),
    escapeCsvCell(getPointTransactionLoyaltyCustomerId(tx) ?? ''),
    escapeCsvCell(getPointTransactionOrderId(tx) ?? ''),
    escapeCsvCell(getPointTransactionPaymentId(tx) ?? ''),
    escapeCsvCell(formatPointTransactionDate(getPointTransactionCreatedAt(tx))),
    escapeCsvCell(isPointTransactionActive(tx) ? 'Active' : 'Inactive'),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Downloads the Loyalty Point Transactions CSV directly in the browser.
 * Default filename: loyalty_point_transactions_YYYY-MM-DD.csv
 */
export function downloadLoyaltyPointTransactionsCsv(
  transactions: LoyaltyPointTransaction[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyPointTransactionsCsv(transactions);
  const resolvedName =
    filename ??
    `loyalty_point_transactions_${new Date().toISOString().slice(0, 10)}.csv`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = resolvedName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return csvContent;
}

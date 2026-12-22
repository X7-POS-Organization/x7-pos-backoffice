import {
  LoyaltyRedemptionPeriodFilter,
  type LoyaltyRedemptionAuditLog,
  type LoyaltyRedemptionCashierStat,
  type LoyaltyRedemptionComplianceSummary,
  type LoyaltyRedemptionsMetrics,
} from './types';
import { formatPoints, parseNumericValue } from './loyalty-customers-helpers';

export const LOYALTY_REDEMPTION_PERIOD_OPTIONS: readonly LoyaltyRedemptionPeriodFilter[] = [
  LoyaltyRedemptionPeriodFilter.ALL,
  LoyaltyRedemptionPeriodFilter.TODAY,
  LoyaltyRedemptionPeriodFilter.LAST_7_DAYS,
  LoyaltyRedemptionPeriodFilter.LAST_30_DAYS,
] as const;

export const LOYALTY_REDEMPTION_PERIOD_LABELS: Record<
  LoyaltyRedemptionPeriodFilter,
  string
> = {
  [LoyaltyRedemptionPeriodFilter.ALL]: 'All',
  [LoyaltyRedemptionPeriodFilter.TODAY]: 'Today',
  [LoyaltyRedemptionPeriodFilter.LAST_7_DAYS]: 'Last 7 Days',
  [LoyaltyRedemptionPeriodFilter.LAST_30_DAYS]: 'Last 30 Days',
};

function normalizeIdValue(
  raw: number | string | null | undefined,
): string | number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  return trimmed.length > 0 ? raw : null;
}

export function getRedemptionMerchantId(
  log: LoyaltyRedemptionAuditLog,
): string | number | null {
  return normalizeIdValue(log.merchant_id ?? log.merchantId);
}

export function getRedemptionOrderId(
  log: LoyaltyRedemptionAuditLog,
): string | number | null {
  return normalizeIdValue(log.order?.id ?? log.order_id ?? log.orderId);
}

export function getRedemptionLoyaltyCustomerId(
  log: LoyaltyRedemptionAuditLog,
): string | number | null {
  return normalizeIdValue(log.loyalty_customer_id ?? log.loyaltyCustomerId);
}

export function getRedemptionPointsLockId(
  log: LoyaltyRedemptionAuditLog,
): string | number | null {
  return normalizeIdValue(log.loyalty_points_lock_id ?? log.loyaltyPointsLockId);
}

export function getRedemptionCashierUserId(
  log: LoyaltyRedemptionAuditLog,
): string | number | null {
  return normalizeIdValue(log.cashier_user_id ?? log.cashierUserId);
}

export function getRedemptionPoints(log: LoyaltyRedemptionAuditLog): number {
  return parseNumericValue(log.redeemed_points ?? log.redeemedPoints);
}

export function getRedemptionAmount(log: LoyaltyRedemptionAuditLog): number {
  return parseNumericValue(log.redeemed_amount ?? log.redeemedAmount);
}

export function getRedemptionCreatedAt(
  log: LoyaltyRedemptionAuditLog,
): string | Date | null {
  return log.created_at ?? log.createdAt ?? null;
}

/**
 * Formats redeemed monetary values with strict 2-decimal currency precision (en-US, USD).
 */
export function formatRedemptionCurrency(
  value: number | string | null | undefined,
  currency = 'USD',
): string {
  const num = parseNumericValue(value);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Formats redeemed point values with US comma separators.
 */
export function formatRedemptionPoints(
  value: number | string | null | undefined,
): string {
  return formatPoints(value);
}

/**
 * Formats an audit log timestamp into a concise readable English date & time.
 */
export function formatRedemptionTimestamp(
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
 * Checks whether a redemption audit log's created_at falls within the given period.
 */
export function isRedemptionInPeriod(
  log: LoyaltyRedemptionAuditLog,
  period: LoyaltyRedemptionPeriodFilter,
  referenceDate: Date = new Date(),
): boolean {
  if (period === LoyaltyRedemptionPeriodFilter.ALL) return true;

  const rawDate = getRedemptionCreatedAt(log);
  if (!rawDate) return false;
  const date = rawDate instanceof Date ? rawDate : new Date(rawDate);
  const timeMs = date.getTime();
  if (Number.isNaN(timeMs)) return false;

  if (period === LoyaltyRedemptionPeriodFilter.TODAY) {
    const startOfToday = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate(),
    ).getTime();
    return timeMs >= startOfToday;
  }

  const dayMs = 24 * 60 * 60 * 1000;
  if (period === LoyaltyRedemptionPeriodFilter.LAST_7_DAYS) {
    return timeMs >= referenceDate.getTime() - 7 * dayMs;
  }

  if (period === LoyaltyRedemptionPeriodFilter.LAST_30_DAYS) {
    return timeMs >= referenceDate.getTime() - 30 * dayMs;
  }

  return true;
}

/**
 * Returns sorted distinct cashier IDs present in the given redemption records.
 */
export function getDistinctCashierIds(
  redemptions: LoyaltyRedemptionAuditLog[],
): string[] {
  const unique = new Set<string>();
  for (const log of redemptions) {
    const cashierId = getRedemptionCashierUserId(log);
    if (cashierId !== null) {
      unique.add(String(cashierId));
    }
  }
  return Array.from(unique).sort((a, b) => {
    const numA = Number(a);
    const numB = Number(b);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return numA - numB;
    }
    return a.localeCompare(b);
  });
}

/**
 * Computes summary metrics for the Loyalty Redemptions Audit Control Header:
 * - Total Redeemed Points: SUM(redeemed_points)
 * - Total Redeemed Value: SUM(redeemed_amount)
 * - Authorizing Cashiers: count of unique cashier_user_id
 * - Total Redemptions: record count
 */
export function calculateLoyaltyRedemptionMetrics(
  redemptions: LoyaltyRedemptionAuditLog[],
): LoyaltyRedemptionsMetrics {
  let totalRedeemedPoints = 0;
  let totalRedeemedValue = 0;
  const uniqueCashiers = new Set<string>();

  for (const log of redemptions) {
    totalRedeemedPoints += getRedemptionPoints(log);
    totalRedeemedValue += getRedemptionAmount(log);
    const cashierId = getRedemptionCashierUserId(log);
    if (cashierId !== null) {
      uniqueCashiers.add(String(cashierId));
    }
  }

  return {
    totalRedeemedPoints,
    totalRedeemedValue,
    authorizingCashiers: uniqueCashiers.size,
    totalRedemptions: redemptions.length,
  };
}

/**
 * Filters redemption audit logs by search query (order_id, loyalty_customer_id,
 * cashier_user_id, or id), authorizing cashier filter, and period filter.
 */
export function filterLoyaltyRedemptions(
  redemptions: LoyaltyRedemptionAuditLog[],
  searchQuery: string,
  cashierFilter = 'ALL',
  periodFilter: LoyaltyRedemptionPeriodFilter = LoyaltyRedemptionPeriodFilter.ALL,
  referenceDate?: Date,
): LoyaltyRedemptionAuditLog[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const strippedQuery = normalizedQuery.startsWith('#')
    ? normalizedQuery.slice(1)
    : normalizedQuery;
  const effectiveRefDate = referenceDate ?? new Date();

  return redemptions.filter((log) => {
    if (cashierFilter && cashierFilter !== 'ALL') {
      const cashierId = getRedemptionCashierUserId(log);
      if (cashierId === null || String(cashierId) !== String(cashierFilter)) {
        return false;
      }
    }

    if (!isRedemptionInPeriod(log, periodFilter, effectiveRefDate)) {
      return false;
    }

    if (!normalizedQuery) return true;

    const idVal = String(log.id ?? '');
    const orderIdVal = String(getRedemptionOrderId(log) ?? '');
    const customerIdVal = String(getRedemptionLoyaltyCustomerId(log) ?? '');
    const cashierIdVal = String(getRedemptionCashierUserId(log) ?? '');

    const searchableFields = [
      idVal,
      `#${idVal}`,
      orderIdVal,
      orderIdVal ? `#${orderIdVal}` : '',
      customerIdVal,
      customerIdVal ? `#${customerIdVal}` : '',
      cashierIdVal,
      cashierIdVal ? `#${cashierIdVal}` : '',
      cashierIdVal ? `cashier #${cashierIdVal}` : '',
    ];

    return searchableFields.some((field) => {
      const lower = field.toLowerCase();
      return (
        lower.includes(normalizedQuery) ||
        (strippedQuery.length > 0 && lower.includes(strippedQuery))
      );
    });
  });
}

/**
 * Aggregates redemption counts, points, and redeemed value per unique cashier,
 * ordered by total redeemed value descending.
 */
export function getUniqueCashierStats(
  redemptions: LoyaltyRedemptionAuditLog[],
): LoyaltyRedemptionCashierStat[] {
  const statsMap = new Map<string, LoyaltyRedemptionCashierStat>();

  for (const log of redemptions) {
    const cashierId = getRedemptionCashierUserId(log);
    if (cashierId === null) continue;
    const key = String(cashierId);
    const existing = statsMap.get(key);
    const pts = getRedemptionPoints(log);
    const amount = getRedemptionAmount(log);

    if (existing) {
      existing.redemptionCount += 1;
      existing.totalRedeemedPoints += pts;
      existing.totalRedeemedValue += amount;
    } else {
      statsMap.set(key, {
        cashierId: key,
        redemptionCount: 1,
        totalRedeemedPoints: pts,
        totalRedeemedValue: amount,
      });
    }
  }

  return Array.from(statsMap.values()).sort((a, b) => {
    if (b.totalRedeemedValue !== a.totalRedeemedValue) {
      return b.totalRedeemedValue - a.totalRedeemedValue;
    }
    if (b.redemptionCount !== a.redemptionCount) {
      return b.redemptionCount - a.redemptionCount;
    }
    return a.cashierId.localeCompare(b.cashierId);
  });
}

/**
 * Computes full compliance summary statistics over the provided redemption audit logs.
 */
export function calculateRedemptionComplianceSummary(
  redemptions: LoyaltyRedemptionAuditLog[],
): LoyaltyRedemptionComplianceSummary {
  const metrics = calculateLoyaltyRedemptionMetrics(redemptions);
  const cashierStats = getUniqueCashierStats(redemptions);

  let largestRedemption: LoyaltyRedemptionAuditLog | null = null;
  let largestAmount = -Infinity;
  let largestPoints = -Infinity;

  for (const log of redemptions) {
    const amount = getRedemptionAmount(log);
    const points = getRedemptionPoints(log);
    if (
      amount > largestAmount ||
      (amount === largestAmount && points > largestPoints)
    ) {
      largestAmount = amount;
      largestPoints = points;
      largestRedemption = log;
    }
  }

  const averagePointsPerRedemption =
    metrics.totalRedemptions > 0
      ? metrics.totalRedeemedPoints / metrics.totalRedemptions
      : 0;
  const averageValuePerRedemption =
    metrics.totalRedemptions > 0
      ? metrics.totalRedeemedValue / metrics.totalRedemptions
      : 0;
  const effectiveValuePerPoint =
    metrics.totalRedeemedPoints > 0
      ? metrics.totalRedeemedValue / metrics.totalRedeemedPoints
      : 0;

  return {
    totalRedemptions: metrics.totalRedemptions,
    totalRedeemedPoints: metrics.totalRedeemedPoints,
    totalRedeemedValue: metrics.totalRedeemedValue,
    uniqueCashiers: metrics.authorizingCashiers,
    averagePointsPerRedemption,
    averageValuePerRedemption,
    effectiveValuePerPoint,
    topCashiers: cashierStats.slice(0, 5),
    largestRedemption,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV audit export for LoyaltyRedemptionAuditLog records.
 */
export function buildLoyaltyRedemptionsCsv(
  redemptions: LoyaltyRedemptionAuditLog[],
): string {
  const headers = [
    'ID',
    'Merchant ID',
    'Order ID',
    'Loyalty Customer ID',
    'Points Lock ID',
    'Cashier User ID',
    'Redeemed Points',
    'Redeemed Amount',
    'Timestamp',
  ];

  const rows = redemptions.map((log) => [
    escapeCsvCell(log.id),
    escapeCsvCell(getRedemptionMerchantId(log) ?? ''),
    escapeCsvCell(getRedemptionOrderId(log) ?? ''),
    escapeCsvCell(getRedemptionLoyaltyCustomerId(log) ?? ''),
    escapeCsvCell(getRedemptionPointsLockId(log) ?? ''),
    escapeCsvCell(getRedemptionCashierUserId(log) ?? ''),
    escapeCsvCell(getRedemptionPoints(log)),
    escapeCsvCell(getRedemptionAmount(log).toFixed(2)),
    escapeCsvCell(formatRedemptionTimestamp(getRedemptionCreatedAt(log))),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Downloads the Loyalty Redemption Audit Log CSV directly in the browser.
 * Default filename: loyalty_redemption_audit_log_YYYY-MM-DD.csv
 */
export function downloadLoyaltyRedemptionsCsv(
  redemptions: LoyaltyRedemptionAuditLog[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyRedemptionsCsv(redemptions);
  const resolvedName =
    filename ??
    `loyalty_redemption_audit_log_${new Date().toISOString().slice(0, 10)}.csv`;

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

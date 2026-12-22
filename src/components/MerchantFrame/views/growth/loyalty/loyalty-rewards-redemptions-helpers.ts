import {
  LoyaltyRewardsRedemptionStatusFilter,
  type LoyaltyRewardsRedemption,
  type LoyaltyRewardsRedemptionsMetrics,
  type RewardsRedemptionByDayStat,
  type RewardsRedemptionByRewardStat,
  type RewardsRedemptionSummaryReport,
  type RewardsRedemptionTopCustomerStat,
} from './types';
import { formatPoints, parseNumericValue } from './loyalty-customers-helpers';

function normalizeId(
  raw: number | string | null | undefined,
): number | string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  return trimmed.length > 0 ? raw : null;
}

export function isRewardsRedemptionActive(
  redemption: LoyaltyRewardsRedemption,
): boolean {
  if (typeof redemption.isActive === 'boolean') return redemption.isActive;
  if (typeof redemption.is_active === 'boolean') return redemption.is_active;
  return true;
}

export function getRewardsRedemptionLoyaltyCustomerId(
  redemption: LoyaltyRewardsRedemption,
): number | string | null {
  return normalizeId(
    redemption.loyaltyCustomer?.id ??
      redemption.loyalty_customer?.id ??
      redemption.loyaltyCustomerId ??
      redemption.loyalty_customer_id,
  );
}

export function getRewardsRedemptionCustomerName(
  redemption: LoyaltyRewardsRedemption,
): string {
  const customerObj =
    redemption.loyaltyCustomer?.customer ??
    redemption.loyalty_customer?.customer;
  const name = customerObj?.name?.trim();
  if (name) return name;

  const lcId = getRewardsRedemptionLoyaltyCustomerId(redemption);
  return lcId !== null ? `Loyalty Customer #${lcId}` : 'Unknown Customer';
}

export function getRewardsRedemptionRewardId(
  redemption: LoyaltyRewardsRedemption,
): number | string | null {
  return normalizeId(
    redemption.reward?.id ?? redemption.rewardId ?? redemption.reward_id,
  );
}

export function getRewardsRedemptionRewardName(
  redemption: LoyaltyRewardsRedemption,
): string {
  const name = redemption.reward?.name?.trim();
  if (name) return name;

  const rewardId = getRewardsRedemptionRewardId(redemption);
  return rewardId !== null ? `Reward #${rewardId}` : 'Unknown Reward';
}

export function getRewardsRedemptionOrderId(
  redemption: LoyaltyRewardsRedemption,
): number | string | null {
  return normalizeId(
    redemption.order?.id ?? redemption.orderId ?? redemption.order_id,
  );
}

export function getRewardsRedemptionPoints(
  redemption: LoyaltyRewardsRedemption,
): number {
  return Math.max(
    0,
    Math.trunc(
      parseNumericValue(
        redemption.redeemedPoints ?? redemption.redeemed_points,
      ),
    ),
  );
}

export function getRewardsRedemptionDate(
  redemption: LoyaltyRewardsRedemption,
): string | Date | null {
  return redemption.redeemedAt ?? redemption.redeemed_at ?? null;
}

export function formatRewardsRedemptionDate(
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

export function calculateLoyaltyRewardsRedemptionMetrics(
  redemptions: LoyaltyRewardsRedemption[],
): LoyaltyRewardsRedemptionsMetrics {
  let totalRedeemedPoints = 0;
  let activeRedemptions = 0;
  const uniqueOrders = new Set<string>();

  for (const record of redemptions) {
    totalRedeemedPoints += getRewardsRedemptionPoints(record);
    if (isRewardsRedemptionActive(record)) {
      activeRedemptions += 1;
    }
    const orderId = getRewardsRedemptionOrderId(record);
    if (orderId !== null) {
      uniqueOrders.add(String(orderId));
    }
  }

  return {
    totalRedemptions: redemptions.length,
    totalRedeemedPoints,
    uniqueOrderCount: uniqueOrders.size,
    activeRedemptions,
  };
}

/**
 * Filters LoyaltyRewardsRedemption records by customer ID / customer name,
 * reward ID / reward name, order ID, or redemption ID, plus active status.
 */
export function filterLoyaltyRewardsRedemptions(
  redemptions: LoyaltyRewardsRedemption[],
  searchQuery: string,
  statusFilter: LoyaltyRewardsRedemptionStatusFilter = LoyaltyRewardsRedemptionStatusFilter.ALL,
): LoyaltyRewardsRedemption[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const strippedQuery = normalizedQuery.startsWith('#')
    ? normalizedQuery.slice(1)
    : normalizedQuery;

  return redemptions.filter((record) => {
    if (statusFilter !== LoyaltyRewardsRedemptionStatusFilter.ALL) {
      const active = isRewardsRedemptionActive(record);
      if (
        statusFilter === LoyaltyRewardsRedemptionStatusFilter.ACTIVE &&
        !active
      ) {
        return false;
      }
      if (
        statusFilter === LoyaltyRewardsRedemptionStatusFilter.INACTIVE &&
        active
      ) {
        return false;
      }
    }

    if (!normalizedQuery) return true;

    const idVal = String(record.id ?? '');
    const customerIdVal = String(
      getRewardsRedemptionLoyaltyCustomerId(record) ?? '',
    );
    const underlyingCustomerId = String(
      record.loyaltyCustomer?.customer?.id ??
        record.loyalty_customer?.customer?.id ??
        '',
    );
    const customerName = getRewardsRedemptionCustomerName(record);
    const rewardIdVal = String(getRewardsRedemptionRewardId(record) ?? '');
    const rewardName = getRewardsRedemptionRewardName(record);
    const orderIdVal = String(getRewardsRedemptionOrderId(record) ?? '');

    const searchableFields = [
      idVal,
      `#${idVal}`,
      customerIdVal,
      customerIdVal ? `#${customerIdVal}` : '',
      underlyingCustomerId,
      customerName,
      rewardIdVal,
      rewardIdVal ? `#${rewardIdVal}` : '',
      rewardName,
      orderIdVal,
      orderIdVal ? `#${orderIdVal}` : '',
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

export function calculateRewardsRedemptionSummaryReport(
  redemptions: LoyaltyRewardsRedemption[],
): RewardsRedemptionSummaryReport {
  const metrics = calculateLoyaltyRewardsRedemptionMetrics(redemptions);

  const byRewardMap = new Map<string, RewardsRedemptionByRewardStat>();
  const byDayMap = new Map<string, RewardsRedemptionByDayStat>();
  const byCustomerMap = new Map<string, RewardsRedemptionTopCustomerStat>();

  for (const record of redemptions) {
    const pts = getRewardsRedemptionPoints(record);

    // Group by reward
    const rewardId = String(getRewardsRedemptionRewardId(record) ?? 'unknown');
    const rewardName = getRewardsRedemptionRewardName(record);
    const existingReward = byRewardMap.get(rewardId);
    if (existingReward) {
      existingReward.redemptionCount += 1;
      existingReward.totalRedeemedPoints += pts;
    } else {
      byRewardMap.set(rewardId, {
        rewardId,
        rewardName,
        redemptionCount: 1,
        totalRedeemedPoints: pts,
      });
    }

    // Group by day (YYYY-MM-DD)
    const rawDate = getRewardsRedemptionDate(record);
    let dateKey = 'Unknown Date';
    if (rawDate) {
      const parsed = rawDate instanceof Date ? rawDate : new Date(rawDate);
      if (!Number.isNaN(parsed.getTime())) {
        dateKey = parsed.toISOString().slice(0, 10);
      }
    }
    const existingDay = byDayMap.get(dateKey);
    if (existingDay) {
      existingDay.redemptionCount += 1;
      existingDay.totalRedeemedPoints += pts;
    } else {
      byDayMap.set(dateKey, {
        dateKey,
        redemptionCount: 1,
        totalRedeemedPoints: pts,
      });
    }

    // Group by customer
    const lcId = String(
      getRewardsRedemptionLoyaltyCustomerId(record) ?? 'unknown',
    );
    const customerName = getRewardsRedemptionCustomerName(record);
    const existingCustomer = byCustomerMap.get(lcId);
    if (existingCustomer) {
      existingCustomer.redemptionCount += 1;
      existingCustomer.totalRedeemedPoints += pts;
    } else {
      byCustomerMap.set(lcId, {
        loyaltyCustomerId: lcId,
        customerName,
        redemptionCount: 1,
        totalRedeemedPoints: pts,
      });
    }
  }

  const byReward = Array.from(byRewardMap.values()).sort(
    (a, b) =>
      b.totalRedeemedPoints - a.totalRedeemedPoints ||
      b.redemptionCount - a.redemptionCount,
  );

  const byDay = Array.from(byDayMap.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey),
  );

  const topCustomers = Array.from(byCustomerMap.values())
    .sort(
      (a, b) =>
        b.totalRedeemedPoints - a.totalRedeemedPoints ||
        b.redemptionCount - a.redemptionCount,
    )
    .slice(0, 10);

  return {
    totalRedemptions: metrics.totalRedemptions,
    totalRedeemedPoints: metrics.totalRedeemedPoints,
    uniqueOrderCount: metrics.uniqueOrderCount,
    averagePointsPerRedemption:
      metrics.totalRedemptions > 0
        ? metrics.totalRedeemedPoints / metrics.totalRedemptions
        : 0,
    byReward,
    byDay,
    topCustomers,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLoyaltyRewardsRedemptionsCsv(
  redemptions: LoyaltyRewardsRedemption[],
): string {
  const headers = [
    'ID',
    'Loyalty Customer ID',
    'Customer Name',
    'Reward ID',
    'Reward Name',
    'Order ID',
    'Redeemed Points',
    'Redemption Date',
    'Status',
  ];

  const rows = redemptions.map((record) => [
    escapeCsvCell(record.id),
    escapeCsvCell(getRewardsRedemptionLoyaltyCustomerId(record) ?? ''),
    escapeCsvCell(getRewardsRedemptionCustomerName(record)),
    escapeCsvCell(getRewardsRedemptionRewardId(record) ?? ''),
    escapeCsvCell(getRewardsRedemptionRewardName(record)),
    escapeCsvCell(getRewardsRedemptionOrderId(record) ?? ''),
    escapeCsvCell(getRewardsRedemptionPoints(record)),
    escapeCsvCell(
      formatRewardsRedemptionDate(getRewardsRedemptionDate(record)),
    ),
    escapeCsvCell(isRewardsRedemptionActive(record) ? 'Active' : 'Inactive'),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export function downloadLoyaltyRewardsRedemptionsCsv(
  redemptions: LoyaltyRewardsRedemption[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyRewardsRedemptionsCsv(redemptions);
  const resolvedName =
    filename ??
    `loyalty_rewards_redemptions_${new Date().toISOString().slice(0, 10)}.csv`;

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

export function buildLoyaltyRewardsRedemptionsSummaryText(
  redemptions: LoyaltyRewardsRedemption[],
): string {
  const metrics = calculateLoyaltyRewardsRedemptionMetrics(redemptions);
  return `Rewards Redemptions: ${formatPoints(
    metrics.totalRedemptions,
  )} total | Total Points Spent: ${formatPoints(
    metrics.totalRedeemedPoints,
  )} pts | Linked POS Orders: ${formatPoints(metrics.uniqueOrderCount)}`;
}

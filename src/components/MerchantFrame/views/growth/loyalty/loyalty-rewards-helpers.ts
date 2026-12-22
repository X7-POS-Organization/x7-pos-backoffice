import {
  LoyaltyRewardStatusFilter,
  LoyaltyRewardType,
  LoyaltyRewardTypeFilter,
  type LoyaltyReward,
  type LoyaltyRewardsMetrics,
} from './types';
import { formatPoints, parseNumericValue } from './loyalty-customers-helpers';

export type NormalizedRewardType =
  | 'CASHBACK'
  | 'DISCOUNT'
  | 'FREE_PRODUCT'
  | 'STORE_CREDIT';

export type ApiRewardType =
  | 'CASHBACK'
  | 'DISCOUNT'
  | 'FREE_ITEM'
  | 'STORE_CREDIT';

export const LOYALTY_REWARD_TYPE_FILTER_OPTIONS: readonly LoyaltyRewardTypeFilter[] =
  [
    LoyaltyRewardTypeFilter.ALL,
    LoyaltyRewardTypeFilter.CASHBACK,
    LoyaltyRewardTypeFilter.DISCOUNT,
    LoyaltyRewardTypeFilter.FREE_PRODUCT,
    LoyaltyRewardTypeFilter.STORE_CREDIT,
  ] as const;

export const LOYALTY_REWARD_TYPE_FILTER_LABELS: Record<
  LoyaltyRewardTypeFilter,
  string
> = {
  [LoyaltyRewardTypeFilter.ALL]: 'All Types',
  [LoyaltyRewardTypeFilter.CASHBACK]: 'Cashback',
  [LoyaltyRewardTypeFilter.DISCOUNT]: 'Discount',
  [LoyaltyRewardTypeFilter.FREE_PRODUCT]: 'Free Product',
  [LoyaltyRewardTypeFilter.STORE_CREDIT]: 'Store Credit',
};

export const LOYALTY_REWARD_FORM_TYPE_OPTIONS: readonly ApiRewardType[] = [
  'CASHBACK',
  'DISCOUNT',
  'FREE_ITEM',
  'STORE_CREDIT',
] as const;

export const LOYALTY_REWARD_FORM_TYPE_LABELS: Record<ApiRewardType, string> = {
  CASHBACK: 'Cashback (CASHBACK)',
  DISCOUNT: 'Discount (DISCOUNT)',
  FREE_ITEM: 'Free Product (FREE_PRODUCT)',
  STORE_CREDIT: 'Store Credit (STORE_CREDIT)',
};

export function normalizeRewardType(
  raw: LoyaltyRewardType | string | null | undefined,
): NormalizedRewardType {
  const upper = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (upper === 'CASHBACK') return 'CASHBACK';
  if (upper === 'DISCOUNT') return 'DISCOUNT';
  if (upper === 'FREE_ITEM' || upper === 'FREE_PRODUCT') return 'FREE_PRODUCT';
  if (upper === 'STORE_CREDIT') return 'STORE_CREDIT';
  return 'CASHBACK';
}

export function toApiRewardType(
  raw: LoyaltyRewardType | string | null | undefined,
): ApiRewardType {
  const normalized = normalizeRewardType(raw);
  if (normalized === 'FREE_PRODUCT') return 'FREE_ITEM';
  return normalized;
}

export function getRewardTypeLabel(
  raw: LoyaltyRewardType | string | null | undefined,
): string {
  return normalizeRewardType(raw);
}

export function getRewardTypeBadgeClasses(
  raw: LoyaltyRewardType | string | null | undefined,
): string {
  switch (normalizeRewardType(raw)) {
    case 'CASHBACK':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'DISCOUNT':
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case 'FREE_PRODUCT':
      return 'bg-violet-100 text-violet-800 border border-violet-200';
    case 'STORE_CREDIT':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    default:
      return 'bg-zinc-100 text-zinc-700 border border-zinc-200';
  }
}

export function isLoyaltyRewardActive(reward: LoyaltyReward): boolean {
  if (typeof reward.is_active === 'boolean') return reward.is_active;
  if (typeof reward.isActive === 'boolean') return reward.isActive;
  return true;
}

export function getRewardProgramId(
  reward: LoyaltyReward,
): number | string | null {
  const raw =
    reward.loyalty_program?.id ??
    reward.loyaltyProgram?.id ??
    reward.loyaltyProgramId ??
    reward.loyalty_program_id;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  return raw;
}

export function getRewardProgramName(reward: LoyaltyReward): string {
  const name =
    reward.loyalty_program?.name?.trim() ??
    reward.loyaltyProgram?.name?.trim();
  if (name) return name;
  const id = getRewardProgramId(reward);
  return id !== null ? `Program #${id}` : '—';
}

export function getRewardCostPoints(reward: LoyaltyReward): number {
  return Math.max(
    0,
    Math.trunc(parseNumericValue(reward.costPoints ?? reward.cost_points)),
  );
}

function parseNullableNumber(
  raw: number | string | null | undefined,
): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return null;
  }
  const parsed = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : null;
}

export function getRewardDiscountValue(reward: LoyaltyReward): number | null {
  return parseNullableNumber(reward.discountValue ?? reward.discount_value);
}

export function getRewardCashbackValue(reward: LoyaltyReward): number | null {
  return parseNullableNumber(reward.cashbackValue ?? reward.cashback_value);
}

export function getRewardFreeProductId(
  reward: LoyaltyReward,
): number | string | null {
  const raw =
    reward.free_product?.id ??
    reward.freeProduct?.id ??
    reward.freeProductId ??
    reward.free_product_id;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  return raw;
}

export function getRewardFreeProductName(
  reward: LoyaltyReward,
  productNameById?: Record<string, string>,
): string | null {
  const embeddedName =
    reward.free_product?.name?.trim() ?? reward.freeProduct?.name?.trim();
  if (embeddedName) return embeddedName;

  const productId = getRewardFreeProductId(reward);
  if (productId === null) return null;

  const mapped = productNameById?.[String(productId)]?.trim();
  if (mapped) return mapped;

  return `Product #${productId}`;
}

export function getRewardCreatedAt(
  reward: LoyaltyReward,
): string | Date | null {
  return reward.createdAt ?? reward.created_at ?? null;
}

export function getRewardUpdatedAt(
  reward: LoyaltyReward,
): string | Date | null {
  return reward.updatedAt ?? reward.updated_at ?? null;
}

export function formatRewardCurrency(
  value: number | null | undefined,
  currency = 'USD',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatRewardDate(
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
 * Computes summary metrics over active LoyaltyReward catalog records:
 * - activeRewards: count of active LoyaltyReward
 * - averageCostPoints: AVG(costPoints) of active rewards
 * - cashbackCount, discountCount, freeProductCount, storeCreditCount: counts grouped by type
 */
export function calculateLoyaltyRewardMetrics(
  rewards: LoyaltyReward[],
): LoyaltyRewardsMetrics {
  const activeList = rewards.filter(isLoyaltyRewardActive);
  const activeRewards = activeList.length;

  let costPointsSum = 0;
  let cashbackCount = 0;
  let discountCount = 0;
  let freeProductCount = 0;
  let storeCreditCount = 0;

  for (const reward of activeList) {
    costPointsSum += getRewardCostPoints(reward);
    switch (normalizeRewardType(reward.type)) {
      case 'CASHBACK':
        cashbackCount += 1;
        break;
      case 'DISCOUNT':
        discountCount += 1;
        break;
      case 'FREE_PRODUCT':
        freeProductCount += 1;
        break;
      case 'STORE_CREDIT':
        storeCreditCount += 1;
        break;
    }
  }

  return {
    activeRewards,
    averageCostPoints: activeRewards > 0 ? costPointsSum / activeRewards : 0,
    cashbackCount,
    discountCount,
    freeProductCount,
    storeCreditCount,
    totalRewards: rewards.length,
  };
}

export function filterLoyaltyRewards(
  rewards: LoyaltyReward[],
  searchQuery: string,
  statusFilter: LoyaltyRewardStatusFilter = LoyaltyRewardStatusFilter.ALL,
  typeFilter: LoyaltyRewardTypeFilter = LoyaltyRewardTypeFilter.ALL,
  productNameById?: Record<string, string>,
): LoyaltyReward[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const strippedQuery = normalizedQuery.startsWith('#')
    ? normalizedQuery.slice(1)
    : normalizedQuery;

  return rewards.filter((reward) => {
    if (statusFilter !== LoyaltyRewardStatusFilter.ALL) {
      const active = isLoyaltyRewardActive(reward);
      if (statusFilter === LoyaltyRewardStatusFilter.ACTIVE && !active) {
        return false;
      }
      if (statusFilter === LoyaltyRewardStatusFilter.INACTIVE && active) {
        return false;
      }
    }

    if (typeFilter !== LoyaltyRewardTypeFilter.ALL) {
      if (normalizeRewardType(reward.type) !== typeFilter) {
        return false;
      }
    }

    if (!normalizedQuery) return true;

    const freeProductId = getRewardFreeProductId(reward);
    const freeProductName = getRewardFreeProductName(reward, productNameById);

    const searchableFields = [
      String(reward.id ?? ''),
      reward.name ?? '',
      reward.description ?? '',
      getRewardTypeLabel(reward.type),
      getRewardProgramName(reward),
      String(getRewardProgramId(reward) ?? ''),
      freeProductId !== null ? String(freeProductId) : '',
      freeProductName ?? '',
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

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLoyaltyRewardsCsv(
  rewards: LoyaltyReward[],
  productNameById?: Record<string, string>,
  currency = 'USD',
): string {
  const headers = [
    'ID',
    'Loyalty Program ID',
    'Loyalty Program',
    'Name',
    'Type',
    'Description',
    'Cost Points',
    'Discount Value',
    'Cashback Value',
    'Free Product ID',
    'Free Product',
    'Status',
    'Created At',
    'Updated At',
  ];

  const rows = rewards.map((reward) => {
    const discountValue = getRewardDiscountValue(reward);
    const cashbackValue = getRewardCashbackValue(reward);
    const freeProductId = getRewardFreeProductId(reward);
    const freeProductName = getRewardFreeProductName(reward, productNameById);

    return [
      escapeCsvCell(reward.id),
      escapeCsvCell(getRewardProgramId(reward) ?? ''),
      escapeCsvCell(getRewardProgramName(reward)),
      escapeCsvCell(reward.name),
      escapeCsvCell(getRewardTypeLabel(reward.type)),
      escapeCsvCell(reward.description?.trim() ?? ''),
      escapeCsvCell(getRewardCostPoints(reward)),
      escapeCsvCell(
        discountValue !== null
          ? formatRewardCurrency(discountValue, currency)
          : '',
      ),
      escapeCsvCell(
        cashbackValue !== null
          ? formatRewardCurrency(cashbackValue, currency)
          : '',
      ),
      escapeCsvCell(freeProductId ?? ''),
      escapeCsvCell(freeProductName ?? ''),
      escapeCsvCell(isLoyaltyRewardActive(reward) ? 'Active' : 'Inactive'),
      escapeCsvCell(formatRewardDate(getRewardCreatedAt(reward))),
      escapeCsvCell(formatRewardDate(getRewardUpdatedAt(reward))),
    ];
  });

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export function downloadLoyaltyRewardsCsv(
  rewards: LoyaltyReward[],
  productNameById?: Record<string, string>,
  filename?: string,
  currency = 'USD',
): string {
  const csvContent = buildLoyaltyRewardsCsv(rewards, productNameById, currency);
  const resolvedName =
    filename ??
    `loyalty_rewards_catalog_${new Date().toISOString().slice(0, 10)}.csv`;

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

export function buildLoyaltyRewardsSummaryText(
  rewards: LoyaltyReward[],
): string {
  const metrics = calculateLoyaltyRewardMetrics(rewards);
  return `Loyalty Rewards: ${metrics.totalRewards} total (${formatPoints(
    metrics.activeRewards,
  )} active) | Avg Point Cost: ${formatPoints(
    Math.round(metrics.averageCostPoints),
  )} pts | Cashback: ${metrics.cashbackCount} | Discount: ${
    metrics.discountCount
  } | Free Product: ${metrics.freeProductCount}`;
}

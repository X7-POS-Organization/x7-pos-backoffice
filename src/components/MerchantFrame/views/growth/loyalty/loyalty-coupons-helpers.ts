import {
  LoyaltyCouponStatus,
  LoyaltyCouponStatusFilter,
  type LoyaltyCoupon,
  type LoyaltyCouponsMetrics,
} from './types';
import { formatJoinedDate, parseNumericValue } from './loyalty-customers-helpers';

/**
 * Formats coupon monetary values with strict 2-decimal currency precision (e.g., $10.50).
 */
export function formatCouponCurrency(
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

export function getCouponDiscountValue(coupon: LoyaltyCoupon): number {
  return parseNumericValue(coupon.discountValue ?? coupon.discount_value);
}

export function getCouponCustomerId(coupon: LoyaltyCoupon): string {
  const raw =
    coupon.loyaltyCustomer?.customer?.id ??
    coupon.loyaltyCustomer?.customerId ??
    coupon.customerId ??
    coupon.customer_id ??
    coupon.loyaltyCustomer?.id ??
    coupon.loyaltyCustomerId ??
    coupon.loyalty_customer_id;
  return raw !== undefined && raw !== null ? String(raw) : '';
}

export function getCouponRewardName(coupon: LoyaltyCoupon): string {
  if (coupon.reward?.name) return coupon.reward.name;
  if (coupon.reward?.title) return coupon.reward.title;
  const rewardId = coupon.reward?.id ?? coupon.rewardId ?? coupon.reward_id;
  return rewardId !== undefined && rewardId !== null
    ? `Reward #${rewardId}`
    : 'Custom Discount';
}

export function getCouponOrderId(coupon: LoyaltyCoupon): string | number | null {
  const raw = coupon.orderId ?? coupon.order_id;
  return raw !== undefined && raw !== null && String(raw).trim() !== ''
    ? raw
    : null;
}

export function getCouponExpiresAt(coupon: LoyaltyCoupon): string | Date | null {
  return coupon.expiresAt ?? coupon.expires_at ?? null;
}

export function getCouponCreatedAt(coupon: LoyaltyCoupon): string | Date | null {
  return coupon.createdAt ?? coupon.created_at ?? null;
}

export function getCouponRedeemedAt(coupon: LoyaltyCoupon): string | Date | null {
  return coupon.redeemedAt ?? coupon.redeemed_at ?? null;
}

export function isCouponActiveRecord(coupon: LoyaltyCoupon): boolean {
  if (typeof coupon.is_active === 'boolean') return coupon.is_active;
  if (typeof coupon.isActive === 'boolean') return coupon.isActive;
  return true;
}

/**
 * Computes summary metrics for the Loyalty Coupons Header:
 * - Total Active Coupons: count(status === 'ACTIVE')
 * - Total Discount Value Issued: SUM(discountValue) across ACTIVE coupons
 * - Redeemed Coupons: count(status === 'REDEEMED')
 */
export function calculateLoyaltyCouponMetrics(
  coupons: LoyaltyCoupon[],
): LoyaltyCouponsMetrics {
  let totalActiveCoupons = 0;
  let totalDiscountValueIssued = 0;
  let redeemedCoupons = 0;

  for (const coupon of coupons) {
    if (coupon.status === LoyaltyCouponStatus.ACTIVE) {
      totalActiveCoupons += 1;
      totalDiscountValueIssued += getCouponDiscountValue(coupon);
    } else if (coupon.status === LoyaltyCouponStatus.REDEEMED) {
      redeemedCoupons += 1;
    }
  }

  return {
    totalActiveCoupons,
    totalDiscountValueIssued,
    redeemedCoupons,
    totalRecords: coupons.length,
  };
}

/**
 * Filters coupons in real time by coupon code, customer ID, loyaltyCustomerId,
 * customer name, or reward name, combined with status filter.
 */
export function filterLoyaltyCoupons(
  coupons: LoyaltyCoupon[],
  searchQuery: string,
  statusFilter: LoyaltyCouponStatusFilter = LoyaltyCouponStatusFilter.ALL,
): LoyaltyCoupon[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return coupons.filter((coupon) => {
    if (
      statusFilter !== LoyaltyCouponStatusFilter.ALL &&
      coupon.status !== statusFilter
    ) {
      return false;
    }

    if (!normalizedQuery) return true;

    const searchableFields = [
      String(coupon.id ?? ''),
      coupon.code ?? '',
      getCouponCustomerId(coupon),
      String(coupon.loyaltyCustomerId ?? coupon.loyalty_customer_id ?? ''),
      coupon.loyaltyCustomer?.customer?.name ?? '',
      getCouponRewardName(coupon),
      String(getCouponOrderId(coupon) ?? ''),
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalizedQuery),
    );
  });
}

export function formatCouponDate(value: string | Date | null | undefined): string {
  return formatJoinedDate(value);
}

/**
 * Returns Tailwind classes for LoyaltyCoupon status pill badges:
 * - ACTIVE -> Green (bg-emerald-100 text-emerald-700)
 * - REDEEMED -> Gray (bg-zinc-100 text-zinc-700)
 * - EXPIRED / CANCELLED -> Red (bg-red-100 text-red-700)
 */
export function getCouponStatusBadgeClasses(status: LoyaltyCouponStatus): string {
  switch (status) {
    case LoyaltyCouponStatus.ACTIVE:
      return 'bg-emerald-100 text-emerald-700';
    case LoyaltyCouponStatus.REDEEMED:
      return 'bg-zinc-100 text-zinc-700';
    case LoyaltyCouponStatus.EXPIRED:
    case LoyaltyCouponStatus.CANCELLED:
    default:
      return 'bg-red-100 text-red-700';
  }
}

/**
 * Finds coupons whose status is ACTIVE but whose expiration timestamp is strictly in the past.
 */
export function findOutdatedActiveCoupons(
  coupons: LoyaltyCoupon[],
  referenceDate: Date = new Date(),
): LoyaltyCoupon[] {
  const nowMs = referenceDate.getTime();
  return coupons.filter((coupon) => {
    if (coupon.status !== LoyaltyCouponStatus.ACTIVE) return false;
    const rawExpires = getCouponExpiresAt(coupon);
    if (!rawExpires) return false;
    const expiresDate =
      rawExpires instanceof Date ? rawExpires : new Date(rawExpires);
    if (Number.isNaN(expiresDate.getTime())) return false;
    return expiresDate.getTime() < nowMs;
  });
}

function escapeCouponCsvField(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV discount report for LoyaltyCoupon records.
 */
export function buildLoyaltyCouponsCsv(coupons: LoyaltyCoupon[]): string {
  const headers = [
    'ID',
    'Code',
    'Customer ID',
    'Reward',
    'Discount Value',
    'Status',
    'Created Date',
    'Expiration Date',
    'Redemption Date',
    'Order ID',
  ];

  const rows = coupons.map((coupon) => [
    escapeCouponCsvField(coupon.id),
    escapeCouponCsvField(coupon.code),
    escapeCouponCsvField(getCouponCustomerId(coupon)),
    escapeCouponCsvField(getCouponRewardName(coupon)),
    escapeCouponCsvField(getCouponDiscountValue(coupon).toFixed(2)),
    escapeCouponCsvField(coupon.status),
    escapeCouponCsvField(formatCouponDate(getCouponCreatedAt(coupon))),
    escapeCouponCsvField(formatCouponDate(getCouponExpiresAt(coupon))),
    escapeCouponCsvField(formatCouponDate(getCouponRedeemedAt(coupon))),
    escapeCouponCsvField(getCouponOrderId(coupon) ?? ''),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Downloads the Loyalty Discount Report CSV directly in the browser without leaving the view.
 */
export function downloadLoyaltyCouponsCsv(
  coupons: LoyaltyCoupon[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyCouponsCsv(coupons);
  const resolvedName =
    filename ??
    `loyalty_discount_report_${new Date().toISOString().slice(0, 10)}.csv`;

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

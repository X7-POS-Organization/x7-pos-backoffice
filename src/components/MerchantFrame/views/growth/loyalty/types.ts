import type React from 'react';

// ============================================================================
// Loyalty Customers (X7P-4479, X7P-4480, X7P-4481, X7P-4482)
// ============================================================================

export const LoyaltyCustomerStatusFilter = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type LoyaltyCustomerStatusFilter =
  (typeof LoyaltyCustomerStatusFilter)[keyof typeof LoyaltyCustomerStatusFilter];

export interface LoyaltyCustomerProfile {
  id: number | string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface LoyaltyProgramSummary {
  id: number | string;
  name?: string | null;
}

export interface LoyaltyTierSummary {
  id: number | string;
  name?: string | null;
  level?: number | null;
}

/**
 * Mirrors the TypeORM LoyaltyCustomer entity and NestJS LoyaltyCustomerResponseDto,
 * supporting both camelCase and snake_case field conventions seamlessly.
 */
export interface LoyaltyCustomer {
  id: number | string;
  loyaltyProgramId?: number | string | null;
  loyalty_program_id?: number | string | null;
  customerId?: number | string | null;
  customer_id?: number | string | null;
  currentPoints?: number | string | null;
  current_points?: number | string | null;
  lifetimePoints?: number | string | null;
  lifetime_points?: number | string | null;
  loyaltyTierId?: number | string | null;
  loyalty_tier_id?: number | string | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  joinedAt?: string | Date | null;
  joined_at?: string | Date | null;
  customer?: LoyaltyCustomerProfile | null;
  loyaltyProgram?: LoyaltyProgramSummary | null;
  loyaltyTier?: LoyaltyTierSummary | null;
}

export interface LoyaltyCustomersMetrics {
  totalActiveCustomers: number;
  lifetimePointsAccumulated: number;
  totalCurrentRedeemablePoints: number;
  totalRecords: number;
}

export interface LoyaltyCustomersHeaderProps {
  customers?: LoyaltyCustomer[];
  dataset?: LoyaltyCustomer[];
  metrics?: Partial<LoyaltyCustomersMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  statusFilter?: LoyaltyCustomerStatusFilter;
  onStatusFilterChange?: (status: LoyaltyCustomerStatusFilter) => void;
  programFilter?: string;
  onProgramFilterChange?: (programName: string) => void;
  onFilteredCustomersChange?: (filtered: LoyaltyCustomer[]) => void;
  onRegisterCustomerClick?: () => void;
  onOpenCreateModal?: () => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyCustomersGridProps {
  customers?: LoyaltyCustomer[];
  dataset?: LoyaltyCustomer[];
  searchQuery?: string;
  statusFilter?: LoyaltyCustomerStatusFilter;
  programFilter?: string;
  groupByProgram?: boolean;
  selectedRowIds?: (number | string)[];
  onSelectionChange?: (ids: (number | string)[]) => void;
  onInspectCustomer?: (customer: LoyaltyCustomer) => void;
  onDeleteCustomer?: (customer: LoyaltyCustomer) => Promise<void> | void;
  onCustomersChange?: (customers: LoyaltyCustomer[]) => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export interface LoyaltyCustomersQuickLaunchProps {
  customers?: LoyaltyCustomer[];
  selectedRowIds?: (number | string)[];
  selectedCustomers?: LoyaltyCustomer[];
  onBulkAdjustPoints?: (targets: LoyaltyCustomer[]) => void;
  onReEvaluateTiers?: (targets: LoyaltyCustomer[]) => Promise<void> | void;
  onExportCustomerLedgerCsv?: (csvContent: string, targets: LoyaltyCustomer[]) => void;
  onAuditReport?: (targets: LoyaltyCustomer[]) => void;
  isLoading?: boolean;
  exportFilename?: string;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const LoyaltySubModuleId = {
  CUSTOMERS: 'loyalty-customers',
  COUPONS: 'coupons',
  POINT_TRANSACTIONS: 'point-transactions',
  REDEMPTIONS: 'redemptions',
  PROGRAMS: 'programs',
  REWARDS: 'rewards',
  TIERS: 'tiers',
  ANALYTICS: 'analytics',
} as const;

export type LoyaltySubModuleId =
  (typeof LoyaltySubModuleId)[keyof typeof LoyaltySubModuleId];

export interface LoyaltyNavHubItem {
  id: LoyaltySubModuleId;
  label: string;
  icon: string;
  path: string;
}

export interface LoyaltyNavHubProps {
  activeTab?: LoyaltySubModuleId;
  currentRoute?: string;
  onNavigate?: (id: LoyaltySubModuleId, path: string) => void;
  onTabChange?: (id: LoyaltySubModuleId) => void;
  onBack?: () => void;
  backLabel?: string;
  title?: string;
  showBadge?: boolean;
  isPersistent?: boolean;
  className?: string;
  items?: LoyaltyNavHubItem[];
}

// ============================================================================
// Loyalty Coupons (X7P-4483, X7P-4484, X7P-4485, X7P-4486)
// ============================================================================

export const LoyaltyCouponStatus = {
  ACTIVE: 'ACTIVE',
  REDEEMED: 'REDEEMED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;

export type LoyaltyCouponStatus =
  (typeof LoyaltyCouponStatus)[keyof typeof LoyaltyCouponStatus];

export const LoyaltyCouponStatusFilter = {
  ALL: 'ALL',
  ACTIVE: 'ACTIVE',
  REDEEMED: 'REDEEMED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;

export type LoyaltyCouponStatusFilter =
  (typeof LoyaltyCouponStatusFilter)[keyof typeof LoyaltyCouponStatusFilter];

export interface LoyaltyRewardSummary {
  id: number | string;
  name?: string | null;
  title?: string | null;
}

/**
 * Mirrors the TypeORM LoyaltyCoupon entity and NestJS LoyaltyCouponResponseDto,
 * supporting both camelCase and snake_case field conventions seamlessly.
 */
export interface LoyaltyCoupon {
  id: number | string;
  loyaltyCustomerId?: number | string | null;
  loyalty_customer_id?: number | string | null;
  customerId?: number | string | null;
  customer_id?: number | string | null;
  code: string;
  rewardId?: number | string | null;
  reward_id?: number | string | null;
  orderId?: number | string | null;
  order_id?: number | string | null;
  status: LoyaltyCouponStatus;
  discountValue?: number | string | null;
  discount_value?: number | string | null;
  expiresAt?: string | Date | null;
  expires_at?: string | Date | null;
  createdAt?: string | Date | null;
  created_at?: string | Date | null;
  redeemedAt?: string | Date | null;
  redeemed_at?: string | Date | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  loyaltyCustomer?: {
    id: number | string;
    customerId?: number | string | null;
    customer?: LoyaltyCustomerProfile | null;
  } | null;
  reward?: LoyaltyRewardSummary | null;
}

export interface LoyaltyCouponsMetrics {
  totalActiveCoupons: number;
  totalDiscountValueIssued: number;
  redeemedCoupons: number;
  totalRecords: number;
}

export interface LoyaltyCouponsHeaderProps {
  coupons?: LoyaltyCoupon[];
  dataset?: LoyaltyCoupon[];
  metrics?: Partial<LoyaltyCouponsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  statusFilter?: LoyaltyCouponStatusFilter;
  onStatusFilterChange?: (status: LoyaltyCouponStatusFilter) => void;
  onFilteredCouponsChange?: (filtered: LoyaltyCoupon[]) => void;
  onGenerateCouponClick?: () => void;
  onOpenCreateModal?: () => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  currency?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyCouponsGridProps {
  coupons?: LoyaltyCoupon[];
  dataset?: LoyaltyCoupon[];
  searchQuery?: string;
  statusFilter?: LoyaltyCouponStatusFilter;
  selectedRowIds?: (number | string)[];
  onSelectionChange?: (ids: (number | string)[]) => void;
  onInspectCoupon?: (coupon: LoyaltyCoupon) => void;
  onOpenOrder?: (orderId: number | string, coupon: LoyaltyCoupon) => void;
  onDeleteCoupon?: (coupon: LoyaltyCoupon) => Promise<void> | void;
  onCouponsChange?: (coupons: LoyaltyCoupon[]) => void;
  onRefresh?: () => void;
  currency?: string;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export interface LoyaltyCouponsQuickLaunchProps {
  coupons?: LoyaltyCoupon[];
  selectedRowIds?: (number | string)[];
  selectedCoupons?: LoyaltyCoupon[];
  onIssueBatchCoupons?: (targets: LoyaltyCoupon[]) => void;
  onExpireOutdated?: (outdatedCoupons: LoyaltyCoupon[]) => Promise<void> | void;
  onExportDiscountReport?: (csvContent: string, targets: LoyaltyCoupon[]) => void;
  onCouponsChange?: (coupons: LoyaltyCoupon[]) => void;
  isLoading?: boolean;
  exportFilename?: string;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

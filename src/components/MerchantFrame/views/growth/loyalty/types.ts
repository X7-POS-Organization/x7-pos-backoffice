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
  REWARDS_REDEMPTIONS: 'rewards-redemptions',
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

// ============================================================================
// Loyalty Point Transactions (X7P-4487 .. X7P-4490)
// ============================================================================

export const LoyaltyPointsSource = {
  ORDER: 'ORDER',
  PAYMENT: 'PAYMENT',
  REFERRAL: 'REFERRAL',
  PROMOTION: 'PROMOTION',
  MANUAL_ADJUST: 'MANUAL_ADJUST',
  REDEMPTION: 'REDEMPTION',
  ORDER_REVERSAL: 'ORDER_REVERSAL',
  REFUND_REVERSAL: 'REFUND_REVERSAL',
} as const;

export type LoyaltyPointsSource =
  (typeof LoyaltyPointsSource)[keyof typeof LoyaltyPointsSource];

export const LoyaltyPointsSourceFilter = {
  ALL: 'ALL',
  ORDER: 'ORDER',
  PAYMENT: 'PAYMENT',
  REFERRAL: 'REFERRAL',
  PROMOTION: 'PROMOTION',
  MANUAL_ADJUST: 'MANUAL_ADJUST',
  REDEMPTION: 'REDEMPTION',
  ORDER_REVERSAL: 'ORDER_REVERSAL',
  REFUND_REVERSAL: 'REFUND_REVERSAL',
} as const;

export type LoyaltyPointsSourceFilter =
  (typeof LoyaltyPointsSourceFilter)[keyof typeof LoyaltyPointsSourceFilter];

export const LoyaltyPointTransactionStatusFilter = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type LoyaltyPointTransactionStatusFilter =
  (typeof LoyaltyPointTransactionStatusFilter)[keyof typeof LoyaltyPointTransactionStatusFilter];

export interface LoyaltyPointTransactionCustomerSummary {
  id: number | string;
  currentPoints?: number | string | null;
  current_points?: number | string | null;
  lifetimePoints?: number | string | null;
  lifetime_points?: number | string | null;
  customerId?: number | string | null;
  customer_id?: number | string | null;
  customer?: LoyaltyCustomerProfile | null;
}

export interface LoyaltyPointTransactionOrderSummary {
  id: number | string;
  businessStatus?: string | null;
  business_status?: string | null;
  status?: string | null;
  total?: number | string | null;
  totalAmount?: number | string | null;
  total_amount?: number | string | null;
  orderNumber?: string | null;
  order_number?: string | null;
  createdAt?: string | Date | null;
  created_at?: string | Date | null;
}

export interface LoyaltyPointTransactionPaymentSummary {
  id: number | string;
  type?: string | null;
  paymentMethod?: string | null;
  payment_method?: string | null;
  amount?: number | string | null;
  status?: string | null;
  notes?: string | null;
  createdAt?: string | Date | null;
  created_at?: string | Date | null;
}

/**
 * Mirrors the TypeORM LoyaltyPointsTransaction entity and NestJS response DTO,
 * supporting both camelCase and snake_case field conventions and nested summaries.
 */
export interface LoyaltyPointTransaction {
  id: number | string;
  description?: string | null;
  source: LoyaltyPointsSource;
  points: number | string;
  loyaltyCustomerId?: number | string | null;
  loyalty_customer_id?: number | string | null;
  orderId?: number | string | null;
  order_id?: number | string | null;
  paymentId?: number | string | null;
  payment_id?: number | string | null;
  createdAt?: string | Date | null;
  created_at?: string | Date | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  loyaltyCustomer?: LoyaltyPointTransactionCustomerSummary | null;
  loyalty_customer?: LoyaltyPointTransactionCustomerSummary | null;
  order?: LoyaltyPointTransactionOrderSummary | null;
  payment?: LoyaltyPointTransactionPaymentSummary | null;
}

export interface LoyaltyPointTransactionsMetrics {
  pointsIssued: number;
  pointsDeducted: number;
  totalTransactions: number;
  netPointsBalance: number;
}

export type LoyaltyPointTransactionReferenceTarget =
  | {
      kind: 'order';
      id: number | string;
      fallback?: LoyaltyPointTransactionOrderSummary | null;
      transactionId?: number | string;
    }
  | {
      kind: 'payment';
      id: number | string;
      fallback?: LoyaltyPointTransactionPaymentSummary | null;
      transactionId?: number | string;
    };

export interface LoyaltyPointTransactionsHeaderProps {
  transactions?: LoyaltyPointTransaction[];
  dataset?: LoyaltyPointTransaction[];
  metrics?: Partial<LoyaltyPointTransactionsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  sourceFilter?: LoyaltyPointsSourceFilter;
  onSourceFilterChange?: (source: LoyaltyPointsSourceFilter) => void;
  statusFilter?: LoyaltyPointTransactionStatusFilter;
  onStatusFilterChange?: (status: LoyaltyPointTransactionStatusFilter) => void;
  onFilteredTransactionsChange?: (filtered: LoyaltyPointTransaction[]) => void;
  onManualAdjustmentClick?: () => void;
  onOpenCreateModal?: () => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyPointTransactionsGridProps {
  transactions?: LoyaltyPointTransaction[];
  dataset?: LoyaltyPointTransaction[];
  searchQuery?: string;
  sourceFilter?: LoyaltyPointsSourceFilter;
  statusFilter?: LoyaltyPointTransactionStatusFilter;
  selectedRowIds?: (number | string)[];
  onSelectionChange?: (ids: (number | string)[]) => void;
  onInspectTransaction?: (transaction: LoyaltyPointTransaction) => void;
  onOpenOrder?: (
    orderId: number | string,
    transaction: LoyaltyPointTransaction,
  ) => void;
  onOpenPayment?: (
    paymentId: number | string,
    transaction: LoyaltyPointTransaction,
  ) => void;
  onDeleteTransaction?: (
    transaction: LoyaltyPointTransaction,
  ) => Promise<void> | void;
  onTransactionsChange?: (transactions: LoyaltyPointTransaction[]) => void;
  onRefresh?: () => void;
  currency?: string;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export interface LoyaltyPointTransactionsQuickLaunchProps {
  transactions?: LoyaltyPointTransaction[];
  selectedRowIds?: (number | string)[];
  selectedTransactions?: LoyaltyPointTransaction[];
  onManualAdjustment?: () => void;
  onOpenReversalTool?: (selectedTransaction: LoyaltyPointTransaction | null) => void;
  onResyncWithPosCash?: () => Promise<string | void> | string | void;
  isLoading?: boolean;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface LoyaltyPointTransactionReferenceDrawerProps {
  target: LoyaltyPointTransactionReferenceTarget | null;
  onClose: () => void;
  currency?: string;
}

export interface ManualPointAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export interface PointReversalModalProps {
  isOpen: boolean;
  transactions: LoyaltyPointTransaction[];
  initialTransactionId?: number | string | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

// ============================================================================
// Loyalty Redemptions (X7P-4491 .. X7P-4494)
// ============================================================================

export const LoyaltyRedemptionPeriodFilter = {
  ALL: 'ALL',
  TODAY: 'TODAY',
  LAST_7_DAYS: 'LAST_7_DAYS',
  LAST_30_DAYS: 'LAST_30_DAYS',
} as const;

export type LoyaltyRedemptionPeriodFilter =
  (typeof LoyaltyRedemptionPeriodFilter)[keyof typeof LoyaltyRedemptionPeriodFilter];

/**
 * Mirrors the immutable LoyaltyRedemptionAuditLog entity and NestJS response DTO,
 * supporting both snake_case and camelCase field conventions.
 */
export interface LoyaltyRedemptionAuditLog {
  id: number | string;
  merchant_id?: number | string | null;
  merchantId?: number | string | null;
  order_id?: number | string | null;
  orderId?: number | string | null;
  loyalty_customer_id?: number | string | null;
  loyaltyCustomerId?: number | string | null;
  loyalty_points_lock_id?: number | string | null;
  loyaltyPointsLockId?: number | string | null;
  cashier_user_id?: number | string | null;
  cashierUserId?: number | string | null;
  redeemed_points?: number | string | null;
  redeemedPoints?: number | string | null;
  redeemed_amount?: number | string | null;
  redeemedAmount?: number | string | null;
  created_at?: string | Date | null;
  createdAt?: string | Date | null;
  order?: LoyaltyPointTransactionOrderSummary | null;
}

export interface LoyaltyRedemptionsMetrics {
  totalRedeemedPoints: number;
  totalRedeemedValue: number;
  authorizingCashiers: number;
  totalRedemptions: number;
}

export interface LoyaltyRedemptionCashierStat {
  cashierId: string;
  redemptionCount: number;
  totalRedeemedPoints: number;
  totalRedeemedValue: number;
}

export interface LoyaltyRedemptionComplianceSummary {
  totalRedemptions: number;
  totalRedeemedPoints: number;
  totalRedeemedValue: number;
  uniqueCashiers: number;
  averagePointsPerRedemption: number;
  averageValuePerRedemption: number;
  effectiveValuePerPoint: number;
  topCashiers: LoyaltyRedemptionCashierStat[];
  largestRedemption: LoyaltyRedemptionAuditLog | null;
}

export interface LoyaltyRedemptionsHeaderProps {
  redemptions?: LoyaltyRedemptionAuditLog[];
  dataset?: LoyaltyRedemptionAuditLog[];
  metrics?: Partial<LoyaltyRedemptionsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  cashierFilter?: string;
  onCashierFilterChange?: (cashierId: string) => void;
  periodFilter?: LoyaltyRedemptionPeriodFilter;
  onPeriodFilterChange?: (period: LoyaltyRedemptionPeriodFilter) => void;
  onFilteredRedemptionsChange?: (filtered: LoyaltyRedemptionAuditLog[]) => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  currency?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyRedemptionsGridProps {
  redemptions?: LoyaltyRedemptionAuditLog[];
  dataset?: LoyaltyRedemptionAuditLog[];
  searchQuery?: string;
  cashierFilter?: string;
  periodFilter?: LoyaltyRedemptionPeriodFilter;
  onInspectRedemption?: (redemption: LoyaltyRedemptionAuditLog) => void;
  onOpenOrder?: (
    orderId: number | string,
    redemption: LoyaltyRedemptionAuditLog,
  ) => void;
  onRedemptionsChange?: (redemptions: LoyaltyRedemptionAuditLog[]) => void;
  onRefresh?: () => void;
  currency?: string;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export interface LoyaltyRedemptionsQuickLaunchProps {
  redemptions?: LoyaltyRedemptionAuditLog[];
  filteredRedemptions?: LoyaltyRedemptionAuditLog[];
  activeCashierFilter?: string;
  onExportAuditLogCsv?: (
    csvContent: string,
    targets: LoyaltyRedemptionAuditLog[],
  ) => void;
  onOpenCashierFilter?: () => void;
  onOpenComplianceSummary?: () => void;
  isLoading?: boolean;
  exportFilename?: string;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface RedemptionCashierFilterModalProps {
  isOpen: boolean;
  redemptions: LoyaltyRedemptionAuditLog[];
  selectedCashierId: string;
  onSelectCashier: (cashierId: string) => void;
  onClearFilter: () => void;
  onClose: () => void;
  currency?: string;
}

export interface RedemptionComplianceSummaryModalProps {
  isOpen: boolean;
  redemptions: LoyaltyRedemptionAuditLog[];
  totalUnfilteredCount?: number;
  onClose: () => void;
  currency?: string;
}

// ============================================================================
// Loyalty Programs (X7P-4495 .. X7P-4498)
// ============================================================================

export const LoyaltyPointsRoundingMode = {
  NEAREST: 'NEAREST',
  FLOOR: 'FLOOR',
  CEIL: 'CEIL',
} as const;

export type LoyaltyPointsRoundingMode =
  (typeof LoyaltyPointsRoundingMode)[keyof typeof LoyaltyPointsRoundingMode];

export type LoyaltyProgramFormRoundingMode = LoyaltyPointsRoundingMode;

export const LoyaltyProgramStatusFilter = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type LoyaltyProgramStatusFilter =
  (typeof LoyaltyProgramStatusFilter)[keyof typeof LoyaltyProgramStatusFilter];

export interface LoyaltyProgramMerchantSummary {
  id: number | string;
  name?: string | null;
}

/**
 * Mirrors the TypeORM LoyaltyProgram entity and NestJS LoyaltyProgramResponseDto,
 * supporting both snake_case and camelCase field conventions and string decimals.
 */
export interface LoyaltyProgram {
  id: number | string;
  name: string;
  description?: string | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  points_per_currency?: number | string | null;
  pointsPerCurrency?: number | string | null;
  redeem_points_per_currency?: number | string | null;
  redeemPointsPerCurrency?: number | string | null;
  min_points_to_redeem?: number | string | null;
  minPointsToRedeem?: number | string | null;
  earn_rate_percent?: number | string | null;
  earnRatePercent?: number | string | null;
  points_rounding_mode?: LoyaltyPointsRoundingMode | string | null;
  pointsRoundingMode?: LoyaltyPointsRoundingMode | string | null;
  created_at?: string | Date | null;
  createdAt?: string | Date | null;
  updated_at?: string | Date | null;
  updatedAt?: string | Date | null;
  merchant_id?: number | string | null;
  merchantId?: number | string | null;
  merchant?: LoyaltyProgramMerchantSummary | null;
}

export interface LoyaltyProgramPayload {
  name?: string;
  description?: string;
  is_active?: boolean;
  points_per_currency?: number;
  redeem_points_per_currency?: number;
  min_points_to_redeem?: number;
  earn_rate_percent?: number | null;
  points_rounding_mode?: LoyaltyProgramFormRoundingMode;
}

export interface LoyaltyProgramsMetrics {
  activePrograms: number;
  baseEarnRate: number;
  defaultRoundingMode: LoyaltyPointsRoundingMode | null;
  averageRedemptionRate: number;
  totalPrograms: number;
}

export interface LoyaltyProgramsHeaderProps {
  programs?: LoyaltyProgram[];
  dataset?: LoyaltyProgram[];
  metrics?: Partial<LoyaltyProgramsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  statusFilter?: LoyaltyProgramStatusFilter;
  onStatusFilterChange?: (status: LoyaltyProgramStatusFilter) => void;
  onFilteredProgramsChange?: (filtered: LoyaltyProgram[]) => void;
  onCreateProgramClick?: () => void;
  onOpenCreateModal?: () => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyProgramsGridProps {
  programs?: LoyaltyProgram[];
  dataset?: LoyaltyProgram[];
  searchQuery?: string;
  statusFilter?: LoyaltyProgramStatusFilter;
  selectedRowIds?: (number | string)[];
  onSelectionChange?: (ids: (number | string)[]) => void;
  onViewProgram?: (program: LoyaltyProgram) => void;
  onEditProgram?: (program: LoyaltyProgram) => void;
  onToggleProgramActive?: (program: LoyaltyProgram) => Promise<void> | void;
  onDeactivateProgram?: (program: LoyaltyProgram) => Promise<void> | void;
  onProgramsChange?: (programs: LoyaltyProgram[]) => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export type LoyaltyProgramSetupDrawerMode = 'create' | 'edit' | 'clone';

export interface LoyaltyProgramSetupDrawerProps {
  isOpen: boolean;
  mode: LoyaltyProgramSetupDrawerMode;
  initialProgram?: LoyaltyProgram | null;
  onClose: () => void;
  onSuccess: (message: string, saved?: LoyaltyProgram) => void;
}

export interface LoyaltyProgramsQuickLaunchProps {
  programs?: LoyaltyProgram[];
  selectedRowIds?: (number | string)[];
  selectedPrograms?: LoyaltyProgram[];
  onToggleActiveStatus?: (
    targets: LoyaltyProgram[],
  ) => Promise<string | void> | string | void;
  onCloneProgramRules?: (program: LoyaltyProgram) => void;
  onRecalculateConversions?: () => void;
  isLoading?: boolean;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface ProgramConversionsModalProps {
  isOpen: boolean;
  programs: LoyaltyProgram[];
  onClose: () => void;
  currency?: string;
}

export interface LoyaltyProgramDetailsModalProps {
  isOpen: boolean;
  program: LoyaltyProgram | null;
  onClose: () => void;
  onEditProgram?: (program: LoyaltyProgram) => void;
}

// ============================================================================
// Loyalty Rewards (X7P-4499 .. X7P-4502)
// ============================================================================

export const LoyaltyRewardType = {
  CASHBACK: 'CASHBACK',
  DISCOUNT: 'DISCOUNT',
  FREE_ITEM: 'FREE_ITEM',
  FREE_PRODUCT: 'FREE_PRODUCT',
  STORE_CREDIT: 'STORE_CREDIT',
} as const;

export type LoyaltyRewardType =
  (typeof LoyaltyRewardType)[keyof typeof LoyaltyRewardType];

export const LoyaltyRewardStatusFilter = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type LoyaltyRewardStatusFilter =
  (typeof LoyaltyRewardStatusFilter)[keyof typeof LoyaltyRewardStatusFilter];

export const LoyaltyRewardTypeFilter = {
  ALL: 'ALL',
  CASHBACK: 'CASHBACK',
  DISCOUNT: 'DISCOUNT',
  FREE_PRODUCT: 'FREE_PRODUCT',
  STORE_CREDIT: 'STORE_CREDIT',
} as const;

export type LoyaltyRewardTypeFilter =
  (typeof LoyaltyRewardTypeFilter)[keyof typeof LoyaltyRewardTypeFilter];

export interface LoyaltyRewardProductSummary {
  id: number | string;
  name?: string | null;
  sku?: string | null;
  price?: number | string | null;
}

/**
 * Mirrors the TypeORM LoyaltyReward entity and NestJS LoyaltyRewardResponseDto,
 * supporting both camelCase and snake_case field conventions seamlessly.
 */
export interface LoyaltyReward {
  id: number | string;
  loyaltyProgramId?: number | string | null;
  loyalty_program_id?: number | string | null;
  loyaltyProgram?: LoyaltyProgramSummary | null;
  loyalty_program?: LoyaltyProgramSummary | null;
  type: LoyaltyRewardType | string;
  name: string;
  description?: string | null;
  costPoints?: number | string | null;
  cost_points?: number | string | null;
  discountValue?: number | string | null;
  discount_value?: number | string | null;
  cashbackValue?: number | string | null;
  cashback_value?: number | string | null;
  freeProductId?: number | string | null;
  free_product_id?: number | string | null;
  freeProduct?: LoyaltyRewardProductSummary | null;
  free_product?: LoyaltyRewardProductSummary | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  createdAt?: string | Date | null;
  created_at?: string | Date | null;
  updatedAt?: string | Date | null;
  updated_at?: string | Date | null;
}

export interface LoyaltyRewardPayload {
  loyalty_program_id?: number;
  type?: 'CASHBACK' | 'DISCOUNT' | 'FREE_ITEM' | 'STORE_CREDIT';
  name?: string;
  description?: string;
  cost_points?: number;
  discount_value?: number | null;
  cashback_value?: number | null;
  free_product_id?: number | null;
  is_active?: boolean;
}

export interface LoyaltyRewardsMetrics {
  activeRewards: number;
  averageCostPoints: number;
  cashbackCount: number;
  discountCount: number;
  freeProductCount: number;
  storeCreditCount: number;
  totalRewards: number;
}

export interface LoyaltyRewardsHeaderProps {
  rewards?: LoyaltyReward[];
  dataset?: LoyaltyReward[];
  metrics?: Partial<LoyaltyRewardsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  statusFilter?: LoyaltyRewardStatusFilter;
  onStatusFilterChange?: (status: LoyaltyRewardStatusFilter) => void;
  typeFilter?: LoyaltyRewardTypeFilter;
  onTypeFilterChange?: (type: LoyaltyRewardTypeFilter) => void;
  productNameById?: Record<string, string>;
  onFilteredRewardsChange?: (filtered: LoyaltyReward[]) => void;
  onCreateRewardClick?: () => void;
  onOpenCreateModal?: () => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyRewardsGridProps {
  rewards?: LoyaltyReward[];
  dataset?: LoyaltyReward[];
  searchQuery?: string;
  statusFilter?: LoyaltyRewardStatusFilter;
  typeFilter?: LoyaltyRewardTypeFilter;
  productNameById?: Record<string, string>;
  selectedRowIds?: (number | string)[];
  onSelectionChange?: (ids: (number | string)[]) => void;
  onViewReward?: (reward: LoyaltyReward) => void;
  onEditReward?: (reward: LoyaltyReward) => void;
  onToggleRewardActive?: (reward: LoyaltyReward) => Promise<void> | void;
  onRewardsChange?: (rewards: LoyaltyReward[]) => void;
  onRefresh?: () => void;
  currency?: string;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export type LoyaltyRewardSetupDrawerMode = 'create' | 'edit';

export interface LoyaltyRewardSetupDrawerProps {
  isOpen: boolean;
  mode: LoyaltyRewardSetupDrawerMode;
  initialReward?: LoyaltyReward | null;
  programs?: LoyaltyProgram[];
  products?: LoyaltyRewardProductSummary[];
  onClose: () => void;
  onSuccess: (message: string, saved?: LoyaltyReward) => void;
}

export interface LoyaltyRewardDetailsModalProps {
  isOpen: boolean;
  reward: LoyaltyReward | null;
  productNameById?: Record<string, string>;
  currency?: string;
  onClose: () => void;
  onEditReward?: (reward: LoyaltyReward) => void;
}

export interface LoyaltyRewardsQuickLaunchProps {
  rewards?: LoyaltyReward[];
  filteredRewards?: LoyaltyReward[];
  productNameById?: Record<string, string>;
  selectedRowIds?: (number | string)[];
  selectedRewards?: LoyaltyReward[];
  onOpenBulkUpdateCost?: () => void;
  onOpenToggleStatus?: () => void;
  onExportCatalogCsv?: (csvContent: string, targets: LoyaltyReward[]) => void;
  isLoading?: boolean;
  exportFilename?: string;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface BulkUpdateRewardCostModalProps {
  isOpen: boolean;
  rewards: LoyaltyReward[];
  initialSelectedIds?: (number | string)[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export interface BulkToggleRewardStatusModalProps {
  isOpen: boolean;
  rewards: LoyaltyReward[];
  initialSelectedIds?: (number | string)[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

// ============================================================================
// Loyalty Rewards Redemptions (X7P-4503 .. X7P-4506)
// ============================================================================

export const LoyaltyRewardsRedemptionStatusFilter = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type LoyaltyRewardsRedemptionStatusFilter =
  (typeof LoyaltyRewardsRedemptionStatusFilter)[keyof typeof LoyaltyRewardsRedemptionStatusFilter];

export interface LoyaltyRewardsRedemptionCustomerSummary {
  id: number | string;
  current_points?: number | string | null;
  currentPoints?: number | string | null;
  lifetime_points?: number | string | null;
  lifetimePoints?: number | string | null;
  customerId?: number | string | null;
  customer_id?: number | string | null;
  customer?: LoyaltyCustomerProfile | null;
}

export interface LoyaltyRewardsRedemptionRewardSummary {
  id: number | string;
  name?: string | null;
  description?: string | null;
  cost_points?: number | string | null;
  costPoints?: number | string | null;
}

/**
 * Mirrors the TypeORM LoyaltyRewardsRedemption entity and NestJS response DTO,
 * supporting both camelCase and snake_case field conventions seamlessly.
 */
export interface LoyaltyRewardsRedemption {
  id: number | string;
  loyaltyCustomerId?: number | string | null;
  loyalty_customer_id?: number | string | null;
  loyaltyCustomer?: LoyaltyRewardsRedemptionCustomerSummary | null;
  loyalty_customer?: LoyaltyRewardsRedemptionCustomerSummary | null;
  rewardId?: number | string | null;
  reward_id?: number | string | null;
  reward?: LoyaltyRewardsRedemptionRewardSummary | null;
  orderId?: number | string | null;
  order_id?: number | string | null;
  order?: LoyaltyPointTransactionOrderSummary | null;
  redeemedPoints?: number | string | null;
  redeemed_points?: number | string | null;
  redeemedAt?: string | Date | null;
  redeemed_at?: string | Date | null;
  isActive?: boolean | null;
  is_active?: boolean | null;
}

export interface LoyaltyRewardsRedemptionsMetrics {
  totalRedemptions: number;
  totalRedeemedPoints: number;
  uniqueOrderCount: number;
  activeRedemptions: number;
}

export interface RewardsRedemptionByRewardStat {
  rewardId: string;
  rewardName: string;
  redemptionCount: number;
  totalRedeemedPoints: number;
}

export interface RewardsRedemptionByDayStat {
  dateKey: string;
  redemptionCount: number;
  totalRedeemedPoints: number;
}

export interface RewardsRedemptionTopCustomerStat {
  loyaltyCustomerId: string;
  customerName: string;
  redemptionCount: number;
  totalRedeemedPoints: number;
}

export interface RewardsRedemptionSummaryReport {
  totalRedemptions: number;
  totalRedeemedPoints: number;
  uniqueOrderCount: number;
  averagePointsPerRedemption: number;
  byReward: RewardsRedemptionByRewardStat[];
  byDay: RewardsRedemptionByDayStat[];
  topCustomers: RewardsRedemptionTopCustomerStat[];
}

export interface LoyaltyRewardsRedemptionsHeaderProps {
  redemptions?: LoyaltyRewardsRedemption[];
  dataset?: LoyaltyRewardsRedemption[];
  metrics?: Partial<LoyaltyRewardsRedemptionsMetrics>;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  statusFilter?: LoyaltyRewardsRedemptionStatusFilter;
  onStatusFilterChange?: (status: LoyaltyRewardsRedemptionStatusFilter) => void;
  onFilteredRedemptionsChange?: (filtered: LoyaltyRewardsRedemption[]) => void;
  onRefresh?: () => void;
  onNavigate?: (target: string) => void;
  title?: string;
  description?: string;
  isLoading?: boolean;
  scopeMetricsToSearch?: boolean;
  children?: React.ReactNode;
}

export interface LoyaltyRewardsRedemptionsGridProps {
  redemptions?: LoyaltyRewardsRedemption[];
  dataset?: LoyaltyRewardsRedemption[];
  searchQuery?: string;
  statusFilter?: LoyaltyRewardsRedemptionStatusFilter;
  onInspectRedemption?: (redemption: LoyaltyRewardsRedemption) => void;
  onOpenOrder?: (
    orderId: number | string,
    redemption: LoyaltyRewardsRedemption,
  ) => void;
  onRedemptionsChange?: (redemptions: LoyaltyRewardsRedemption[]) => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  title?: string;
  initialPageSize?: number;
  className?: string;
}

export interface LoyaltyRewardsRedemptionsQuickLaunchProps {
  redemptions?: LoyaltyRewardsRedemption[];
  filteredRedemptions?: LoyaltyRewardsRedemption[];
  onReconcileWithPos?: () => void;
  onExportRedemptionsCsv?: (
    csvContent: string,
    targets: LoyaltyRewardsRedemption[],
  ) => void;
  onOpenSummaryReport?: () => void;
  isLoading?: boolean;
  exportFilename?: string;
  isPersistent?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface RewardsRedemptionReconcileModalProps {
  isOpen: boolean;
  redemptions: LoyaltyRewardsRedemption[];
  onClose: () => void;
  onOpenOrder?: (orderId: number | string) => void;
}

export interface RewardsRedemptionSummaryModalProps {
  isOpen: boolean;
  redemptions: LoyaltyRewardsRedemption[];
  totalUnfilteredCount?: number;
  onClose: () => void;
}

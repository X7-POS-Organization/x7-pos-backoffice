import {
  LoyaltyCustomerStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyCustomer,
  type LoyaltyCustomersMetrics,
  type LoyaltyNavHubItem,
} from './types';

/**
 * Safely parses unknown numeric/string inputs into finite numbers.
 */
export function parseNumericValue(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Formats integer/decimal point values with US comma separators (e.g., 12,450).
 */
export function formatPoints(value: number | string | null | undefined): string {
  const num = parseNumericValue(value);
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Resolves the active status flag of a LoyaltyCustomer record.
 * Defaults to true when neither `is_active` nor `isActive` is explicitly provided
 * (matches backend DTOs that return only active records by default).
 */
export function isLoyaltyCustomerActive(customer: LoyaltyCustomer): boolean {
  if (typeof customer.is_active === 'boolean') return customer.is_active;
  if (typeof customer.isActive === 'boolean') return customer.isActive;
  return true;
}

export function getLoyaltyCustomerCurrentPoints(customer: LoyaltyCustomer): number {
  return parseNumericValue(customer.currentPoints ?? customer.current_points);
}

export function getLoyaltyCustomerLifetimePoints(customer: LoyaltyCustomer): number {
  return parseNumericValue(customer.lifetimePoints ?? customer.lifetime_points);
}

export function getLoyaltyCustomerIdValue(customer: LoyaltyCustomer): string {
  const raw = customer.customer?.id ?? customer.customerId ?? customer.customer_id ?? customer.id;
  return raw !== undefined && raw !== null ? String(raw) : '';
}

export function getLoyaltyProgramName(customer: LoyaltyCustomer): string {
  if (customer.loyaltyProgram?.name) return customer.loyaltyProgram.name;
  const programId = customer.loyaltyProgram?.id ?? customer.loyaltyProgramId ?? customer.loyalty_program_id;
  return programId !== undefined && programId !== null ? `Program #${programId}` : 'Unassigned Program';
}

export function getLoyaltyTierName(customer: LoyaltyCustomer): string {
  if (customer.loyaltyTier?.name) return customer.loyaltyTier.name;
  const tierId = customer.loyaltyTier?.id ?? customer.loyaltyTierId ?? customer.loyalty_tier_id;
  return tierId !== undefined && tierId !== null ? `Tier #${tierId}` : 'Standard Tier';
}

export function getLoyaltyCustomerDisplayName(customer: LoyaltyCustomer): string {
  if (customer.customer?.name && customer.customer.name.trim().length > 0) {
    return customer.customer.name.trim();
  }
  const customerId = getLoyaltyCustomerIdValue(customer);
  return customerId ? `Customer #${customerId}` : `Member #${customer.id}`;
}

export function getLoyaltyCustomerJoinedAt(
  customer: LoyaltyCustomer,
): string | Date | null {
  return customer.joinedAt ?? customer.joined_at ?? null;
}

/**
 * Formats an ISO date string or Date object into a concise readable English date (e.g., Jan 15, 2026).
 */
export function formatJoinedDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

/**
 * Computes summary metrics strictly over active LoyaltyCustomer records:
 * - Total Active Loyalty Customers: count(is_active === true)
 * - Lifetime Points Accumulated: SUM(lifetimePoints) across active records
 * - Total Current Redeemable Points: SUM(currentPoints) across active records
 */
export function calculateLoyaltyCustomerMetrics(
  customers: LoyaltyCustomer[],
): LoyaltyCustomersMetrics {
  let totalActiveCustomers = 0;
  let lifetimePointsAccumulated = 0;
  let totalCurrentRedeemablePoints = 0;

  for (const record of customers) {
    if (!isLoyaltyCustomerActive(record)) continue;
    totalActiveCustomers += 1;
    lifetimePointsAccumulated += getLoyaltyCustomerLifetimePoints(record);
    totalCurrentRedeemablePoints += getLoyaltyCustomerCurrentPoints(record);
  }

  return {
    totalActiveCustomers,
    lifetimePointsAccumulated,
    totalCurrentRedeemablePoints,
    totalRecords: customers.length,
  };
}

/**
 * Performs real-time alphanumeric search across customer name, email, customer ID,
 * record ID, program name/ID, and tier name/ID, plus active/inactive status filtering.
 */
export function filterLoyaltyCustomers(
  customers: LoyaltyCustomer[],
  searchQuery: string,
  statusFilter: LoyaltyCustomerStatusFilter = LoyaltyCustomerStatusFilter.ALL,
  programFilter = 'ALL',
): LoyaltyCustomer[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return customers.filter((record) => {
    const active = isLoyaltyCustomerActive(record);

    if (statusFilter === LoyaltyCustomerStatusFilter.ACTIVE && !active) {
      return false;
    }
    if (statusFilter === LoyaltyCustomerStatusFilter.INACTIVE && active) {
      return false;
    }

    if (programFilter && programFilter !== 'ALL') {
      if (getLoyaltyProgramName(record) !== programFilter) {
        return false;
      }
    }

    if (!normalizedQuery) return true;

    const searchableFields = [
      String(record.id ?? ''),
      getLoyaltyCustomerIdValue(record),
      getLoyaltyCustomerDisplayName(record),
      record.customer?.email ?? '',
      record.customer?.phone ?? '',
      getLoyaltyProgramName(record),
      String(record.loyaltyProgramId ?? record.loyalty_program_id ?? ''),
      getLoyaltyTierName(record),
      String(record.loyaltyTierId ?? record.loyalty_tier_id ?? ''),
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalizedQuery),
    );
  });
}

function escapeCsvField(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 compatible CSV ledger for LoyaltyCustomer records.
 */
export function buildLoyaltyCustomersCsv(customers: LoyaltyCustomer[]): string {
  const headers = [
    'ID',
    'Customer ID',
    'Customer Name',
    'Email',
    'Program',
    'Tier',
    'Current Points',
    'Lifetime Points',
    'Joined Date',
    'Status',
  ];

  const rows = customers.map((record) => [
    escapeCsvField(record.id),
    escapeCsvField(getLoyaltyCustomerIdValue(record)),
    escapeCsvField(getLoyaltyCustomerDisplayName(record)),
    escapeCsvField(record.customer?.email ?? ''),
    escapeCsvField(getLoyaltyProgramName(record)),
    escapeCsvField(getLoyaltyTierName(record)),
    escapeCsvField(getLoyaltyCustomerCurrentPoints(record)),
    escapeCsvField(getLoyaltyCustomerLifetimePoints(record)),
    escapeCsvField(formatJoinedDate(getLoyaltyCustomerJoinedAt(record))),
    escapeCsvField(isLoyaltyCustomerActive(record) ? 'Active' : 'Inactive'),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Triggers an in-browser download of the Loyalty Customer Ledger CSV without leaving the view.
 */
export function downloadLoyaltyCustomersCsv(
  customers: LoyaltyCustomer[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyCustomersCsv(customers);
  const resolvedName =
    filename ??
    `loyalty_customer_ledger_${new Date().toISOString().slice(0, 10)}.csv`;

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

export const LOYALTY_NAV_TAB_TO_MERCHANT_VIEW: Record<
  LoyaltySubModuleId,
  string
> = {
  [LoyaltySubModuleId.CUSTOMERS]: 'loyalty-customers',
  [LoyaltySubModuleId.COUPONS]: 'loyalty-coupons',
  [LoyaltySubModuleId.POINT_TRANSACTIONS]: 'loyalty-point-transactions',
  [LoyaltySubModuleId.REDEMPTIONS]: 'loyalty-redemptions',
  [LoyaltySubModuleId.PROGRAMS]: 'loyalty-programs',
  [LoyaltySubModuleId.REWARDS]: 'loyalty-rewards',
  [LoyaltySubModuleId.REWARDS_REDEMPTIONS]: 'loyalty-rewards-redemptions',
  [LoyaltySubModuleId.TIERS]: 'loyalty-tiers',
  [LoyaltySubModuleId.ANALYTICS]: 'loyalty-system-hub',
};

export const DEFAULT_LOYALTY_NAV_ITEMS: LoyaltyNavHubItem[] = [
  {
    id: LoyaltySubModuleId.CUSTOMERS,
    label: 'Loyalty Customers',
    icon: 'groups',
    path: '/growth/loyalty/customers',
  },
  {
    id: LoyaltySubModuleId.COUPONS,
    label: 'Coupons',
    icon: 'confirmation_number',
    path: '/growth/loyalty/coupons',
  },
  {
    id: LoyaltySubModuleId.POINT_TRANSACTIONS,
    label: 'Point Transactions',
    icon: 'swap_horiz',
    path: '/growth/loyalty/point-transactions',
  },
  {
    id: LoyaltySubModuleId.REDEMPTIONS,
    label: 'Point Redemptions',
    icon: 'redeem',
    path: '/growth/loyalty/redemptions',
  },
  {
    id: LoyaltySubModuleId.PROGRAMS,
    label: 'Programs',
    icon: 'loyalty',
    path: '/growth/loyalty/programs',
  },
  {
    id: LoyaltySubModuleId.REWARDS,
    label: 'Loyalty Rewards',
    icon: 'card_giftcard',
    path: '/growth/loyalty/rewards',
  },
  {
    id: LoyaltySubModuleId.REWARDS_REDEMPTIONS,
    label: 'Loyalty Rewards Redemptions',
    icon: 'savings',
    path: '/growth/loyalty/rewards-redemptions',
  },
  {
    id: LoyaltySubModuleId.TIERS,
    label: 'Tiers',
    icon: 'military_tech',
    path: '/growth/loyalty/tiers',
  },
  {
    id: LoyaltySubModuleId.ANALYTICS,
    label: 'Analytics',
    icon: 'analytics',
    path: '/growth/loyalty/analytics',
  },
];

/**
 * Resolves the active Loyalty NavHub sub-module from either an explicit `activeTab`
 * prop or the current route path. Defaults to `LoyaltySubModuleId.CUSTOMERS`.
 */
export function resolveActiveLoyaltyTab(
  activeTab?: LoyaltySubModuleId,
  currentRoute?: string,
): LoyaltySubModuleId {
  if (activeTab) return activeTab;

  const route = (currentRoute ?? '').toLowerCase();
  if (route.includes('coupon')) return LoyaltySubModuleId.COUPONS;
  if (route.includes('point-transaction') || route.includes('transactions')) {
    return LoyaltySubModuleId.POINT_TRANSACTIONS;
  }
  if (route.includes('rewards-redemption')) {
    return LoyaltySubModuleId.REWARDS_REDEMPTIONS;
  }
  if (route.includes('redemption')) return LoyaltySubModuleId.REDEMPTIONS;
  if (route.includes('program')) return LoyaltySubModuleId.PROGRAMS;
  if (route.includes('reward')) return LoyaltySubModuleId.REWARDS;
  if (route.includes('tier')) return LoyaltySubModuleId.TIERS;
  if (route.includes('analytic')) return LoyaltySubModuleId.ANALYTICS;

  return LoyaltySubModuleId.CUSTOMERS;
}

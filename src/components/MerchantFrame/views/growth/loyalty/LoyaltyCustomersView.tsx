import React, { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyCustomerStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyCustomer,
} from './types';
import { LoyaltyCustomersHeader } from './LoyaltyCustomersHeader';
import { LoyaltyCustomersGrid } from './LoyaltyCustomersGrid';
import { LoyaltyCustomersQuickLaunch } from './LoyaltyCustomersQuickLaunch';
import { LoyaltyNavHub } from './LoyaltyNavHub';
import { RegisterLoyaltyCustomerModal } from './RegisterLoyaltyCustomerModal';
import { BulkAdjustPointsModal } from './BulkAdjustPointsModal';
import {
  filterLoyaltyCustomers,
  getLoyaltyCustomerLifetimePoints,
  isLoyaltyCustomerActive,
} from './loyalty-customers-helpers';

interface BackendTierRecord {
  id: number;
  min_points?: number;
  minPoints?: number;
  loyalty_program_id?: number;
  loyaltyProgram?: { id: number } | null;
}

const NAV_TAB_TO_MERCHANT_VIEW: Record<LoyaltySubModuleId, string> = {
  [LoyaltySubModuleId.CUSTOMERS]: 'loyalty-customers',
  [LoyaltySubModuleId.COUPONS]: 'loyalty-coupons',
  [LoyaltySubModuleId.POINT_TRANSACTIONS]: 'loyalty-point-transactions',
  [LoyaltySubModuleId.REDEMPTIONS]: 'loyalty-rewards-redemptions',
  [LoyaltySubModuleId.PROGRAMS]: 'loyalty-programs',
  [LoyaltySubModuleId.REWARDS]: 'loyalty-rewards',
  [LoyaltySubModuleId.TIERS]: 'loyalty-tiers',
  [LoyaltySubModuleId.ANALYTICS]: 'loyalty-system-hub',
};

export interface LoyaltyCustomersViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyCustomersView: React.FC<LoyaltyCustomersViewProps> = ({
  onNavigate,
}) => {
  const [customers, setCustomers] = useState<LoyaltyCustomer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LoyaltyCustomerStatusFilter>(
    LoyaltyCustomerStatusFilter.ALL,
  );
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [selectedRowIds, setSelectedRowIds] = useState<(number | string)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [bulkAdjustTargets, setBulkAdjustTargets] = useState<
    LoyaltyCustomer[] | null
  >(null);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 4500);
  }, []);

  const hydrateCustomers = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await getWithFallback<MaybeEnvelopedList<LoyaltyCustomer>>(
        ['/v1/loyalty-customers', '/loyalty-customers'],
        'Failed to load loyalty customers.',
      );
      setCustomers(unwrapList(response));
    } catch {
      // Grid displays empty/error feedback gracefully if endpoint is unreachable
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateCustomers();
  }, [hydrateCustomers]);

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  const handleReEvaluateTiers = async (targets: LoyaltyCustomer[]) => {
    const activeTargets = targets.filter(isLoyaltyCustomerActive);
    if (activeTargets.length === 0) {
      showNotice('No active members available to re-evaluate.');
      return;
    }

    const tiersRes = await apiRequest<MaybeEnvelopedList<BackendTierRecord>>(
      '/loyalty-tiers?limit=100',
      { method: 'GET' },
      'Failed to load loyalty tiers.',
    );
    const tiers = unwrapList(tiersRes);

    let upgradedCount = 0;
    for (const member of activeTargets) {
      const memberPid = Number(
        member.loyaltyProgram?.id ??
          member.loyaltyProgramId ??
          member.loyalty_program_id ??
          0,
      );
      const currentTierId = Number(
        member.loyaltyTier?.id ??
          member.loyaltyTierId ??
          member.loyalty_tier_id ??
          0,
      );
      const lifetime = getLoyaltyCustomerLifetimePoints(member);

      const qualifyingTiers = tiers
        .filter((t) => {
          const tPid = Number(t.loyaltyProgram?.id ?? t.loyalty_program_id ?? 0);
          const minPts = Number(t.min_points ?? t.minPoints ?? 0);
          return (memberPid === 0 || tPid === 0 || tPid === memberPid) && lifetime >= minPts;
        })
        .sort(
          (a, b) =>
            Number(b.min_points ?? b.minPoints ?? 0) -
            Number(a.min_points ?? a.minPoints ?? 0),
        );

      const bestTier = qualifyingTiers[0];
      if (bestTier && Number(bestTier.id) !== currentTierId) {
        await apiRequest<unknown>(
          `/loyalty-customers/${encodeURIComponent(member.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ loyalty_tier_id: Number(bestTier.id) }),
          },
          `Failed to update tier for member #${member.id}.`,
        );
        upgradedCount += 1;
      }
    }

    await hydrateCustomers();
    showNotice(
      upgradedCount > 0
        ? `Re-evaluated tiers and updated ${upgradedCount} ${
            upgradedCount === 1 ? 'member' : 'members'
          }.`
        : 'All evaluated members are already assigned to their optimal tier.',
    );
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-customers-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            check_circle
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      <LoyaltyCustomersHeader
        customers={customers}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        programFilter={programFilter}
        onProgramFilterChange={(nextProgram) => {
          setProgramFilter(nextProgram);
          setSelectedRowIds([]);
        }}
        onRegisterCustomerClick={() => setIsRegisterModalOpen(true)}
        onRefresh={() => void hydrateCustomers()}
        isLoading={isLoading}
      />

      <LoyaltyCustomersGrid
        customers={customers}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        programFilter={programFilter}
        groupByProgram
        selectedRowIds={selectedRowIds}
        onSelectionChange={setSelectedRowIds}
        onCustomersChange={setCustomers}
        onRefresh={() => void hydrateCustomers()}
        isLoading={isLoading}
      />

      <LoyaltyCustomersQuickLaunch
        customers={filterLoyaltyCustomers(
          customers,
          searchQuery,
          statusFilter,
          programFilter,
        )}
        selectedRowIds={selectedRowIds}
        onBulkAdjustPoints={(targets) => setBulkAdjustTargets(targets)}
        onReEvaluateTiers={handleReEvaluateTiers}
        isLoading={isLoading}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.CUSTOMERS}
        currentRoute="/growth/loyalty/customers"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <RegisterLoyaltyCustomerModal
        isOpen={isRegisterModalOpen}
        onClose={() => setIsRegisterModalOpen(false)}
        onSuccess={(message) => {
          showNotice(message);
          void hydrateCustomers();
        }}
      />

      <BulkAdjustPointsModal
        isOpen={bulkAdjustTargets !== null}
        targets={bulkAdjustTargets ?? []}
        onClose={() => setBulkAdjustTargets(null)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateCustomers();
        }}
      />
    </div>
  );
};

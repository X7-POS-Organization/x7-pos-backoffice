import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyRedemptionPeriodFilter,
  LoyaltySubModuleId,
  type LoyaltyPointTransactionReferenceTarget,
  type LoyaltyRedemptionAuditLog,
} from './types';
import { LOYALTY_NAV_TAB_TO_MERCHANT_VIEW } from './loyalty-customers-helpers';
import { filterLoyaltyRedemptions } from './loyalty-redemptions-helpers';
import { LoyaltyRedemptionsHeader } from './LoyaltyRedemptionsHeader';
import { LoyaltyRedemptionsGrid } from './LoyaltyRedemptionsGrid';
import { LoyaltyRedemptionsQuickLaunch } from './LoyaltyRedemptionsQuickLaunch';
import { LoyaltyNavHub } from './LoyaltyNavHub';
import { RedemptionCashierFilterModal } from './RedemptionCashierFilterModal';
import { RedemptionComplianceSummaryModal } from './RedemptionComplianceSummaryModal';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';

export interface LoyaltyRedemptionsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyRedemptionsView: React.FC<LoyaltyRedemptionsViewProps> = ({
  onNavigate,
}) => {
  const [redemptions, setRedemptions] = useState<LoyaltyRedemptionAuditLog[]>(
    [],
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [cashierFilter, setCashierFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] =
    useState<LoyaltyRedemptionPeriodFilter>(LoyaltyRedemptionPeriodFilter.ALL);
  const [isLoading, setIsLoading] = useState(false);

  const [isCashierModalOpen, setIsCashierModalOpen] = useState(false);
  const [isComplianceModalOpen, setIsComplianceModalOpen] = useState(false);
  const [referenceDrawerTarget, setReferenceDrawerTarget] =
    useState<LoyaltyPointTransactionReferenceTarget | null>(null);

  const hydrateRedemptions = useCallback(async (): Promise<
    LoyaltyRedemptionAuditLog[]
  > => {
    setIsLoading(true);
    try {
      const response = await getWithFallback<
        MaybeEnvelopedList<LoyaltyRedemptionAuditLog>
      >(
        ['/loyalty-points-redemption/audit-logs?limit=100'],
        'Failed to load loyalty redemption audit logs.',
      );
      const list = unwrapList(response);
      setRedemptions(list);
      return list;
    } catch {
      // Grid displays empty state gracefully if endpoint is unreachable
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateRedemptions();
  }, [hydrateRedemptions]);

  const filteredRedemptions = useMemo(
    () =>
      filterLoyaltyRedemptions(
        redemptions,
        searchQuery,
        cashierFilter,
        periodFilter,
      ),
    [redemptions, searchQuery, cashierFilter, periodFilter],
  );

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = LOYALTY_NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-redemptions-view"
    >
      <LoyaltyRedemptionsHeader
        redemptions={redemptions}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cashierFilter={cashierFilter}
        onCashierFilterChange={setCashierFilter}
        periodFilter={periodFilter}
        onPeriodFilterChange={setPeriodFilter}
        onRefresh={() => void hydrateRedemptions()}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      <LoyaltyRedemptionsGrid
        redemptions={redemptions}
        searchQuery={searchQuery}
        cashierFilter={cashierFilter}
        periodFilter={periodFilter}
        onRedemptionsChange={setRedemptions}
        onOpenOrder={(orderId, log) =>
          setReferenceDrawerTarget({
            kind: 'order',
            id: orderId,
            fallback: log.order ?? { id: orderId },
          })
        }
        onRefresh={() => void hydrateRedemptions()}
        isLoading={isLoading}
      />

      <LoyaltyRedemptionsQuickLaunch
        redemptions={redemptions}
        filteredRedemptions={filteredRedemptions}
        activeCashierFilter={cashierFilter}
        onOpenCashierFilter={() => setIsCashierModalOpen(true)}
        onOpenComplianceSummary={() => setIsComplianceModalOpen(true)}
        isLoading={isLoading}
        isPersistent={false}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.REDEMPTIONS}
        currentRoute="/growth/loyalty/redemptions"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <RedemptionCashierFilterModal
        isOpen={isCashierModalOpen}
        redemptions={redemptions}
        selectedCashierId={cashierFilter}
        onSelectCashier={setCashierFilter}
        onClearFilter={() => setCashierFilter('ALL')}
        onClose={() => setIsCashierModalOpen(false)}
      />

      <RedemptionComplianceSummaryModal
        isOpen={isComplianceModalOpen}
        redemptions={filteredRedemptions}
        totalUnfilteredCount={redemptions.length}
        onClose={() => setIsComplianceModalOpen(false)}
      />

      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
      />
    </div>
  );
};

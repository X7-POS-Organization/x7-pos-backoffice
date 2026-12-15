import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyRewardsRedemptionStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyCustomer,
  type LoyaltyPointTransactionReferenceTarget,
  type LoyaltyRewardsRedemption,
} from './types';
import { LOYALTY_NAV_TAB_TO_MERCHANT_VIEW } from './loyalty-customers-helpers';
import {
  filterLoyaltyRewardsRedemptions,
  getRewardsRedemptionLoyaltyCustomerId,
} from './loyalty-rewards-redemptions-helpers';
import { LoyaltyRewardsRedemptionsHeader } from './LoyaltyRewardsRedemptionsHeader';
import { LoyaltyRewardsRedemptionsGrid } from './LoyaltyRewardsRedemptionsGrid';
import { LoyaltyRewardsRedemptionsQuickLaunch } from './LoyaltyRewardsRedemptionsQuickLaunch';
import { RewardsRedemptionReconcileModal } from './RewardsRedemptionReconcileModal';
import { RewardsRedemptionSummaryModal } from './RewardsRedemptionSummaryModal';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';
import { LoyaltyNavHub } from './LoyaltyNavHub';

export interface LoyaltyRewardsRedemptionsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyRewardsRedemptionsView: React.FC<
  LoyaltyRewardsRedemptionsViewProps
> = ({ onNavigate }) => {
  const [redemptions, setRedemptions] = useState<LoyaltyRewardsRedemption[]>(
    [],
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<LoyaltyRewardsRedemptionStatusFilter>(
      LoyaltyRewardsRedemptionStatusFilter.ALL,
    );
  const [isLoading, setIsLoading] = useState(false);

  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [referenceDrawerTarget, setReferenceDrawerTarget] =
    useState<LoyaltyPointTransactionReferenceTarget | null>(null);

  const hydrateRedemptions = useCallback(async (): Promise<
    LoyaltyRewardsRedemption[]
  > => {
    setIsLoading(true);
    try {
      const [redemptionsRes, membersRes] = await Promise.allSettled([
        getWithFallback<MaybeEnvelopedList<LoyaltyRewardsRedemption>>(
          ['/loyalty-rewards-redemptions?limit=100&is_active=all'],
          'Failed to load loyalty rewards redemptions.',
        ),
        getWithFallback<MaybeEnvelopedList<LoyaltyCustomer>>(
          ['/loyalty-customers?limit=100'],
          'Failed to load loyalty members.',
        ),
      ]);

      const members =
        membersRes.status === 'fulfilled' ? unwrapList(membersRes.value) : [];
      const memberById = new Map<string, LoyaltyCustomer>();
      for (const member of members) {
        memberById.set(String(member.id), member);
      }

      if (redemptionsRes.status === 'fulfilled') {
        const rawList = unwrapList(redemptionsRes.value);
        const enriched = rawList.map((record) => {
          const existingName =
            record.loyaltyCustomer?.customer?.name?.trim() ??
            record.loyalty_customer?.customer?.name?.trim();
          if (existingName) return record;

          const lcId = getRewardsRedemptionLoyaltyCustomerId(record);
          const matched =
            lcId !== null ? memberById.get(String(lcId)) : undefined;
          if (!matched) return record;

          return {
            ...record,
            loyaltyCustomer: {
              ...(record.loyaltyCustomer ?? { id: matched.id }),
              id: matched.id,
              customerId: matched.customer?.id ?? matched.customerId ?? null,
              customer: matched.customer ?? null,
            },
          };
        });
        setRedemptions(enriched);
        return enriched;
      }

      return [];
    } catch {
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
      filterLoyaltyRewardsRedemptions(redemptions, searchQuery, statusFilter),
    [redemptions, searchQuery, statusFilter],
  );

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = LOYALTY_NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-rewards-redemptions-view"
    >
      <LoyaltyRewardsRedemptionsHeader
        redemptions={redemptions}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onRefresh={() => void hydrateRedemptions()}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      <LoyaltyRewardsRedemptionsGrid
        redemptions={redemptions}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        onRedemptionsChange={setRedemptions}
        onOpenOrder={(orderId, record) =>
          setReferenceDrawerTarget({
            kind: 'order',
            id: orderId,
            fallback: record.order ?? { id: orderId },
          })
        }
        onRefresh={() => void hydrateRedemptions()}
        isLoading={isLoading}
      />

      <LoyaltyRewardsRedemptionsQuickLaunch
        redemptions={redemptions}
        filteredRedemptions={filteredRedemptions}
        onReconcileWithPos={() => setIsReconcileModalOpen(true)}
        onOpenSummaryReport={() => setIsSummaryModalOpen(true)}
        isLoading={isLoading}
        isPersistent={false}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.REWARDS_REDEMPTIONS}
        currentRoute="/growth/loyalty/rewards-redemptions"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <RewardsRedemptionReconcileModal
        isOpen={isReconcileModalOpen}
        redemptions={filteredRedemptions}
        onClose={() => setIsReconcileModalOpen(false)}
        onOpenOrder={(orderId) => {
          setIsReconcileModalOpen(false);
          setReferenceDrawerTarget({
            kind: 'order',
            id: orderId,
            fallback: { id: orderId },
          });
        }}
      />

      <RewardsRedemptionSummaryModal
        isOpen={isSummaryModalOpen}
        redemptions={filteredRedemptions}
        totalUnfilteredCount={redemptions.length}
        onClose={() => setIsSummaryModalOpen(false)}
      />

      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
      />
    </div>
  );
};

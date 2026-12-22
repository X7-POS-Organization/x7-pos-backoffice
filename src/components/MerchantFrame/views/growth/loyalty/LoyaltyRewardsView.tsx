import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyRewardStatusFilter,
  LoyaltyRewardTypeFilter,
  LoyaltySubModuleId,
  type LoyaltyProgram,
  type LoyaltyReward,
  type LoyaltyRewardProductSummary,
  type LoyaltyRewardSetupDrawerMode,
} from './types';
import { LOYALTY_NAV_TAB_TO_MERCHANT_VIEW } from './loyalty-customers-helpers';
import {
  filterLoyaltyRewards,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';
import { LoyaltyRewardsHeader } from './LoyaltyRewardsHeader';
import { LoyaltyRewardsGrid } from './LoyaltyRewardsGrid';
import { LoyaltyRewardsQuickLaunch } from './LoyaltyRewardsQuickLaunch';
import { LoyaltyRewardSetupDrawer } from './LoyaltyRewardSetupDrawer';
import { BulkUpdateRewardCostModal } from './BulkUpdateRewardCostModal';
import { BulkToggleRewardStatusModal } from './BulkToggleRewardStatusModal';
import { LoyaltyNavHub } from './LoyaltyNavHub';

export interface LoyaltyRewardsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyRewardsView: React.FC<LoyaltyRewardsViewProps> = ({
  onNavigate,
}) => {
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [products, setProducts] = useState<LoyaltyRewardProductSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LoyaltyRewardStatusFilter>(
    LoyaltyRewardStatusFilter.ALL,
  );
  const [typeFilter, setTypeFilter] = useState<LoyaltyRewardTypeFilter>(
    LoyaltyRewardTypeFilter.ALL,
  );
  const [selectedRowIds, setSelectedRowIds] = useState<(number | string)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] =
    useState<LoyaltyRewardSetupDrawerMode>('create');
  const [drawerReward, setDrawerReward] = useState<LoyaltyReward | null>(null);

  const [isBulkCostModalOpen, setIsBulkCostModalOpen] = useState(false);
  const [isBulkStatusModalOpen, setIsBulkStatusModalOpen] = useState(false);

  const showNotice = useCallback((message: string) => {
    setErrorNotice(null);
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 5000);
  }, []);

  const showError = useCallback((message: string) => {
    setStatusNotice(null);
    setErrorNotice(message);
    window.setTimeout(() => {
      setErrorNotice((current) => (current === message ? null : current));
    }, 6000);
  }, []);

  const hydrateRewards = useCallback(async (): Promise<LoyaltyReward[]> => {
    setIsLoading(true);
    try {
      const [rewardsRes, programsRes, productsRes] = await Promise.allSettled([
        getWithFallback<MaybeEnvelopedList<LoyaltyReward>>(
          ['/loyalty-rewards?limit=100&is_active=all'],
          'Failed to load loyalty rewards.',
        ),
        getWithFallback<MaybeEnvelopedList<LoyaltyProgram>>(
          ['/loyalty-programs?limit=100'],
          'Failed to load loyalty programs.',
        ),
        getWithFallback<MaybeEnvelopedList<LoyaltyRewardProductSummary>>(
          ['/products?limit=100'],
          'Failed to load catalog products.',
        ),
      ]);

      if (programsRes.status === 'fulfilled') {
        setPrograms(unwrapList(programsRes.value));
      }
      if (productsRes.status === 'fulfilled') {
        setProducts(unwrapList(productsRes.value));
      }
      if (rewardsRes.status === 'fulfilled') {
        const list = unwrapList(rewardsRes.value);
        setRewards(list);
        return list;
      }
      return [];
    } catch {
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateRewards();
  }, [hydrateRewards]);

  const productNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const product of products) {
      if (product.id !== undefined && product.id !== null && product.name) {
        map[String(product.id)] = product.name;
      }
    }
    return map;
  }, [products]);

  const filteredRewards = useMemo(
    () =>
      filterLoyaltyRewards(
        rewards,
        searchQuery,
        statusFilter,
        typeFilter,
        productNameById,
      ),
    [rewards, searchQuery, statusFilter, typeFilter, productNameById],
  );

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = LOYALTY_NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  const handleOpenCreateDrawer = () => {
    setDrawerMode('create');
    setDrawerReward(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEditDrawer = (reward: LoyaltyReward) => {
    setDrawerMode('edit');
    setDrawerReward(reward);
    setIsDrawerOpen(true);
  };

  const handleToggleSingleRewardActive = async (reward: LoyaltyReward) => {
    const nextActive = !isLoyaltyRewardActive(reward);
    try {
      await apiRequest<unknown>(
        `/loyalty-rewards/${encodeURIComponent(String(reward.id))}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ is_active: nextActive }),
        },
        `Failed to update active status for "${reward.name}".`,
      );
      await hydrateRewards();
      showNotice(
        `Loyalty reward "${reward.name}" (#${reward.id}) is now ${
          nextActive ? 'Active' : 'Inactive'
        }.`,
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : `Failed to update status for "${reward.name}".`,
      );
      throw err;
    }
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-rewards-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-rewards-status-notice"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span
            className="material-symbols-outlined text-base"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          data-testid="loyalty-rewards-error-notice"
          className="p-3 bg-red-50 border border-red-200 text-[#ba1a1a] text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span
            className="material-symbols-outlined text-base"
            aria-hidden="true"
          >
            error
          </span>
          <span>{errorNotice}</span>
        </div>
      )}

      <LoyaltyRewardsHeader
        rewards={rewards}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        typeFilter={typeFilter}
        onTypeFilterChange={setTypeFilter}
        productNameById={productNameById}
        onCreateRewardClick={handleOpenCreateDrawer}
        onRefresh={() => void hydrateRewards()}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      <LoyaltyRewardsGrid
        rewards={rewards}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        typeFilter={typeFilter}
        productNameById={productNameById}
        selectedRowIds={selectedRowIds}
        onSelectionChange={setSelectedRowIds}
        onEditReward={handleOpenEditDrawer}
        onToggleRewardActive={handleToggleSingleRewardActive}
        onRewardsChange={setRewards}
        onRefresh={() => void hydrateRewards()}
        isLoading={isLoading}
      />

      <LoyaltyRewardsQuickLaunch
        rewards={rewards}
        filteredRewards={filteredRewards}
        productNameById={productNameById}
        selectedRowIds={selectedRowIds}
        onOpenBulkUpdateCost={() => setIsBulkCostModalOpen(true)}
        onOpenToggleStatus={() => setIsBulkStatusModalOpen(true)}
        isLoading={isLoading}
        isPersistent={false}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.REWARDS}
        currentRoute="/growth/loyalty/rewards"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <LoyaltyRewardSetupDrawer
        isOpen={isDrawerOpen}
        mode={drawerMode}
        initialReward={drawerReward}
        programs={programs}
        products={products}
        onClose={() => setIsDrawerOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateRewards();
        }}
      />

      <BulkUpdateRewardCostModal
        isOpen={isBulkCostModalOpen}
        rewards={rewards}
        initialSelectedIds={selectedRowIds}
        onClose={() => setIsBulkCostModalOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateRewards();
        }}
      />

      <BulkToggleRewardStatusModal
        isOpen={isBulkStatusModalOpen}
        rewards={rewards}
        initialSelectedIds={selectedRowIds}
        onClose={() => setIsBulkStatusModalOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateRewards();
        }}
      />
    </div>
  );
};

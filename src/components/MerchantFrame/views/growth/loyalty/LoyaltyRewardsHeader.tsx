import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyRewardStatusFilter,
  LoyaltyRewardTypeFilter,
  type LoyaltyRewardsHeaderProps,
} from './types';
import {
  LOYALTY_REWARD_TYPE_FILTER_LABELS,
  LOYALTY_REWARD_TYPE_FILTER_OPTIONS,
  calculateLoyaltyRewardMetrics,
  filterLoyaltyRewards,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyRewardsHeader: React.FC<LoyaltyRewardsHeaderProps> = ({
  rewards,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  typeFilter: controlledTypeFilter,
  onTypeFilterChange,
  productNameById,
  onFilteredRewardsChange,
  onCreateRewardClick,
  onOpenCreateModal,
  onRefresh,
  title = 'LOYALTY REWARDS CATALOG CONTROL',
  description = 'Manage redeemable catalog rewards, point cost thresholds, and reward type distribution across loyalty programs.',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();
  const typeSelectId = useId();

  const activeRewardsList = useMemo(
    () => rewards ?? dataset ?? [],
    [rewards, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalStatus, setInternalStatus] =
    useState<LoyaltyRewardStatusFilter>(LoyaltyRewardStatusFilter.ALL);
  const [internalType, setInternalType] = useState<LoyaltyRewardTypeFilter>(
    LoyaltyRewardTypeFilter.ALL,
  );
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentStatus =
    controlledStatusFilter !== undefined
      ? controlledStatusFilter
      : internalStatus;
  const currentType =
    controlledTypeFilter !== undefined ? controlledTypeFilter : internalType;

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const filteredRewards = useMemo(
    () =>
      filterLoyaltyRewards(
        activeRewardsList,
        currentSearch,
        currentStatus,
        currentType,
        productNameById,
      ),
    [
      activeRewardsList,
      currentSearch,
      currentStatus,
      currentType,
      productNameById,
    ],
  );

  const statusCounts = useMemo(() => {
    const scoped = filterLoyaltyRewards(
      activeRewardsList,
      currentSearch,
      LoyaltyRewardStatusFilter.ALL,
      currentType,
      productNameById,
    );
    let activeCount = 0;
    for (const reward of scoped) {
      if (isLoyaltyRewardActive(reward)) activeCount += 1;
    }
    return {
      all: scoped.length,
      active: activeCount,
      inactive: scoped.length - activeCount,
    };
  }, [activeRewardsList, currentSearch, currentType, productNameById]);

  useEffect(() => {
    onFilteredRewardsChange?.(filteredRewards);
  }, [filteredRewards, onFilteredRewardsChange]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledSearchQuery === undefined) {
      setInternalSearch(val);
    }
    onSearchChange?.(val);
  };

  const handleClearSearch = () => {
    if (controlledSearchQuery === undefined) {
      setInternalSearch('');
    }
    onSearchChange?.('');
  };

  const handleSelectStatus = (nextStatus: LoyaltyRewardStatusFilter) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatus(nextStatus);
    }
    onStatusFilterChange?.(nextStatus);
  };

  const handleSelectType = (nextType: LoyaltyRewardTypeFilter) => {
    if (controlledTypeFilter === undefined) {
      setInternalType(nextType);
    }
    onTypeFilterChange?.(nextType);
  };

  const handleCreateRewardAction = () => {
    const handler = onCreateRewardClick ?? onOpenCreateModal;
    handler?.();
  };

  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToSearch
      ? filteredRewards
      : activeRewardsList;
    const calculated = calculateLoyaltyRewardMetrics(targetSet);

    return {
      activeRewards:
        manualMetrics?.activeRewards ?? calculated.activeRewards,
      averageCostPoints:
        manualMetrics?.averageCostPoints ?? calculated.averageCostPoints,
      cashbackCount: manualMetrics?.cashbackCount ?? calculated.cashbackCount,
      discountCount: manualMetrics?.discountCount ?? calculated.discountCount,
      freeProductCount:
        manualMetrics?.freeProductCount ?? calculated.freeProductCount,
      storeCreditCount:
        manualMetrics?.storeCreditCount ?? calculated.storeCreditCount,
      totalRewards: manualMetrics?.totalRewards ?? calculated.totalRewards,
    };
  }, [
    activeRewardsList,
    filteredRewards,
    manualMetrics,
    scopeMetricsToSearch,
  ]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-rewards-header"
    >
      {/* ── 1. Standalone Header Card Workspace ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] p-6 rounded shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              card_giftcard
            </span>
            <h2 className="text-[#ae001a] font-bold text-heading-lg tracking-wider uppercase font-sans">
              {title}
            </h2>
          </div>
          <p className="text-[#5f5e5e] text-body-sm font-sans mt-1">
            {description}
          </p>
        </div>
      </div>

      {/* ── 2. Hero KPIs Strip ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        {/* KPI 1: Total Active Catalog Rewards */}
        <div
          data-testid="kpi-active-rewards"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                card_giftcard
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Active Catalog Rewards
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? '...' : formatPoints(computedMetrics.activeRewards)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            CATALOG
          </span>
        </div>

        {/* KPI 2: Average Point Cost */}
        <div
          data-testid="kpi-average-cost-points"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                toll
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Average Point Cost
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatPoints(
                      Number(computedMetrics.averageCostPoints.toFixed(1)),
                    )}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            AVG COST
          </span>
        </div>

        {/* KPI 3: Cashback & Discount Rewards */}
        <div
          data-testid="kpi-monetary-reward-types"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                payments
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Cashback / Discount
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums">
                {isLoading ? (
                  <span className="text-2xl font-extrabold text-[#1d1c17]">
                    ...
                  </span>
                ) : (
                  <>
                    <span
                      data-testid="kpi-cashback-count"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                    >
                      <span>Cashback:</span>
                      <span className="font-mono font-extrabold">
                        {formatPoints(computedMetrics.cashbackCount)}
                      </span>
                    </span>
                    <span
                      data-testid="kpi-discount-count"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200"
                    >
                      <span>Discount:</span>
                      <span className="font-mono font-extrabold">
                        {formatPoints(computedMetrics.discountCount)}
                      </span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
            TYPES
          </span>
        </div>

        {/* KPI 4: Free Product Rewards */}
        <div
          data-testid="kpi-free-product-count"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center border border-violet-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                redeem
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Free Product Rewards
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums flex items-baseline gap-2">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    <span>{formatPoints(computedMetrics.freeProductCount)}</span>
                    {computedMetrics.storeCreditCount > 0 && (
                      <span className="text-[11px] font-semibold text-[#5f5e5e]">
                        +{formatPoints(computedMetrics.storeCreditCount)} credit
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-violet-100 text-violet-800 border border-violet-200 shrink-0">
            PRODUCT
          </span>
        </div>
      </div>

      {/* ── 3. Canonical Unified Filter Toolbar ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
        {/* Row 1: Search Input + Type Filter on left, Auto Refresh on right */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <label htmlFor={searchInputId} className="sr-only">
                Search loyalty rewards
              </label>
              <span
                className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-[#5f5e5e]"
                aria-hidden="true"
              >
                search
              </span>
              <input
                id={searchInputId}
                type="text"
                placeholder="Search by reward name, product, program, type, or ID..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-rewards-search-input"
                aria-label="Search loyalty rewards"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-loyalty-rewards-search-btn"
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5f5e5e] hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="shrink-0">
              <label htmlFor={typeSelectId} className="sr-only">
                Filter by reward type
              </label>
              <select
                id={typeSelectId}
                value={currentType}
                onChange={(e) =>
                  handleSelectType(e.target.value as LoyaltyRewardTypeFilter)
                }
                data-testid="loyalty-rewards-type-filter"
                aria-label="Filter by reward type"
                className="h-[34px] px-3 rounded-lg border border-[#d5cfc4] bg-[#fcfcfb] text-xs font-semibold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] cursor-pointer"
              >
                {LOYALTY_REWARD_TYPE_FILTER_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {LOYALTY_REWARD_TYPE_FILTER_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>

            {children}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Canonical Auto Refresh */}
            <div className="flex items-center h-[34px] px-2.5 rounded-lg border border-[#d5cfc4] bg-[#fcfcfb] gap-1.5 text-xs text-[#5f5e5e] shrink-0">
              <button
                type="button"
                onClick={() => onRefresh?.()}
                disabled={isLoading || !onRefresh}
                className="text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center"
                title="Refresh loyalty rewards now"
                aria-label="Refresh loyalty rewards now"
              >
                <span
                  className={`material-symbols-outlined text-sm ${
                    isLoading ? 'animate-spin text-[#ae001a]' : ''
                  }`}
                  aria-hidden="true"
                >
                  sync
                </span>
              </button>
              <select
                value={autoRefreshInterval}
                onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
                aria-label="Auto refresh interval"
                className="bg-transparent text-[11px] font-semibold text-[#1d1c17] focus:outline-none cursor-pointer h-full"
              >
                <option value={0}>Auto: Off</option>
                <option value={5}>Auto: 5s</option>
                <option value={10}>Auto: 10s</option>
                <option value={30}>Auto: 30s</option>
                <option value={60}>Auto: 60s</option>
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: STATUS Pills Strip on left, Primary Create Reward Button on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          <div
            data-testid="loyalty-rewards-status-filter"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              Status:
            </span>

            <button
              type="button"
              onClick={() => handleSelectStatus(LoyaltyRewardStatusFilter.ALL)}
              data-testid="loyalty-rewards-status-pill-all"
              aria-pressed={currentStatus === LoyaltyRewardStatusFilter.ALL}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyRewardStatusFilter.ALL
                  ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyRewardStatusFilter.ALL
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-[#5f5e5e]'
                }`}
              >
                {statusCounts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyRewardStatusFilter.ACTIVE
                    ? LoyaltyRewardStatusFilter.ALL
                    : LoyaltyRewardStatusFilter.ACTIVE,
                )
              }
              data-testid="loyalty-rewards-status-pill-active"
              aria-pressed={currentStatus === LoyaltyRewardStatusFilter.ACTIVE}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyRewardStatusFilter.ACTIVE
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <span
                className="material-symbols-outlined text-[12px]"
                aria-hidden="true"
              >
                check_circle
              </span>
              <span>Active</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyRewardStatusFilter.ACTIVE
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {statusCounts.active}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyRewardStatusFilter.INACTIVE
                    ? LoyaltyRewardStatusFilter.ALL
                    : LoyaltyRewardStatusFilter.INACTIVE,
                )
              }
              data-testid="loyalty-rewards-status-pill-inactive"
              aria-pressed={
                currentStatus === LoyaltyRewardStatusFilter.INACTIVE
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyRewardStatusFilter.INACTIVE
                  ? 'bg-zinc-600 text-white border-zinc-600 shadow-xs'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              <span
                className="material-symbols-outlined text-[12px]"
                aria-hidden="true"
              >
                block
              </span>
              <span>Inactive</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyRewardStatusFilter.INACTIVE
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                {statusCounts.inactive}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCreateRewardAction}
              data-testid="create-reward-item-btn"
              className="h-[34px] px-4 rounded-lg bg-[#ae001a] text-white font-bold text-xs hover:bg-[#d2272f] transition-colors flex items-center gap-1.5 font-sans cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                add
              </span>
              <span>CREATE REWARD ITEM</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

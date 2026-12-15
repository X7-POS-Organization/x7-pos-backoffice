import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyRedemptionPeriodFilter,
  type LoyaltyRedemptionsHeaderProps,
} from './types';
import {
  LOYALTY_REDEMPTION_PERIOD_LABELS,
  LOYALTY_REDEMPTION_PERIOD_OPTIONS,
  calculateLoyaltyRedemptionMetrics,
  filterLoyaltyRedemptions,
  formatRedemptionCurrency,
  formatRedemptionPoints,
  isRedemptionInPeriod,
} from './loyalty-redemptions-helpers';

export const LoyaltyRedemptionsHeader: React.FC<LoyaltyRedemptionsHeaderProps> = ({
  redemptions,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  cashierFilter: controlledCashierFilter,
  onCashierFilterChange,
  periodFilter: controlledPeriodFilter,
  onPeriodFilterChange,
  onFilteredRedemptionsChange,
  onRefresh,
  title = 'LOYALTY REDEMPTIONS AUDIT CONTROL',
  description = 'Inspect immutable point-to-value redemption logs, authorizing cashiers, and linked POS orders for compliance auditing.',
  currency = 'USD',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();

  const activeRedemptions = useMemo(
    () => redemptions ?? dataset ?? [],
    [redemptions, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalCashier, setInternalCashier] = useState<string>('ALL');
  const [internalPeriod, setInternalPeriod] =
    useState<LoyaltyRedemptionPeriodFilter>(LoyaltyRedemptionPeriodFilter.ALL);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentCashier =
    controlledCashierFilter !== undefined
      ? controlledCashierFilter
      : internalCashier;
  const currentPeriod =
    controlledPeriodFilter !== undefined
      ? controlledPeriodFilter
      : internalPeriod;

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const hasActiveCashierFilter =
    Boolean(currentCashier) && currentCashier !== 'ALL';

  const filteredRedemptions = useMemo(
    () =>
      filterLoyaltyRedemptions(
        activeRedemptions,
        currentSearch,
        currentCashier,
        currentPeriod,
      ),
    [activeRedemptions, currentSearch, currentCashier, currentPeriod],
  );

  const periodCounts = useMemo(() => {
    const scoped = filterLoyaltyRedemptions(
      activeRedemptions,
      currentSearch,
      currentCashier,
      LoyaltyRedemptionPeriodFilter.ALL,
    );
    const now = new Date();
    let today = 0;
    let last7Days = 0;
    let last30Days = 0;

    for (const log of scoped) {
      if (isRedemptionInPeriod(log, LoyaltyRedemptionPeriodFilter.TODAY, now)) {
        today += 1;
      }
      if (
        isRedemptionInPeriod(
          log,
          LoyaltyRedemptionPeriodFilter.LAST_7_DAYS,
          now,
        )
      ) {
        last7Days += 1;
      }
      if (
        isRedemptionInPeriod(
          log,
          LoyaltyRedemptionPeriodFilter.LAST_30_DAYS,
          now,
        )
      ) {
        last30Days += 1;
      }
    }

    return {
      [LoyaltyRedemptionPeriodFilter.ALL]: scoped.length,
      [LoyaltyRedemptionPeriodFilter.TODAY]: today,
      [LoyaltyRedemptionPeriodFilter.LAST_7_DAYS]: last7Days,
      [LoyaltyRedemptionPeriodFilter.LAST_30_DAYS]: last30Days,
    };
  }, [activeRedemptions, currentSearch, currentCashier]);

  useEffect(() => {
    onFilteredRedemptionsChange?.(filteredRedemptions);
  }, [filteredRedemptions, onFilteredRedemptionsChange]);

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

  const handleClearCashierFilter = () => {
    if (controlledCashierFilter === undefined) {
      setInternalCashier('ALL');
    }
    onCashierFilterChange?.('ALL');
  };

  const handleSelectPeriod = (nextPeriod: LoyaltyRedemptionPeriodFilter) => {
    const resolvedPeriod =
      nextPeriod !== LoyaltyRedemptionPeriodFilter.ALL &&
      currentPeriod === nextPeriod
        ? LoyaltyRedemptionPeriodFilter.ALL
        : nextPeriod;

    if (controlledPeriodFilter === undefined) {
      setInternalPeriod(resolvedPeriod);
    }
    onPeriodFilterChange?.(resolvedPeriod);
  };

  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToSearch
      ? filteredRedemptions
      : activeRedemptions;
    const calculated = calculateLoyaltyRedemptionMetrics(targetSet);

    return {
      totalRedeemedPoints:
        manualMetrics?.totalRedeemedPoints ?? calculated.totalRedeemedPoints,
      totalRedeemedValue:
        manualMetrics?.totalRedeemedValue ?? calculated.totalRedeemedValue,
      authorizingCashiers:
        manualMetrics?.authorizingCashiers ?? calculated.authorizingCashiers,
      totalRedemptions:
        manualMetrics?.totalRedemptions ?? calculated.totalRedemptions,
    };
  }, [
    activeRedemptions,
    filteredRedemptions,
    manualMetrics,
    scopeMetricsToSearch,
  ]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-redemptions-header"
    >
      {/* ── 1. Standalone Header Card Workspace ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] p-6 rounded shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              redeem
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
        {/* KPI 1: Total Redeemed Points */}
        <div
          data-testid="kpi-total-redeemed-points"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] flex items-center justify-center border border-red-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                redeem
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Redeemed Points
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatRedemptionPoints(computedMetrics.totalRedeemedPoints)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-red-100 text-red-800 border border-red-200 shrink-0">
            POINTS
          </span>
        </div>

        {/* KPI 2: Total Redeemed Value */}
        <div
          data-testid="kpi-total-redeemed-value"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                payments
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Redeemed Value
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading
                  ? '...'
                  : formatRedemptionCurrency(
                      computedMetrics.totalRedeemedValue,
                      currency,
                    )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            VALUE
          </span>
        </div>

        {/* KPI 3: Authorizing Cashiers */}
        <div
          data-testid="kpi-authorizing-cashiers"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                badge
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Authorizing Cashiers
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading
                  ? '...'
                  : formatRedemptionPoints(computedMetrics.authorizingCashiers)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            CASHIERS
          </span>
        </div>

        {/* KPI 4: Total Redemptions */}
        <div
          data-testid="kpi-total-redemptions"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                fact_check
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Redemptions
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading
                  ? '...'
                  : formatRedemptionPoints(computedMetrics.totalRedemptions)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
            AUDIT
          </span>
        </div>
      </div>

      {/* ── 3. Canonical Unified Filter Toolbar ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
        {/* Row 1: Search Input on left, Auto Refresh on right */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <label htmlFor={searchInputId} className="sr-only">
                Search loyalty redemptions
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
                placeholder="Search by ID, order ID, loyalty customer ID, or cashier ID..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-redemptions-search-input"
                aria-label="Search loyalty redemptions"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-redemptions-search-btn"
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5f5e5e] hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                >
                  ✕
                </button>
              )}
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
                title="Refresh redemption audit logs now"
                aria-label="Refresh redemption audit logs now"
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

        {/* Row 2: PERIOD Pills Strip on left, active cashier filter indicator chip on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          <div
            data-testid="loyalty-redemptions-period-filter"
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              PERIOD:
            </span>

            {LOYALTY_REDEMPTION_PERIOD_OPTIONS.map((periodOption) => {
              const isSelected = currentPeriod === periodOption;
              const pillSlug = periodOption.toLowerCase().replace(/_/g, '-');
              return (
                <button
                  key={periodOption}
                  type="button"
                  onClick={() => handleSelectPeriod(periodOption)}
                  data-testid={`redemptions-period-pill-${pillSlug}`}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                    isSelected
                      ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                      : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
                  }`}
                >
                  <span>{LOYALTY_REDEMPTION_PERIOD_LABELS[periodOption]}</span>
                  <span
                    className={`text-[8.5px] px-1.5 py-0 rounded-full font-bold tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-zinc-100 text-[#5f5e5e]'
                    }`}
                  >
                    {periodCounts[periodOption]}
                  </span>
                </button>
              );
            })}
          </div>

          {hasActiveCashierFilter && (
            <span
              data-testid="loyalty-redemptions-cashier-chip"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#ae001a]/10 text-[#ae001a] border border-[#ae001a]/25 whitespace-nowrap shrink-0"
            >
              <span>Cashier #{currentCashier}</span>
              <button
                type="button"
                onClick={handleClearCashierFilter}
                data-testid="clear-redemptions-cashier-filter-btn"
                aria-label="Clear cashier filter"
                className="text-[#ae001a] hover:text-[#7f0013] leading-none transition-colors cursor-pointer"
              >
                ✕
              </button>
            </span>
          )}
        </div>
      </div>
    </header>
  );
};

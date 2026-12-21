import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyProgramStatusFilter,
  type LoyaltyProgramsHeaderProps,
} from './types';
import {
  calculateLoyaltyProgramMetrics,
  filterLoyaltyPrograms,
  formatRateNumber,
  getProgramActiveEarnRule,
  getRoundingModeBadgeClasses,
  getRoundingModeLabel,
  isLoyaltyProgramActive,
} from './loyalty-programs-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyProgramsHeader: React.FC<LoyaltyProgramsHeaderProps> = ({
  programs,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  onFilteredProgramsChange,
  onCreateProgramClick,
  onOpenCreateModal,
  onRefresh,
  title = 'LOYALTY PROGRAMS MANAGEMENT',
  description = 'Configure point generation rules, redemption conversion ratios, rounding modes, and activation controls across loyalty programs.',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();

  const activePrograms = useMemo(
    () => programs ?? dataset ?? [],
    [programs, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalStatus, setInternalStatus] =
    useState<LoyaltyProgramStatusFilter>(LoyaltyProgramStatusFilter.ALL);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentStatus =
    controlledStatusFilter !== undefined
      ? controlledStatusFilter
      : internalStatus;

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const filteredPrograms = useMemo(
    () => filterLoyaltyPrograms(activePrograms, currentSearch, currentStatus),
    [activePrograms, currentSearch, currentStatus],
  );

  const statusCounts = useMemo(() => {
    const scoped = filterLoyaltyPrograms(
      activePrograms,
      currentSearch,
      LoyaltyProgramStatusFilter.ALL,
    );
    let activeCount = 0;
    for (const program of scoped) {
      if (isLoyaltyProgramActive(program)) activeCount += 1;
    }
    return {
      all: scoped.length,
      active: activeCount,
      inactive: scoped.length - activeCount,
    };
  }, [activePrograms, currentSearch]);

  useEffect(() => {
    onFilteredProgramsChange?.(filteredPrograms);
  }, [filteredPrograms, onFilteredProgramsChange]);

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

  const handleSelectStatus = (nextStatus: LoyaltyProgramStatusFilter) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatus(nextStatus);
    }
    onStatusFilterChange?.(nextStatus);
  };

  const handleCreateProgramAction = () => {
    const handler = onCreateProgramClick ?? onOpenCreateModal;
    handler?.();
  };

  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToSearch ? filteredPrograms : activePrograms;
    const calculated = calculateLoyaltyProgramMetrics(targetSet);

    const activeOverrideCount = targetSet.filter(
      (program) =>
        isLoyaltyProgramActive(program) &&
        getProgramActiveEarnRule(program).mode === 'EARN_RATE_PERCENT',
    ).length;

    return {
      activePrograms:
        manualMetrics?.activePrograms ?? calculated.activePrograms,
      baseEarnRate: manualMetrics?.baseEarnRate ?? calculated.baseEarnRate,
      defaultRoundingMode:
        manualMetrics?.defaultRoundingMode !== undefined
          ? manualMetrics.defaultRoundingMode
          : calculated.defaultRoundingMode,
      averageRedemptionRate:
        manualMetrics?.averageRedemptionRate ??
        calculated.averageRedemptionRate,
      totalPrograms: manualMetrics?.totalPrograms ?? calculated.totalPrograms,
      activeOverrideCount,
    };
  }, [
    activePrograms,
    filteredPrograms,
    manualMetrics,
    scopeMetricsToSearch,
  ]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-programs-header"
    >
      {/* ── 1. Standalone Header Card Workspace ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] p-6 rounded shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              card_membership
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
        {/* KPI 1: Active Programs */}
        <div
          data-testid="kpi-active-programs"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                verified
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Active Programs
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? '...' : formatPoints(computedMetrics.activePrograms)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            ACTIVE
          </span>
        </div>

        {/* KPI 2: Base Earn Rate */}
        <div
          data-testid="kpi-base-earn-rate"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                stars
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Base Earn Rate
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {computedMetrics.baseEarnRate.toFixed(2)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e]">
                      pts / $1
                    </span>
                  </>
                )}
              </div>
              {!isLoading && computedMetrics.activeOverrideCount > 0 && (
                <div
                  data-testid="kpi-base-earn-rate-override-subtitle"
                  className="text-[10px] font-semibold text-amber-800 mt-0.5 leading-tight"
                >
                  {computedMetrics.activeOverrideCount === 1
                    ? '1 program uses Earn Rate % override'
                    : `${computedMetrics.activeOverrideCount} programs use Earn Rate % override`}
                </div>
              )}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            EARN
          </span>
        </div>

        {/* KPI 3: Default Rounding Mode */}
        <div
          data-testid="kpi-default-rounding-mode"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                calculate
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Default Rounding Mode
              </div>
              <div className="mt-1">
                {isLoading ? (
                  <span className="text-2xl font-extrabold text-[#1d1c17]">
                    ...
                  </span>
                ) : computedMetrics.defaultRoundingMode ? (
                  <span
                    data-testid="kpi-default-rounding-mode-tag"
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider ${getRoundingModeBadgeClasses(
                      computedMetrics.defaultRoundingMode,
                    )}`}
                  >
                    {getRoundingModeLabel(computedMetrics.defaultRoundingMode)}
                  </span>
                ) : (
                  <span className="text-2xl font-extrabold text-[#1d1c17]">
                    —
                  </span>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
            ROUNDING
          </span>
        </div>

        {/* KPI 4: Average Redemption Rate */}
        <div
          data-testid="kpi-average-redemption-rate"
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
                Average Redemption Rate
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatRateNumber(computedMetrics.averageRedemptionRate)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e]">
                      pts = $1
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-violet-100 text-violet-800 border border-violet-200 shrink-0">
            REDEEM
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
                Search loyalty programs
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
                placeholder="Search by program name, description, or ID..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-programs-search-input"
                aria-label="Search loyalty programs"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-loyalty-programs-search-btn"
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
                title="Refresh loyalty programs now"
                aria-label="Refresh loyalty programs now"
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

        {/* Row 2: STATUS Pills Strip on left, Primary New Program Button on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          <div
            data-testid="loyalty-programs-status-filter"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              Status:
            </span>

            <button
              type="button"
              onClick={() => handleSelectStatus(LoyaltyProgramStatusFilter.ALL)}
              data-testid="loyalty-programs-status-pill-all"
              aria-pressed={currentStatus === LoyaltyProgramStatusFilter.ALL}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyProgramStatusFilter.ALL
                  ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyProgramStatusFilter.ALL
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
                  currentStatus === LoyaltyProgramStatusFilter.ACTIVE
                    ? LoyaltyProgramStatusFilter.ALL
                    : LoyaltyProgramStatusFilter.ACTIVE,
                )
              }
              data-testid="loyalty-programs-status-pill-active"
              aria-pressed={currentStatus === LoyaltyProgramStatusFilter.ACTIVE}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyProgramStatusFilter.ACTIVE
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
                  currentStatus === LoyaltyProgramStatusFilter.ACTIVE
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
                  currentStatus === LoyaltyProgramStatusFilter.INACTIVE
                    ? LoyaltyProgramStatusFilter.ALL
                    : LoyaltyProgramStatusFilter.INACTIVE,
                )
              }
              data-testid="loyalty-programs-status-pill-inactive"
              aria-pressed={
                currentStatus === LoyaltyProgramStatusFilter.INACTIVE
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyProgramStatusFilter.INACTIVE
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
                  currentStatus === LoyaltyProgramStatusFilter.INACTIVE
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
              onClick={handleCreateProgramAction}
              data-testid="new-loyalty-program-btn"
              className="h-[34px] px-4 rounded-lg bg-[#ae001a] text-white font-bold text-xs hover:bg-[#d2272f] transition-colors flex items-center gap-1.5 font-sans cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                add
              </span>
              <span>NEW LOYALTY PROGRAM</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

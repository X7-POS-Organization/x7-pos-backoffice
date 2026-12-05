import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyCustomerStatusFilter,
  type LoyaltyCustomersHeaderProps,
} from './types';
import {
  calculateLoyaltyCustomerMetrics,
  filterLoyaltyCustomers,
  formatPoints,
  getLoyaltyProgramName,
  isLoyaltyCustomerActive,
} from './loyalty-customers-helpers';

export const LoyaltyCustomersHeader: React.FC<LoyaltyCustomersHeaderProps> = ({
  customers,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  programFilter: controlledProgramFilter,
  onProgramFilterChange,
  onFilteredCustomersChange,
  onRegisterCustomerClick,
  onOpenCreateModal,
  onRefresh,
  title = 'LOYALTY CUSTOMERS COMMAND CONTROL',
  description = 'Monitor customer enrollment, lifetime point accruals, and active redeemable balances across your loyalty programs in real time.',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();

  const activeCustomers = useMemo(
    () => customers ?? dataset ?? [],
    [customers, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalStatus, setInternalStatus] = useState<LoyaltyCustomerStatusFilter>(
    LoyaltyCustomerStatusFilter.ALL,
  );
  const [internalProgram, setInternalProgram] = useState<string>('ALL');
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentStatus =
    controlledStatusFilter !== undefined ? controlledStatusFilter : internalStatus;
  const currentProgram =
    controlledProgramFilter !== undefined ? controlledProgramFilter : internalProgram;

  const availablePrograms = useMemo(() => {
    const names = new Set<string>();
    for (const item of activeCustomers) {
      names.add(getLoyaltyProgramName(item));
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [activeCustomers]);

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const filteredCustomers = useMemo(
    () =>
      filterLoyaltyCustomers(
        activeCustomers,
        currentSearch,
        currentStatus,
        currentProgram,
      ),
    [activeCustomers, currentSearch, currentStatus, currentProgram],
  );

  const statusCounts = useMemo(() => {
    const searchAndProgram = filterLoyaltyCustomers(
      activeCustomers,
      currentSearch,
      LoyaltyCustomerStatusFilter.ALL,
      currentProgram,
    );
    let activeCount = 0;
    let inactiveCount = 0;
    for (const item of searchAndProgram) {
      if (isLoyaltyCustomerActive(item)) {
        activeCount += 1;
      } else {
        inactiveCount += 1;
      }
    }
    return {
      all: searchAndProgram.length,
      active: activeCount,
      inactive: inactiveCount,
    };
  }, [activeCustomers, currentSearch, currentProgram]);

  useEffect(() => {
    onFilteredCustomersChange?.(filteredCustomers);
  }, [filteredCustomers, onFilteredCustomersChange]);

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

  const handleSelectStatus = (nextStatus: LoyaltyCustomerStatusFilter) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatus(nextStatus);
    }
    onStatusFilterChange?.(nextStatus);
  };

  const handleSelectProgram = (nextProgram: string) => {
    if (controlledProgramFilter === undefined) {
      setInternalProgram(nextProgram);
    }
    onProgramFilterChange?.(nextProgram);
  };

  const handleRegisterAction = () => {
    const handler = onRegisterCustomerClick ?? onOpenCreateModal;
    handler?.();
  };

  const computedMetrics = useMemo(() => {
    const programScoped =
      currentProgram !== 'ALL'
        ? activeCustomers.filter((c) => getLoyaltyProgramName(c) === currentProgram)
        : activeCustomers;
    const targetSet = scopeMetricsToSearch ? filteredCustomers : programScoped;
    const calculated = calculateLoyaltyCustomerMetrics(targetSet);

    return {
      totalActiveCustomers:
        manualMetrics?.totalActiveCustomers ?? calculated.totalActiveCustomers,
      lifetimePointsAccumulated:
        manualMetrics?.lifetimePointsAccumulated ??
        calculated.lifetimePointsAccumulated,
      totalCurrentRedeemablePoints:
        manualMetrics?.totalCurrentRedeemablePoints ??
        calculated.totalCurrentRedeemablePoints,
      totalRecords: manualMetrics?.totalRecords ?? calculated.totalRecords,
    };
  }, [activeCustomers, filteredCustomers, currentProgram, manualMetrics, scopeMetricsToSearch]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-customers-header"
    >
      {/* ── 1. Standalone Header Card Workspace (OnlineStoresView standard) ─ */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              groups
            </span>
            <h1 className="text-[#ae001a] font-bold text-heading-lg tracking-wider uppercase font-sans">
              {title}
            </h1>
          </div>
          <p className="text-[#5f5e5e] text-body-sm font-sans mt-1">
            {description}
          </p>
        </div>
      </div>

      {/* ── 2. Hero KPIs Strip (OnlineStoresView standard layout) ────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
        {/* KPI 1: Total Active Loyalty Customers */}
        <div
          data-testid="kpi-active-loyalty-customers"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                groups
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Active Loyalty Customers
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading
                  ? '...'
                  : formatPoints(computedMetrics.totalActiveCustomers)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            ACTIVE
          </span>
        </div>

        {/* KPI 2: Lifetime Points Accumulated */}
        <div
          data-testid="kpi-lifetime-points"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                workspace_premium
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Lifetime Points Accumulated
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatPoints(computedMetrics.lifetimePointsAccumulated)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
            LIFETIME
          </span>
        </div>

        {/* KPI 3: Total Current Redeemable Points */}
        <div
          data-testid="kpi-current-redeemable-points"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                redeem
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Current Redeemable Points
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatPoints(computedMetrics.totalCurrentRedeemablePoints)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            REDEEMABLE
          </span>
        </div>
      </div>

      {/* ── 3. Canonical Unified Filter Toolbar (ProductsView Design) ────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
        {/* Row 1: Search Input on left, Auto Refresh on right */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[170px] max-w-sm">
              <label htmlFor={searchInputId} className="sr-only">
                Search loyalty customers
              </label>
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-[#5f5e5e]">
                search
              </span>
              <input
                id={searchInputId}
                type="text"
                placeholder="Search by customer name, ID, email, tier, or program..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-customers-search-input"
                aria-label="Search loyalty customers"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-search-btn"
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5f5e5e] hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Program Dropdown Selector (RawMaterialsView pattern) */}
            <div className="flex items-center gap-1.5 text-xs text-[#5f5e5e] shrink-0">
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                loyalty
              </span>
              <select
                value={currentProgram}
                onChange={(e) => handleSelectProgram(e.target.value)}
                data-testid="loyalty-customers-program-filter"
                aria-label="Filter by loyalty program"
                className="h-[34px] px-3 bg-[#fcfcfb] rounded-lg border border-[#d5cfc4] text-xs focus:border-[#ae001a] outline-none font-sans text-[#1d1c17] cursor-pointer max-w-[220px] transition-colors duration-200"
              >
                <option value="ALL">All Programs</option>
                {availablePrograms.map((programName) => (
                  <option key={programName} value={programName}>
                    {programName}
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
                title="Refresh loyalty customers now"
                aria-label="Refresh loyalty customers now"
              >
                <span
                  className={`material-symbols-outlined text-sm ${
                    isLoading ? 'animate-spin text-[#ae001a]' : ''
                  }`}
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

        {/* Row 2: STATUS Pills Strip on left, Primary Register Button on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          {/* Left: STATUS Pills Strip */}
          <div
            data-testid="loyalty-customers-status-filter"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              Status:
            </span>

            {/* All Pill */}
            <button
              type="button"
              onClick={() => handleSelectStatus(LoyaltyCustomerStatusFilter.ALL)}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCustomerStatusFilter.ALL
                  ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCustomerStatusFilter.ALL
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-[#5f5e5e]'
                }`}
              >
                {statusCounts.all}
              </span>
            </button>

            {/* Active Pill */}
            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyCustomerStatusFilter.ACTIVE
                    ? LoyaltyCustomerStatusFilter.ALL
                    : LoyaltyCustomerStatusFilter.ACTIVE,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCustomerStatusFilter.ACTIVE
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]">
                check_circle
              </span>
              <span>ACTIVE</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCustomerStatusFilter.ACTIVE
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {statusCounts.active}
              </span>
            </button>

            {/* Inactive Pill */}
            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyCustomerStatusFilter.INACTIVE
                    ? LoyaltyCustomerStatusFilter.ALL
                    : LoyaltyCustomerStatusFilter.INACTIVE,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCustomerStatusFilter.INACTIVE
                  ? 'bg-zinc-700 text-white border-zinc-700 shadow-xs'
                  : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]">block</span>
              <span>INACTIVE</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCustomerStatusFilter.INACTIVE
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                {statusCounts.inactive}
              </span>
            </button>
          </div>

          {/* Right: Primary Add Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRegisterAction}
              data-testid="register-loyalty-customer-btn"
              className="h-[34px] px-4 rounded-lg bg-[#ae001a] text-white font-bold text-xs hover:bg-[#d2272f] transition-colors flex items-center gap-1.5 font-sans cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>REGISTER LOYALTY CUSTOMER</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

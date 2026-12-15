import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyPointsSourceFilter,
  LoyaltyPointTransactionStatusFilter,
  type LoyaltyPointTransactionsHeaderProps,
} from './types';
import {
  LOYALTY_POINTS_SOURCE_OPTIONS,
  calculateLoyaltyPointTransactionMetrics,
  filterLoyaltyPointTransactions,
  formatSignedPoints,
  getPointTransactionSourceLabel,
  isPointTransactionActive,
} from './loyalty-point-transactions-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyPointTransactionsHeader: React.FC<
  LoyaltyPointTransactionsHeaderProps
> = ({
  transactions,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  sourceFilter: controlledSourceFilter,
  onSourceFilterChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  onFilteredTransactionsChange,
  onManualAdjustmentClick,
  onOpenCreateModal,
  onRefresh,
  title = 'LOYALTY POINT TRANSACTIONS AUDIT HUB',
  description = 'Audit every point issuance, redemption, manual adjustment, and reversal across POS orders and cash payments in real time.',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();
  const sourceSelectId = useId();

  const activeTransactions = useMemo(
    () => transactions ?? dataset ?? [],
    [transactions, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalSource, setInternalSource] =
    useState<LoyaltyPointsSourceFilter>(LoyaltyPointsSourceFilter.ALL);
  const [internalStatus, setInternalStatus] =
    useState<LoyaltyPointTransactionStatusFilter>(
      LoyaltyPointTransactionStatusFilter.ALL,
    );
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentSource =
    controlledSourceFilter !== undefined ? controlledSourceFilter : internalSource;
  const currentStatus =
    controlledStatusFilter !== undefined ? controlledStatusFilter : internalStatus;

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const filteredTransactions = useMemo(
    () =>
      filterLoyaltyPointTransactions(
        activeTransactions,
        currentSearch,
        currentSource,
        currentStatus,
      ),
    [activeTransactions, currentSearch, currentSource, currentStatus],
  );

  const statusCounts = useMemo(() => {
    const scoped = filterLoyaltyPointTransactions(
      activeTransactions,
      currentSearch,
      currentSource,
      LoyaltyPointTransactionStatusFilter.ALL,
    );
    let activeCount = 0;
    for (const tx of scoped) {
      if (isPointTransactionActive(tx)) activeCount += 1;
    }
    return {
      all: scoped.length,
      active: activeCount,
      inactive: scoped.length - activeCount,
    };
  }, [activeTransactions, currentSearch, currentSource]);


  useEffect(() => {
    onFilteredTransactionsChange?.(filteredTransactions);
  }, [filteredTransactions, onFilteredTransactionsChange]);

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

  const handleSelectSource = (nextSource: LoyaltyPointsSourceFilter) => {
    if (controlledSourceFilter === undefined) {
      setInternalSource(nextSource);
    }
    onSourceFilterChange?.(nextSource);
  };

  const handleSelectStatus = (nextStatus: LoyaltyPointTransactionStatusFilter) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatus(nextStatus);
    }
    onStatusFilterChange?.(nextStatus);
  };

  const handleManualAdjustmentAction = () => {
    const handler = onManualAdjustmentClick ?? onOpenCreateModal;
    handler?.();
  };

  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToSearch
      ? filteredTransactions
      : activeTransactions;
    const calculated = calculateLoyaltyPointTransactionMetrics(targetSet);

    return {
      pointsIssued: manualMetrics?.pointsIssued ?? calculated.pointsIssued,
      pointsDeducted: manualMetrics?.pointsDeducted ?? calculated.pointsDeducted,
      totalTransactions:
        manualMetrics?.totalTransactions ?? calculated.totalTransactions,
      netPointsBalance:
        manualMetrics?.netPointsBalance ?? calculated.netPointsBalance,
    };
  }, [activeTransactions, filteredTransactions, manualMetrics, scopeMetricsToSearch]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-point-transactions-header"
    >
      {/* ── 1. Standalone Header Card Workspace ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] p-6 rounded shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              swap_horiz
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
        {/* KPI 1: Points Issued */}
        <div
          data-testid="kpi-points-issued"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                trending_up
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Points Issued
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {computedMetrics.pointsIssued > 0
                      ? `+${formatPoints(computedMetrics.pointsIssued)}`
                      : '0'}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            ISSUED
          </span>
        </div>

        {/* KPI 2: Points Redeemed / Deducted */}
        <div
          data-testid="kpi-points-deducted"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ba1a1a] flex items-center justify-center border border-red-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                trending_down
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Points Redeemed / Deducted
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatSignedPoints(computedMetrics.pointsDeducted)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-red-100 text-red-800 border border-red-200 shrink-0">
            DEDUCTED
          </span>
        </div>

        {/* KPI 3: Total Transactions */}
        <div
          data-testid="kpi-total-transactions"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                receipt_long
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Transactions
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? '...' : formatPoints(computedMetrics.totalTransactions)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            LEDGER
          </span>
        </div>

        {/* KPI 4: Net Points Balance */}
        <div
          data-testid="kpi-net-points-balance"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                account_balance
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Net Points Balance
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17] tabular-nums">
                {isLoading ? (
                  '...'
                ) : (
                  <>
                    {formatSignedPoints(computedMetrics.netPointsBalance)}{' '}
                    <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                      pts
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
            NET
          </span>
        </div>
      </div>

      {/* ── 3. Canonical Unified Filter Toolbar ─────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
        {/* Search Input + Source Filter Select on left, Auto Refresh on right */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <label htmlFor={searchInputId} className="sr-only">
                Search loyalty point transactions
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
                placeholder="Search by ID, description, customer ID, order ID, or payment ID..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-point-transactions-search-input"
                aria-label="Search loyalty point transactions"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-point-transactions-search-btn"
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#5f5e5e] hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label
                htmlFor={sourceSelectId}
                className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0"
              >
                Source:
              </label>
              <select
                id={sourceSelectId}
                value={currentSource}
                onChange={(e) =>
                  handleSelectSource(e.target.value as LoyaltyPointsSourceFilter)
                }
                data-testid="loyalty-point-transactions-source-select"
                aria-label="Filter by transaction source"
                className="h-[34px] px-3 text-xs font-semibold rounded-lg border border-[#d5cfc4] bg-[#fcfcfb] text-[#1d1c17] focus:outline-none focus:border-[#ae001a] transition-colors cursor-pointer"
              >
                <option value={LoyaltyPointsSourceFilter.ALL}>All Sources</option>
                {LOYALTY_POINTS_SOURCE_OPTIONS.map((source) => (
                  <option key={source} value={source}>
                    {getPointTransactionSourceLabel(source)}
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
                title="Refresh point transactions now"
                aria-label="Refresh point transactions now"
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

        {/* Row 2: STATUS Pills Strip on left, Primary Manual Adjustment Button on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          <div
            data-testid="loyalty-point-transactions-status-filter"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              Status:
            </span>

            <button
              type="button"
              onClick={() => handleSelectStatus(LoyaltyPointTransactionStatusFilter.ALL)}
              data-testid="point-transactions-status-pill-all"
              aria-pressed={currentStatus === LoyaltyPointTransactionStatusFilter.ALL}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyPointTransactionStatusFilter.ALL
                  ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyPointTransactionStatusFilter.ALL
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
                  currentStatus === LoyaltyPointTransactionStatusFilter.ACTIVE
                    ? LoyaltyPointTransactionStatusFilter.ALL
                    : LoyaltyPointTransactionStatusFilter.ACTIVE,
                )
              }
              data-testid="point-transactions-status-pill-active"
              aria-pressed={currentStatus === LoyaltyPointTransactionStatusFilter.ACTIVE}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyPointTransactionStatusFilter.ACTIVE
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                check_circle
              </span>
              <span>ACTIVE</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyPointTransactionStatusFilter.ACTIVE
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
                  currentStatus === LoyaltyPointTransactionStatusFilter.INACTIVE
                    ? LoyaltyPointTransactionStatusFilter.ALL
                    : LoyaltyPointTransactionStatusFilter.INACTIVE,
                )
              }
              data-testid="point-transactions-status-pill-inactive"
              aria-pressed={currentStatus === LoyaltyPointTransactionStatusFilter.INACTIVE}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyPointTransactionStatusFilter.INACTIVE
                  ? 'bg-zinc-600 text-white border-zinc-600 shadow-xs'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                block
              </span>
              <span>INACTIVE</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyPointTransactionStatusFilter.INACTIVE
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
              onClick={handleManualAdjustmentAction}
              data-testid="manual-point-adjustment-btn"
              className="h-[34px] px-4 rounded-lg bg-[#ae001a] text-white font-bold text-xs hover:bg-[#d2272f] transition-colors flex items-center gap-1.5 font-sans cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>MANUAL ADJUSTMENT</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

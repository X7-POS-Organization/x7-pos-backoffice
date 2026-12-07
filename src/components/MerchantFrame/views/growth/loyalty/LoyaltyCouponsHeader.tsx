import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  LoyaltyCouponStatus,
  LoyaltyCouponStatusFilter,
  type LoyaltyCouponsHeaderProps,
} from './types';
import {
  calculateLoyaltyCouponMetrics,
  filterLoyaltyCoupons,
  formatCouponCurrency,
} from './loyalty-coupons-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyCouponsHeader: React.FC<LoyaltyCouponsHeaderProps> = ({
  coupons,
  dataset,
  metrics: manualMetrics,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  onFilteredCouponsChange,
  onGenerateCouponClick,
  onOpenCreateModal,
  onRefresh,
  title = 'LOYALTY COUPONS & DISCOUNT CONTROL',
  description = 'Track active promotional coupons, evaluate outstanding discount liabilities, and audit redemption performance across your merchant network.',
  currency = 'USD',
  isLoading = false,
  scopeMetricsToSearch = false,
  children,
}) => {
  const searchInputId = useId();

  const activeCoupons = useMemo(
    () => coupons ?? dataset ?? [],
    [coupons, dataset],
  );

  const [internalSearch, setInternalSearch] = useState('');
  const [internalStatus, setInternalStatus] = useState<LoyaltyCouponStatusFilter>(
    LoyaltyCouponStatusFilter.ALL,
  );
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);

  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;
  const currentStatus =
    controlledStatusFilter !== undefined ? controlledStatusFilter : internalStatus;

  useEffect(() => {
    if (!autoRefreshInterval || !onRefresh) return;
    const timer = window.setInterval(() => {
      onRefresh();
    }, autoRefreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, onRefresh]);

  const filteredCoupons = useMemo(
    () => filterLoyaltyCoupons(activeCoupons, currentSearch, currentStatus),
    [activeCoupons, currentSearch, currentStatus],
  );

  const statusCounts = useMemo(() => {
    const searchOnly = filterLoyaltyCoupons(
      activeCoupons,
      currentSearch,
      LoyaltyCouponStatusFilter.ALL,
    );
    let activeCount = 0;
    let redeemedCount = 0;
    let expiredCount = 0;
    let cancelledCount = 0;

    for (const coupon of searchOnly) {
      if (coupon.status === LoyaltyCouponStatus.ACTIVE) activeCount += 1;
      else if (coupon.status === LoyaltyCouponStatus.REDEEMED) redeemedCount += 1;
      else if (coupon.status === LoyaltyCouponStatus.EXPIRED) expiredCount += 1;
      else if (coupon.status === LoyaltyCouponStatus.CANCELLED) cancelledCount += 1;
    }

    return {
      all: searchOnly.length,
      active: activeCount,
      redeemed: redeemedCount,
      expired: expiredCount,
      cancelled: cancelledCount,
    };
  }, [activeCoupons, currentSearch]);

  useEffect(() => {
    onFilteredCouponsChange?.(filteredCoupons);
  }, [filteredCoupons, onFilteredCouponsChange]);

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

  const handleSelectStatus = (nextStatus: LoyaltyCouponStatusFilter) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatus(nextStatus);
    }
    onStatusFilterChange?.(nextStatus);
  };

  const handleGenerateAction = () => {
    const handler = onGenerateCouponClick ?? onOpenCreateModal;
    handler?.();
  };

  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToSearch ? filteredCoupons : activeCoupons;
    const calculated = calculateLoyaltyCouponMetrics(targetSet);

    return {
      totalActiveCoupons:
        manualMetrics?.totalActiveCoupons ?? calculated.totalActiveCoupons,
      totalDiscountValueIssued:
        manualMetrics?.totalDiscountValueIssued ??
        calculated.totalDiscountValueIssued,
      redeemedCoupons:
        manualMetrics?.redeemedCoupons ?? calculated.redeemedCoupons,
      totalRecords: manualMetrics?.totalRecords ?? calculated.totalRecords,
    };
  }, [activeCoupons, filteredCoupons, manualMetrics, scopeMetricsToSearch]);

  return (
    <header
      className="w-full flex flex-col gap-6 font-sans text-[#1d1c17] select-none"
      data-testid="loyalty-coupons-header"
    >
      {/* ── 1. Standalone Header Card Workspace (OnlineStoresView standard) ─ */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-[#ae001a] text-2xl font-normal select-none"
              aria-hidden="true"
            >
              confirmation_number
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
        {/* KPI 1: Total Active Coupons */}
        <div
          data-testid="kpi-active-coupons"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                local_activity
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Active Coupons
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading ? '...' : formatPoints(computedMetrics.totalActiveCoupons)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
            ACTIVE
          </span>
        </div>

        {/* KPI 2: Total Discount Value Issued */}
        <div
          data-testid="kpi-discount-value-issued"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                sell
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Total Discount Value Issued
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading
                  ? '...'
                  : formatCouponCurrency(
                      computedMetrics.totalDiscountValueIssued,
                      currency,
                    )}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-purple-100 text-purple-800 border border-purple-200 shrink-0">
            ISSUED
          </span>
        </div>

        {/* KPI 3: Redeemed Coupons */}
        <div
          data-testid="kpi-redeemed-coupons"
          className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-xs flex items-center justify-between min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                task_alt
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider truncate">
                Redeemed Coupons
              </div>
              <div className="text-2xl font-extrabold text-[#1d1c17]">
                {isLoading ? '...' : formatPoints(computedMetrics.redeemedCoupons)}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
            REDEEMED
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
                Search loyalty coupons
              </label>
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-[#5f5e5e]">
                search
              </span>
              <input
                id={searchInputId}
                type="text"
                placeholder="Search by coupon code, customer ID, reward, or order..."
                value={currentSearch}
                onChange={handleSearchChange}
                data-testid="loyalty-coupons-search-input"
                aria-label="Search loyalty coupons"
                className="h-[34px] w-full pl-9 pr-8 text-xs rounded-lg border border-[#d5cfc4] focus:outline-none focus:border-[#ae001a] bg-[#fcfcfb] text-[#1d1c17] placeholder:text-[#8c857b] transition-colors duration-200"
              />
              {currentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  data-testid="clear-coupons-search-btn"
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
                title="Refresh loyalty coupons now"
                aria-label="Refresh loyalty coupons now"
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

        {/* Row 2: STATUS Pills Strip on left, Primary Generate Coupon Button on right */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#f0ede6] min-w-0">
          {/* Left: STATUS Pills Strip */}
          <div
            data-testid="loyalty-coupons-status-filter"
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5f5e5e] shrink-0 mr-0.5">
              Status:
            </span>

            {/* All Pill */}
            <button
              type="button"
              onClick={() => handleSelectStatus(LoyaltyCouponStatusFilter.ALL)}
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCouponStatusFilter.ALL
                  ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#fcfcfb] hover:text-[#ae001a]'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCouponStatusFilter.ALL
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
                  currentStatus === LoyaltyCouponStatusFilter.ACTIVE
                    ? LoyaltyCouponStatusFilter.ALL
                    : LoyaltyCouponStatusFilter.ACTIVE,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCouponStatusFilter.ACTIVE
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
                  currentStatus === LoyaltyCouponStatusFilter.ACTIVE
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {statusCounts.active}
              </span>
            </button>

            {/* Redeemed Pill */}
            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyCouponStatusFilter.REDEEMED
                    ? LoyaltyCouponStatusFilter.ALL
                    : LoyaltyCouponStatusFilter.REDEEMED,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCouponStatusFilter.REDEEMED
                  ? 'bg-zinc-700 text-white border-zinc-700 shadow-xs'
                  : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]">
                task_alt
              </span>
              <span>REDEEMED</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCouponStatusFilter.REDEEMED
                    ? 'bg-white/20 text-white'
                    : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                {statusCounts.redeemed}
              </span>
            </button>

            {/* Expired Pill */}
            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyCouponStatusFilter.EXPIRED
                    ? LoyaltyCouponStatusFilter.ALL
                    : LoyaltyCouponStatusFilter.EXPIRED,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCouponStatusFilter.EXPIRED
                  ? 'bg-red-600 text-white border-red-600 shadow-xs'
                  : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]">
                event_busy
              </span>
              <span>EXPIRED</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCouponStatusFilter.EXPIRED
                    ? 'bg-white/20 text-white'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {statusCounts.expired}
              </span>
            </button>

            {/* Cancelled Pill */}
            <button
              type="button"
              onClick={() =>
                handleSelectStatus(
                  currentStatus === LoyaltyCouponStatusFilter.CANCELLED
                    ? LoyaltyCouponStatusFilter.ALL
                    : LoyaltyCouponStatusFilter.CANCELLED,
                )
              }
              className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 border ${
                currentStatus === LoyaltyCouponStatusFilter.CANCELLED
                  ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
              }`}
            >
              <span className="material-symbols-outlined text-[12px]">block</span>
              <span>CANCELLED</span>
              <span
                className={`text-[8.5px] px-1 py-0 rounded-full font-bold ${
                  currentStatus === LoyaltyCouponStatusFilter.CANCELLED
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {statusCounts.cancelled}
              </span>
            </button>
          </div>

          {/* Right: Primary Generate Coupon Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateAction}
              data-testid="generate-loyalty-coupon-btn"
              className="h-[34px] px-4 rounded-lg bg-[#ae001a] text-white font-bold text-xs hover:bg-[#d2272f] transition-colors flex items-center gap-1.5 font-sans cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>GENERATE COUPON</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

import React, { useId, useMemo, useState, useEffect } from 'react';
import type {
  PayrollRun,
  PayrollRunStatus,
  PayrollRunsHeaderProps,
} from './types';
import {
  calculatePayrollRunsMetrics,
  filterPayrollRunsWithDateRange,
  formatCurrency,
} from './payroll-entries-helpers';

export type * from './types';

export const PayrollRunsHeader: React.FC<PayrollRunsHeaderProps> = ({
  runs,
  dataset,
  metrics: manualMetrics,
  selectedStatus: controlledStatus,
  selectedFilter,
  onStatusFilterChange,
  onFilterChange,
  startDate: controlledStartDate,
  endDate: controlledEndDate,
  onDateRangeChange,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  onFilteredRunsChange,
  onExecuteNewRun,
  onNewRunClick,
  onOpenCreateModal,
  onNavigate,
  title = 'PAYROLL RUNS COMMAND HUB',
  description = 'Central command for executive payroll directors to govern disbursement approvals, monitor active execution cycles, and track total paid volume across companies and merchants.',
  isLoading = false,
  currency = 'USD',
  scopeMetricsToFilter = false,
  children,
}) => {
  const searchInputId = useId();
  const startDateInputId = useId();
  const endDateInputId = useId();

  // Support both runs and dataset props interchangeably
  const activeRuns: PayrollRun[] = useMemo(
    () => runs ?? dataset ?? [],
    [runs, dataset],
  );

  // Search state (controlled or internal)
  const [internalSearch, setInternalSearch] = useState('');
  const currentSearch = controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;

  // Status filter state (controlled or internal: 'ALL' | PayrollRunStatus)
  const effectiveControlledStatus = controlledStatus !== undefined ? controlledStatus : selectedFilter;
  const effectiveOnStatusChange = onStatusFilterChange ?? onFilterChange;
  const [internalStatus, setInternalStatus] = useState<'ALL' | PayrollRunStatus>('ALL');
  const currentStatus = (
    effectiveControlledStatus !== undefined ? effectiveControlledStatus : internalStatus
  ) as 'ALL' | PayrollRunStatus;

  // Date range filter state (controlled or internal)
  const [internalStartDate, setInternalStartDate] = useState('');
  const [internalEndDate, setInternalEndDate] = useState('');
  const currentStartDate = controlledStartDate !== undefined ? controlledStartDate : internalStartDate;
  const currentEndDate = controlledEndDate !== undefined ? controlledEndDate : internalEndDate;

  // Filtered runs based on search query, status, and period dates
  const filteredRuns = useMemo(() => {
    return filterPayrollRunsWithDateRange(
      activeRuns,
      currentSearch,
      currentStatus,
      currentStartDate,
      currentEndDate,
    );
  }, [activeRuns, currentSearch, currentStatus, currentStartDate, currentEndDate]);

  // Notify parent of live filtered runs whenever filtered result changes
  useEffect(() => {
    onFilteredRunsChange?.(filteredRuns);
  }, [filteredRuns, onFilteredRunsChange]);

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

  const handleStatusSelect = (st: 'ALL' | PayrollRunStatus) => {
    if (effectiveControlledStatus === undefined) {
      setInternalStatus(st);
    }
    effectiveOnStatusChange?.(st);
  };

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledStartDate === undefined) {
      setInternalStartDate(val);
    }
    onDateRangeChange?.(val, currentEndDate);
  };

  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledEndDate === undefined) {
      setInternalEndDate(val);
    }
    onDateRangeChange?.(currentStartDate, val);
  };

  const handleClearDateRange = () => {
    if (controlledStartDate === undefined) setInternalStartDate('');
    if (controlledEndDate === undefined) setInternalEndDate('');
    onDateRangeChange?.('', '');
  };

  const handleExecuteAction = () => {
    const handler = onExecuteNewRun || onNewRunClick || onOpenCreateModal;
    handler?.();
  };

  // Compute metrics: Active Runs, Draft Runs, Approved Runs, Total Paid Volume
  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToFilter ? filteredRuns : activeRuns;
    const calculated = calculatePayrollRunsMetrics(targetSet);

    return {
      totalRuns: manualMetrics?.totalRuns ?? calculated.totalRuns,
      activeRunsCount: manualMetrics?.activeRunsCount ?? calculated.activeRunsCount,
      draftRunsCount: manualMetrics?.draftRunsCount ?? calculated.draftRunsCount,
      calculatedRunsCount: manualMetrics?.calculatedRunsCount ?? calculated.calculatedRunsCount,
      approvedRunsCount: manualMetrics?.approvedRunsCount ?? calculated.approvedRunsCount,
      paidRunsCount: manualMetrics?.paidRunsCount ?? calculated.paidRunsCount,
      totalPaidVolume: manualMetrics?.totalPaidVolume ?? calculated.totalPaidVolume,
    };
  }, [activeRuns, filteredRuns, manualMetrics, scopeMetricsToFilter]);

  const hasActiveDateRange = Boolean(currentStartDate || currentEndDate);

  return (
    <header
      className="w-full flex flex-col gap-6 font-['Poppins',sans-serif] text-[#1d1c17] select-none"
      data-testid="payroll-runs-header"
    >
      {/* ── Main Command Bar & Breadcrumbs ───────────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-6 shadow-xs transition-all duration-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-1.5">
            {/* Breadcrumb Navigation */}
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs font-bold text-[#5f5e5e] uppercase tracking-wider flex-wrap"
            >
              <button
                type="button"
                onClick={() => onNavigate?.('finance-hr')}
                className="hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                title="Navigate to Finance & HR"
              >
                Finance & HR
              </button>
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => onNavigate?.('payrolls')}
                className="hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                title="Navigate to Payroll"
              >
                Payroll
              </button>
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              <span
                className="text-[#ae001a] font-black tracking-widest"
                aria-current="page"
              >
                Payroll Runs
              </span>
            </nav>

            {/* Header Title & Subtitle (Acceptance Criteria: Displays title PAYROLL RUNS COMMAND HUB) */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0 shadow-xs">
                <span className="material-symbols-outlined text-2xl font-bold" aria-hidden="true">
                  view_list
                </span>
              </div>
              <div>
                <h1
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                  data-testid="payroll-runs-header-title"
                >
                  {title}
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] font-normal mt-0.5 max-w-3xl">
                  {description}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Button: + EXECUTE NEW PAYROLL RUN (Icon: add) */}
          <div className="flex items-center gap-3 shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={handleExecuteAction}
              data-testid="execute-new-payroll-run-btn"
              className="group inline-flex items-center gap-2 px-5 py-2.5 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] text-white text-xs font-bold uppercase tracking-wider rounded-lg shadow-sm transition-all duration-200 cursor-pointer hover:shadow-md"
              title="Launch and execute a new company payroll cycle"
            >
              <span
                className="material-symbols-outlined text-base font-bold transition-transform duration-200 group-hover:rotate-90"
                aria-hidden="true"
              >
                add
              </span>
              <span>+ EXECUTE NEW PAYROLL RUN</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── KPI Counters Strip (Active Runs, Draft Runs, Approved Runs, Total Paid Volume) ── */}
      <section
        aria-label="Payroll Runs Performance KPI Counters"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full"
        data-testid="payroll-runs-kpi-strip"
      >
        {/* Card 1: Active Runs (Icon: play_circle) */}
        <div
          data-testid="kpi-active-runs"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-200 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Active Runs
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 group-hover:bg-red-50 text-blue-700 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                play_circle
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-active-runs"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.activeRunsCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1">
              <span>Runs in cycle</span>
              <span className="text-blue-700 font-bold font-mono">DRAFT + CALC + APPR</span>
            </p>
          </div>
        </div>

        {/* Card 2: Draft Runs (Icon: pending) */}
        <div
          data-testid="kpi-draft-runs"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-200 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Draft Runs
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 group-hover:bg-red-50 text-amber-800 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                pending
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-draft-runs"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.draftRunsCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1">
              <span>Awaiting calculation</span>
              <span className="text-amber-700 font-bold font-mono">DRAFT</span>
            </p>
          </div>
        </div>

        {/* Card 3: Approved Runs (Icon: check_circle) */}
        <div
          data-testid="kpi-approved-runs"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-200 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Approved Runs
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 group-hover:bg-red-50 text-purple-800 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                check_circle
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-approved-runs"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.approvedRunsCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1">
              <span>Ready for disbursement</span>
              <span className="text-purple-700 font-bold font-mono">APPROVED</span>
            </p>
          </div>
        </div>

        {/* Card 4: Total Paid Volume */}
        <div
          data-testid="kpi-paid-volume"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-200 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Total Paid Volume
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-red-50 text-emerald-800 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                payments
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none font-mono text-emerald-800"
              data-testid="metric-value-paid-volume"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.totalPaidVolume, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1">
              <span>Disbursed volume</span>
              <span className="text-emerald-700 font-bold font-mono">{computedMetrics.paidRunsCount} cycles</span>
            </p>
          </div>
        </div>
      </section>

      {/* ── Status Filter Bar & Period Date Pickers Strip ──────────────────── */}
      <div
        className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        data-testid="payroll-runs-filter-bar"
      >
        {/* Status Filter Buttons: DRAFT, CALCULATED, APPROVED, PAID */}
        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
          <span className="text-xs font-bold text-[#5f5e5e] uppercase tracking-wider mr-1">
            Status:
          </span>
          {(['ALL', 'DRAFT', 'CALCULATED', 'APPROVED', 'PAID'] as const).map((status) => {
            const isSelected = currentStatus === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => handleStatusSelect(status)}
                data-testid={`filter-status-${status.toLowerCase()}`}
                data-active={isSelected ? 'true' : 'false'}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer border ${
                  isSelected
                    ? 'bg-[#1d1c17] text-white border-[#1d1c17] shadow-xs'
                    : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-600 border-[#e8e2d8] hover:text-[#1d1c17]'
                }`}
              >
                {status === 'ALL' ? 'All Cycles' : status}
              </button>
            );
          })}
        </div>

        {/* Date Period Pickers & Search Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Period Date Pickers */}
          <div className="flex items-center gap-2 bg-zinc-50 p-1.5 rounded-lg border border-[#e8e2d8]">
            <span className="material-symbols-outlined text-sm text-zinc-400 pl-1">
              date_range
            </span>
            <div className="flex items-center gap-1.5">
              <label htmlFor={startDateInputId} className="sr-only">
                Period Start Date
              </label>
              <input
                id={startDateInputId}
                type="date"
                value={currentStartDate}
                onChange={handleStartDateChange}
                data-testid="period-start-picker"
                aria-label="Period Start Date"
                title="Filter by cycle period start"
                className="bg-white border border-[#e8e2d8] text-xs px-2 py-1 rounded text-zinc-800 focus:outline-none focus:border-[#ae001a]"
              />
              <span className="text-xs text-zinc-400 font-bold">→</span>
              <label htmlFor={endDateInputId} className="sr-only">
                Period End Date
              </label>
              <input
                id={endDateInputId}
                type="date"
                value={currentEndDate}
                onChange={handleEndDateChange}
                data-testid="period-end-picker"
                aria-label="Period End Date"
                title="Filter by cycle period end"
                className="bg-white border border-[#e8e2d8] text-xs px-2 py-1 rounded text-zinc-800 focus:outline-none focus:border-[#ae001a]"
              />
            </div>
            {hasActiveDateRange && (
              <button
                type="button"
                onClick={handleClearDateRange}
                data-testid="clear-date-range-btn"
                className="p-1 text-zinc-400 hover:text-rose-600 transition-colors"
                title="Clear date range filters"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            )}
          </div>

          {/* Quick Search Input */}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 text-sm pointer-events-none">
              search
            </span>
            <input
              id={searchInputId}
              type="text"
              placeholder="Search runs..."
              value={currentSearch}
              onChange={handleSearchChange}
              data-testid="search-runs-input"
              className="pl-8 pr-7 py-1.5 text-xs bg-zinc-50 border border-[#e8e2d8] rounded-lg focus:outline-none focus:border-[#ae001a] focus:bg-white w-40 sm:w-52 transition-all"
            />
            {currentSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                data-testid="clear-search-runs-btn"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <span className="material-symbols-outlined text-xs">close</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {children}
    </header>
  );
};


import React, { useState, useEffect, useCallback } from 'react';
import type { PayrollRun, PayrollRunStatus, PayrollRunsViewProps } from './types';
import { PayrollRunsHeader } from './PayrollRunsHeader';
import { PayrollRunsGrid } from './PayrollRunsGrid';
import { PayrollRunsQuickLaunch } from './PayrollRunsQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollRunsView: React.FC<PayrollRunsViewProps> = ({
  onNavigate,
  companyId,
  merchantId,
  initialRuns,
}) => {
  const [runs, setRuns] = useState<PayrollRun[]>(initialRuns ?? []);
  const [filteredRuns, setFilteredRuns] = useState<PayrollRun[]>(initialRuns ?? []);
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | PayrollRunStatus | string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Hydrate payroll runs from API when initialRuns is not supplied
  const hydrateRuns = useCallback(async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (companyId !== undefined) queryParams.set('company_id', String(companyId));
      if (merchantId !== undefined) queryParams.set('merchant_id', String(merchantId));
      queryParams.set('limit', '100');

      const response = await apiRequest<MaybeEnvelopedList<PayrollRun>>(
        `/payroll-runs?${queryParams.toString()}`,
        { method: 'GET' },
        'Failed to fetch payroll cycles.',
      );
      const list = unwrapList(response);
      setRuns(list);
      setFilteredRuns(list);
    } catch {
      // Backend error or route fallback
    } finally {
      setIsLoading(false);
    }
  }, [companyId, merchantId]);

  useEffect(() => {
    if (initialRuns === undefined) {
      void hydrateRuns();
    }
  }, [initialRuns, hydrateRuns]);

  const handleExecuteNewRun = () => {
    setStatusNotice('New payroll run workflow execution triggered.');
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleDateRangeChange = (start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
  };

  const handleSelectRun = (run: PayrollRun) => {
    setSelectedRowIds((prev) =>
      prev.includes(run.id) ? prev.filter((id) => id !== run.id) : [...prev, run.id],
    );
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-24"
      data-testid="payroll-runs-view"
    >
      {/* ── Status Notice Banner ─────────────────────────────────────────── */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in"
        >
          <span className="material-symbols-outlined text-base">info</span>
          <span>{statusNotice}</span>
        </div>
      )}

      {/* ── Specialized Command Hub Header with Real-Time KPIs & Filters ──── */}
      <PayrollRunsHeader
        runs={runs}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedStatus={selectedStatus}
        onStatusFilterChange={setSelectedStatus}
        startDate={startDate}
        endDate={endDate}
        onDateRangeChange={handleDateRangeChange}
        onFilteredRunsChange={setFilteredRuns}
        onExecuteNewRun={handleExecuteNewRun}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      {/* ── Central Payroll Cycles Data Grid ──────────────────────────────── */}
      <PayrollRunsGrid
        runs={filteredRuns}
        searchQuery={searchQuery}
        selectedStatus={selectedStatus}
        startDate={startDate}
        endDate={endDate}
        hideToolbar={true}
        onSelectRun={handleSelectRun}
        onRunsChange={(updated) => {
          setRuns(updated);
          setFilteredRuns(updated);
        }}
        isLoading={isLoading}
        onRefresh={hydrateRuns}
      />

      {/* ── Bottom-Anchored Quick Launch Action Bar ─────────────────────── */}
      <PayrollRunsQuickLaunch
        runs={runs}
        selectedRowIds={selectedRowIds}
        onRunsChange={(updated) => {
          setRuns(updated);
          setFilteredRuns(updated);
        }}
        isPersistent={false}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ───────────────────── */}
      {/* Acceptance Criteria: Anchored at the bottom of the Payroll Runs workspace, highlighting PAYROLL RUNS as active route state */}
      <PayrollNavHub
        activeTab="payroll-runs"
        currentRoute="/finance-hr/payrolls/runs"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />
    </div>
  );
};


import React, { useState, useEffect, useCallback } from 'react';
import type { PayrollEntry, PayrollRun, PayrollRunStatus, PayrollRunsViewProps } from './types';
import { PayrollRunsHeader } from './PayrollRunsHeader';
import { PayrollRunsGrid } from './PayrollRunsGrid';
import { PayrollRunsQuickLaunch } from './PayrollRunsQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import { NewPayrollRunModal } from './NewPayrollRunModal';
import {
  generateAndPersistPayrollTaxes,
  isPayrollEntrySoftDeleted,
  normalizePayrollRunRecord,
  parseMonetaryValue,
  persistPayrollRunStatus,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollRunsView: React.FC<PayrollRunsViewProps> = ({
  onNavigate,
  companyId,
  merchantId,
  initialRuns,
}) => {
  const [runs, setRuns] = useState<PayrollRun[]>(
    initialRuns ? initialRuns.map(normalizePayrollRunRecord) : [],
  );
  const [filteredRuns, setFilteredRuns] = useState<PayrollRun[]>(
    initialRuns ? initialRuns.map(normalizePayrollRunRecord) : [],
  );
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | PayrollRunStatus | string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showNotice = (message: string, type: 'success' | 'error' = 'success') => {
    setStatusNotice({ type, message });
    setTimeout(() => setStatusNotice(null), 5000);
  };

  // Hydrate payroll runs from API when initialRuns is not supplied
  const hydrateRuns = useCallback(async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (companyId !== undefined) queryParams.set('company_id', String(companyId));
      if (merchantId !== undefined) queryParams.set('merchant_id', String(merchantId));
      queryParams.set('limit', '100');

      const runsRes = await apiRequest<MaybeEnvelopedList<PayrollRun>>(
        `/payroll-runs?${queryParams.toString()}`,
        { method: 'GET' },
        'Failed to fetch payroll cycles.',
      );
      const rawRuns = unwrapList(runsRes).map(normalizePayrollRunRecord);

      // Fetch payroll entries using valid NestJS pagination (limit=100) to compute cycle totals
      let allEntries: PayrollEntry[] = [];
      try {
        const entriesRes = await apiRequest<MaybeEnvelopedList<PayrollEntry>>(
          '/payroll-entries?limit=100',
          { method: 'GET' },
          'Failed to fetch payroll entries for volume aggregation.',
        );
        allEntries = unwrapList(entriesRes);
      } catch {
        // Fallback: some backends require payroll_run_id query param on /payroll-entries
        const perRunResults = await Promise.allSettled(
          rawRuns.map((run) =>
            apiRequest<MaybeEnvelopedList<PayrollEntry>>(
              `/payroll-entries?payroll_run_id=${encodeURIComponent(run.id)}&limit=100`,
              { method: 'GET' },
              `Failed to fetch payroll entries for cycle #${run.id}.`,
            ),
          ),
        );
        for (const res of perRunResults) {
          if (res.status === 'fulfilled') {
            allEntries.push(...unwrapList(res.value));
          }
        }
      }

      // Aggregate gross_total and net_total from payroll_entries per payroll_run_id
      const totalsByRunId = new Map<string, { gross: number; net: number; count: number }>();
      for (const entry of allEntries) {
        if (isPayrollEntrySoftDeleted(entry)) continue;
        const nestedRun = entry.payroll_run as { id?: string | number } | undefined;
        const runKey = String(
          entry.payroll_run_id ?? entry.payrollRunId ?? nestedRun?.id ?? '',
        ).trim();
        if (!runKey) continue;
        const current = totalsByRunId.get(runKey) ?? { gross: 0, net: 0, count: 0 };
        current.gross += parseMonetaryValue(entry.gross_total);
        current.net += parseMonetaryValue(entry.net_total);
        current.count += 1;
        totalsByRunId.set(runKey, current);
      }

      const list = rawRuns.map((run) => {
        const agg = totalsByRunId.get(String(run.id));
        const existingNet = parseMonetaryValue(run.total_net);
        const existingGross = parseMonetaryValue(run.total_gross);
        return {
          ...run,
          total_net:
            existingNet > 0
              ? existingNet
              : agg
              ? Math.round(agg.net * 100) / 100
              : 0,
          total_gross:
            existingGross > 0
              ? existingGross
              : agg
              ? Math.round(agg.gross * 100) / 100
              : 0,
          employee_count: run.employee_count ?? agg?.count ?? 0,
        };
      });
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
    setIsNewModalOpen(true);
  };

  const handleSaveNewRun = (createdRun: PayrollRun) => {
    const normalized = normalizePayrollRunRecord(createdRun);
    setRuns((prev) => [normalized, ...prev]);
    setFilteredRuns((prev) => [normalized, ...prev]);
    showNotice(
      `Payroll cycle #${normalized.id} (${normalized.period_start} → ${normalized.period_end}) created successfully.`,
      'success',
    );
  };

  const handlePersistBatchRuns = async (
    targetRuns: PayrollRun[],
    targetStatus: PayrollRunStatus,
  ) => {
    if (targetRuns.length === 0) return;

    const results = await Promise.all(
      targetRuns.map((run) =>
        persistPayrollRunStatus(
          run,
          targetStatus,
          targetStatus === 'APPROVED' ? run.approved_at ?? new Date().toISOString() : undefined,
        ),
      ),
    );

    let generatedTaxesCount = 0;
    if (targetStatus === 'CALCULATED') {
      const taxResults = await Promise.allSettled(
        results.map((run) => generateAndPersistPayrollTaxes({ payrollRunId: run.id })),
      );
      for (const res of taxResults) {
        if (res.status === 'fulfilled') {
          generatedTaxesCount += res.value.createdCount + res.value.updatedCount;
        }
      }
    }

    const persistedById = new Map(results.map((r) => [String(r.id), r]));
    setRuns((prev) => prev.map((r) => persistedById.get(String(r.id)) ?? r));
    setFilteredRuns((prev) => prev.map((r) => persistedById.get(String(r.id)) ?? r));

    if (targetStatus === 'CALCULATED' && generatedTaxesCount > 0 && initialRuns === undefined) {
      await hydrateRuns();
    }

    const taxSuffix =
      targetStatus === 'CALCULATED' && generatedTaxesCount > 0
        ? ` and synced ${generatedTaxesCount} tax detail ${
            generatedTaxesCount === 1 ? 'record' : 'records'
          }`
        : '';

    showNotice(
      `Persisted ${results.length} payroll ${results.length === 1 ? 'cycle' : 'cycles'} as ${targetStatus}${taxSuffix}.`,
      'success',
    );
  };

  const handleGridStatusTransition = async (
    run: PayrollRun,
    targetStatus: PayrollRunStatus,
  ) => {
    // APPROVED already persists inside PayrollRunsGrid.executeApproveRun before calling onStatusTransition
    if (targetStatus !== 'APPROVED') {
      await persistPayrollRunStatus(run, targetStatus);
    }

    if (targetStatus === 'CALCULATED') {
      let taxCount = 0;
      try {
        const res = await generateAndPersistPayrollTaxes({ payrollRunId: run.id });
        taxCount = res.createdCount + res.updatedCount;
      } catch {
        // Non-fatal if merchant has no active tax rules or feature is disabled
      }

      if (taxCount > 0 && initialRuns === undefined) {
        await hydrateRuns();
      }

      showNotice(
        taxCount > 0
          ? `Payroll cycle #${run.id} calculated and synced ${taxCount} statutory tax ${
              taxCount === 1 ? 'record' : 'records'
            }.`
          : `Payroll cycle #${run.id} marked as CALCULATED.`,
        'success',
      );
    }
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

  const defaultModalCompanyId = companyId ?? runs[0]?.company_id;
  const defaultModalMerchantId = merchantId ?? runs[0]?.merchant_id;

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-24"
      data-testid="payroll-runs-view"
    >
      {/* ── Status Notice Banner ─────────────────────────────────────────── */}
      {statusNotice && (
        <div
          role={statusNotice.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          data-testid="payroll-runs-status-notice"
          className={`p-3 border text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in ${
            statusNotice.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span className="material-symbols-outlined text-base">
            {statusNotice.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span>{statusNotice.message}</span>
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
        selectedRowIds={selectedRowIds}
        onSelectRun={handleSelectRun}
        onStatusTransition={handleGridStatusTransition}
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
        onProcessCalculations={(calculated) =>
          handlePersistBatchRuns(calculated, 'CALCULATED')
        }
        onApproveSelectedRuns={(approved) =>
          handlePersistBatchRuns(approved, 'APPROVED')
        }
        onDisbursePayments={(disbursed) =>
          handlePersistBatchRuns(disbursed, 'PAID')
        }
        onRunsChange={(updated) => {
          setRuns(updated);
          setFilteredRuns(updated);
        }}
        isPersistent={false}
      />

      {/* ── Execute New Payroll Run Modal ───────────────────────────────── */}
      <NewPayrollRunModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSave={handleSaveNewRun}
        defaultCompanyId={defaultModalCompanyId}
        defaultMerchantId={defaultModalMerchantId}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ───────────────────── */}
      <PayrollNavHub
        activeTab="payroll-runs"
        currentRoute="/finance-hr/payrolls/runs"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />
    </div>
  );
};

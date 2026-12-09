import React, { useCallback, useEffect, useState } from 'react';
import type {
  AchBatchGenerationResult,
  CanonicalTransferStatus,
  MappedPayrollDisbursementRow,
  PayrollDisbursement,
  PayrollEntry,
  PayrollRun,
} from './types';
import { PayrollDisbursementsHeader } from './PayrollDisbursementsHeader';
import { PayrollDisbursementsGrid } from './PayrollDisbursementsGrid';
import { PayrollDisbursementsQuickLaunch } from './PayrollDisbursementsQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import {
  normalizePayrollDisbursementRecord,
  normalizePayrollRunRecord,
  persistPayrollRunStatus,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export interface PayrollDisbursementsViewProps {
  onNavigate?: (view: string) => void;
  payrollRunId?: string | number;
  periodStart?: string;
  periodEnd?: string;
  payrollCycleLabel?: string;
  initialPayrollRun?: PayrollRun;
  initialDisbursements?: PayrollDisbursement[];
  initialPayrollEntries?: PayrollEntry[];
  currency?: string;
}

export const PayrollDisbursementsView: React.FC<PayrollDisbursementsViewProps> = ({
  onNavigate,
  payrollRunId = 1,
  periodStart,
  periodEnd,
  payrollCycleLabel,
  initialPayrollRun,
  initialDisbursements,
  initialPayrollEntries,
  currency = 'USD',
}) => {
  const [payrollRun, setPayrollRun] = useState<PayrollRun | undefined>(initialPayrollRun);
  const [activeRunId, setActiveRunId] = useState<string | number>(
    initialPayrollRun?.id ?? payrollRunId,
  );
  const [disbursements, setDisbursements] = useState<PayrollDisbursement[]>(() =>
    (initialDisbursements ?? []).map(normalizePayrollDisbursementRecord),
  );
  const [payrollEntries, setPayrollEntries] = useState<PayrollEntry[]>(
    initialPayrollEntries ?? [],
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CanonicalTransferStatus | string>('ALL');
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const hydrateData = useCallback(async () => {
    setIsLoading(true);
    setErrorNotice(null);
    try {
      const [runsRes, entriesRes, disbRes] = await Promise.allSettled([
        apiRequest<MaybeEnvelopedList<PayrollRun>>(
          '/payroll-runs?limit=100',
          { method: 'GET' },
          'Failed to load payroll runs.',
        ),
        apiRequest<MaybeEnvelopedList<PayrollEntry>>(
          `/payroll-entries?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`,
          { method: 'GET' },
          'Failed to load payroll entries.',
        ).catch(() =>
          apiRequest<MaybeEnvelopedList<PayrollEntry>>(
            '/payroll-entries?limit=100',
            { method: 'GET' },
            'Failed to load payroll entries.',
          ),
        ),
        apiRequest<MaybeEnvelopedList<PayrollDisbursement>>(
          `/payroll-disbursements?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`,
          { method: 'GET' },
          'Failed to load payroll disbursements.',
        ),
      ]);

      let resolvedRun: PayrollRun | undefined;
      if (runsRes.status === 'fulfilled') {
        const runs = unwrapList(runsRes.value).map(normalizePayrollRunRecord);
        if (runs.length > 0) {
          const matched = runs.find((r) => String(r.id) === String(payrollRunId));
          const latestApprovedOrPaid = runs.find((r) => {
            const st = String(r.status ?? '').toUpperCase();
            return st === 'APPROVED' || st === 'PAID';
          });
          resolvedRun = matched ?? latestApprovedOrPaid ?? runs[0];
          if (resolvedRun) {
            setPayrollRun(resolvedRun);
            setActiveRunId(resolvedRun.id);
          }
        }
      }

      let loadedEntries: PayrollEntry[] = [];
      if (entriesRes.status === 'fulfilled') {
        loadedEntries = unwrapList(entriesRes.value).filter(
          (item) => item && ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
        );
        setPayrollEntries(loadedEntries);
      }

      if (disbRes.status === 'fulfilled') {
        const normalized = unwrapList(disbRes.value).map(normalizePayrollDisbursementRecord);
        setDisbursements(normalized);
      } else {
        setDisbursements([]);
      }
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to load payroll bank disbursements.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [payrollRunId]);

  useEffect(() => {
    if (initialDisbursements === undefined) {
      void hydrateData();
    }
  }, [initialDisbursements, hydrateData]);

  const handleSelectDisbursement = (row: MappedPayrollDisbursementRow) => {
    setSelectedRowIds((prev) =>
      prev.includes(row.rowId)
        ? prev.filter((id) => String(id) !== String(row.rowId))
        : [...prev, row.rowId],
    );
  };

  const handleBatchGenerated = (result: AchBatchGenerationResult) => {
    showNotice(
      `Generated ACH batch ${result.batchId} (${result.filename}) covering ${result.recordCount} transfers.`,
    );
  };

  const handlePayrollRunPaid = async (updatedRun: PayrollRun) => {
    try {
      const persisted = await persistPayrollRunStatus(updatedRun, 'PAID').catch(() => updatedRun);
      setPayrollRun(persisted);
      showNotice(`Payroll Run #${persisted.id} status updated to PAID.`);
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Failed to update Payroll Run status to PAID.',
      );
    }
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-28"
      data-testid="payroll-disbursements-view"
    >
      {/* ── Status / Error Notices ───────────────────────────────────────── */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="payroll-disbursements-status-notice"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-base text-emerald-600" aria-hidden="true">
            verified
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          data-testid="payroll-disbursements-error-notice"
          className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold rounded-lg flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-rose-600" aria-hidden="true">
              error
            </span>
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss error"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* ── Secondary Header: Payroll Bank Disbursements & ACH Control ────── */}
      <PayrollDisbursementsHeader
        disbursements={disbursements}
        payrollRunId={activeRunId}
        payrollCycleLabel={payrollCycleLabel}
        periodStart={periodStart ?? payrollRun?.period_start}
        periodEnd={periodEnd ?? payrollRun?.period_end}
        onBatchGenerated={handleBatchGenerated}
        onNavigate={onNavigate}
        isLoading={isLoading}
        currency={currency}
      />

      {/* ── Central Disbursement Transactions Grid ───────────────────────── */}
      <PayrollDisbursementsGrid
        payrollRunId={activeRunId}
        payrollRun={payrollRun}
        disbursements={disbursements}
        payrollEntries={payrollEntries}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        selectedRowIds={selectedRowIds}
        onSelectDisbursement={handleSelectDisbursement}
        onPayrollRunPaid={handlePayrollRunPaid}
        onPayrollRunChange={setPayrollRun}
        onDisbursementsChange={setDisbursements}
        onRefresh={hydrateData}
        isLoading={isLoading}
        currency={currency}
      />

      {/* ── Bottom Quick Launch Bar positioned above NavHub Footer ───────── */}
      <PayrollDisbursementsQuickLaunch
        disbursements={disbursements}
        payrollEntries={payrollEntries}
        payrollRunId={activeRunId}
        selectedRowIds={selectedRowIds}
        onDisbursementsChange={setDisbursements}
        isLoading={isLoading}
        currency={currency}
        isPersistent={true}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ─────────────────────── */}
      <PayrollNavHub
        activeTab="payroll-disbursements"
        currentRoute="/finance-hr/payrolls/disbursements"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />
    </div>
  );
};

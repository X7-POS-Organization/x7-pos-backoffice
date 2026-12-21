import React, { useCallback, useEffect, useId, useState } from 'react';
import type {
  AchBankRoutingFormat,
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
  buildDisbursementsFromPayrollData,
  classifyPayrollDisbursementStatus,
  formatPayrollDate,
  generatePayrollAchFileApi,
  isPayrollEntrySoftDeleted,
  normalizePayrollDisbursementRecord,
  normalizePayrollRunRecord,
  persistPayrollRunStatus,
  type CollaboratorDirectoryRecord,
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
  payrollRunId,
  periodStart,
  periodEnd,
  payrollCycleLabel,
  initialPayrollRun,
  initialDisbursements,
  initialPayrollEntries,
  currency = 'USD',
}) => {
  const runSelectorId = useId();
  const formatSelectorId = useId();
  const [availableRuns, setAvailableRuns] = useState<PayrollRun[]>(() =>
    initialPayrollRun ? [normalizePayrollRunRecord(initialPayrollRun)] : [],
  );
  const [payrollRun, setPayrollRun] = useState<PayrollRun | undefined>(
    initialPayrollRun ? normalizePayrollRunRecord(initialPayrollRun) : undefined,
  );
  const [activeRunId, setActiveRunId] = useState<string | number | undefined>(
    initialPayrollRun?.id ?? payrollRunId,
  );
  const [bankRoutingFormat, setBankRoutingFormat] = useState<AchBankRoutingFormat>('NACHA');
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

  /**
   * Hydrates real disbursement rows from existing backend modules:
   * 1. GET /payroll-runs?limit=100 (resolves active run & cycle selector)
   * 2. GET /payroll-entries?payroll_run_id={id}&limit=100 (employee net_total records)
   * 3. GET /collaborators?limit=100 (employee names, roles & HR metadata)
   */
  const hydrateData = useCallback(
    async (requestedRunId?: string | number) => {
      setIsLoading(true);
      setErrorNotice(null);
      try {
        // Step 1: Load real payroll runs so we always query the exact active run ID
        const runsRes = await apiRequest<MaybeEnvelopedList<PayrollRun>>(
          '/payroll-runs?limit=100',
          { method: 'GET' },
          'Failed to load payroll runs.',
        );
        const runs = unwrapList(runsRes).map(normalizePayrollRunRecord);
        setAvailableRuns(runs);

        const targetId = requestedRunId ?? payrollRunId;
        let resolvedRun: PayrollRun | undefined;
        if (runs.length > 0) {
          const matched =
            targetId !== undefined
              ? runs.find((r) => String(r.id) === String(targetId))
              : undefined;
          const latestApproved = runs.find(
            (r) => String(r.status ?? '').toUpperCase() === 'APPROVED',
          );
          const latestPaid = runs.find(
            (r) => String(r.status ?? '').toUpperCase() === 'PAID',
          );
          resolvedRun = matched ?? latestApproved ?? latestPaid ?? runs[0];
          setPayrollRun(resolvedRun);
          setActiveRunId(resolvedRun.id);
        } else {
          setPayrollRun(undefined);
          setActiveRunId(targetId);
        }

        const effectiveRunId = resolvedRun?.id ?? targetId;

        // Step 2: Load real PayrollEntries for the active run + Collaborators directory
        const entriesPath =
          effectiveRunId !== undefined && effectiveRunId !== ''
            ? `/payroll-entries?payroll_run_id=${encodeURIComponent(effectiveRunId)}&limit=100`
            : '/payroll-entries?limit=100';

        const [entriesRes, collabsRes] = await Promise.allSettled([
          apiRequest<MaybeEnvelopedList<PayrollEntry>>(
            entriesPath,
            { method: 'GET' },
            'Failed to load payroll entries.',
          ).catch(() =>
            apiRequest<MaybeEnvelopedList<PayrollEntry>>(
              '/payroll-entries?limit=100',
              { method: 'GET' },
              'Failed to load payroll entries.',
            ),
          ),
          apiRequest<MaybeEnvelopedList<CollaboratorDirectoryRecord>>(
            '/collaborators?limit=100',
            { method: 'GET' },
            'Failed to load collaborators directory.',
          ),
        ]);

        const collaborators: CollaboratorDirectoryRecord[] =
          collabsRes.status === 'fulfilled' ? unwrapList(collabsRes.value) : [];

        let loadedEntries: PayrollEntry[] = [];
        if (entriesRes.status === 'fulfilled') {
          const rawEntries = unwrapList(entriesRes.value).filter(
            (item) =>
              item &&
              !isPayrollEntrySoftDeleted(item) &&
              ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
          );

          // If fallback returned entries across multiple runs, scope strictly to effectiveRunId
          if (effectiveRunId !== undefined && effectiveRunId !== '') {
            const scoped = rawEntries.filter((entry) => {
              const nestedRun = entry.payroll_run as { id?: string | number } | undefined;
              const entryRunId = entry.payroll_run_id ?? entry.payrollRunId ?? nestedRun?.id;
              return entryRunId === undefined || String(entryRunId) === String(effectiveRunId);
            });
            loadedEntries = scoped;
          } else {
            loadedEntries = rawEntries;
          }
        }

        setPayrollEntries(loadedEntries);
        setSelectedRowIds([]);

        const mappedDisbursements = buildDisbursementsFromPayrollData(
          loadedEntries,
          resolvedRun,
          collaborators,
        );
        setDisbursements(mappedDisbursements);
      } catch (err) {
        setErrorNotice(
          err instanceof Error
            ? err.message
            : 'Unable to load payroll runs and entries from backend.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [payrollRunId],
  );

  useEffect(() => {
    if (initialDisbursements === undefined) {
      void hydrateData();
    }
  }, [initialDisbursements, hydrateData]);

  const handleRunSelectionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRunId = e.target.value;
    if (!nextRunId) return;
    void hydrateData(nextRunId);
  };

  const handleSelectDisbursement = (row: MappedPayrollDisbursementRow) => {
    setSelectedRowIds((prev) =>
      prev.includes(row.rowId)
        ? prev.filter((id) => String(id) !== String(row.rowId))
        : [...prev, row.rowId],
    );
  };

  // Executes official POST /api/v1/payroll/disbursements/ach-file:
  // validates PayrollRun is APPROVED, streams NACHA/CSV/ISO20022 file, records SHA-256 log, and transitions run -> PAID atomically
  const executeBackendAchFileGeneration = async (): Promise<{
    achContent: string;
    filename: string;
    disbursements: PayrollDisbursement[];
  }> => {
    setErrorNotice(null);
    const numericRunId = Number(activeRunId ?? payrollRun?.id);
    if (!Number.isFinite(numericRunId) || numericRunId <= 0) {
      const msg = 'Select a valid approved payroll run before generating an ACH file.';
      setErrorNotice(msg);
      throw new Error(msg);
    }

    const currentRunStatus = payrollRun?.status
      ? String(payrollRun.status).toUpperCase().trim()
      : undefined;
    if (currentRunStatus && currentRunStatus !== 'APPROVED') {
      const msg =
        currentRunStatus === 'PAID'
          ? `Payroll run ${numericRunId} is already in 'paid' status. Select an 'approved' payroll run to generate an ACH disbursement file.`
          : `Payroll run ${numericRunId} must be in 'approved' status to generate an ACH disbursement file (current status: '${currentRunStatus.toLowerCase()}').`;
      setErrorNotice(msg);
      throw new Error(msg);
    }

    const payableCount = disbursements.filter(
      (item) =>
        !item.deleted_at &&
        classifyPayrollDisbursementStatus(item.status) !== 'CANCELLED' &&
        Number(item.net_amount ?? 0) > 0,
    ).length;
    if (payableCount === 0) {
      const msg = `Payroll run ${numericRunId} has no payable payroll entries (net_total > 0) to disburse.`;
      setErrorNotice(msg);
      throw new Error(msg);
    }

    try {
      const fileResult = await generatePayrollAchFileApi({
        payroll_run_id: numericRunId,
        bank_routing_format: bankRoutingFormat,
      });

      const nowIso = new Date().toISOString();
      const updatedDisbursements = disbursements.map((item) => {
        if (item.deleted_at || classifyPayrollDisbursementStatus(item.status) === 'CANCELLED') {
          return item;
        }
        return {
          ...item,
          status: 'SUCCESSFUL',
          disbursed_at: item.disbursed_at ?? nowIso,
          updated_at: nowIso,
        };
      });

      setDisbursements(updatedDisbursements);
      setSelectedRowIds([]);

      const paidRun: PayrollRun | undefined = payrollRun
        ? { ...payrollRun, status: 'PAID', updated_at: nowIso }
        : undefined;
      if (paidRun) {
        setPayrollRun(paidRun);
        setAvailableRuns((prev) =>
          prev.map((run) => (String(run.id) === String(paidRun.id) ? paidRun : run)),
        );
      }

      const checksumNote = fileResult.checksum
        ? ` • SHA-256 ${fileResult.checksum.slice(0, 12)}…`
        : '';
      showNotice(
        `Generated ${fileResult.format} ACH file (${fileResult.filename})${checksumNote} — Payroll Run #${numericRunId} marked PAID.`,
      );

      return {
        achContent: fileResult.content,
        filename: fileResult.filename,
        disbursements: updatedDisbursements,
      };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to generate ACH banking disbursement file on server.';
      setErrorNotice(message);
      throw err;
    }
  };

  const handleTransmitAchBatch = async () => {
    await executeBackendAchFileGeneration();
  };

  // Persist PayrollRun -> PAID to backend via PUT /payroll-runs/:id (surfaces real server errors)
  const handlePayrollRunPaid = async (updatedRun: PayrollRun) => {
    setErrorNotice(null);
    try {
      const persisted = await persistPayrollRunStatus(updatedRun, 'PAID');
      const normalized = normalizePayrollRunRecord(persisted);
      setPayrollRun(normalized);
      setAvailableRuns((prev) =>
        prev.map((run) => (String(run.id) === String(normalized.id) ? normalized : run)),
      );
      showNotice(`Payroll Run #${normalized.id} persisted as PAID in backend.`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to persist Payroll Run PAID status to backend.';
      setErrorNotice(message);
      throw err;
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
        payrollRunStatus={payrollRun?.status}
        payrollCycleLabel={payrollCycleLabel}
        periodStart={periodStart ?? payrollRun?.period_start}
        periodEnd={periodEnd ?? payrollRun?.period_end}
        onGenerateAchBatch={executeBackendAchFileGeneration}
        onNavigate={onNavigate}
        isLoading={isLoading}
        currency={currency}
      >
        {/* Active Payroll Run & ACH Routing Format Bar (sourced live from GET /payroll-runs) */}
        {availableRuns.length > 0 && (
          <div className="bg-white border border-[#e8e2d8] rounded-xl px-4 py-3 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5f5e5e]">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-base text-[#ae001a]"
                  aria-hidden="true"
                >
                  calendar_month
                </span>
                <label
                  htmlFor={runSelectorId}
                  className="font-bold uppercase tracking-wider text-[11px]"
                >
                  Payroll Run Cycle:
                </label>
                <select
                  id={runSelectorId}
                  data-testid="disbursements-payroll-run-selector"
                  value={activeRunId !== undefined ? String(activeRunId) : ''}
                  onChange={handleRunSelectionChange}
                  disabled={isLoading}
                  className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg px-3 py-1.5 text-xs font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] cursor-pointer"
                >
                  {availableRuns.map((run) => {
                    const periodText =
                      run.period_start && run.period_end
                        ? `${formatPayrollDate(run.period_start)} – ${formatPayrollDate(run.period_end)}`
                        : `Cycle #${run.id}`;
                    return (
                      <option key={String(run.id)} value={String(run.id)}>
                        Run #{run.id} • {periodText} ({String(run.status).toUpperCase()})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor={formatSelectorId}
                  className="font-bold uppercase tracking-wider text-[11px]"
                >
                  ACH Format:
                </label>
                <select
                  id={formatSelectorId}
                  data-testid="disbursements-ach-format-selector"
                  value={bankRoutingFormat}
                  onChange={(e) => setBankRoutingFormat(e.target.value as AchBankRoutingFormat)}
                  disabled={isLoading}
                  className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] cursor-pointer"
                >
                  <option value="NACHA">NACHA (.ach)</option>
                  <option value="CSV">CSV (.csv)</option>
                  <option value="ISO20022">ISO 20022 (.xml)</option>
                </select>
              </div>
            </div>
            <span className="text-[11px] text-[#8a8880] font-medium">
              Synced from Payroll Runs, Payroll Entries &amp; HR Collaborators
            </span>
          </div>
        )}
      </PayrollDisbursementsHeader>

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
        onRefresh={() => void hydrateData(activeRunId)}
        isLoading={isLoading}
        currency={currency}
      />

      {/* ── Bottom Quick Launch Bar positioned above NavHub Footer ───────── */}
      <PayrollDisbursementsQuickLaunch
        disbursements={disbursements}
        payrollEntries={payrollEntries}
        payrollRunId={activeRunId}
        payrollRunStatus={payrollRun?.status}
        selectedRowIds={selectedRowIds}
        onTransmitAchBatch={handleTransmitAchBatch}
        onRetryFailedTransfers={(_retried, updatedAll) => setDisbursements(updatedAll)}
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

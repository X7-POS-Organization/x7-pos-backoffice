import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type {
  CanonicalTransferStatus,
  MappedPayrollDisbursementRow,
  PayrollDisbursement,
  PayrollDisbursementsGridProps,
  PayrollEntry,
  PayrollRun,
} from './types';
import {
  buildDisbursementsFromPayrollData,
  classifyPayrollDisbursementStatus,
  confirmDisbursementBatch,
  filterMappedDisbursementRows,
  formatCurrency,
  formatPayrollTimestamp,
  getDisbursementStatusBadgeTreatment,
  getPayrollRunStatusBadgeTreatment,
  isPayrollEntrySoftDeleted,
  mapDisbursementsToPayrollEntries,
  normalizePayrollDisbursementRecord,
  normalizePayrollRunRecord,
  persistPayrollRunStatus,
  toCanonicalTransferStatus,
  type CollaboratorDirectoryRecord,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollDisbursementsGrid: React.FC<PayrollDisbursementsGridProps> = ({
  payrollRunId,
  payrollRun: propPayrollRun,
  disbursements: propDisbursements,
  transfers: propTransfers,
  payments: propPayments,
  dataset: propDataset,
  payrollEntries: propPayrollEntries,
  entries: propEntries,
  searchQuery: controlledSearchQuery,
  statusFilter: controlledStatusFilter,
  onSearchChange,
  onStatusFilterChange,
  selectedRowIds = [],
  onSelectDisbursement,
  onUpdateTransferStatus,
  onConfirmBatch,
  onPayrollRunPaid,
  onPayrollRunChange,
  onDisbursementsChange,
  onRefresh,
  isLoading: propIsLoading,
  currency = 'USD',
  className = '',
}) => {
  const searchInputId = useId();

  // Support multiple alias props for disbursements and payroll entries
  const activePropDisbursements = useMemo<PayrollDisbursement[] | undefined>(() => {
    return propDisbursements ?? propTransfers ?? propPayments ?? propDataset;
  }, [propDisbursements, propTransfers, propPayments, propDataset]);

  const activePropPayrollEntries = useMemo<PayrollEntry[] | undefined>(() => {
    return propPayrollEntries ?? propEntries;
  }, [propPayrollEntries, propEntries]);

  const [internalDisbursements, setInternalDisbursements] = useState<PayrollDisbursement[]>(
    () => (activePropDisbursements ?? []).map(normalizePayrollDisbursementRecord),
  );
  const [internalPayrollEntries, setInternalPayrollEntries] = useState<PayrollEntry[]>(
    activePropPayrollEntries ?? [],
  );
  const [internalPayrollRun, setInternalPayrollRun] = useState<PayrollRun | undefined>(
    propPayrollRun,
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [processingRowId, setProcessingRowId] = useState<string | null>(null);
  const [isConfirmingBatch, setIsConfirmingBatch] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Search and status filter states (controlled or internal)
  const [internalSearch, setInternalSearch] = useState<string>('');
  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;

  const [internalStatusFilter, setInternalStatusFilter] = useState<
    'ALL' | CanonicalTransferStatus | string
  >('ALL');
  const currentStatusFilter =
    controlledStatusFilter !== undefined ? controlledStatusFilter : internalStatusFilter;

  // Transaction Inspector Modal
  const [inspectingRow, setInspectingRow] = useState<MappedPayrollDisbursementRow | null>(null);

  // Sync internal state when external props update
  useEffect(() => {
    if (activePropDisbursements !== undefined) {
      setInternalDisbursements(activePropDisbursements.map(normalizePayrollDisbursementRecord));
    }
  }, [activePropDisbursements]);

  useEffect(() => {
    if (activePropPayrollEntries !== undefined) {
      setInternalPayrollEntries(activePropPayrollEntries);
    }
  }, [activePropPayrollEntries]);

  useEffect(() => {
    if (propPayrollRun !== undefined) {
      setInternalPayrollRun(propPayrollRun);
    }
  }, [propPayrollRun]);

  // Close inspector on Escape
  useEffect(() => {
    if (!inspectingRow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectingRow(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectingRow]);

  // Hydrate disbursements from real backend modules (/payroll-runs, /payroll-entries, /collaborators)
  // when no dataset prop was injected
  const fetchDisbursements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let resolvedRun = internalPayrollRun;
      if (!resolvedRun) {
        try {
          const runsRes = await apiRequest<MaybeEnvelopedList<PayrollRun>>(
            '/payroll-runs?limit=100',
            { method: 'GET' },
            'Failed to load payroll runs.',
          );
          const runs = unwrapList(runsRes).map(normalizePayrollRunRecord);
          if (runs.length > 0) {
            const matched =
              payrollRunId !== undefined && payrollRunId !== ''
                ? runs.find((r) => String(r.id) === String(payrollRunId))
                : undefined;
            resolvedRun =
              matched ??
              runs.find((r) => {
                const st = String(r.status ?? '').toUpperCase();
                return st === 'APPROVED' || st === 'PAID';
              }) ??
              runs[0];
            setInternalPayrollRun(resolvedRun);
          }
        } catch {
          // Proceed with payroll entries hydration even if runs lookup is unavailable
        }
      }

      const effectiveRunId = payrollRunId ?? resolvedRun?.id;
      const entriesPath =
        effectiveRunId !== undefined && effectiveRunId !== ''
          ? `/payroll-entries?payroll_run_id=${encodeURIComponent(effectiveRunId)}&limit=100`
          : '/payroll-entries?limit=100';

      const [entriesRes, collabsRes] = await Promise.allSettled([
        apiRequest<MaybeEnvelopedList<PayrollEntry>>(
          entriesPath,
          { method: 'GET' },
          'Failed to retrieve payroll entries for disbursement tracking.',
        ).catch(() =>
          apiRequest<MaybeEnvelopedList<PayrollEntry>>(
            '/payroll-entries?limit=100',
            { method: 'GET' },
            'Failed to retrieve payroll entries for disbursement tracking.',
          ),
        ),
        apiRequest<MaybeEnvelopedList<CollaboratorDirectoryRecord>>(
          '/collaborators?limit=100',
          { method: 'GET' },
          'Failed to load collaborators directory.',
        ),
      ]);

      if (entriesRes.status === 'rejected') {
        throw entriesRes.reason;
      }

      const rawEntries = unwrapList(entriesRes.value).filter(
        (item) =>
          item &&
          !isPayrollEntrySoftDeleted(item) &&
          ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
      );
      const scopedEntries =
        effectiveRunId !== undefined && effectiveRunId !== ''
          ? rawEntries.filter((entry) => {
              const nestedRun = entry.payroll_run as { id?: string | number } | undefined;
              const entryRunId = entry.payroll_run_id ?? entry.payrollRunId ?? nestedRun?.id;
              return entryRunId === undefined || String(entryRunId) === String(effectiveRunId);
            })
          : rawEntries;

      const collaborators =
        collabsRes.status === 'fulfilled' ? unwrapList(collabsRes.value) : [];

      if (activePropPayrollEntries === undefined) {
        setInternalPayrollEntries(scopedEntries);
      }

      const list = buildDisbursementsFromPayrollData(scopedEntries, resolvedRun, collaborators);
      setInternalDisbursements(list);
      onDisbursementsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load payroll bank disbursement records. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [payrollRunId, internalPayrollRun, activePropPayrollEntries, onDisbursementsChange]);

  useEffect(() => {
    if (activePropDisbursements === undefined) {
      void fetchDisbursements();
    }
  }, [activePropDisbursements, fetchDisbursements]);

  const activeLoading = propIsLoading ?? loading;

  // Map disbursement logs to PayrollEntry.net_total
  const mappedRows = useMemo<MappedPayrollDisbursementRow[]>(() => {
    return mapDisbursementsToPayrollEntries(internalDisbursements, internalPayrollEntries);
  }, [internalDisbursements, internalPayrollEntries]);

  // Filtered rows based on search query and transfer status
  const visibleRows = useMemo<MappedPayrollDisbursementRow[]>(() => {
    return filterMappedDisbursementRows(mappedRows, currentSearch, currentStatusFilter);
  }, [mappedRows, currentSearch, currentStatusFilter]);

  // Status counters across all active mapped rows
  const statusCounts = useMemo(() => {
    let pending = 0;
    let successful = 0;
    let failed = 0;
    for (const row of mappedRows) {
      if (row.transferStatus === 'SUCCESSFUL') successful++;
      else if (row.transferStatus === 'FAILED') failed++;
      else pending++;
    }
    return {
      all: mappedRows.length,
      pending,
      successful,
      failed,
    };
  }, [mappedRows]);

  // Footer aggregate totals across visible rows
  const visibleTotals = useMemo(() => {
    let totalDisbursedNet = 0;
    let totalEntryNet = 0;
    let successful = 0;
    let pending = 0;
    let failed = 0;

    for (const row of visibleRows) {
      totalDisbursedNet += row.netAmount;
      totalEntryNet += row.payrollEntryNetTotal;
      if (row.transferStatus === 'SUCCESSFUL') successful++;
      else if (row.transferStatus === 'FAILED') failed++;
      else pending++;
    }

    return {
      totalDisbursedNet: Math.round(totalDisbursedNet * 100) / 100,
      totalEntryNet: Math.round(totalEntryNet * 100) / 100,
      successful,
      pending,
      failed,
    };
  }, [visibleRows]);

  const selectedIdSet = useMemo(
    () => new Set(selectedRowIds.map(String)),
    [selectedRowIds],
  );

  // Build effective PayrollRun object for status transition to PAID
  const effectivePayrollRun = useMemo<PayrollRun | undefined>(() => {
    if (internalPayrollRun) return internalPayrollRun;
    if (payrollRunId !== undefined && payrollRunId !== '') {
      return {
        id: payrollRunId,
        company_id: '',
        merchant_id: '',
        period_start: '',
        period_end: '',
        status: 'APPROVED',
      };
    }
    return undefined;
  }, [internalPayrollRun, payrollRunId]);

  const runStatusBadge = useMemo(() => {
    if (!effectivePayrollRun) return null;
    return getPayrollRunStatusBadgeTreatment(String(effectivePayrollRun.status ?? 'APPROVED'));
  }, [effectivePayrollRun]);

  const isRunAlreadyPaid =
    String(effectivePayrollRun?.status ?? '').toUpperCase().trim() === 'PAID';

  const canConfirmBatch =
    statusCounts.pending > 0 ||
    (statusCounts.all > 0 &&
      statusCounts.failed === 0 &&
      effectivePayrollRun !== undefined &&
      !isRunAlreadyPaid);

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

  const handleStatusFilterSelect = (filter: 'ALL' | CanonicalTransferStatus | string) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatusFilter(filter);
    }
    onStatusFilterChange?.(filter);
  };

  const handleRefreshClick = () => {
    if (onRefresh) {
      onRefresh();
    } else if (activePropDisbursements === undefined) {
      void fetchDisbursements();
    }
  };

  // Persist PayrollRun -> PAID when all active transfers are confirmed SUCCESSFUL
  const finalizePayrollRunAsPaid = async (
    run: PayrollRun,
    confirmedList: PayrollDisbursement[],
  ): Promise<PayrollRun> => {
    const optimisticPaidRun: PayrollRun = {
      ...run,
      status: 'PAID',
      updated_at: new Date().toISOString(),
    };

    let persistedRun: PayrollRun = optimisticPaidRun;

    if (onPayrollRunPaid) {
      await onPayrollRunPaid(optimisticPaidRun, confirmedList);
    } else if (!onConfirmBatch) {
      persistedRun = await persistPayrollRunStatus(run, 'PAID');
    }

    setInternalPayrollRun(persistedRun);
    onPayrollRunChange?.(persistedRun);
    return persistedRun;
  };

  // Single-row transfer status update (confirm PENDING -> SUCCESSFUL, or retry FAILED -> PENDING)
  const handleRowStatusUpdate = async (
    row: MappedPayrollDisbursementRow,
    nextStatus: CanonicalTransferStatus,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (processingRowId || isConfirmingBatch) return;

    setProcessingRowId(row.rowId);
    setError(null);

    try {
      const nowIso = new Date().toISOString();
      const updatedRecord: PayrollDisbursement = {
        ...row.disbursement,
        status: nextStatus,
        disbursed_at:
          nextStatus === 'SUCCESSFUL'
            ? row.disbursement.disbursed_at ?? nowIso
            : nextStatus === 'PENDING'
              ? null
              : row.disbursement.disbursed_at,
        rejection_reason: nextStatus === 'PENDING' ? null : row.disbursement.rejection_reason,
        updated_at: nowIso,
      };

      if (onUpdateTransferStatus) {
        await onUpdateTransferStatus(updatedRecord, nextStatus);
      }

      const nextList = internalDisbursements.map((item) =>
        String(item.id) === String(row.disbursement.id) ? updatedRecord : item,
      );

      // Check if all active transfers are now SUCCESSFUL -> persist PayrollRun status to PAID first
      const activeAfter = nextList.filter(
        (r) => !r.deleted_at && classifyPayrollDisbursementStatus(r.status) !== 'CANCELLED',
      );
      const allSuccessful =
        activeAfter.length > 0 &&
        activeAfter.every((r) => toCanonicalTransferStatus(r.status) === 'SUCCESSFUL');

      const shouldMarkRunPaid =
        nextStatus === 'SUCCESSFUL' && allSuccessful && effectivePayrollRun && !isRunAlreadyPaid;

      if (shouldMarkRunPaid) {
        await finalizePayrollRunAsPaid(effectivePayrollRun, [updatedRecord]);
      }

      setInternalDisbursements(nextList);
      onDisbursementsChange?.(nextList);

      if (inspectingRow?.rowId === row.rowId) {
        const remapped = mapDisbursementsToPayrollEntries([updatedRecord], internalPayrollEntries)[0];
        if (remapped) setInspectingRow(remapped);
      }

      if (shouldMarkRunPaid) {
        setFeedbackMessage(
          `Transfer for ${row.collaboratorName} marked SUCCESSFUL — Payroll Run #${effectivePayrollRun.id} status updated to PAID.`,
        );
      } else if (nextStatus === 'SUCCESSFUL') {
        setFeedbackMessage(
          `Confirmed bank transfer of ${formatCurrency(row.netAmount, currency)} for ${row.collaboratorName}.`,
        );
      } else if (nextStatus === 'PENDING') {
        setFeedbackMessage(
          `Re-queued failed ACH transfer for ${row.collaboratorName} as PENDING for retry.`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to update transfer status for ${row.collaboratorName}.`,
      );
    } finally {
      setProcessingRowId(null);
    }
  };

  // Batch confirmation action: confirms PENDING transfers & updates PayrollRun status to PAID
  const handleConfirmBatch = async () => {
    if (isConfirmingBatch || processingRowId || !canConfirmBatch) return;

    setIsConfirmingBatch(true);
    setError(null);

    try {
      const targetIds = selectedRowIds.length > 0 ? selectedRowIds : undefined;
      const result = confirmDisbursementBatch(
        internalDisbursements,
        effectivePayrollRun,
        targetIds,
      );

      let finalPayrollRun = result.updatedPayrollRun;

      if (onConfirmBatch) {
        await onConfirmBatch(result);
      }

      if (result.payrollRunMarkedPaid && result.updatedPayrollRun) {
        finalPayrollRun = await finalizePayrollRunAsPaid(
          effectivePayrollRun ?? result.updatedPayrollRun,
          result.confirmedDisbursements,
        );
      }

      setInternalDisbursements(result.allDisbursements);
      onDisbursementsChange?.(result.allDisbursements);

      if (result.payrollRunMarkedPaid && finalPayrollRun) {
        setFeedbackMessage(
          result.confirmedDisbursements.length > 0
            ? `Confirmed ${result.confirmedDisbursements.length} ${
                result.confirmedDisbursements.length === 1 ? 'transfer' : 'transfers'
              } — Payroll Run #${finalPayrollRun.id} status updated to PAID.`
            : `All transfers verified — Payroll Run #${finalPayrollRun.id} status updated to PAID.`,
        );
      } else if (result.confirmedDisbursements.length > 0) {
        setFeedbackMessage(
          `Confirmed ${result.confirmedDisbursements.length} pending ${
            result.confirmedDisbursements.length === 1 ? 'transfer' : 'transfers'
          }. Resolve failed/remaining transfers to mark the payroll run PAID.`,
        );
      } else {
        setFeedbackMessage('No pending transfers eligible for batch confirmation.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to confirm disbursement batch. Please retry.',
      );
    } finally {
      setIsConfirmingBatch(false);
    }
  };

  return (
    <div
      className={`w-full flex flex-col gap-4 font-['Poppins',sans-serif] text-[#1d1c17] ${className}`}
      data-testid="payroll-disbursements-grid"
    >
      {/* ── Toolbar: Search, Status Filter Pills, PayrollRun Status & Batch Confirm ── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4">
        {/* Left: Search Bar & Linked Payroll Run Status Badge */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <label htmlFor={searchInputId} className="sr-only">
              Search collaborator disbursements
            </label>
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-lg pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id={searchInputId}
              type="text"
              value={currentSearch}
              onChange={handleSearchChange}
              placeholder="Search collaborator, bank, routing, trace, or entry…"
              data-testid="disbursements-grid-search-input"
              className="w-full pl-9 pr-8 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#1d1c17] placeholder-zinc-400 focus:outline-none focus:border-[#ae001a] focus:bg-white transition-colors duration-200"
            />
            {currentSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                data-testid="disbursements-grid-clear-search-btn"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors cursor-pointer"
                title="Clear search"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          {effectivePayrollRun && runStatusBadge && (
            <div
              data-testid="disbursements-payroll-run-status-badge"
              data-run-status={String(effectivePayrollRun.status).toUpperCase()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border shrink-0 self-start sm:self-auto ${runStatusBadge.badgeClass}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${runStatusBadge.dotClass}`}
                aria-hidden="true"
              />
              <span>Run #{effectivePayrollRun.id}:</span>
              <span>{String(effectivePayrollRun.status).toUpperCase()}</span>
            </div>
          )}
        </div>

        {/* Right: Transfer Status Filter Pills & Confirm Batch CTA */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold text-[#8a8880] uppercase tracking-wider mr-0.5 hidden sm:inline">
            Status:
          </span>

          {/* ALL */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('ALL')}
            data-testid="disbursements-filter-status-all"
            data-active={currentStatusFilter === 'ALL' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
              currentStatusFilter === 'ALL'
                ? 'bg-[#1d1c17] text-white shadow-xs'
                : 'bg-zinc-100 text-[#5f5e5e] hover:bg-zinc-200'
            }`}
          >
            <span>ALL</span>
            <span className="ml-1.5 text-[10px] opacity-80 font-mono">({statusCounts.all})</span>
          </button>

          {/* PENDING */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('PENDING')}
            data-testid="disbursements-filter-status-pending"
            data-active={currentStatusFilter === 'PENDING' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'PENDING'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>PENDING</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.pending})</span>
          </button>

          {/* SUCCESSFUL */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('SUCCESSFUL')}
            data-testid="disbursements-filter-status-successful"
            data-active={currentStatusFilter === 'SUCCESSFUL' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'SUCCESSFUL'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>SUCCESSFUL</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.successful})</span>
          </button>

          {/* FAILED */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('FAILED')}
            data-testid="disbursements-filter-status-failed"
            data-active={currentStatusFilter === 'FAILED' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'FAILED'
                ? 'bg-rose-700 text-white shadow-xs'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
            <span>FAILED</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.failed})</span>
          </button>

          {/* Confirm Batch Action (Updates PayrollRun -> PAID upon full confirmation) */}
          {canConfirmBatch && (
            <button
              type="button"
              onClick={handleConfirmBatch}
              disabled={isConfirmingBatch || activeLoading}
              data-testid="confirm-batch-disbursements-btn"
              title="Confirm pending disbursement batch and mark Payroll Run as PAID"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#ae001a] hover:bg-[#8e0015] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider shadow-xs transition-all duration-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm font-bold" aria-hidden="true">
                verified
              </span>
              <span>
                {isConfirmingBatch
                  ? 'CONFIRMING BATCH…'
                  : statusCounts.pending > 0
                    ? `CONFIRM BATCH (${statusCounts.pending})`
                    : 'MARK RUN PAID'}
              </span>
            </button>
          )}

          {/* Refresh Action */}
          {(onRefresh || activePropDisbursements === undefined) && (
            <button
              type="button"
              onClick={handleRefreshClick}
              data-testid="disbursements-grid-refresh-btn"
              title="Refresh bank disbursement logs"
              className="p-2 rounded-lg text-zinc-500 hover:text-[#ae001a] hover:bg-red-50 border border-zinc-200 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base font-bold" aria-hidden="true">
                refresh
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ── Feedback Notification Banner ──────────────────────────────────── */}
      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="disbursements-grid-feedback-banner"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-base text-emerald-600"
              aria-hidden="true"
            >
              verified
            </span>
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          data-testid="disbursements-grid-error-banner"
          className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-medium rounded-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-base text-red-600" aria-hidden="true">
            error
          </span>
          <span>{error}</span>
        </div>
      )}

      {/* ── Central Disbursement Transactions Data Table ──────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#faf8f5] text-[#5f5e5e] uppercase tracking-wider text-[11px] font-bold border-b border-[#e8e2d8]">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Collaborator
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Bank & Routing Reference
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Net Amount (net_total)
                </th>
                <th scope="col" className="px-4 py-3.5 text-center">
                  Status
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Settlement Log
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#f0ece4]" data-testid="payroll-disbursements-tbody">
              {activeLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`disb-loading-row-${idx}`} className="animate-pulse bg-white">
                    {Array.from({ length: 6 }).map((__, colIdx) => (
                      <td key={`disb-skel-${colIdx}`} className="px-4 py-4">
                        <div className="h-3.5 bg-zinc-200 rounded w-24" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-[#5f5e5e]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span
                        className="material-symbols-outlined text-4xl text-zinc-400"
                        aria-hidden="true"
                      >
                        account_balance
                      </span>
                      <p className="text-sm font-bold text-[#1d1c17]">
                        No bank disbursement records found
                      </p>
                      <p className="text-xs text-[#8a8880] max-w-md">
                        {currentSearch || currentStatusFilter !== 'ALL'
                          ? 'No collaborator transfers match your current search or status filter.'
                          : 'No individual bank disbursement transactions have been logged for this payroll run.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const badge = getDisbursementStatusBadgeTreatment(row.transferStatus);
                  const isSelected = selectedIdSet.has(row.rowId);
                  const isRowProcessing = processingRowId === row.rowId;
                  const hasVariance = Math.abs(row.variance) >= 0.005;

                  return (
                    <tr
                      key={row.rowId}
                      data-testid={`disbursement-row-${row.rowId}`}
                      data-selected={isSelected ? 'true' : 'false'}
                      onClick={() => onSelectDisbursement?.(row)}
                      className={`group transition-colors duration-150 cursor-pointer ${
                        isSelected ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-[#fcfaf7]'
                      }`}
                    >
                      {/* Column 1: Collaborator */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#1d1c17] text-white flex items-center justify-center shrink-0 shadow-2xs">
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              person
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div
                              className="font-bold text-[#1d1c17] truncate max-w-[180px] sm:max-w-[230px]"
                              data-testid={`disbursement-collaborator-${row.rowId}`}
                            >
                              {row.collaboratorName}
                            </div>
                            <div className="text-[10px] text-[#5f5e5e] font-mono flex items-center gap-1.5 flex-wrap">
                              {row.collaboratorId !== undefined && (
                                <span>Collab #{row.collaboratorId}</span>
                              )}
                              {row.collaboratorRole && (
                                <span className="text-zinc-500">• {row.collaboratorRole}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Bank Account & Routing Reference */}
                      <td
                        className="px-4 py-3.5"
                        data-testid={`disbursement-bank-ref-${row.rowId}`}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className="material-symbols-outlined text-base text-[#5f5e5e] mt-0.5 shrink-0"
                            aria-hidden="true"
                          >
                            account_balance
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#1d1c17] flex items-center gap-1.5 flex-wrap">
                              <span>{row.bankName}</span>
                              <span className="font-mono text-[11px] text-[#5f5e5e] bg-zinc-100 border border-zinc-200 px-1.5 py-0.2 rounded">
                                {row.maskedAccount}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#8a8880] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>ABA: {row.routingNumber}</span>
                              <span>•</span>
                              <span className="text-[#5f5e5e] font-semibold">
                                Ref: {row.bankReferenceCode}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 3: Net Amount (mapped to PayrollEntry.net_total) */}
                      <td
                        className="px-4 py-3.5 text-right font-mono whitespace-nowrap"
                        data-testid={`disbursement-net-amount-${row.rowId}`}
                      >
                        <div className="font-bold text-[#1d1c17] text-sm">
                          {formatCurrency(row.netAmount, currency)}
                        </div>
                        <div className="text-[10px] flex items-center justify-end gap-1 mt-0.5">
                          {row.payrollEntryId !== null && row.payrollEntryId !== undefined && (
                            <span className="text-zinc-400">Entry #{row.payrollEntryId}</span>
                          )}
                          {row.hasLinkedPayrollEntry ? (
                            hasVariance ? (
                              <span
                                data-testid={`disbursement-variance-${row.rowId}`}
                                className="text-amber-800 bg-amber-50 px-1 rounded font-bold"
                                title={`PayrollEntry net_total: ${formatCurrency(row.payrollEntryNetTotal, currency)}`}
                              >
                                Δ {row.variance > 0 ? '+' : ''}
                                {formatCurrency(row.variance, currency)}
                              </span>
                            ) : (
                              <span
                                data-testid={`disbursement-matched-${row.rowId}`}
                                className="text-emerald-700 font-semibold"
                              >
                                net_total Matched
                              </span>
                            )
                          ) : (
                            <span className="text-[#8a8880]">net_total</span>
                          )}
                        </div>
                      </td>

                      {/* Column 4: Color-Coded Transfer Status Badge (PENDING | SUCCESSFUL | FAILED) */}
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            data-testid={`disbursement-status-badge-${row.rowId}`}
                            data-status={badge.canonicalStatus}
                            data-badge-color={badge.colorName}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase shadow-2xs ${badge.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`}
                              aria-hidden="true"
                            />
                            <span
                              className={`material-symbols-outlined text-sm font-bold ${badge.iconClass}`}
                              aria-hidden="true"
                            >
                              {badge.icon}
                            </span>
                            <span>{badge.label}</span>
                          </span>
                          {row.transferStatus === 'FAILED' && row.rejectionReason && (
                            <span
                              className="text-[10px] text-rose-700 font-medium max-w-[180px] truncate"
                              title={row.rejectionReason}
                              data-testid={`disbursement-rejection-reason-${row.rowId}`}
                            >
                              {row.rejectionReason}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 5: Settlement / Delivery Timestamp */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {row.disbursedAt ? (
                          <div className="text-[11px] font-mono text-[#1d1c17]">
                            {formatPayrollTimestamp(row.disbursedAt)}
                          </div>
                        ) : row.transferStatus === 'FAILED' ? (
                          <span className="text-[11px] text-rose-700 font-semibold">
                            Returned / Rejected
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#8a8880] italic">
                            Awaiting bank clearance
                          </span>
                        )}
                      </td>

                      {/* Column 6: Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingRow(row);
                            }}
                            data-testid={`inspect-disbursement-btn-${row.rowId}`}
                            title="Inspect bank transfer and PayrollEntry details"
                            className="p-1.5 rounded-lg text-zinc-600 hover:text-[#ae001a] hover:bg-red-50 border border-zinc-200 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              visibility
                            </span>
                          </button>

                          {row.transferStatus === 'PENDING' && (
                            <button
                              type="button"
                              onClick={(e) => void handleRowStatusUpdate(row, 'SUCCESSFUL', e)}
                              disabled={isRowProcessing || isConfirmingBatch}
                              data-testid={`confirm-transfer-btn-${row.rowId}`}
                              title="Confirm transfer as SUCCESSFUL"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                verified
                              </span>
                              <span>{isRowProcessing ? 'Saving…' : 'Confirm'}</span>
                            </button>
                          )}

                          {row.transferStatus === 'FAILED' && (
                            <button
                              type="button"
                              onClick={(e) => void handleRowStatusUpdate(row, 'PENDING', e)}
                              disabled={isRowProcessing || isConfirmingBatch}
                              data-testid={`retry-transfer-btn-${row.rowId}`}
                              title="Re-queue failed ACH transfer as PENDING"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                replay
                              </span>
                              <span>{isRowProcessing ? 'Retrying…' : 'Retry'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Summary Footer Row */}
            {!activeLoading && visibleRows.length > 0 && (
              <tfoot className="bg-[#faf8f5] border-t border-[#e8e2d8] font-bold text-[#1d1c17]">
                <tr>
                  <td className="px-4 py-3 text-[11px] uppercase tracking-wider text-[#5f5e5e]">
                    Visible Transfers: {visibleRows.length}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-[#5f5e5e]">
                    <span className="text-emerald-700">{visibleTotals.successful} Successful</span>
                    <span className="mx-1.5 text-zinc-400">•</span>
                    <span className="text-amber-700">{visibleTotals.pending} Pending</span>
                    <span className="mx-1.5 text-zinc-400">•</span>
                    <span className="text-rose-700">{visibleTotals.failed} Failed</span>
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono text-sm text-[#1d1c17]"
                    data-testid="disbursements-footer-net-total"
                  >
                    {formatCurrency(visibleTotals.totalDisbursedNet, currency)}
                  </td>
                  <td colSpan={3} className="px-4 py-3 text-right text-[11px] text-[#5f5e5e]">
                    Mapped PayrollEntry net_total:{' '}
                    <span className="font-mono font-bold text-[#1d1c17]">
                      {formatCurrency(visibleTotals.totalEntryNet, currency)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ── Transaction Detail Inspector Modal ───────────────────────────── */}
      {inspectingRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Disbursement details for ${inspectingRow.collaboratorName}`}
          data-testid="disbursement-inspector-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setInspectingRow(null)}
        >
          <div
            className="bg-white border border-[#e8e2d8] rounded-xl shadow-2xl max-w-lg w-full p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e8e2d8] pb-3">
              <div>
                <h3 className="text-base font-black text-[#1d1c17] uppercase tracking-tight">
                  Disbursement Transaction Audit
                </h3>
                <p className="text-xs text-[#5f5e5e] mt-0.5">
                  {inspectingRow.collaboratorName} • Ref {inspectingRow.bankReferenceCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingRow(null)}
                aria-label="Close inspector"
                data-testid="close-disbursement-inspector-btn"
                className="p-1 rounded-lg text-zinc-500 hover:text-[#ae001a] hover:bg-red-50 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#faf8f5] p-3 rounded-lg border border-[#e8e2d8]">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880]">
                  Bank & Account
                </dt>
                <dd className="font-bold text-[#1d1c17] mt-1">
                  {inspectingRow.bankName} ({inspectingRow.maskedAccount})
                </dd>
              </div>
              <div className="bg-[#faf8f5] p-3 rounded-lg border border-[#e8e2d8]">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880]">
                  ABA Routing Number
                </dt>
                <dd className="font-mono font-bold text-[#1d1c17] mt-1">
                  {inspectingRow.routingNumber}
                </dd>
              </div>
              <div className="bg-[#faf8f5] p-3 rounded-lg border border-[#e8e2d8]">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880]">
                  Transfer Net Amount
                </dt>
                <dd className="font-mono font-black text-sm text-[#1d1c17] mt-1">
                  {formatCurrency(inspectingRow.netAmount, currency)}
                </dd>
              </div>
              <div className="bg-[#faf8f5] p-3 rounded-lg border border-[#e8e2d8]">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880]">
                  PayrollEntry net_total
                </dt>
                <dd className="font-mono font-black text-sm text-emerald-700 mt-1">
                  {formatCurrency(inspectingRow.payrollEntryNetTotal, currency)}
                </dd>
              </div>
            </dl>

            {inspectingRow.rejectionReason && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                <span className="font-bold uppercase tracking-wider text-[10px] block">
                  ACH Rejection Reason
                </span>
                <p className="mt-0.5 font-medium">{inspectingRow.rejectionReason}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e8e2d8]">
              <button
                type="button"
                onClick={() => setInspectingRow(null)}
                className="px-4 py-2 rounded-lg border border-[#e8e2d8] text-xs font-bold uppercase tracking-wider text-[#5f5e5e] hover:bg-zinc-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

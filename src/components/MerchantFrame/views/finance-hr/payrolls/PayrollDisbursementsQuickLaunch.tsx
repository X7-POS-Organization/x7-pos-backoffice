import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  PayrollDisbursement,
  PayrollDisbursementsQuickLaunchProps,
  PayrollEntry,
} from './types';
import {
  classifyPayrollDisbursementStatus,
  downloadDisbursementsAchBatchFile,
  downloadDisbursementsBankReportCsv,
  formatCurrency,
  normalizePayrollDisbursementRecord,
  retryFailedDisbursements,
  toCanonicalTransferStatus,
  transmitDisbursementsAchBatch,
} from './payroll-entries-helpers';

export type * from './types';

export const PayrollDisbursementsQuickLaunch: React.FC<PayrollDisbursementsQuickLaunchProps> = ({
  disbursements: propDisbursements,
  transfers: propTransfers,
  payments: propPayments,
  dataset: propDataset,
  payrollEntries = [],
  entries = [],
  payrollRunId,
  payrollRunStatus,
  selectedRowIds = [],
  selectedDisbursements,
  onTransmitAchBatch,
  onRetryFailedTransfers,
  onExportBankReport,
  onDisbursementsChange,
  isLoading = false,
  achFilename,
  exportFilename,
  currency = 'USD',
  isPersistent = true,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeAction, setActiveAction] = useState<'transmit' | 'retry' | 'export' | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const activeDisbursements: PayrollDisbursement[] = useMemo(() => {
    const raw = propDisbursements ?? propTransfers ?? propPayments ?? propDataset ?? [];
    return raw.map(normalizePayrollDisbursementRecord);
  }, [propDisbursements, propTransfers, propPayments, propDataset]);

  const activeEntries: PayrollEntry[] = useMemo(() => {
    return payrollEntries.length > 0 ? payrollEntries : entries;
  }, [payrollEntries, entries]);

  const effectiveSelectedIds: (string | number)[] = useMemo(() => {
    if (selectedDisbursements !== undefined) {
      return selectedDisbursements.map((d) => d.id);
    }
    return selectedRowIds;
  }, [selectedDisbursements, selectedRowIds]);

  const hasSelection = effectiveSelectedIds.length > 0;

  const activeNonCancelledCount = useMemo(() => {
    return activeDisbursements.filter(
      (d) => !d.deleted_at && classifyPayrollDisbursementStatus(d.status) !== 'CANCELLED',
    ).length;
  }, [activeDisbursements]);

  const failedInScopeCount = useMemo(() => {
    const selectedSet = hasSelection ? new Set(effectiveSelectedIds.map(String)) : null;
    return activeDisbursements.filter((d) => {
      if (d.deleted_at || classifyPayrollDisbursementStatus(d.status) === 'CANCELLED') {
        return false;
      }
      if (selectedSet && !selectedSet.has(String(d.id))) return false;
      return toCanonicalTransferStatus(d.status) === 'FAILED';
    }).length;
  }, [activeDisbursements, hasSelection, effectiveSelectedIds]);

  const showFeedback = (
    message: string,
    type: 'success' | 'warning' | 'error' = 'success',
  ) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ type, message });
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  };

  const normalizedRunStatus = useMemo(() => {
    if (!payrollRunStatus) return undefined;
    const normalized = String(payrollRunStatus).toUpperCase().trim();
    return normalized.length > 0 ? normalized : undefined;
  }, [payrollRunStatus]);

  const isRunEligibleForAch =
    normalizedRunStatus === undefined || normalizedRunStatus === 'APPROVED';

  // ── Action 1: [ TRANSMIT ACH BATCH ] ──────────────────────────────────────
  const handleTransmitAchBatch = async () => {
    if (isProcessing || isLoading || activeNonCancelledCount === 0 || !isRunEligibleForAch) return;

    setIsProcessing(true);
    setActiveAction('transmit');
    try {
      const result = transmitDisbursementsAchBatch(activeDisbursements, {
        payrollRunId,
        selectedIds: hasSelection ? effectiveSelectedIds : undefined,
        filename: achFilename,
      });

      if (result.transmittedCount === 0) {
        showFeedback(
          'No eligible transfers available for ACH transmission. Retry failed transfers first.',
          'warning',
        );
        return;
      }

      if (onTransmitAchBatch) {
        await onTransmitAchBatch(result);
      } else {
        downloadDisbursementsAchBatchFile(result.transmittedDisbursements, result.filename, {
          payrollRunId,
          batchId: result.batchId,
        });
      }

      onDisbursementsChange?.(result.updatedDisbursements);

      showFeedback(
        `Transmitted ACH batch ${result.batchId} (${result.transmittedCount} ${
          result.transmittedCount === 1 ? 'transfer' : 'transfers'
        } • ${formatCurrency(result.totalAmount, currency)}).`,
        'success',
      );
    } catch (err) {
      console.error('Failed to transmit ACH batch:', err);
      const detail = err instanceof Error && err.message.trim() ? err.message.trim() : null;
      showFeedback(
        detail
          ? `Failed to transmit ACH batch file: ${detail}`
          : 'Failed to transmit ACH batch file to bank clearinghouse.',
        'error',
      );
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  // ── Action 2: [ RETRY FAILED TRANSFERS ] ──────────────────────────────────
  const handleRetryFailedTransfers = async () => {
    if (isProcessing || isLoading || failedInScopeCount === 0) return;

    setIsProcessing(true);
    setActiveAction('retry');
    try {
      const result = retryFailedDisbursements(
        activeDisbursements,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      if (result.retriedCount === 0) {
        showFeedback('No failed or rejected ACH transfers found to retry.', 'warning');
        return;
      }

      if (onRetryFailedTransfers) {
        await onRetryFailedTransfers(result.retriedDisbursements, result.updatedDisbursements);
      }

      onDisbursementsChange?.(result.updatedDisbursements);

      showFeedback(
        `Re-queued ${result.retriedCount} failed ${
          result.retriedCount === 1 ? 'transfer' : 'transfers'
        } (${formatCurrency(result.retriedAmount, currency)}) as PENDING for retry.`,
        'success',
      );
    } catch (err) {
      console.error('Failed to retry failed ACH transfers:', err);
      showFeedback('Failed to re-queue failed transfers for banking retry.', 'error');
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  // ── Action 3: [ EXPORT BANK REPORT ] ──────────────────────────────────────
  const handleExportBankReport = () => {
    if (isProcessing || isLoading || activeNonCancelledCount === 0) return;

    setIsProcessing(true);
    setActiveAction('export');
    try {
      const targetDisbursements = hasSelection
        ? activeDisbursements.filter((d) =>
            effectiveSelectedIds.map(String).includes(String(d.id)),
          )
        : activeDisbursements;

      const filename =
        exportFilename ||
        `payroll_bank_disbursements_report_${new Date().toISOString().slice(0, 10)}.csv`;

      const csvContent = downloadDisbursementsBankReportCsv(
        targetDisbursements,
        activeEntries,
        filename,
      );

      onExportBankReport?.(csvContent);

      showFeedback(
        `Exported Bank Report (${filename}) for ${targetDisbursements.length} ${
          targetDisbursements.length === 1 ? 'transfer' : 'transfers'
        }.`,
        'success',
      );
    } catch (err) {
      console.error('Failed to export bank disbursement report:', err);
      showFeedback('Failed to generate bank disbursement report export.', 'error');
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  const busy = isLoading || isProcessing;

  // Acceptance Criteria: Quick launch bar is securely positioned above the NavHub footer
  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Payroll Bank Disbursements Quick Launch Bar"
      data-testid="payroll-disbursements-quick-launch"
      data-persistent={isPersistent ? 'true' : 'false'}
      className={`${positionClass} w-full font-['Poppins',sans-serif] flex flex-col gap-2 ${className}`}
    >
      {/* ── Persistent Banking Actions Quick Launch Bar ───────────────────── */}
      <div className="bg-[#1d1c17] text-white border-t-2 border-[#ae001a] sm:border sm:border-zinc-800 p-3.5 sm:px-5 sm:py-3 rounded-xl shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-3.5 transition-all duration-200">
        {/* Left Section: Identity, Target Scope & Live Feedback */}
        <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-start flex-wrap">
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="material-symbols-outlined text-lg text-[#ae001a]"
              aria-hidden="true"
            >
              bolt
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-zinc-300">
              Banking Operations Quick Launch
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-700 hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-2 flex-wrap">
            <span
              data-testid="disbursements-quick-launch-scope-badge"
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                hasSelection
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {hasSelection
                ? `${effectiveSelectedIds.length} Selected`
                : `${activeNonCancelledCount} ${
                    activeNonCancelledCount === 1 ? 'Transfer' : 'Transfers'
                  }`}
            </span>

            {failedInScopeCount > 0 && (
              <span
                data-testid="disbursements-quick-launch-failed-badge"
                className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/40"
              >
                {failedInScopeCount} Failed
              </span>
            )}

            {feedback && (
              <span
                data-testid="disbursements-quick-launch-feedback"
                role="status"
                aria-live="polite"
                className={`text-[11px] font-semibold truncate max-w-md ${
                  feedback.type === 'error'
                    ? 'text-rose-400'
                    : feedback.type === 'warning'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {feedback.message}
              </span>
            )}
          </div>
        </div>

        {/* Right Section: 3 Banking Operations Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end w-full lg:w-auto">
          {/* Action 1: [ TRANSMIT ACH BATCH ] */}
          <button
            type="button"
            onClick={() => void handleTransmitAchBatch()}
            disabled={busy || activeNonCancelledCount === 0 || !isRunEligibleForAch}
            data-testid="quick-action-transmit-ach-batch"
            title={
              !isRunEligibleForAch && normalizedRunStatus
                ? `ACH transmission requires an APPROVED payroll run (current status: ${normalizedRunStatus})`
                : 'Transmit NACHA / ACH direct deposit batch file to the bank'
            }
            className="group px-3.5 py-2 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] disabled:hover:bg-zinc-800 disabled:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-red-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className={`material-symbols-outlined text-base ${
                activeAction === 'transmit' ? 'animate-pulse' : 'group-hover:translate-x-0.5'
              } transition-transform duration-200`}
              aria-hidden="true"
            >
              send_to_mobile
            </span>
            <span>
              {activeAction === 'transmit' ? 'TRANSMITTING…' : 'TRANSMIT ACH BATCH'}
            </span>
          </button>

          {/* Action 2: [ RETRY FAILED TRANSFERS ] */}
          <button
            type="button"
            onClick={() => void handleRetryFailedTransfers()}
            disabled={busy || failedInScopeCount === 0}
            data-testid="quick-action-retry-failed-transfers"
            title="Re-queue failed or rejected ACH payments as PENDING for retry"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-amber-700 text-zinc-100 hover:text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-amber-600 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            <span
              className={`material-symbols-outlined text-base text-amber-400 group-hover:text-white ${
                activeAction === 'retry' ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            >
              replay
            </span>
            <span>
              {activeAction === 'retry'
                ? 'RETRYING…'
                : failedInScopeCount > 0
                  ? `RETRY FAILED TRANSFERS (${failedInScopeCount})`
                  : 'RETRY FAILED TRANSFERS'}
            </span>
          </button>

          {/* Action 3: [ EXPORT BANK REPORT ] */}
          <button
            type="button"
            onClick={handleExportBankReport}
            disabled={busy || activeNonCancelledCount === 0}
            data-testid="quick-action-export-bank-report"
            title="Download bank disbursement report and payment receipts summary as CSV"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-emerald-700 text-zinc-100 hover:text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-emerald-600 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            <span
              className="material-symbols-outlined text-base text-emerald-400 group-hover:text-white"
              aria-hidden="true"
            >
              download
            </span>
            <span>
              {activeAction === 'export' ? 'EXPORTING…' : 'EXPORT BANK REPORT'}
            </span>
          </button>

          {children}
        </div>
      </div>
    </aside>
  );
};

import React, { useState } from 'react';
import type {
  PayrollEntry,
  PayrollTimeLogEntry,
  PayrollTimeSyncQuickLaunchProps,
} from './types';
import {
  clearUnpaidTimeLogs,
  convertTimeLogsToPayrollEntries,
  downloadTimeAuditCsv,
} from './payroll-entries-helpers';

export type * from './types';

export const PayrollTimeSyncQuickLaunch: React.FC<PayrollTimeSyncQuickLaunchProps> = ({
  timeLogs: propTimeLogs,
  timeEntries: propTimeEntries,
  dataset: propDataset,
  selectedRowIds = [],
  selectedLogs,
  payrollEntries = [],
  entries = [],
  defaultHourlyRate = 25,
  overtimeMultiplier = 1.5,
  doubleOvertimeMultiplier = 2.0,
  onConvertHoursToPay,
  onEntriesChange,
  onTimeLogsChange,
  onExportTimeAudit,
  onClearUnpaidLogs,
  isLoading = false,
  exportFilename,
  className = '',
  isPersistent = true,
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isFeedbackError, setIsFeedbackError] = useState(false);

  // Active time logs dataset
  const activeLogs: PayrollTimeLogEntry[] = propTimeLogs ?? propTimeEntries ?? propDataset ?? [];
  const activeEntries: PayrollEntry[] = payrollEntries.length > 0 ? payrollEntries : entries;

  // Selected row IDs
  const effectiveSelectedIds: (string | number)[] =
    selectedLogs !== undefined
      ? selectedLogs.map((l) => l.id)
      : selectedRowIds;

  const hasSelection = effectiveSelectedIds.length > 0;

  const showFeedback = (msg: string, isError = false) => {
    setIsFeedbackError(isError);
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), isError ? 5000 : 3500);
  };

  // ── [ CONVERT HOURS TO PAY ] Action ────────────────────────────────────────
  const handleConvertHours = async () => {
    setIsProcessing(true);
    try {
      const { updatedEntries, updatedLogs, convertedCount } = convertTimeLogsToPayrollEntries(
        activeEntries,
        activeLogs,
        {
          defaultHourlyRate,
          overtimeMultiplier,
          doubleOvertimeMultiplier,
          selectedLogIds: hasSelection ? effectiveSelectedIds : undefined,
        },
      );

      if (onConvertHoursToPay) {
        await onConvertHoursToPay(updatedEntries, updatedLogs);
      }
      onEntriesChange?.(updatedEntries);
      onTimeLogsChange?.(updatedLogs);

      if (convertedCount === 0) {
        showFeedback(
          'No closed time logs with hours to convert. Clock out open shifts or override hours first.',
        );
      } else {
        showFeedback(
          `Converted ${convertedCount} ${
            convertedCount === 1 ? 'time log' : 'time logs'
          } into base and overtime compensation.`,
        );
      }
    } catch (err) {
      console.error('Failed to convert hours to pay:', err);
      showFeedback(
        err instanceof Error ? err.message : 'Failed to convert hours into pay amounts.',
        true,
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // ── [ EXPORT TIME AUDIT ] Action ──────────────────────────────────────────
  const handleExportAudit = () => {
    setIsProcessing(true);
    try {
      const targetLogs: PayrollTimeLogEntry[] =
        hasSelection && selectedLogs !== undefined
          ? selectedLogs
          : hasSelection
          ? activeLogs.filter((log) => effectiveSelectedIds.includes(log.id))
          : activeLogs;

      const filename =
        exportFilename ||
        `time_entries_audit_${new Date().toISOString().slice(0, 10)}.csv`;

      const csvContent = downloadTimeAuditCsv(targetLogs, filename);
      onExportTimeAudit?.(csvContent);

      showFeedback(`Exported ${targetLogs.length} time audit logs to ${filename}.`);
    } catch (err) {
      console.error('Failed to export time audit:', err);
      showFeedback('Failed to generate time audit export.');
    } finally {
      setIsProcessing(false);
    }
  };

  // ── [ CLEAR UNPAID LOGS ] Action ──────────────────────────────────────────
  const handleClearUnpaid = async () => {
    setIsProcessing(true);
    try {
      const { remainingLogs, clearedLogs } = clearUnpaidTimeLogs(
        activeLogs,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      if (onClearUnpaidLogs) {
        await onClearUnpaidLogs(remainingLogs, clearedLogs);
      }
      onTimeLogsChange?.(remainingLogs);

      showFeedback(
        `Cleared ${clearedLogs.length} ${
          clearedLogs.length === 1 ? 'unpaid log' : 'unpaid logs'
        }.`,
      );
    } catch (err) {
      console.error('Failed to clear unpaid logs:', err);
      showFeedback(
        err instanceof Error ? err.message : 'Failed to clear unpaid time logs.',
        true,
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const busy = isLoading || isProcessing;

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Time To Payroll Quick Launch Bar"
      data-testid="payroll-time-sync-quick-launch"
      className={`${positionClass} w-full font-['Poppins',sans-serif] ${className}`}
    >
      <div className="bg-[#1d1c17] text-white border-t-2 border-[#ae001a] sm:border sm:border-zinc-800 p-3.5 sm:px-5 sm:py-3 rounded-xl shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3.5 transition-all duration-200">
        {/* Left Section: Target Scope & Quick Launch Identity */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-lg text-[#ae001a]"
              aria-hidden="true"
            >
              bolt
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-zinc-300">
              Time Conversion Actions
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-700 hidden sm:block" aria-hidden="true" />

          {/* Operational Scope Indicator */}
          <div className="flex items-center gap-2">
            <span
              data-testid="quick-launch-scope-badge"
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                hasSelection
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {hasSelection
                ? `${effectiveSelectedIds.length} Selected`
                : `${activeLogs.length} Time Logs`}
            </span>

            {feedbackMessage && (
              <span
                data-testid="quick-launch-feedback-msg"
                role="status"
                aria-live="polite"
                className={`text-[11px] font-semibold animate-in fade-in duration-200 truncate max-w-xs ${
                  isFeedbackError ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {feedbackMessage}
              </span>
            )}
          </div>
        </div>

        {/* Right Section: 3 Primary Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end w-full md:w-auto">
          {/* Action 1: [ CONVERT HOURS TO PAY ] */}
          <button
            type="button"
            onClick={handleConvertHours}
            disabled={busy || activeLogs.length === 0}
            data-testid="quick-action-convert-hours"
            title="Batch-convert attendance hours into base pay and overtime pay amounts"
            className="group px-3.5 py-2 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] disabled:hover:bg-zinc-800 disabled:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-red-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className={`material-symbols-outlined text-[16px] text-white transition-transform duration-200 ${
                busy ? 'animate-spin' : 'group-hover:scale-110'
              }`}
              aria-hidden="true"
            >
              payments
            </span>
            <span>CONVERT HOURS TO PAY</span>
          </button>

          {/* Action 2: [ EXPORT TIME AUDIT ] */}
          <button
            type="button"
            onClick={handleExportAudit}
            disabled={busy || activeLogs.length === 0}
            data-testid="quick-action-export-audit"
            title="Export all imported time entries and audit adjustments to CSV"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              download
            </span>
            <span>EXPORT TIME AUDIT</span>
          </button>

          {/* Action 3: [ CLEAR UNPAID LOGS ] */}
          <button
            type="button"
            onClick={handleClearUnpaid}
            disabled={busy || activeLogs.length === 0}
            data-testid="quick-action-clear-unpaid"
            title="Clear pending or unpaid attendance time logs"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-rose-900 disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-rose-700 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-rose-200 transition-colors duration-200"
              aria-hidden="true"
            >
              delete_sweep
            </span>
            <span>CLEAR UNPAID LOGS</span>
          </button>

          {/* Custom actions slot */}
          {children}
        </div>
      </div>
    </aside>
  );
};

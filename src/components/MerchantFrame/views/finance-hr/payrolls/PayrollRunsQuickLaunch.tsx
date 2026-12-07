import React, { useState } from 'react';
import type { PayrollRun, PayrollRunsQuickLaunchProps } from './types';
import {
  batchApprovePayrollRuns,
  batchCalculatePayrollRuns,
  batchDisbursePayrollRuns,
  downloadBankAchFile,
} from './payroll-entries-helpers';

export const PayrollRunsQuickLaunch: React.FC<PayrollRunsQuickLaunchProps> = ({
  runs = [],
  dataset,
  selectedRowIds = [],
  selectedRuns,
  onProcessCalculations,
  onApproveSelectedRuns,
  onDisbursePayments,
  onExportBankAchFile,
  onRunsChange,
  isLoading = false,
  exportFilename,
  className = '',
  isPersistent = true,
  children,
}) => {
  const activeRuns: PayrollRun[] = runs.length > 0 ? runs : dataset ?? [];
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Determine effective selected IDs from props
  const effectiveSelectedIds: (string | number)[] =
    selectedRuns !== undefined
      ? selectedRuns.map((r) => r.id)
      : selectedRowIds;

  const hasSelection = effectiveSelectedIds.length > 0;

  // ── [ PROCESS CALCULATIONS ] Action (Icon: memory) ─────────────────────────
  const handleProcessCalculations = async () => {
    setIsProcessing(true);
    try {
      const { updatedRuns, calculatedRuns } = batchCalculatePayrollRuns(
        activeRuns,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      if (calculatedRuns.length > 0) {
        if (onProcessCalculations) {
          await onProcessCalculations(calculatedRuns);
        }
        onRunsChange?.(updatedRuns);
      }

      const count = calculatedRuns.length;
      setFeedbackMessage(
        count > 0
          ? `Processed calculations for ${count} ${count === 1 ? 'cycle' : 'cycles'}.`
          : 'No cycles pending calculation.',
      );
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (err) {
      console.error('Failed to process payroll calculations:', err);
      setFeedbackMessage('Failed to execute batch calculations.');
      setTimeout(() => setFeedbackMessage(null), 3500);
    } finally {
      setIsProcessing(false);
    }
  };

  // ── [ APPROVE SELECTED RUNS ] Action (Icon: task_alt) ──────────────────────
  // Acceptance Criteria: Executing [ APPROVE SELECTED RUNS ] updates status to APPROVED and records timestamp.
  const handleApproveSelectedRuns = async () => {
    setIsProcessing(true);
    try {
      const { updatedRuns, approvedRuns } = batchApprovePayrollRuns(
        activeRuns,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      if (approvedRuns.length > 0) {
        if (onApproveSelectedRuns) {
          await onApproveSelectedRuns(approvedRuns);
        }
        onRunsChange?.(updatedRuns);
      }

      const count = approvedRuns.length;
      setFeedbackMessage(
        count > 0
          ? `Approved ${count} payroll ${count === 1 ? 'cycle' : 'cycles'} with official timestamp.`
          : 'No cycles eligible for approval.',
      );
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (err) {
      console.error('Failed to approve payroll runs:', err);
      setFeedbackMessage('Failed to record approvals.');
      setTimeout(() => setFeedbackMessage(null), 3500);
    } finally {
      setIsProcessing(false);
    }
  };

  // ── [ DISBURSE PAYMENTS ] Action (Icon: account_balance_wallet) ────────────
  const handleDisbursePayments = async () => {
    setIsProcessing(true);
    try {
      const { updatedRuns, disbursedRuns } = batchDisbursePayrollRuns(
        activeRuns,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      if (disbursedRuns.length > 0) {
        if (onDisbursePayments) {
          await onDisbursePayments(disbursedRuns);
        }
        onRunsChange?.(updatedRuns);
      }

      const count = disbursedRuns.length;
      setFeedbackMessage(
        count > 0
          ? `Disbursed payments for ${count} ${count === 1 ? 'cycle' : 'cycles'}.`
          : 'No approved cycles ready for disbursement.',
      );
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (err) {
      console.error('Failed to disburse payments:', err);
      setFeedbackMessage('Failed to execute payout disbursements.');
      setTimeout(() => setFeedbackMessage(null), 3500);
    } finally {
      setIsProcessing(false);
    }
  };

  // ── [ EXPORT BANK ACH FILE ] Action (Icon: file_upload) ───────────────────
  const handleExportAch = () => {
    setIsProcessing(true);
    try {
      const targetRuns = hasSelection
        ? activeRuns.filter((r) => effectiveSelectedIds.includes(r.id))
        : activeRuns;

      const filename =
        exportFilename ||
        `payroll_ach_${new Date().toISOString().slice(0, 10)}.ach`;

      const achContent = downloadBankAchFile(targetRuns, filename);
      onExportBankAchFile?.(achContent);

      setFeedbackMessage(
        `Generated NACHA ACH file for ${targetRuns.length} ${
          targetRuns.length === 1 ? 'cycle' : 'cycles'
        }.`,
      );
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export bank ACH file:', err);
      setFeedbackMessage('Failed to generate bank ACH file.');
      setTimeout(() => setFeedbackMessage(null), 3500);
    } finally {
      setIsProcessing(false);
    }
  };

  const busy = isLoading || isProcessing;

  // Persistence: Positioned directly above the fixed NavHub footer
  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Payroll Runs Quick Launch Bar"
      data-testid="payroll-runs-quick-launch"
      className={`${positionClass} w-full font-['Poppins',sans-serif] ${className}`}
    >
      <div className="bg-[#1d1c17] text-white border-t-2 border-[#ae001a] sm:border sm:border-zinc-800 p-3.5 sm:px-5 sm:py-3 rounded-xl shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3.5 transition-all duration-200">
        {/* Left Info: Target Scope & Quick Launch Identity */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-lg text-[#ae001a]"
              aria-hidden="true"
            >
              bolt
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-zinc-300">
              Executive Controls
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
                : `${activeRuns.length} Cycles`}
            </span>

            {feedbackMessage && (
              <span
                data-testid="quick-launch-feedback-msg"
                role="status"
                aria-live="polite"
                className="text-[11px] font-semibold text-emerald-400 animate-in fade-in duration-200 truncate max-w-xs"
              >
                {feedbackMessage}
              </span>
            )}
          </div>
        </div>

        {/* Right Actions: 4 Primary Operational Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end w-full md:w-auto">
          {/* Button 1: [ PROCESS CALCULATIONS ] (Icon: memory) */}
          <button
            type="button"
            onClick={handleProcessCalculations}
            disabled={busy || activeRuns.length === 0}
            data-testid="quick-action-process-calculations"
            title="Batch calculate compensation totals for payroll cycles"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className={`material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200 ${
                busy ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            >
              memory
            </span>
            <span>PROCESS CALCULATIONS</span>
          </button>

          {/* Button 2: [ APPROVE SELECTED RUNS ] (Icon: task_alt) */}
          {/* Acceptance Criteria: Executing [ APPROVE SELECTED RUNS ] updates status to APPROVED and records timestamp */}
          <button
            type="button"
            onClick={handleApproveSelectedRuns}
            disabled={busy || activeRuns.length === 0}
            data-testid="quick-action-approve-runs"
            title="Approve cycles and record official disbursement authorization timestamp"
            className="group px-3.5 py-2 bg-purple-700 hover:bg-purple-800 disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-purple-600 hover:border-purple-500 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-purple-200 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              task_alt
            </span>
            <span>APPROVE SELECTED RUNS</span>
          </button>

          {/* Button 3: [ DISBURSE PAYMENTS ] (Icon: account_balance_wallet) */}
          <button
            type="button"
            onClick={handleDisbursePayments}
            disabled={busy || activeRuns.length === 0}
            data-testid="quick-action-disburse-payments"
            title="Authorize and execute disbursement for approved cycles"
            className="group px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-emerald-600 hover:border-emerald-500 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-emerald-200 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              account_balance_wallet
            </span>
            <span>DISBURSE PAYMENTS</span>
          </button>

          {/* Button 4: [ EXPORT BANK ACH FILE ] (Icon: file_upload) */}
          <button
            type="button"
            onClick={handleExportAch}
            disabled={busy || activeRuns.length === 0}
            data-testid="quick-action-export-ach"
            title="Export NACHA ACH file for electronic bank transfers"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              file_upload
            </span>
            <span>EXPORT BANK ACH FILE</span>
          </button>

          {/* Optional custom slot */}
          {children}
        </div>
      </div>
    </aside>
  );
};


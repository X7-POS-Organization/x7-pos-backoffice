import React, { useState } from 'react';
import type {
  PayrollTaxDetail,
  PayrollTaxDetailQuickLaunchProps,
  TaxComplianceVerificationResult,
} from './types';
import {
  downloadTaxFilingReportCsv,
  recalculateTaxDetails,
  verifyTaxCompliance,
} from './payroll-entries-helpers';

export type * from './types';

export const PayrollTaxDetailQuickLaunch: React.FC<PayrollTaxDetailQuickLaunchProps> = ({
  taxDetails: propTaxDetails,
  dataset,
  taxes,
  selectedRowIds = [],
  selectedTaxDetails,
  onRecalculateTaxes,
  onExportTaxFilingReport,
  onVerifyCompliance,
  onTaxRulesConfig,
  onTaxDetailsChange,
  isLoading = false,
  canRecalculateWhenEmpty = false,
  exportFilename,
  className = '',
  isPersistent = true,
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Normalize active tax dataset across prop aliases
  const activeTaxes: PayrollTaxDetail[] = propTaxDetails ?? dataset ?? taxes ?? [];

  // Determine effective selected IDs
  const effectiveSelectedIds: (string | number)[] =
    selectedTaxDetails !== undefined
      ? selectedTaxDetails.map((t) => t.id)
      : selectedRowIds;

  const hasSelection = effectiveSelectedIds.length > 0;
  const targetCount = hasSelection ? effectiveSelectedIds.length : activeTaxes.length;

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  // ── 1. [ RE-CALCULATE TAXES ] Action (Icon: rule) ─────────────────────────
  const handleRecalculate = async () => {
    setIsProcessing(true);
    try {
      const recalculated = recalculateTaxDetails(
        activeTaxes,
        hasSelection ? effectiveSelectedIds : undefined,
      );

      const maybePromise = onRecalculateTaxes?.(recalculated);
      if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
        await maybePromise;
      }
      onTaxDetailsChange?.(recalculated);

      if (targetCount > 0) {
        showFeedback(
          `Recalculated statutory tax withholdings for ${targetCount} ${
            targetCount === 1 ? 'record' : 'records'
          }.`,
        );
      } else {
        showFeedback('Generated statutory tax withholdings from active tax rules.');
      }
    } catch (err) {
      console.error('Failed to recalculate tax withholdings:', err);
      showFeedback(
        err instanceof Error ? err.message : 'Failed to recalculate tax withholdings.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // ── 2. [ EXPORT TAX FILING REPORT ] Action (Icon: file_download) ──────────
  const handleExport = () => {
    setIsProcessing(true);
    try {
      const targetTaxes: PayrollTaxDetail[] =
        hasSelection && selectedTaxDetails !== undefined
          ? selectedTaxDetails
          : hasSelection
          ? activeTaxes.filter((t) => effectiveSelectedIds.includes(t.id))
          : activeTaxes;

      const filename =
        exportFilename ||
        `payroll_tax_filing_report_${new Date().toISOString().slice(0, 10)}.csv`;

      const csvContent = downloadTaxFilingReportCsv(targetTaxes, filename);
      onExportTaxFilingReport?.(csvContent);

      showFeedback(
        `Exported tax filing report with ${targetTaxes.length} tax records to ${filename}.`,
      );
    } catch (err) {
      console.error('Failed to export tax filing report:', err);
      showFeedback('Failed to generate tax filing report export.');
    } finally {
      setIsProcessing(false);
    }
  };

  // ── 3. [ VERIFY COMPLIANCE ] Action (Icon: verified) ──────────────────────
  const handleVerifyCompliance = () => {
    setIsProcessing(true);
    try {
      const targetTaxes: PayrollTaxDetail[] =
        hasSelection && selectedTaxDetails !== undefined
          ? selectedTaxDetails
          : hasSelection
          ? activeTaxes.filter((t) => effectiveSelectedIds.includes(t.id))
          : activeTaxes;

      const result: TaxComplianceVerificationResult = verifyTaxCompliance(targetTaxes);
      onVerifyCompliance?.(result);

      if (result.compliant) {
        showFeedback(
          `Fiscal compliance verified: all ${result.compliantCount} tax rules are compliant.`,
        );
      } else {
        showFeedback(
          `Compliance audit alert: ${result.nonCompliantCount} non-compliant tax rules detected.`,
        );
      }
    } catch (err) {
      console.error('Failed to verify tax compliance:', err);
      showFeedback('Failed to run tax compliance verification audit.');
    } finally {
      setIsProcessing(false);
    }
  };

  // ── 4. [ TAX RULES CONFIG ] Action (Icon: settings) ───────────────────────
  const handleTaxRulesConfig = () => {
    onTaxRulesConfig?.();
    showFeedback('Opened statutory tax rules configuration.');
  };

  const busy = isLoading || isProcessing;

  // Persistence: Positioned cleanly directly above the fixed NavHub footer (NavHub height ~46-50px)
  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Payroll Tax Details Quick Launch Bar"
      data-testid="payroll-tax-detail-quick-launch"
      className={`${positionClass} w-full font-['Poppins',sans-serif] ${className}`}
    >
      <div className="bg-[#1d1c17] text-white border-t-2 border-[#ae001a] sm:border sm:border-zinc-800 p-3.5 sm:px-5 sm:py-3 rounded-xl shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3.5 transition-all duration-200">
        {/* Left Info: Identity & Selection Scope Indicator */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-lg text-[#ae001a]"
              aria-hidden="true"
            >
              account_balance
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-zinc-300">
              Tax Operations
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-700 hidden sm:block" aria-hidden="true" />

          {/* Operational Scope Indicator */}
          <div className="flex items-center gap-2">
            <span
              data-testid="tax-quick-launch-scope-badge"
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                hasSelection
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {hasSelection
                ? `${effectiveSelectedIds.length} Selected`
                : `${activeTaxes.length} Tax Records`}
            </span>

            {feedbackMessage && (
              <span
                data-testid="tax-feedback-msg"
                role="status"
                aria-live="polite"
                className="text-[11px] font-semibold text-emerald-400 animate-in fade-in duration-200 truncate max-w-xs"
              >
                {feedbackMessage}
              </span>
            )}
          </div>
        </div>

        {/* Right Actions: 4 Required Primary Action Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end w-full md:w-auto">
          {/* Action 1: [ RE-CALCULATE TAXES ] (Icon: rule) */}
          <button
            type="button"
            onClick={handleRecalculate}
            disabled={busy || (targetCount === 0 && !canRecalculateWhenEmpty)}
            data-testid="quick-action-recalculate-taxes"
            title="Generate or recalculate statutory tax withholdings from active Merchant Tax Rules"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className={`material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200 ${
                busy ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            >
              rule
            </span>
            <span>RE-CALCULATE TAXES</span>
          </button>

          {/* Action 2: [ EXPORT TAX FILING REPORT ] (Icon: file_download) */}
          <button
            type="button"
            onClick={handleExport}
            disabled={busy || targetCount === 0}
            data-testid="quick-action-export-tax-filing"
            title="Export official tax filing compliance audit CSV"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              file_download
            </span>
            <span>EXPORT TAX FILING REPORT</span>
          </button>

          {/* Action 3: [ VERIFY COMPLIANCE ] (Icon: verified) */}
          <button
            type="button"
            onClick={handleVerifyCompliance}
            disabled={busy || targetCount === 0}
            data-testid="quick-action-verify-compliance"
            title="Audit and verify compliance obligations across tax records"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              verified
            </span>
            <span>VERIFY COMPLIANCE</span>
          </button>

          {/* Action 4: [ TAX RULES CONFIG ] (Icon: settings) */}
          <button
            type="button"
            onClick={handleTaxRulesConfig}
            disabled={busy}
            data-testid="quick-action-tax-rules-config"
            title="Adjust and configure statutory tax rates and formulas"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              settings
            </span>
            <span>TAX RULES CONFIG</span>
          </button>

          {children}
        </div>
      </div>
    </aside>
  );
};


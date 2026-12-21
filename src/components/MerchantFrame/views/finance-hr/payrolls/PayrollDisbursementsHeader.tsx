import React, { useEffect, useMemo, useState, useTransition } from 'react';
import type {
  AchBatchGenerationResult,
  PayrollDisbursement,
  PayrollDisbursementMetrics,
  PayrollDisbursementsHeaderProps,
} from './types';
import {
  calculatePayrollDisbursementMetrics,
  classifyPayrollDisbursementStatus,
  downloadDisbursementsAchBatchFile,
  formatCurrency,
  formatPayrollDate,
  generateDisbursementsAchBatchContent,
  getPayrollRunStatusBadgeTreatment,
  normalizePayrollDisbursementRecord,
} from './payroll-entries-helpers';

export type * from './types';

export const PayrollDisbursementsHeader: React.FC<PayrollDisbursementsHeaderProps> = ({
  disbursements,
  transfers,
  payments,
  dataset,
  metrics: manualMetrics,
  payrollRunId,
  payrollRunStatus,
  payrollCycleLabel,
  periodStart,
  periodEnd,
  achBatchFilename,
  title = 'PAYROLL BANK DISBURSEMENTS & ACH CONTROL',
  description = 'Monitor banking execution status for approved payroll runs, verify total net disbursed volume and successful ACH transfers, and track pending bank approvals or rejected payments.',
  onGenerateAchBatch,
  onGenerateAch,
  onExportAch,
  onBatchGenerated,
  onNavigate,
  isLoading = false,
  isGeneratingBatch: controlledIsGenerating,
  lastBatchGeneratedAt: controlledLastBatchGeneratedAt,
  currency = 'USD',
  className = '',
  children,
}) => {
  const [, startTransition] = useTransition();

  // Support multiple alias props for the disbursements dataset
  const activeDisbursements: PayrollDisbursement[] = useMemo(() => {
    const raw = disbursements ?? transfers ?? payments ?? dataset ?? [];
    return raw.map((item) => normalizePayrollDisbursementRecord(item));
  }, [disbursements, transfers, payments, dataset]);

  // Internal state for dynamically updated records, metrics, and batch generation status
  const [internalDisbursements, setInternalDisbursements] = useState<PayrollDisbursement[]>([]);
  const [internalMetrics, setInternalMetrics] = useState<PayrollDisbursementMetrics | null>(null);
  const [internalIsGenerating, setInternalIsGenerating] = useState<boolean>(false);
  const [internalLastBatchGeneratedAt, setInternalLastBatchGeneratedAt] = useState<string | null>(
    null,
  );
  const [batchFeedback, setBatchFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Clear stale feedback when switching to a different payroll run
  useEffect(() => {
    setBatchFeedback(null);
  }, [payrollRunId]);

  const normalizedRunStatus = useMemo(() => {
    if (!payrollRunStatus) return undefined;
    const normalized = String(payrollRunStatus).toUpperCase().trim();
    return normalized.length > 0 ? normalized : undefined;
  }, [payrollRunStatus]);

  const isRunStatusApproved =
    normalizedRunStatus === undefined || normalizedRunStatus === 'APPROVED';

  const payableDisbursementsCount = useMemo(() => {
    const currentDataset =
      activeDisbursements.length > 0 ? activeDisbursements : internalDisbursements;
    return currentDataset.filter(
      (record) =>
        !record.deleted_at &&
        classifyPayrollDisbursementStatus(record.status) !== 'CANCELLED' &&
        Number(record.net_amount ?? 0) > 0,
    ).length;
  }, [activeDisbursements, internalDisbursements]);

  // Only enforce payable entries when bound to a real PayrollRun status (keeps standalone template mode working)
  const hasMissingPayableEntries =
    normalizedRunStatus === 'APPROVED' && !isLoading && payableDisbursementsCount === 0;

  const isRunEligibleForAch = isRunStatusApproved && !hasMissingPayableEntries;

  const runStatusBadge = useMemo(() => {
    if (!normalizedRunStatus) return null;
    return getPayrollRunStatusBadgeTreatment(normalizedRunStatus);
  }, [normalizedRunStatus]);

  const achIneligibilityReason = useMemo(() => {
    if (isRunEligibleForAch || !normalizedRunStatus) return null;
    const runLabel =
      payrollRunId !== undefined && payrollRunId !== '' ? `Payroll Run #${payrollRunId}` : 'This payroll run';
    if (normalizedRunStatus === 'PAID') {
      return `${runLabel} is already PAID. ACH batch files can only be generated for APPROVED runs — select an APPROVED run below or approve a new cycle.`;
    }
    if (hasMissingPayableEntries) {
      return `${runLabel} has no payable payroll entries (net_total > 0) to disburse. Add entries in Payroll Entries or sync Time/Tips before generating an ACH file.`;
    }
    return `${runLabel} is currently ${normalizedRunStatus}. Approve this payroll run in Payroll Runs before generating an ACH batch file.`;
  }, [isRunEligibleForAch, normalizedRunStatus, payrollRunId, hasMissingPayableEntries]);

  const effectiveIsGenerating =
    controlledIsGenerating !== undefined ? controlledIsGenerating : internalIsGenerating;

  const effectiveLastBatchGeneratedAt =
    controlledLastBatchGeneratedAt !== undefined
      ? controlledLastBatchGeneratedAt instanceof Date
        ? controlledLastBatchGeneratedAt.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : controlledLastBatchGeneratedAt
      : internalLastBatchGeneratedAt;

  // Format optional payroll cycle indicator badge
  const resolvedCycleBadge = useMemo(() => {
    if (payrollCycleLabel) return payrollCycleLabel;
    if (periodStart && periodEnd) {
      return `${formatPayrollDate(periodStart)} – ${formatPayrollDate(periodEnd)}`;
    }
    if (payrollRunId !== undefined && payrollRunId !== '') {
      return `Run #${payrollRunId}`;
    }
    return null;
  }, [payrollCycleLabel, periodStart, periodEnd, payrollRunId]);

  // Compute live KPI metrics across explicit manualMetrics, internal batch metrics, or dataset
  const computedMetrics = useMemo<PayrollDisbursementMetrics>(() => {
    if (
      manualMetrics?.disbursedVolume !== undefined &&
      manualMetrics?.successfulTransfersCount !== undefined &&
      manualMetrics?.pendingBankApprovalCount !== undefined
    ) {
      return {
        disbursedVolume: manualMetrics.disbursedVolume,
        successfulTransfersCount: manualMetrics.successfulTransfersCount,
        pendingBankApprovalCount: manualMetrics.pendingBankApprovalCount,
        pendingBankApprovalAmount: manualMetrics.pendingBankApprovalAmount ?? 0,
        failedRejectedCount: manualMetrics.failedRejectedCount ?? 0,
        failedRejectedAmount: manualMetrics.failedRejectedAmount ?? 0,
        totalTransfersCount: manualMetrics.totalTransfersCount ?? activeDisbursements.length,
        totalScheduledVolume: manualMetrics.totalScheduledVolume ?? manualMetrics.disbursedVolume,
        lastBatchGeneratedAt:
          manualMetrics.lastBatchGeneratedAt ?? effectiveLastBatchGeneratedAt,
      };
    }

    if (internalMetrics && activeDisbursements.length === 0) {
      return {
        ...internalMetrics,
        lastBatchGeneratedAt:
          manualMetrics?.lastBatchGeneratedAt ?? effectiveLastBatchGeneratedAt,
      };
    }

    const currentDataset =
      activeDisbursements.length > 0 ? activeDisbursements : internalDisbursements;
    const derived = calculatePayrollDisbursementMetrics(currentDataset);

    return {
      disbursedVolume:
        manualMetrics?.disbursedVolume ??
        internalMetrics?.disbursedVolume ??
        derived.disbursedVolume,
      successfulTransfersCount:
        manualMetrics?.successfulTransfersCount ??
        internalMetrics?.successfulTransfersCount ??
        derived.successfulTransfersCount,
      pendingBankApprovalCount:
        manualMetrics?.pendingBankApprovalCount ??
        internalMetrics?.pendingBankApprovalCount ??
        derived.pendingBankApprovalCount,
      pendingBankApprovalAmount:
        manualMetrics?.pendingBankApprovalAmount ??
        internalMetrics?.pendingBankApprovalAmount ??
        derived.pendingBankApprovalAmount,
      failedRejectedCount:
        manualMetrics?.failedRejectedCount ??
        internalMetrics?.failedRejectedCount ??
        derived.failedRejectedCount,
      failedRejectedAmount:
        manualMetrics?.failedRejectedAmount ??
        internalMetrics?.failedRejectedAmount ??
        derived.failedRejectedAmount,
      totalTransfersCount:
        manualMetrics?.totalTransfersCount ??
        internalMetrics?.totalTransfersCount ??
        derived.totalTransfersCount,
      totalScheduledVolume:
        manualMetrics?.totalScheduledVolume ??
        internalMetrics?.totalScheduledVolume ??
        derived.totalScheduledVolume,
      lastBatchGeneratedAt:
        manualMetrics?.lastBatchGeneratedAt ?? effectiveLastBatchGeneratedAt,
    };
  }, [
    manualMetrics,
    internalMetrics,
    activeDisbursements,
    internalDisbursements,
    effectiveLastBatchGeneratedAt,
  ]);

  // Primary Action: [ GENERATE ACH BATCH FILE ]
  const handleGenerateAchBatch = async () => {
    if (effectiveIsGenerating || !isRunEligibleForAch) return;

    setInternalIsGenerating(true);
    setBatchFeedback(null);

    try {
      const currentDataset =
        activeDisbursements.length > 0 ? activeDisbursements : internalDisbursements;
      const eligibleDisbursements = currentDataset.filter(
        (record) =>
          !record.deleted_at && classifyPayrollDisbursementStatus(record.status) !== 'CANCELLED',
      );

      const now = new Date();
      const dateStamp = now.toISOString().slice(0, 10);
      const batchId = `ACH-${dateStamp.replace(/-/g, '')}-${String(now.getTime()).slice(-4)}`;
      const resolvedFilename =
        achBatchFilename ||
        (payrollRunId !== undefined && payrollRunId !== ''
          ? `payroll_ach_batch_run_${String(payrollRunId)}_${dateStamp}.ach`
          : `payroll_ach_batch_${dateStamp}.ach`);

      const defaultAchContent = generateDisbursementsAchBatchContent(eligibleDisbursements, {
        payrollRunId,
        batchId,
      });

      const primaryHandler = onGenerateAchBatch ?? onGenerateAch;
      let handlerResult: unknown;

      if (primaryHandler) {
        handlerResult = await primaryHandler(eligibleDisbursements, defaultAchContent);
      } else if (onExportAch) {
        handlerResult = await onExportAch(defaultAchContent);
      } else {
        downloadDisbursementsAchBatchFile(eligibleDisbursements, resolvedFilename, {
          payrollRunId,
          batchId,
        });
        handlerResult = defaultAchContent;
      }

      let resolvedAchContent = defaultAchContent;
      let resolvedBatchId = batchId;
      let resolvedFinalFilename = resolvedFilename;
      let updatedDisbursements: PayrollDisbursement[] | undefined;
      let updatedMetrics: PayrollDisbursementMetrics = { ...computedMetrics };

      if (typeof handlerResult === 'string' && handlerResult.trim().length > 0) {
        resolvedAchContent = handlerResult;
      } else if (Array.isArray(handlerResult)) {
        updatedDisbursements = (handlerResult as PayrollDisbursement[]).map((item) =>
          normalizePayrollDisbursementRecord(item),
        );
        updatedMetrics = calculatePayrollDisbursementMetrics(updatedDisbursements);
        startTransition(() => {
          setInternalDisbursements(updatedDisbursements!);
          setInternalMetrics(updatedMetrics);
        });
      } else if (handlerResult && typeof handlerResult === 'object') {
        const obj = handlerResult as Partial<AchBatchGenerationResult> &
          Partial<PayrollDisbursementMetrics>;

        if (typeof obj.achContent === 'string' && obj.achContent.trim().length > 0) {
          resolvedAchContent = obj.achContent;
        }
        if (typeof obj.batchId === 'string' && obj.batchId.trim().length > 0) {
          resolvedBatchId = obj.batchId;
        }
        if (typeof obj.filename === 'string' && obj.filename.trim().length > 0) {
          resolvedFinalFilename = obj.filename;
        }

        if (Array.isArray(obj.disbursements)) {
          updatedDisbursements = obj.disbursements.map((item) =>
            normalizePayrollDisbursementRecord(item),
          );
          updatedMetrics = calculatePayrollDisbursementMetrics(updatedDisbursements);
          startTransition(() => {
            setInternalDisbursements(updatedDisbursements!);
            setInternalMetrics(updatedMetrics);
          });
        } else if (obj.metrics && typeof obj.metrics === 'object') {
          updatedMetrics = {
            ...computedMetrics,
            ...obj.metrics,
          };
          startTransition(() => {
            setInternalMetrics(updatedMetrics);
          });
        } else if (
          'disbursedVolume' in obj ||
          'successfulTransfersCount' in obj ||
          'pendingBankApprovalCount' in obj ||
          'failedRejectedCount' in obj
        ) {
          updatedMetrics = {
            ...computedMetrics,
            disbursedVolume: obj.disbursedVolume ?? computedMetrics.disbursedVolume,
            successfulTransfersCount:
              obj.successfulTransfersCount ?? computedMetrics.successfulTransfersCount,
            pendingBankApprovalCount:
              obj.pendingBankApprovalCount ?? computedMetrics.pendingBankApprovalCount,
            pendingBankApprovalAmount:
              obj.pendingBankApprovalAmount ?? computedMetrics.pendingBankApprovalAmount,
            failedRejectedCount:
              obj.failedRejectedCount ?? computedMetrics.failedRejectedCount,
            failedRejectedAmount:
              obj.failedRejectedAmount ?? computedMetrics.failedRejectedAmount,
            totalTransfersCount:
              obj.totalTransfersCount ?? computedMetrics.totalTransfersCount,
            totalScheduledVolume:
              obj.totalScheduledVolume ?? computedMetrics.totalScheduledVolume,
          };
          startTransition(() => {
            setInternalMetrics(updatedMetrics);
          });
        }
      }

      const timestamp = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setInternalLastBatchGeneratedAt(timestamp);

      const finalCount = updatedDisbursements
        ? updatedDisbursements.filter(
            (r) => !r.deleted_at && classifyPayrollDisbursementStatus(r.status) !== 'CANCELLED',
          ).length
        : eligibleDisbursements.length;

      const batchResult: AchBatchGenerationResult = {
        batchId: resolvedBatchId,
        filename: resolvedFinalFilename,
        achContent: resolvedAchContent,
        recordCount: finalCount,
        totalAmount: updatedMetrics.totalScheduledVolume ?? updatedMetrics.disbursedVolume,
        generatedAt: now.toISOString(),
        disbursements: updatedDisbursements,
        metrics: updatedMetrics,
      };

      setBatchFeedback({
        type: 'success',
        message:
          finalCount > 0
            ? `ACH batch file (${resolvedFinalFilename}) generated for ${finalCount} ${
                finalCount === 1 ? 'transfer' : 'transfers'
              }.`
            : `ACH batch template (${resolvedFinalFilename}) generated and ready for bank transmission.`,
      });

      onBatchGenerated?.(batchResult, {
        ...updatedMetrics,
        lastBatchGeneratedAt: timestamp,
      });
    } catch (err) {
      console.error('Error generating ACH batch file:', err);
      const detail = err instanceof Error && err.message.trim() ? err.message.trim() : null;
      setBatchFeedback({
        type: 'error',
        message: detail
          ? `Failed to generate ACH batch file: ${detail}`
          : 'Failed to generate ACH batch file. Please verify banking details and retry.',
      });
    } finally {
      setInternalIsGenerating(false);
    }
  };

  const hasRejectedPayments = computedMetrics.failedRejectedCount > 0;
  const totalTransfers = computedMetrics.totalTransfersCount ?? activeDisbursements.length;

  return (
    <header
      className={`w-full flex flex-col gap-6 font-['Poppins',sans-serif] text-[#1d1c17] select-none ${className}`}
      data-testid="payroll-disbursements-header"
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
                Bank Disbursements & ACH
              </span>
            </nav>

            {/* Header Title, Status Badges & Subtitle */}
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0 shadow-xs"
                data-testid="payroll-disbursements-header-icon"
              >
                <span className="material-symbols-outlined text-2xl font-bold" aria-hidden="true">
                  account_balance
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1
                    className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                    data-testid="payroll-disbursements-header-title"
                  >
                    {title}
                  </h1>

                  {/* Banking Execution Status Badge (Icon: verified) */}
                  <div
                    data-testid="ach-control-status-badge"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase border shadow-2xs ${
                      effectiveIsGenerating
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : hasRejectedPayments
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-xs font-bold ${
                        effectiveIsGenerating
                          ? 'text-amber-600 animate-pulse'
                          : hasRejectedPayments
                            ? 'text-rose-600'
                            : 'text-emerald-600'
                      }`}
                      aria-hidden="true"
                    >
                      verified
                    </span>
                    <span>
                      {effectiveIsGenerating
                        ? 'GENERATING ACH…'
                        : hasRejectedPayments
                          ? `${computedMetrics.failedRejectedCount} ACH ATTENTION`
                          : 'ACH CONTROL VERIFIED'}
                    </span>
                  </div>

                  {/* Active Payroll Cycle Indicator */}
                  {resolvedCycleBadge && (
                    <span
                      data-testid="disbursements-payroll-cycle-badge"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-zinc-100 text-[#5f5e5e] border border-[#e8e2d8]"
                    >
                      {resolvedCycleBadge}
                    </span>
                  )}

                  {/* Active Payroll Run Status Indicator */}
                  {normalizedRunStatus && runStatusBadge && (
                    <span
                      data-testid="header-payroll-run-status-badge"
                      data-run-status={normalizedRunStatus}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase border ${runStatusBadge.badgeClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${runStatusBadge.dotClass}`}
                        aria-hidden="true"
                      />
                      <span>
                        {payrollRunId !== undefined && payrollRunId !== ''
                          ? `Run #${payrollRunId} • ${normalizedRunStatus}`
                          : normalizedRunStatus}
                      </span>
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[#5f5e5e] font-normal mt-0.5 max-w-3xl">
                  {description}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Button: [ GENERATE ACH BATCH FILE ] (Icon: send_to_mobile) */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0 self-start lg:self-center">
            {effectiveLastBatchGeneratedAt && (
              <div
                data-testid="last-batch-generated-indicator"
                className="text-[11px] font-semibold text-[#8a8880] flex items-center gap-1"
              >
                <span
                  className="material-symbols-outlined text-sm text-[#5f5e5e]"
                  aria-hidden="true"
                >
                  send_to_mobile
                </span>
                <span>Last batch: {effectiveLastBatchGeneratedAt}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateAchBatch}
              disabled={effectiveIsGenerating || isLoading || !isRunEligibleForAch}
              data-testid="generate-ach-batch-btn"
              aria-label="GENERATE ACH BATCH FILE"
              title={
                achIneligibilityReason ??
                'Generate NACHA / ACH direct deposit batch transmission file'
              }
              className="group inline-flex items-center gap-2 px-5 py-2.5 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider rounded-lg shadow-sm transition-all duration-200 cursor-pointer hover:shadow-md"
            >
              <span
                className={`material-symbols-outlined text-base font-bold transition-transform duration-200 ${
                  effectiveIsGenerating ? 'animate-pulse' : 'group-hover:translate-x-0.5'
                }`}
                aria-hidden="true"
              >
                {normalizedRunStatus === 'PAID' ? 'verified' : 'send_to_mobile'}
              </span>
              <span>
                {effectiveIsGenerating
                  ? 'GENERATING ACH BATCH…'
                  : normalizedRunStatus === 'PAID'
                    ? 'ACH ALREADY DISBURSED (PAID)'
                    : 'GENERATE ACH BATCH FILE'}
              </span>
            </button>
          </div>
        </div>

        {/* Non-APPROVED Payroll Run Notice */}
        {achIneligibilityReason && !batchFeedback && (
          <div
            role="note"
            data-testid="ach-run-ineligible-banner"
            className="mt-4 p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs font-medium flex items-center justify-between gap-2 flex-wrap"
          >
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-sm text-amber-700 shrink-0"
                aria-hidden="true"
              >
                info
              </span>
              <span>{achIneligibilityReason}</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(hasMissingPayableEntries ? 'payroll-entries' : 'payroll-runs')}
                className="text-[11px] font-bold uppercase tracking-wider text-[#ae001a] hover:underline cursor-pointer shrink-0"
              >
                {hasMissingPayableEntries ? 'Go to Payroll Entries →' : 'Go to Payroll Runs →'}
              </button>
            )}
          </div>
        )}

        {/* ACH Batch Generation Feedback Banner */}
        {batchFeedback && (
          <div
            role="status"
            aria-live="polite"
            data-testid="ach-batch-feedback-banner"
            className={`mt-4 p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              batchFeedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span
              className={`material-symbols-outlined text-sm ${
                batchFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-600'
              }`}
              aria-hidden="true"
            >
              {batchFeedback.type === 'error' ? 'error_outline' : 'verified'}
            </span>
            <span>{batchFeedback.message}</span>
          </div>
        )}
      </div>

      {/* ── KPI Strip: Disbursed Volume ($), Successful Transfers Count, Pending Bank Approval, Failed/Rejected ACH ── */}
      <section
        aria-label="Payroll Bank Disbursement & ACH KPI Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full"
        data-testid="payroll-disbursements-kpi-cards"
      >
        {/* Card 1: Disbursed Volume ($) / Total Net Disbursed (Icon: account_balance) */}
        <div
          data-testid="kpi-disbursed-volume"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#ae001a]/70 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Disbursed Volume ($)
            </span>
            <div className="w-8 h-8 rounded-lg bg-red-50 group-hover:bg-[#ae001a]/10 text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                account_balance
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-disbursed-volume"
              data-raw-value={computedMetrics.disbursedVolume}
            >
              {isLoading || effectiveIsGenerating ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.disbursedVolume, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-[#ae001a] font-bold">Total Net Disbursed</span>
              <span>•</span>
              <span className="text-[#5f5e5e]">
                {totalTransfers} {totalTransfers === 1 ? 'transfer' : 'transfers'}
              </span>
            </p>
          </div>
        </div>

        {/* Card 2: Successful Transfers Count (Icon: verified) */}
        <div
          data-testid="kpi-successful-transfers"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500/50 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Successful Transfers
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-red-50 text-emerald-700 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                verified
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight leading-none"
              data-testid="metric-value-successful-transfers"
              data-raw-value={computedMetrics.successfulTransfersCount}
            >
              {isLoading || effectiveIsGenerating ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.successfulTransfersCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-emerald-700 font-bold">Verified Transfers</span>
              <span>•</span>
              <span className="text-[#5f5e5e]">ACH Cleared & Settled</span>
            </p>
          </div>
        </div>

        {/* Card 3: Pending Bank Approval (Icon: send_to_mobile) */}
        <div
          data-testid="kpi-pending-bank-approval"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500/50 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Pending Bank Approval
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 group-hover:bg-red-50 text-amber-800 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                send_to_mobile
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-amber-700 tracking-tight leading-none"
              data-testid="metric-value-pending-bank-approval"
              data-raw-value={computedMetrics.pendingBankApprovalCount}
            >
              {isLoading || effectiveIsGenerating ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.pendingBankApprovalCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span
                className="text-amber-800 font-bold"
                data-testid="metric-amount-pending-bank-approval"
              >
                {formatCurrency(computedMetrics.pendingBankApprovalAmount, currency)}
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">Awaiting bank clearance</span>
            </p>
          </div>
        </div>

        {/* Card 4: Failed / Rejected ACH Payments */}
        <div
          data-testid="kpi-failed-rejected-ach"
          className={`group relative bg-white border p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden ${
            hasRejectedPayments
              ? 'border-rose-200 hover:border-[#ae001a]'
              : 'border-[#e8e2d8] hover:border-[#ae001a]'
          }`}
        >
          <div
            className={`absolute top-0 left-0 right-0 h-1 transition-colors duration-200 ${
              hasRejectedPayments
                ? 'bg-rose-500 group-hover:bg-[#ae001a]'
                : 'bg-zinc-200 group-hover:bg-[#ae001a]'
            }`}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Failed / Rejected ACH
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-200 shrink-0 ${
                hasRejectedPayments
                  ? 'bg-rose-50 text-rose-700 group-hover:bg-red-50 group-hover:text-[#ae001a]'
                  : 'bg-zinc-100 text-zinc-600 group-hover:bg-red-50 group-hover:text-[#ae001a]'
              }`}
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                error_outline
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className={`text-2xl sm:text-3xl font-black tracking-tight leading-none ${
                hasRejectedPayments ? 'text-rose-700' : 'text-[#1d1c17]'
              }`}
              data-testid="metric-value-failed-rejected-ach"
              data-raw-value={computedMetrics.failedRejectedCount}
            >
              {isLoading || effectiveIsGenerating ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.failedRejectedCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span
                className={`font-bold ${
                  hasRejectedPayments ? 'text-rose-700' : 'text-[#5f5e5e]'
                }`}
                data-testid="metric-amount-failed-rejected-ach"
              >
                {formatCurrency(computedMetrics.failedRejectedAmount, currency)}
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">
                {hasRejectedPayments ? 'Requires banking review' : 'No ACH rejections'}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Optional custom children or toolbar controls */}
      {children}
    </header>
  );
};

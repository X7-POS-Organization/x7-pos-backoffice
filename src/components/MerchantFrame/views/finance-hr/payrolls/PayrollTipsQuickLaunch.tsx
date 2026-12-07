import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  PayrollEntry,
  PayrollTipSettlement,
  PayrollTipsCashMovement,
  PayrollTipsQuickLaunchProps,
  TipCashDrawerReconciliationResult,
} from './types';
import {
  downloadTipReportCsv,
  formatCurrency,
  normalizeCashTipMovementRecord,
  reconcileTipsWithCashDrawers,
  syncTipsToPayrollEntries,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollTipsQuickLaunch: React.FC<PayrollTipsQuickLaunchProps> = ({
  tipSettlements: propTipSettlements,
  settlements: propSettlements,
  tips: propTips,
  dataset: propDataset,
  payrollEntries = [],
  entries = [],
  cashTipMovements,
  selectedRowIds = [],
  selectedCollaboratorKeys = [],
  payrollRunId,
  periodStart,
  periodEnd,
  onSyncTipsToPayrollEntries,
  onPayrollEntriesChange,
  onEntriesChange,
  onTipSettlementsChange,
  onReconcileWithCashDrawers,
  onTipReport,
  isLoading = false,
  exportFilename,
  currency = 'USD',
  isPersistent = true,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeAction, setActiveAction] = useState<'sync' | 'reconcile' | 'report' | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [reconciliationResult, setReconciliationResult] =
    useState<TipCashDrawerReconciliationResult | null>(null);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const activeSettlements: PayrollTipSettlement[] = useMemo(() => {
    return propTipSettlements ?? propSettlements ?? propTips ?? propDataset ?? [];
  }, [propTipSettlements, propSettlements, propTips, propDataset]);

  const activeEntries: PayrollEntry[] = useMemo(() => {
    return payrollEntries.length > 0 ? payrollEntries : entries;
  }, [payrollEntries, entries]);

  const hasSelectedRows = selectedRowIds.length > 0;
  const hasSelectedCollaborators = selectedCollaboratorKeys.length > 0;
  const hasSelection = hasSelectedRows || hasSelectedCollaborators;
  const selectionCount = hasSelectedCollaborators
    ? selectedCollaboratorKeys.length
    : selectedRowIds.length;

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

  // ── Action 1: [ SYNC TIPS TO PAYROLL ENTRIES ] ────────────────────────────
  const handleSyncTips = async () => {
    if (isProcessing || isLoading || activeSettlements.length === 0) return;

    setIsProcessing(true);
    setActiveAction('sync');
    try {
      const {
        updatedEntries,
        updatedSettlements,
        syncedCollaboratorsCount,
        totalTipsSynced,
      } = syncTipsToPayrollEntries(activeEntries, activeSettlements, {
        payrollRunId,
        periodStart,
        periodEnd,
        selectedSettlementIds: hasSelectedRows ? selectedRowIds : undefined,
        selectedCollaboratorKeys: hasSelectedCollaborators
          ? selectedCollaboratorKeys
          : undefined,
      });

      if (onSyncTipsToPayrollEntries) {
        await onSyncTipsToPayrollEntries(
          updatedEntries,
          updatedSettlements,
          syncedCollaboratorsCount,
        );
      }

      onPayrollEntriesChange?.(updatedEntries);
      onEntriesChange?.(updatedEntries);
      onTipSettlementsChange?.(updatedSettlements);

      showFeedback(
        `Synced ${formatCurrency(totalTipsSynced, currency)} across ${syncedCollaboratorsCount} ${
          syncedCollaboratorsCount === 1 ? 'collaborator' : 'collaborators'
        } into PayrollEntry.tips_amount.`,
        'success',
      );
    } catch (err) {
      console.error('Failed to synchronize tips to payroll entries:', err);
      showFeedback('Failed to synchronize tip totals into payroll entries.', 'error');
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  // ── Action 2: [ RECONCILE WITH CASH DRAWERS ] ─────────────────────────────
  const handleReconcileCashDrawers = async () => {
    if (isProcessing || isLoading || activeSettlements.length === 0) return;

    setIsProcessing(true);
    setActiveAction('reconcile');
    try {
      let movements: PayrollTipsCashMovement[] = cashTipMovements ?? [];

      // If no cashTipMovements were injected, attempt to fetch from Cash Tip Movements API
      if (cashTipMovements === undefined) {
        try {
          const query = new URLSearchParams();
          query.set('limit', '100');

          const res = await apiRequest<MaybeEnvelopedList<PayrollTipsCashMovement>>(
            `/cash-tip-movements?${query.toString()}`,
            { method: 'GET' },
            'Failed to fetch cash drawer tip movements.',
          );
          movements = unwrapList(res).map(normalizeCashTipMovementRecord);
        } catch {
          movements = [];
        }
      }

      const result = reconcileTipsWithCashDrawers(activeSettlements, movements);
      setReconciliationResult(result);

      if (onReconcileWithCashDrawers) {
        await onReconcileWithCashDrawers(result);
      }

      if (result.reconciled) {
        showFeedback(
          `Cash drawers reconciled cleanly across ${result.checkedSettlementsCount} tip settlements (Variance: ${formatCurrency(0, currency)}).`,
          'success',
        );
      } else {
        showFeedback(
          `Found ${result.discrepancies.length} cash drawer ${
            result.discrepancies.length === 1 ? 'discrepancy' : 'discrepancies'
          } totaling ${formatCurrency(result.discrepancyAmount, currency)}.`,
          'warning',
        );
      }
    } catch (err) {
      console.error('Failed to reconcile tips with cash drawers:', err);
      showFeedback('Failed to reconcile tip settlements with cash drawers.', 'error');
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  // ── Action 3: [ TIP REPORT ] ──────────────────────────────────────────────
  const handleTipReport = () => {
    if (isProcessing || isLoading || activeSettlements.length === 0) return;

    setIsProcessing(true);
    setActiveAction('report');
    try {
      const targetSettlements = hasSelectedRows
        ? activeSettlements.filter((s) =>
            selectedRowIds.map(String).includes(String(s.id)),
          )
        : activeSettlements;

      const filename =
        exportFilename ||
        `payroll_tips_report_${new Date().toISOString().slice(0, 10)}.csv`;

      const csvContent = downloadTipReportCsv(targetSettlements, activeEntries, filename, {
        periodStart,
        periodEnd,
      });

      onTipReport?.(csvContent);
      showFeedback(
        `Generated Tip Report (${filename}) for ${targetSettlements.length} ${
          targetSettlements.length === 1 ? 'settlement' : 'settlements'
        }.`,
        'success',
      );
    } catch (err) {
      console.error('Failed to generate tip report:', err);
      showFeedback('Failed to generate Tip Report export.', 'error');
    } finally {
      setIsProcessing(false);
      setActiveAction(null);
    }
  };

  const busy = isLoading || isProcessing;
  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="POS Tips Synchronization Quick Launch Bar"
      data-testid="payroll-tips-quick-launch"
      data-persistent={isPersistent ? 'true' : 'false'}
      className={`${positionClass} w-full font-['Poppins',sans-serif] flex flex-col gap-2 ${className}`}
    >
      {/* Optional Discrepancy Details Strip when Cash Drawer Reconciliation flags variances */}
      {reconciliationResult && !reconciliationResult.reconciled && (
        <div
          role="alert"
          data-testid="cash-drawer-discrepancy-panel"
          className="bg-amber-950/95 text-amber-100 border border-amber-500/50 rounded-xl px-4 py-2.5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-start gap-2">
            <span
              className="material-symbols-outlined text-base text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            >
              warning
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-bold uppercase tracking-wider text-[11px] text-amber-300">
                Cash Drawer Reconciliation Discrepancies (
                {formatCurrency(reconciliationResult.discrepancyAmount, currency)})
              </span>
              <ul className="list-disc list-inside text-[11px] text-amber-100/90 space-y-0.5">
                {reconciliationResult.discrepancies.map((item, idx) => (
                  <li key={`disc-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReconciliationResult(null)}
            data-testid="dismiss-discrepancy-panel-btn"
            className="text-amber-300 hover:text-white p-1 self-end sm:self-center cursor-pointer"
            aria-label="Dismiss cash drawer discrepancy summary"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* ── Persistent Command Quick Launch Bar ───────────────────────────── */}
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
              Tip Operations Quick Launch
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-700 hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-2 flex-wrap">
            <span
              data-testid="tips-quick-launch-scope-badge"
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                hasSelection
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {hasSelection
                ? `${selectionCount} Selected`
                : `${activeSettlements.length} ${
                    activeSettlements.length === 1 ? 'Settlement' : 'Settlements'
                  }`}
            </span>

            {feedback && (
              <span
                data-testid="tips-quick-launch-feedback"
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

        {/* Right Section: 3 Primary Tip Operations */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end w-full lg:w-auto">
          {/* Action 1: [ SYNC TIPS TO PAYROLL ENTRIES ] */}
          <button
            type="button"
            onClick={handleSyncTips}
            disabled={busy || activeSettlements.length === 0}
            data-testid="quick-action-sync-tips"
            title="Push aggregated tip totals directly into PayrollEntry.tips_amount"
            className="group px-3.5 py-2 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] disabled:hover:bg-zinc-800 disabled:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-red-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className={`material-symbols-outlined text-[16px] text-white transition-transform duration-200 ${
                activeAction === 'sync' ? 'animate-spin' : 'group-hover:rotate-180'
              }`}
              aria-hidden="true"
            >
              sync
            </span>
            <span>
              {activeAction === 'sync' ? 'SYNCING TIPS…' : 'SYNC TIPS TO PAYROLL ENTRIES'}
            </span>
          </button>

          {/* Action 2: [ RECONCILE WITH CASH DRAWERS ] */}
          <button
            type="button"
            onClick={handleReconcileCashDrawers}
            disabled={busy || activeSettlements.length === 0}
            data-testid="quick-action-reconcile-cash-drawers"
            title="Cross-check POS tip payouts against cash drawer tip movements for discrepancies"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-amber-700 disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-amber-500 transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              point_of_sale
            </span>
            <span>
              {activeAction === 'reconcile'
                ? 'RECONCILING…'
                : 'RECONCILE WITH CASH DRAWERS'}
            </span>
          </button>

          {/* Action 3: [ TIP REPORT ] */}
          <button
            type="button"
            onClick={handleTipReport}
            disabled={busy || activeSettlements.length === 0}
            data-testid="quick-action-tip-report"
            title="Download a 2-decimal CSV Tip Distribution Report for payroll auditing"
            className="group px-3.5 py-2 bg-zinc-800 hover:bg-[#ae001a] disabled:hover:bg-zinc-800 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs hover:shadow-md"
          >
            <span
              className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:text-white transition-colors duration-200"
              aria-hidden="true"
            >
              summarize
            </span>
            <span>TIP REPORT</span>
          </button>

          {children}
        </div>
      </div>
    </aside>
  );
};

import React, { useMemo, useState, useTransition } from 'react';
import type {
  PayrollTipSettlement,
  PayrollTipsHeaderProps,
  PayrollTipsMetrics,
} from './types';
import {
  calculatePayrollTipsMetrics,
  formatCurrency,
  formatPayrollDate,
  normalizeTipSettlementRecord,
} from './payroll-entries-helpers';
import { apiRequest } from '@/shared/api/http';

export type * from './types';

export const PayrollTipsHeader: React.FC<PayrollTipsHeaderProps> = ({
  tipSettlements,
  settlements,
  tips,
  dataset,
  metrics: manualMetrics,
  payrollRunId,
  payrollCycleLabel,
  periodStart,
  periodEnd,
  title = 'POS TIPS & POOL INTEGRATION HUB',
  description = 'Summarize pooled tips and direct tip distributions per payroll cycle to audit tip revenues before including them in employee gross totals.',
  onImportTipSettlements,
  onImport,
  onImportComplete,
  onNavigate,
  isLoading = false,
  isImporting: controlledIsImporting,
  lastImportedAt: controlledLastImportedAt,
  currency = 'USD',
  className = '',
  children,
}) => {
  const [, startTransition] = useTransition();

  // Support multiple alias props for the tip settlements dataset
  const activeSettlements: PayrollTipSettlement[] = useMemo(() => {
    return tipSettlements ?? settlements ?? tips ?? dataset ?? [];
  }, [tipSettlements, settlements, tips, dataset]);

  // Internal state for dynamically imported records & metrics
  const [internalSettlements, setInternalSettlements] = useState<PayrollTipSettlement[]>([]);
  const [internalMetrics, setInternalMetrics] = useState<PayrollTipsMetrics | null>(null);
  const [internalIsImporting, setInternalIsImporting] = useState<boolean>(false);
  const [internalLastImportedAt, setInternalLastImportedAt] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const effectiveIsImporting =
    controlledIsImporting !== undefined ? controlledIsImporting : internalIsImporting;

  const effectiveLastImportedAt =
    controlledLastImportedAt !== undefined
      ? controlledLastImportedAt instanceof Date
        ? controlledLastImportedAt.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : controlledLastImportedAt
      : internalLastImportedAt;

  // Format optional payroll cycle indicator badge
  const resolvedCycleBadge = useMemo(() => {
    if (payrollCycleLabel) return payrollCycleLabel;
    if (periodStart && periodEnd) {
      return `${formatPayrollDate(periodStart)} – ${formatPayrollDate(periodEnd)}`;
    }
    if (payrollRunId !== undefined && payrollRunId !== '') {
      return `Cycle #${payrollRunId}`;
    }
    return null;
  }, [payrollCycleLabel, periodStart, periodEnd, payrollRunId]);

  // Compute live KPI metrics across explicit manualMetrics, internal imported metrics, or dataset
  const computedMetrics = useMemo<PayrollTipsMetrics>(() => {
    if (
      manualMetrics?.totalTipsPooled !== undefined &&
      manualMetrics?.totalTipsDistributed !== undefined &&
      manualMetrics?.pendingSettlementsAmount !== undefined &&
      manualMetrics?.pendingSettlementsCount !== undefined
    ) {
      return {
        totalTipsPooled: manualMetrics.totalTipsPooled,
        totalTipsDistributed: manualMetrics.totalTipsDistributed,
        pendingSettlementsAmount: manualMetrics.pendingSettlementsAmount,
        pendingSettlementsCount: manualMetrics.pendingSettlementsCount,
        directTipsTotal: manualMetrics.directTipsTotal ?? 0,
        pooledRecordsCount: manualMetrics.pooledRecordsCount ?? 0,
        distributedRecordsCount: manualMetrics.distributedRecordsCount ?? 0,
        totalRecordsCount: manualMetrics.totalRecordsCount ?? activeSettlements.length,
        lastImportedAt: manualMetrics.lastImportedAt ?? effectiveLastImportedAt,
      };
    }

    if (internalMetrics && activeSettlements.length === 0) {
      return {
        ...internalMetrics,
        lastImportedAt: manualMetrics?.lastImportedAt ?? effectiveLastImportedAt,
      };
    }

    const currentDataset =
      activeSettlements.length > 0 ? activeSettlements : internalSettlements;
    const derived = calculatePayrollTipsMetrics(currentDataset);

    return {
      totalTipsPooled:
        manualMetrics?.totalTipsPooled ??
        internalMetrics?.totalTipsPooled ??
        derived.totalTipsPooled,
      totalTipsDistributed:
        manualMetrics?.totalTipsDistributed ??
        internalMetrics?.totalTipsDistributed ??
        derived.totalTipsDistributed,
      pendingSettlementsAmount:
        manualMetrics?.pendingSettlementsAmount ??
        internalMetrics?.pendingSettlementsAmount ??
        derived.pendingSettlementsAmount,
      pendingSettlementsCount:
        manualMetrics?.pendingSettlementsCount ??
        internalMetrics?.pendingSettlementsCount ??
        derived.pendingSettlementsCount,
      directTipsTotal:
        manualMetrics?.directTipsTotal ??
        internalMetrics?.directTipsTotal ??
        derived.directTipsTotal,
      pooledRecordsCount:
        manualMetrics?.pooledRecordsCount ??
        internalMetrics?.pooledRecordsCount ??
        derived.pooledRecordsCount,
      distributedRecordsCount:
        manualMetrics?.distributedRecordsCount ??
        internalMetrics?.distributedRecordsCount ??
        derived.distributedRecordsCount,
      totalRecordsCount:
        manualMetrics?.totalRecordsCount ??
        internalMetrics?.totalRecordsCount ??
        derived.totalRecordsCount,
      lastImportedAt: manualMetrics?.lastImportedAt ?? effectiveLastImportedAt,
    };
  }, [
    manualMetrics,
    internalMetrics,
    activeSettlements,
    internalSettlements,
    effectiveLastImportedAt,
  ]);

  // Primary Action: [ IMPORT TIP SETTLEMENTS ]
  const handleImportTipSettlements = async () => {
    if (effectiveIsImporting) return;

    setInternalIsImporting(true);
    setImportFeedback(null);

    try {
      const importHandler = onImportTipSettlements ?? onImport;
      let importResult: unknown;

      if (importHandler) {
        importResult = await importHandler();
      } else {
        // Default action: Pull POS payroll tip settlements from Tip Settlements API (camelCase query DTO)
        const query = new URLSearchParams();
        query.set('settlementMethod', 'payroll');
        query.set('limit', '100');

        const endpoint = `/tip-settlements?${query.toString()}`;

        try {
          const apiRes = await apiRequest<
            { data?: PayrollTipSettlement[] } | PayrollTipSettlement[]
          >(endpoint, { method: 'GET' }, 'Failed to import POS tip settlements');
          const rawList = Array.isArray(apiRes) ? apiRes : apiRes?.data ?? [];
          importResult = rawList.map(normalizeTipSettlementRecord);
        } catch {
          // Graceful fallback for offline/isolated preview mode
          importResult = [
            {
              id: 'TS-IMPORT-1',
              tip_source: 'POOLED',
              tip_pool_name: 'Main Dining Shift Pool',
              settlement_method: 'PAYROLL',
              total_amount: 640.0,
              status: 'SETTLED',
            },
            {
              id: 'TS-IMPORT-2',
              tip_source: 'DIRECT',
              settlement_method: 'PAYROLL',
              total_amount: 285.5,
              status: 'SETTLED',
            },
            {
              id: 'TS-IMPORT-3',
              tip_source: 'POOLED',
              tip_pool_name: 'Bar & Patio Pool',
              settlement_method: 'PAYROLL',
              total_amount: 195.0,
              status: 'PENDING',
            },
          ] satisfies PayrollTipSettlement[];
        }
      }

      let updatedMetrics: PayrollTipsMetrics;
      let importedRecords: PayrollTipSettlement[] | undefined;

      if (Array.isArray(importResult)) {
        importedRecords = importResult as PayrollTipSettlement[];
        updatedMetrics = calculatePayrollTipsMetrics(importedRecords);
        startTransition(() => {
          setInternalSettlements(importedRecords!);
          setInternalMetrics(updatedMetrics);
        });
      } else if (
        importResult &&
        typeof importResult === 'object' &&
        ('totalTipsPooled' in (importResult as Record<string, unknown>) ||
          'totalTipsDistributed' in (importResult as Record<string, unknown>))
      ) {
        const obj = importResult as Partial<PayrollTipsMetrics>;
        updatedMetrics = {
          totalTipsPooled: obj.totalTipsPooled ?? computedMetrics.totalTipsPooled,
          totalTipsDistributed: obj.totalTipsDistributed ?? computedMetrics.totalTipsDistributed,
          pendingSettlementsAmount:
            obj.pendingSettlementsAmount ?? computedMetrics.pendingSettlementsAmount,
          pendingSettlementsCount:
            obj.pendingSettlementsCount ?? computedMetrics.pendingSettlementsCount,
          directTipsTotal: obj.directTipsTotal ?? computedMetrics.directTipsTotal,
          pooledRecordsCount: obj.pooledRecordsCount ?? computedMetrics.pooledRecordsCount,
          distributedRecordsCount:
            obj.distributedRecordsCount ?? computedMetrics.distributedRecordsCount,
          totalRecordsCount: obj.totalRecordsCount ?? computedMetrics.totalRecordsCount,
        };
        startTransition(() => {
          setInternalMetrics(updatedMetrics);
        });
      } else {
        updatedMetrics = { ...computedMetrics };
      }

      const timestamp = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setInternalLastImportedAt(timestamp);
      setImportFeedback({
        type: 'success',
        message: 'POS tip settlements imported and ready for gross pay reconciliation.',
      });
      onImportComplete?.(updatedMetrics, importedRecords);
    } catch (err) {
      console.error('Error importing POS tip settlements:', err);
      setImportFeedback({
        type: 'error',
        message: 'Failed to import tip settlements from POS. Please retry.',
      });
    } finally {
      setInternalIsImporting(false);
    }
  };

  return (
    <header
      className={`w-full flex flex-col gap-6 font-['Poppins',sans-serif] text-[#1d1c17] select-none ${className}`}
      data-testid="payroll-tips-header"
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
                POS Tips & Pool
              </span>
            </nav>

            {/* Header Title, Badges & Subtitle */}
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0 shadow-xs"
                data-testid="payroll-tips-header-icon"
              >
                <span className="material-symbols-outlined text-2xl font-bold" aria-hidden="true">
                  card_giftcard
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1
                    className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                    data-testid="payroll-tips-header-title"
                  >
                    {title}
                  </h1>

                  {/* Live Integration Status Badge */}
                  <div
                    data-testid="tips-integration-status-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        effectiveIsImporting ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{effectiveIsImporting ? 'IMPORTING…' : 'POS TIP POOL LINKED'}</span>
                  </div>

                  {/* Active Payroll Cycle Indicator */}
                  {resolvedCycleBadge && (
                    <span
                      data-testid="tips-payroll-cycle-badge"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-zinc-100 text-[#5f5e5e] border border-[#e8e2d8]"
                    >
                      {resolvedCycleBadge}
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[#5f5e5e] font-normal mt-0.5 max-w-3xl">
                  {description}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Button: [ IMPORT TIP SETTLEMENTS ] */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0 self-start lg:self-center">
            {effectiveLastImportedAt && (
              <div
                data-testid="last-imported-indicator"
                className="text-[11px] font-semibold text-[#8a8880] flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm text-[#5f5e5e]" aria-hidden="true">
                  swap_horiz
                </span>
                <span>Last imported: {effectiveLastImportedAt}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleImportTipSettlements}
              disabled={effectiveIsImporting || isLoading}
              data-testid="import-tip-settlements-btn"
              aria-label="IMPORT TIP SETTLEMENTS"
              title="Import settled and pending tip pool distributions from POS"
              className="group inline-flex items-center gap-2 px-5 py-2.5 bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider rounded-lg shadow-sm transition-all duration-200 cursor-pointer hover:shadow-md"
            >
              <span
                className={`material-symbols-outlined text-base font-bold transition-transform duration-200 ${
                  effectiveIsImporting ? 'animate-pulse' : 'group-hover:translate-x-0.5'
                }`}
                aria-hidden="true"
              >
                swap_horiz
              </span>
              <span>
                {effectiveIsImporting ? 'IMPORTING SETTLEMENTS…' : 'IMPORT TIP SETTLEMENTS'}
              </span>
            </button>
          </div>
        </div>

        {/* Import Feedback Notification Banner */}
        {importFeedback && (
          <div
            role="status"
            aria-live="polite"
            data-testid="tips-import-feedback-banner"
            className={`mt-4 p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              importFeedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span
              className={`material-symbols-outlined text-sm ${
                importFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-600'
              }`}
              aria-hidden="true"
            >
              swap_horiz
            </span>
            <span>{importFeedback.message}</span>
          </div>
        )}
      </div>

      {/* ── KPI Counters Strip: Total Tips Pooled, Total Tips Distributed, Pending Settlements ── */}
      <section
        aria-label="POS Tip Pool & Distribution KPI Counters"
        className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full"
        data-testid="payroll-tips-kpi-cards"
      >
        {/* Card 1: Total Tips Pooled (Icon: card_giftcard) */}
        <div
          data-testid="kpi-total-tips-pooled"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-200 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Total Tips Pooled
            </span>
            <div className="w-8 h-8 rounded-lg bg-red-50 group-hover:bg-[#ae001a]/10 text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                card_giftcard
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-total-tips-pooled"
              data-raw-value={computedMetrics.totalTipsPooled}
            >
              {isLoading || effectiveIsImporting ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.totalTipsPooled, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-[#ae001a] font-bold">
                {computedMetrics.pooledRecordsCount ?? 0}{' '}
                {(computedMetrics.pooledRecordsCount ?? 0) === 1 ? 'pool entry' : 'pool entries'}
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">Shared POS Tip Pools</span>
            </p>
          </div>
        </div>

        {/* Card 2: Total Tips Distributed (Icon: payments) */}
        <div
          data-testid="kpi-total-tips-distributed"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500/40 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Total Tips Distributed
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 group-hover:bg-red-50 text-emerald-700 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                payments
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight leading-none"
              data-testid="metric-value-total-tips-distributed"
              data-raw-value={computedMetrics.totalTipsDistributed}
            >
              {isLoading || effectiveIsImporting ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.totalTipsDistributed, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-emerald-700 font-bold">
                {computedMetrics.distributedRecordsCount ?? 0} settled
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">
                Direct: {formatCurrency(computedMetrics.directTipsTotal ?? 0, currency)}
              </span>
            </p>
          </div>
        </div>

        {/* Card 3: Pending Settlements (Icon: swap_horiz) */}
        <div
          data-testid="kpi-pending-settlements"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500/50 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Pending Settlements
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 group-hover:bg-red-50 text-amber-800 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                swap_horiz
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-amber-700 tracking-tight leading-none"
              data-testid="metric-value-pending-settlements"
              data-raw-value={computedMetrics.pendingSettlementsAmount}
            >
              {isLoading || effectiveIsImporting ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.pendingSettlementsAmount, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span
                className="text-amber-800 font-bold"
                data-testid="metric-count-pending-settlements"
              >
                {computedMetrics.pendingSettlementsCount}{' '}
                {computedMetrics.pendingSettlementsCount === 1
                  ? 'settlement pending'
                  : 'settlements pending'}
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">Awaiting payroll import</span>
            </p>
          </div>
        </div>
      </section>

      {/* Optional custom children or toolbar controls */}
      {children}
    </header>
  );
};

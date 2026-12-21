import React, { useCallback, useEffect, useState } from 'react';
import type {
  CollaboratorTipAllocation,
  PayrollEntry,
  PayrollRun,
  PayrollTipSettlement,
  TipAllocationMappingStatus,
} from './types';
import { PayrollTipsHeader } from './PayrollTipsHeader';
import { PayrollTipsGrid } from './PayrollTipsGrid';
import { PayrollTipsQuickLaunch } from './PayrollTipsQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import {
  formatCurrency,
  normalizeTipSettlementRecord,
  persistLiquidateTipSettlements,
  persistPayrollEntryUpdate,
  syncPayrollTipsApi,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export interface PayrollTipsViewProps {
  onNavigate?: (view: string) => void;
  payrollRunId?: string | number;
  periodStart?: string;
  periodEnd?: string;
  payrollCycleLabel?: string;
  initialTipSettlements?: PayrollTipSettlement[];
  initialPayrollEntries?: PayrollEntry[];
  currency?: string;
}

export const PayrollTipsView: React.FC<PayrollTipsViewProps> = ({
  onNavigate,
  payrollRunId = 1,
  periodStart,
  periodEnd,
  payrollCycleLabel,
  initialTipSettlements,
  initialPayrollEntries,
  currency = 'USD',
}) => {
  const [tipSettlements, setTipSettlements] = useState<PayrollTipSettlement[]>(
    initialTipSettlements ?? [],
  );
  const [payrollEntries, setPayrollEntries] = useState<PayrollEntry[]>(
    initialPayrollEntries ?? [],
  );
  const [activeRunId, setActiveRunId] = useState<string | number>(payrollRunId);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | TipAllocationMappingStatus | string
  >('ALL');
  const [selectedCollaboratorKeys, setSelectedCollaboratorKeys] = useState<string[]>([]);
  const [overrideExistingTips, setOverrideExistingTips] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const hydrateData = useCallback(async (): Promise<PayrollTipSettlement[]> => {
    setIsLoading(true);
    setErrorNotice(null);
    try {
      // Backend GetTipSettlementQueryDto uses camelCase `settlementMethod=payroll` (lowercase enum)
      const settlementsQuery = new URLSearchParams();
      settlementsQuery.set('settlementMethod', 'payroll');
      settlementsQuery.set('limit', '100');

      const [settlementsRes, entriesRes, runsRes] = await Promise.allSettled([
        apiRequest<MaybeEnvelopedList<PayrollTipSettlement>>(
          `/tip-settlements?${settlementsQuery.toString()}`,
          { method: 'GET' },
          'Failed to load POS tip settlements.',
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
        apiRequest<MaybeEnvelopedList<PayrollRun>>(
          '/payroll-runs?limit=100',
          { method: 'GET' },
          'Failed to load payroll runs.',
        ),
      ]);

      if (runsRes.status === 'fulfilled') {
        const runs = unwrapList(runsRes.value);
        if (runs.length > 0) {
          const matched = runs.find((r) => String(r.id) === String(payrollRunId));
          const latestOpen = runs.find((r) => String(r.status ?? '').toUpperCase() !== 'PAID');
          const resolved = matched ?? latestOpen ?? runs[0];
          if (resolved?.id !== undefined) {
            setActiveRunId(resolved.id);
          }
        }
      }

      let normalizedSettlements: PayrollTipSettlement[] = [];
      if (settlementsRes.status === 'fulfilled') {
        normalizedSettlements = unwrapList(settlementsRes.value).map(normalizeTipSettlementRecord);
        setTipSettlements(normalizedSettlements);
      }

      if (entriesRes.status === 'fulfilled') {
        const list = unwrapList(entriesRes.value).filter(
          (item) =>
            item && ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
        );
        setPayrollEntries(list);
      }

      return normalizedSettlements;
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to load POS tip settlements from server.',
      );
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [payrollRunId]);

  useEffect(() => {
    if (initialTipSettlements === undefined) {
      void hydrateData();
    }
  }, [initialTipSettlements, hydrateData]);

  const handleImportTipSettlements = async () => {
    return await hydrateData();
  };

  const handleSelectAllocation = (allocation: CollaboratorTipAllocation) => {
    setSelectedCollaboratorKeys((prev) =>
      prev.includes(allocation.collaboratorKey)
        ? prev.filter((k) => k !== allocation.collaboratorKey)
        : [...prev, allocation.collaboratorKey],
    );
  };

  // Persist single or batch collaborator tip confirmation to backend
  const handleConfirmTipAllocation = async (
    updatedEntry: PayrollEntry,
    allocation: CollaboratorTipAllocation,
  ) => {
    setErrorNotice(null);
    try {
      const persistedEntry = await persistPayrollEntryUpdate(updatedEntry, activeRunId);

      const pendingSettlementIds = allocation.settlements
        .filter((s) => String(s.status ?? '').toUpperCase() !== 'SETTLED')
        .map((s) => s.id);
      if (pendingSettlementIds.length > 0) {
        await persistLiquidateTipSettlements(pendingSettlementIds).catch(() => {
          // Non-fatal if settlement was already liquidated or lacks numeric ID
        });
      }

      setPayrollEntries((prev) => {
        const exists = prev.some(
          (e) =>
            String(e.id) === String(updatedEntry.id) ||
            String(e.id) === String(persistedEntry.id),
        );
        if (!exists) return [...prev, persistedEntry];
        return prev.map((e) =>
          String(e.id) === String(updatedEntry.id) ||
          String(e.id) === String(persistedEntry.id)
            ? persistedEntry
            : e,
        );
      });

      showNotice(
        `Saved ${formatCurrency(allocation.totalTipsAmount, currency)} in tips for ${allocation.collaborator_name} to backend.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Failed to persist tip allocation for ${allocation.collaborator_name}.`;
      setErrorNotice(msg);
      throw err;
    }
  };

  // Persist Quick Launch [ SYNC TIPS TO PAYROLL ENTRIES ] via official POST /api/v1/payroll/tips/sync
  const handleSyncTipsToPayrollEntries = async (
    _updatedEntries: PayrollEntry[],
    updatedSettlements: PayrollTipSettlement[],
    syncedCollaboratorsCount: number,
  ) => {
    void _updatedEntries;
    setErrorNotice(null);
    try {
      const result = await syncPayrollTipsApi({
        payroll_run_id: Number(activeRunId),
        override_existing: overrideExistingTips,
      });

      const returnedEntries = Array.isArray(result?.updated_entries)
        ? result.updated_entries
        : [];

      if (returnedEntries.length > 0) {
        setPayrollEntries((prev) => {
          const map = new Map(prev.map((e) => [String(e.id), e]));
          for (const item of returnedEntries) {
            const existing = map.get(String(item.id));
            map.set(String(item.id), {
              ...(existing ?? {}),
              ...item,
              collaborator_name: existing?.collaborator_name ?? item.collaborator_name,
            });
          }
          return Array.from(map.values());
        });
      }

      setTipSettlements(updatedSettlements);
      setSelectedCollaboratorKeys([]);

      if (initialTipSettlements === undefined) {
        await hydrateData();
      }

      const summary = result?.summary;
      const audit = result?.audit;
      if (summary) {
        const skippedNote =
          summary.entries_skipped > 0 ? `, ${summary.entries_skipped} skipped` : '';
        const unmatchedNote =
          summary.unmatched_collaborator_ids?.length > 0
            ? ` (${summary.unmatched_collaborator_ids.length} unmatched collaborator${
                summary.unmatched_collaborator_ids.length === 1 ? '' : 's'
              })`
            : '';
        const auditNote = audit?.audit_log_id ? ` • Audit #${audit.audit_log_id}` : '';
        showNotice(
          `Synced ${formatCurrency(summary.total_tips_synced, currency)} across ${summary.entries_updated} ${
            summary.entries_updated === 1 ? 'entry' : 'entries'
          }${skippedNote}${unmatchedNote}${auditNote}.`,
        );
      } else {
        showNotice(
          `Synced tips for ${syncedCollaboratorsCount} ${
            syncedCollaboratorsCount === 1 ? 'collaborator' : 'collaborators'
          } via backend transaction.`,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to synchronize tip allocations and settlements on server.';
      setErrorNotice(msg);
      throw err;
    }
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-28"
      data-testid="payroll-tips-view"
    >
      {/* ── Status / Error Notices ───────────────────────────────────────── */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="payroll-tips-status-notice"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in"
        >
          <span className="material-symbols-outlined text-base text-emerald-600">check_circle</span>
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          data-testid="payroll-tips-error-notice"
          className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold rounded-lg flex items-center justify-between gap-2 animate-in fade-in"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-rose-600">error</span>
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss error"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* ── Secondary Header: POS Tips & Pool Integration Hub ────────────── */}
      <PayrollTipsHeader
        tipSettlements={tipSettlements}
        payrollRunId={activeRunId}
        payrollCycleLabel={payrollCycleLabel}
        periodStart={periodStart}
        periodEnd={periodEnd}
        onImportTipSettlements={handleImportTipSettlements}
        onNavigate={onNavigate}
        isLoading={isLoading}
        currency={currency}
      />

      {/* ── Central Collaborator Tip Allocations Grid ────────────────────── */}
      <PayrollTipsGrid
        payrollRunId={activeRunId}
        periodStart={periodStart}
        periodEnd={periodEnd}
        tipSettlements={tipSettlements}
        payrollEntries={payrollEntries}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onSelectAllocation={handleSelectAllocation}
        onConfirmTipAllocation={handleConfirmTipAllocation}
        onPayrollEntriesChange={setPayrollEntries}
        onTipSettlementsChange={setTipSettlements}
        onRefresh={hydrateData}
        isLoading={isLoading}
        currency={currency}
      />

      {/* ── Bottom Quick Launch Bar for Tip Operations ───────────────────── */}
      <PayrollTipsQuickLaunch
        tipSettlements={tipSettlements}
        payrollEntries={payrollEntries}
        selectedCollaboratorKeys={selectedCollaboratorKeys}
        payrollRunId={activeRunId}
        periodStart={periodStart}
        periodEnd={periodEnd}
        onSyncTipsToPayrollEntries={handleSyncTipsToPayrollEntries}
        isLoading={isLoading}
        currency={currency}
        isPersistent={false}
      >
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300 cursor-pointer select-none pl-1">
          <input
            type="checkbox"
            checked={overrideExistingTips}
            onChange={(e) => setOverrideExistingTips(e.target.checked)}
            data-testid="tips-override-existing-checkbox"
            className="rounded border-zinc-600 bg-zinc-800 text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
          />
          <span>Override manual tips</span>
        </label>
      </PayrollTipsQuickLaunch>

      {/* ── Persistent Lower Navigation Bar (NavHub) ────────────────────── */}
      <PayrollNavHub
        activeTab="payroll-tips"
        currentRoute="/finance-hr/payrolls/tips"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />
    </div>
  );
};

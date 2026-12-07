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

  // Persist Quick Launch [ SYNC TIPS TO PAYROLL ENTRIES ] to backend
  const handleSyncTipsToPayrollEntries = async (
    updatedEntries: PayrollEntry[],
    updatedSettlements: PayrollTipSettlement[],
    syncedCollaboratorsCount: number,
  ) => {
    setErrorNotice(null);
    try {
      const prevTipsByEntryId = new Map(
        payrollEntries.map((e) => [String(e.id), Number(e.tips_amount ?? 0)]),
      );

      const entriesToPersist = updatedEntries.filter((entry) => {
        const key = String(entry.id);
        if (!prevTipsByEntryId.has(key)) return true;
        return prevTipsByEntryId.get(key) !== Number(entry.tips_amount ?? 0);
      });

      const persistedList = await Promise.all(
        entriesToPersist.map((entry) => persistPayrollEntryUpdate(entry, activeRunId)),
      );
      const persistedByOldId = new Map<string, PayrollEntry>();
      entriesToPersist.forEach((orig, idx) => {
        persistedByOldId.set(String(orig.id), persistedList[idx]);
      });

      const prevStatusBySettlementId = new Map(
        tipSettlements.map((s) => [String(s.id), String(s.status ?? '').toUpperCase()]),
      );
      const settlementIdsToLiquidate = updatedSettlements
        .filter(
          (s) =>
            String(s.status ?? '').toUpperCase() === 'SETTLED' &&
            prevStatusBySettlementId.get(String(s.id)) !== 'SETTLED',
        )
        .map((s) => s.id);
      if (settlementIdsToLiquidate.length > 0) {
        await persistLiquidateTipSettlements(settlementIdsToLiquidate).catch(() => {
          // Non-fatal if settlements were already liquidated
        });
      }

      const mergedEntries = updatedEntries.map(
        (entry) => persistedByOldId.get(String(entry.id)) ?? entry,
      );
      setPayrollEntries(mergedEntries);
      setTipSettlements(updatedSettlements);
      setSelectedCollaboratorKeys([]);

      showNotice(
        `Synced and persisted tips for ${syncedCollaboratorsCount} ${
          syncedCollaboratorsCount === 1 ? 'collaborator' : 'collaborators'
        } to backend.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to persist tip synchronization to server.';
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
      />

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

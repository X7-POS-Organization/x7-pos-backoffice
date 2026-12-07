import React, { useState, useEffect, useCallback } from 'react';
import type {
  PayrollAdjustment,
  PayrollAdjustmentFilterType,
  PayrollEntry,
} from './types';
import { PayrollAdjustmentsHeader } from './PayrollAdjustmentsHeader';
import { PayrollAdjustmentsGrid } from './PayrollAdjustmentsGrid';
import { PayrollAdjustmentsQuickLaunch } from './PayrollAdjustmentsQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import { NewPayrollAdjustmentModal } from './NewPayrollAdjustmentModal';
import {
  isPayrollEntrySoftDeleted,
  persistPayrollEntryUpdate,
} from './payroll-entries-helpers';
import { apiRequest } from '@/shared/api/http';

export interface PayrollAdjustmentsViewProps {
  onNavigate?: (view: string) => void;
  payrollRunId?: string | number;
}

export const PayrollAdjustmentsView: React.FC<PayrollAdjustmentsViewProps> = ({
  onNavigate,
  payrollRunId = 1,
}) => {
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([]);
  const [payrollEntries, setPayrollEntries] = useState<PayrollEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<PayrollAdjustmentFilterType>('ALL');
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Hydrate adjustments from backend API
  const hydrateAdjustments = useCallback(async () => {
    setIsLoading(true);
    try {
      const [adjRes, entriesRes] = await Promise.allSettled([
        apiRequest<{ data?: PayrollAdjustment[] } | PayrollAdjustment[]>(
          '/payroll-adjustments?limit=100',
          { method: 'GET' },
          'Failed to fetch payroll adjustments',
        ),
        apiRequest<{ data?: PayrollEntry[] } | PayrollEntry[]>(
          `/payroll-entries?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`,
          { method: 'GET' },
          'Failed to fetch payroll entries',
        ),
      ]);

      let entriesList: PayrollEntry[] = [];
      if (entriesRes.status === 'fulfilled') {
        const raw = Array.isArray(entriesRes.value) ? entriesRes.value : entriesRes.value?.data;
        if (Array.isArray(raw)) {
          entriesList = raw.filter(
            (item) =>
              item && ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
          );
          setPayrollEntries(entriesList);
        }
      }

      if (adjRes.status === 'fulfilled') {
        const list = Array.isArray(adjRes.value) ? adjRes.value : adjRes.value?.data;
        if (Array.isArray(list)) {
          const normalized = list.map((adj) => {
            const matchedEntry = entriesList.find(
              (e) => String(e.id) === String(adj.payroll_entry_id),
            );
            return {
              ...adj,
              adjustment_type: (adj.adjustment_type || 'bonus').toUpperCase(),
              amount: Math.abs(Number(adj.amount)),
              collaborator_name:
                adj.collaborator_name ||
                matchedEntry?.collaborator_name ||
                (matchedEntry?.collaborator_id ? `Collaborator #${matchedEntry.collaborator_id}` : undefined) ||
                `Entry #${adj.payroll_entry_id}`,
            };
          });
          setAdjustments(normalized);
        }
      }
    } catch {
      // Backend error or route not reachable
    } finally {
      setIsLoading(false);
    }
  }, [payrollRunId]);

  useEffect(() => {
    void hydrateAdjustments();
  }, [hydrateAdjustments]);

  const handleNewAdjustment = () => {
    setIsNewModalOpen(true);
  };

  const handleSaveAdjustment = (newAdj: PayrollAdjustment) => {
    setAdjustments((prev) => [newAdj, ...prev]);
    setStatusNotice(
      `Successfully created ${newAdj.adjustment_type.toLowerCase()} of $${Number(newAdj.amount).toFixed(2)} for ${newAdj.collaborator_name}.`,
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleApplyBulkBonus = async (amount = 100, description = 'Bulk team bonus') => {
    const activeEntries = payrollEntries.filter((e) => !isPayrollEntrySoftDeleted(e));
    if (activeEntries.length === 0) {
      setIsNewModalOpen(true);
      setStatusNotice('No active payroll entries found for bulk bonus — create an adjustment manually.');
      setTimeout(() => setStatusNotice(null), 3500);
      return;
    }

    setErrorNotice(null);
    try {
      const createdAdjustments: PayrollAdjustment[] = [];
      for (const entry of activeEntries) {
        const res = await apiRequest<{ data?: PayrollAdjustment } | PayrollAdjustment>(
          '/payroll-adjustments',
          {
            method: 'POST',
            body: JSON.stringify({
              payroll_entry_id: Number(entry.id),
              adjustment_type: 'bonus',
              amount,
              description,
            }),
          },
          `Failed to apply bulk bonus to payroll entry #${entry.id}.`,
        );
        const raw: Partial<PayrollAdjustment> =
          res && typeof res === 'object' && 'data' in res && res.data
            ? (res.data as Partial<PayrollAdjustment>)
            : (res as Partial<PayrollAdjustment>);
        createdAdjustments.push({
          ...raw,
          id: raw?.id ?? Date.now() + createdAdjustments.length,
          payroll_entry_id: raw?.payroll_entry_id ?? entry.id,
          adjustment_type: 'BONUS',
          amount,
          description: raw?.description ?? description,
          collaborator_name:
            entry.collaborator_name ||
            (entry.collaborator_id ? `Collaborator #${entry.collaborator_id}` : `Entry #${entry.id}`),
          created_at: raw?.created_at ?? new Date().toISOString(),
          deleted_at: null,
        });
      }

      setAdjustments((prev) => [...createdAdjustments, ...prev]);
      setStatusNotice(
        `Applied and saved bulk bonus of $${amount.toFixed(2)} across ${createdAdjustments.length} payroll ${
          createdAdjustments.length === 1 ? 'entry' : 'entries'
        }.`,
      );
      setTimeout(() => setStatusNotice(null), 4000);
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Failed to apply bulk bonus on server.',
      );
    }
  };

  const handleImportDeductions = (file?: File) => {
    setStatusNotice(`Importing deductions${file ? ` from ${file.name}` : ''}...`);
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const handlePayrollEntryRecalculated = async (updatedEntry: PayrollEntry) => {
    setErrorNotice(null);
    try {
      const persisted = await persistPayrollEntryUpdate(updatedEntry, payrollRunId);
      setPayrollEntries((prev) =>
        prev.map((e) => (String(e.id) === String(persisted.id) ? persisted : e)),
      );
    } catch (err) {
      setErrorNotice(
        err instanceof Error
          ? err.message
          : `Failed to persist recalculated totals for payroll entry #${updatedEntry.id}.`,
      );
    }
  };

  const handleReSync = async (recalculatedEntries?: PayrollEntry[]) => {
    if (!recalculatedEntries || recalculatedEntries.length === 0) {
      setStatusNotice('Re-synced 0 payroll entries with current adjustments.');
      setTimeout(() => setStatusNotice(null), 3500);
      return;
    }

    setErrorNotice(null);
    try {
      const persisted = await Promise.all(
        recalculatedEntries.map((entry) => persistPayrollEntryUpdate(entry, payrollRunId)),
      );
      setPayrollEntries(persisted);
      setStatusNotice(
        `Re-synced and persisted ${persisted.length} payroll ${
          persisted.length === 1 ? 'entry' : 'entries'
        } with current adjustments.`,
      );
      setTimeout(() => setStatusNotice(null), 4000);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to persist re-synced payroll entries to server.';
      setErrorNotice(msg);
      throw err;
    }
  };

  const handleAdjustmentReport = () => {
    setStatusNotice('Exporting adjustment report...');
    setTimeout(() => setStatusNotice(null), 3500);
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-24"
      data-testid="payroll-adjustments-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-700 text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in"
        >
          <span className="material-symbols-outlined text-base">info</span>
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          data-testid="payroll-adjustments-error-notice"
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

      {/* ── Specialized Workspace Header with Bonuses vs Deductions KPIs ─ */}
      <PayrollAdjustmentsHeader
        adjustments={adjustments}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedType={selectedFilter}
        onTypeFilterChange={setSelectedFilter}
        onNewAdjustmentClick={handleNewAdjustment}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      {/* ── Structured Adjustments Data Grid ───────────────────────────── */}
      <PayrollAdjustmentsGrid
        adjustments={adjustments}
        payrollEntries={payrollEntries}
        searchQuery={searchQuery}
        selectedType={selectedFilter}
        selectedRowIds={selectedRowIds}
        onSelectAdjustment={(adj) => {
          setSelectedRowIds((prev) =>
            prev.includes(adj.id) ? prev.filter((id) => id !== adj.id) : [...prev, adj.id],
          );
        }}
        onAdjustmentsChange={setAdjustments}
        onPayrollEntryRecalculated={handlePayrollEntryRecalculated}
        payrollRunId={payrollRunId}
        isLoading={isLoading}
        onRefresh={hydrateAdjustments}
      />

      {/* ── Bottom-Anchored Quick Launch Action Bar ─────────────────────── */}
      <PayrollAdjustmentsQuickLaunch
        adjustments={adjustments}
        payrollEntries={payrollEntries}
        selectedRowIds={selectedRowIds}
        onApplyBulkBonus={() => void handleApplyBulkBonus(100)}
        onImportDeductionsCsv={handleImportDeductions}
        onReSyncWithEntries={handleReSync}
        onAdjustmentReport={handleAdjustmentReport}
        isPersistent={false}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ───────────────────── */}
      <PayrollNavHub
        activeTab="payroll-adjustments"
        currentRoute="/finance-hr/payrolls/adjustments"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />

      {/* ── New Payroll Adjustment Modal ─────────────────────────────────── */}
      <NewPayrollAdjustmentModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSave={handleSaveAdjustment}
        payrollRunId={payrollRunId}
        payrollEntries={payrollEntries}
      />
    </div>
  );
};

import React, { useState, useEffect, useCallback, useId } from 'react';
import type { PayrollEntry, PayrollRun } from './types';
import { PayrollEntriesHeader } from './PayrollEntriesHeader';
import { PayrollEntriesGrid } from './PayrollEntriesGrid';
import { PayrollEntriesQuickLaunch } from './PayrollEntriesQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import { ManualPayrollEntryModal } from './ManualPayrollEntryModal';
import {
  formatPayrollDate,
  isPayrollEntrySoftDeleted,
  normalizePayrollRunRecord,
  persistPayrollEntryUpdate,
} from './payroll-entries-helpers';
import { apiRequest } from '@/shared/api/http';

export interface PayrollEntriesViewProps {
  onNavigate?: (view: string) => void;
  payrollRunId?: string | number;
}

export const PayrollEntriesView: React.FC<PayrollEntriesViewProps> = ({
  onNavigate,
  payrollRunId,
}) => {
  const runSelectorId = useId();
  const [availableRuns, setAvailableRuns] = useState<PayrollRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | number>(payrollRunId ?? 1);
  const [entries, setEntries] = useState<PayrollEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const fetchEntriesForRun = useCallback(
    async (targetRunId: string | number, collabMap?: Map<string | number, string>) => {
      const [entriesRes, collabsRes] = await Promise.allSettled([
        apiRequest<{ data?: PayrollEntry[] } | PayrollEntry[]>(
          `/payroll-entries?payroll_run_id=${encodeURIComponent(targetRunId)}&limit=100`,
          { method: 'GET' },
          'Failed to fetch payroll entries',
        ),
        collabMap
          ? Promise.resolve(null)
          : apiRequest<{ data?: Array<{ id: number; name?: string; first_name?: string; last_name?: string }> }>(
              '/collaborators?limit=100',
              { method: 'GET' },
              'Failed to fetch collaborators',
            ),
      ]);

      const resolvedCollabMap = collabMap ?? new Map<string | number, string>();
      if (!collabMap && collabsRes.status === 'fulfilled' && collabsRes.value) {
        const collabs = Array.isArray(collabsRes.value)
          ? collabsRes.value
          : collabsRes.value?.data ?? [];
        collabs.forEach(
          (c: { id: number; name?: string; first_name?: string; last_name?: string }) => {
            const fullName = c.name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim();
            resolvedCollabMap.set(c.id, fullName || `Collaborator #${c.id}`);
          },
        );
      }

      if (entriesRes.status === 'fulfilled') {
        const rawList = Array.isArray(entriesRes.value)
          ? entriesRes.value
          : entriesRes.value?.data;
        if (Array.isArray(rawList)) {
          const enriched = rawList.map((entry) => ({
            ...entry,
            collaborator_name:
              entry.collaborator_name ||
              (entry.collaborator_id ? resolvedCollabMap.get(entry.collaborator_id) : undefined) ||
              entry.collaborator?.name ||
              `Collaborator #${entry.collaborator_id ?? entry.id}`,
          }));
          setEntries(enriched);
        }
      }

      return resolvedCollabMap;
    },
    [],
  );

  // Hydrate entries from backend API and load available Payroll Runs for cycle selection
  const hydrateEntries = useCallback(
    async (requestedRunId?: string | number) => {
      setIsLoading(true);
      try {
        const initialTargetRunId = requestedRunId ?? payrollRunId ?? activeRunId;

        const [entriesRes, collabsRes, runsRes] = await Promise.allSettled([
          apiRequest<{ data?: PayrollEntry[] } | PayrollEntry[]>(
            `/payroll-entries?payroll_run_id=${encodeURIComponent(initialTargetRunId)}&limit=100`,
            { method: 'GET' },
            'Failed to fetch payroll entries',
          ),
          apiRequest<{ data?: Array<{ id: number; name?: string; first_name?: string; last_name?: string }> }>(
            '/collaborators?limit=100',
            { method: 'GET' },
            'Failed to fetch collaborators',
          ),
          apiRequest<{ data?: PayrollRun[] } | PayrollRun[]>(
            '/payroll-runs?limit=100',
            { method: 'GET' },
            'Failed to fetch payroll runs',
          ),
        ]);

        const collabs =
          collabsRes.status === 'fulfilled'
            ? Array.isArray(collabsRes.value)
              ? collabsRes.value
              : collabsRes.value?.data ?? []
            : [];
        const collabMap = new Map<string | number, string>();
        collabs.forEach(
          (c: { id: number; name?: string; first_name?: string; last_name?: string }) => {
            const fullName = c.name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim();
            collabMap.set(c.id, fullName || `Collaborator #${c.id}`);
          },
        );

        let resolvedRunId: string | number = initialTargetRunId;
        if (runsRes.status === 'fulfilled' && runsRes.value) {
          const rawRuns = Array.isArray(runsRes.value) ? runsRes.value : runsRes.value?.data ?? [];
          const normalizedRuns = rawRuns
            .filter(
              (r): r is PayrollRun =>
                Boolean(r) && typeof r === 'object' && ('period_start' in r || 'status' in r),
            )
            .map(normalizePayrollRunRecord);

          if (normalizedRuns.length > 0) {
            setAvailableRuns(normalizedRuns);

            const explicitId = requestedRunId ?? payrollRunId;
            const matchedExplicit =
              explicitId !== undefined
                ? normalizedRuns.find((r) => String(r.id) === String(explicitId))
                : undefined;
            const preferredRun =
              matchedExplicit ??
              normalizedRuns.find((r) => String(r.status ?? '').toUpperCase() === 'DRAFT') ??
              normalizedRuns.find((r) => String(r.status ?? '').toUpperCase() === 'CALCULATED') ??
              normalizedRuns.find((r) => String(r.status ?? '').toUpperCase() === 'APPROVED') ??
              normalizedRuns[0];

            if (preferredRun?.id !== undefined) {
              resolvedRunId = preferredRun.id;
              setActiveRunId(preferredRun.id);
            }
          }
        }

        // If the resolved run differs from the initial query, fetch entries for the resolved run
        if (String(resolvedRunId) !== String(initialTargetRunId)) {
          await fetchEntriesForRun(resolvedRunId, collabMap);
        } else if (entriesRes.status === 'fulfilled') {
          const rawList = Array.isArray(entriesRes.value)
            ? entriesRes.value
            : entriesRes.value?.data;
          if (Array.isArray(rawList)) {
            const enriched = rawList.map((entry) => ({
              ...entry,
              collaborator_name:
                entry.collaborator_name ||
                (entry.collaborator_id ? collabMap.get(entry.collaborator_id) : undefined) ||
                entry.collaborator?.name ||
                `Collaborator #${entry.collaborator_id ?? entry.id}`,
            }));
            setEntries(enriched);
          }
        }
      } catch {
        // Backend error or route not reachable
      } finally {
        setIsLoading(false);
      }
    },
    [payrollRunId, activeRunId, fetchEntriesForRun],
  );

  useEffect(() => {
    void hydrateEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payrollRunId]);

  const handleRunSelectionChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRunId = e.target.value;
    if (!nextRunId) return;
    setActiveRunId(nextRunId);
    setSelectedRowIds([]);
    setIsLoading(true);
    try {
      await fetchEntriesForRun(nextRunId);
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualEntryClick = () => {
    setIsManualModalOpen(true);
  };

  const handleSaveEntry = (newEntry: PayrollEntry) => {
    setEntries((prev) => [newEntry, ...prev]);
    setErrorNotice(null);
    setStatusNotice(`Successfully registered payroll entry for ${newEntry.collaborator_name}.`);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleRecalculateNetPay = async (recalculated: PayrollEntry[]) => {
    setErrorNotice(null);
    const selectedSet =
      selectedRowIds.length > 0 ? new Set(selectedRowIds.map(String)) : null;

    const targetEntries = recalculated.filter(
      (entry) =>
        !isPayrollEntrySoftDeleted(entry) &&
        (!selectedSet || selectedSet.has(String(entry.id))),
    );

    try {
      const persisted = await Promise.all(
        targetEntries.map((entry) => persistPayrollEntryUpdate(entry, activeRunId)),
      );
      const persistedMap = new Map(persisted.map((item) => [String(item.id), item]));
      setEntries(recalculated.map((item) => persistedMap.get(String(item.id)) ?? item));
      setStatusNotice(
        `Recalculated and saved gross & net pay for ${persisted.length} payroll ${
          persisted.length === 1 ? 'entry' : 'entries'
        }.`,
      );
      setTimeout(() => setStatusNotice(null), 4000);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to persist recalculated payroll entries to server.';
      setErrorNotice(msg);
      throw err;
    }
  };

  const handleBulkAdjustments = () => {
    if (onNavigate) {
      onNavigate('payroll-adjustments');
    } else {
      setStatusNotice('Bulk Adjustments drawer requested.');
      setTimeout(() => setStatusNotice(null), 3500);
    }
  };

  const handleAuditTaxes = () => {
    if (onNavigate) {
      onNavigate('payroll-tax-detail');
    } else {
      setStatusNotice('Audit Taxes initiated for payroll entries.');
      setTimeout(() => setStatusNotice(null), 3500);
    }
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-24"
      data-testid="payroll-entries-view"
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
          data-testid="payroll-entries-error-notice"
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

      {/* ── Specialized Workspace Header with Real-Time KPIs ────────────── */}
      <PayrollEntriesHeader
        entries={entries}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onManualEntryClick={handleManualEntryClick}
        onNavigate={onNavigate}
        isLoading={isLoading}
      >
        {availableRuns.length > 0 && (
          <div className="bg-white border border-[#e8e2d8] rounded-xl px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f5e5e]">
              <span
                className="material-symbols-outlined text-base text-[#ae001a]"
                aria-hidden="true"
              >
                calendar_month
              </span>
              <label
                htmlFor={runSelectorId}
                className="font-bold uppercase tracking-wider text-[11px]"
              >
                Payroll Run Cycle:
              </label>
              <select
                id={runSelectorId}
                data-testid="entries-payroll-run-selector"
                value={String(activeRunId)}
                onChange={(e) => void handleRunSelectionChange(e)}
                disabled={isLoading}
                className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg px-3 py-1.5 text-xs font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] cursor-pointer"
              >
                {availableRuns.map((run) => {
                  const periodText =
                    run.period_start && run.period_end
                      ? `${formatPayrollDate(run.period_start)} – ${formatPayrollDate(run.period_end)}`
                      : `Cycle #${run.id}`;
                  return (
                    <option key={String(run.id)} value={String(run.id)}>
                      Run #{run.id} • {periodText} ({String(run.status).toUpperCase()})
                    </option>
                  );
                })}
              </select>
            </div>
            <span className="text-[11px] text-[#8a8880] font-medium">
              Manual entries &amp; recalculations apply to Run #{activeRunId}
            </span>
          </div>
        )}
      </PayrollEntriesHeader>

      {/* ── Structured Data Grid ────────────────────────────────────────── */}
      <PayrollEntriesGrid
        payrollRunId={activeRunId}
        entries={entries}
        searchQuery={searchQuery}
        selectedRowIds={selectedRowIds}
        onEntriesChange={setEntries}
        onSelectEntry={(entry) => {
          setSelectedRowIds((prev) =>
            prev.includes(entry.id) ? prev.filter((id) => id !== entry.id) : [...prev, entry.id],
          );
        }}
        isLoading={isLoading}
        onRefresh={() => void hydrateEntries(activeRunId)}
      />

      {/* ── Bottom-Anchored Quick Launch Toolbar ────────────────────────── */}
      <PayrollEntriesQuickLaunch
        entries={entries}
        selectedRowIds={selectedRowIds}
        onRecalculateNetPay={handleRecalculateNetPay}
        onBulkAdjustments={handleBulkAdjustments}
        onAuditTaxes={handleAuditTaxes}
        isPersistent={false}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ───────────────────── */}
      <PayrollNavHub
        activeTab="payroll-entries"
        currentRoute="/finance-hr/payrolls/entries"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />

      {/* ── Manual Payroll Entry Modal ──────────────────────────────────── */}
      <ManualPayrollEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        onSave={handleSaveEntry}
        payrollRunId={activeRunId}
      />
    </div>
  );
};

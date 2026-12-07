import React, { useState, useEffect, useCallback } from 'react';
import type {
  PayrollEntry,
  PayrollRun,
  PayrollTimeLogEntry,
  TimeLogAuditRecord,
} from './types';
import { PayrollTimeSyncHeader } from './PayrollTimeSyncHeader';
import { PayrollTimeSyncGrid } from './PayrollTimeSyncGrid';
import { PayrollTimeSyncQuickLaunch } from './PayrollTimeSyncQuickLaunch';
import { PayrollNavHub } from './PayrollNavHub';
import { isOpenUnfinishedTimeLog, parseMonetaryValue } from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export interface PayrollTimeSyncViewProps {
  onNavigate?: (view: string) => void;
  payrollRunId?: string | number;
  initialTimeLogs?: PayrollTimeLogEntry[];
  initialEntries?: PayrollEntry[];
}

interface RawCollaborator {
  id: number | string;
  name?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
}

const isPayrollEntryLike = (item: unknown): item is PayrollEntry => {
  if (!item || typeof item !== 'object') return false;
  return 'base_pay' in item || 'gross_total' in item || 'net_total' in item;
};

const extractItem = <T,>(res: { data?: T } | T): Partial<T> => {
  if (res && typeof res === 'object' && 'data' in res && res.data) {
    return res.data as Partial<T>;
  }
  return (res ?? {}) as Partial<T>;
};

export const PayrollTimeSyncView: React.FC<PayrollTimeSyncViewProps> = ({
  onNavigate,
  payrollRunId = 1,
  initialTimeLogs,
  initialEntries,
}) => {
  const [timeLogs, setTimeLogs] = useState<PayrollTimeLogEntry[]>(initialTimeLogs ?? []);
  const [entries, setEntries] = useState<PayrollEntry[]>(initialEntries ?? []);
  const [activeRunId, setActiveRunId] = useState<number>(Number(payrollRunId) || 1);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [syncStatusFilter, setSyncStatusFilter] = useState<'ALL' | 'SYNCED' | 'PENDING' | string>('ALL');
  const [selectedRowIds, setSelectedRowIds] = useState<(string | number)[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Hydrate time entries, payroll entries, collaborators, and active run from backend API
  const hydrateData = useCallback(async (): Promise<PayrollTimeLogEntry[]> => {
    setIsLoading(true);
    setErrorNotice(null);
    try {
      const [logsRes, entriesRes, collabsRes, runsRes] = await Promise.allSettled([
        apiRequest<MaybeEnvelopedList<PayrollTimeLogEntry>>(
          '/collaborator-time-entries?limit=100',
          { method: 'GET' },
          'Failed to fetch collaborator time entries',
        ),
        apiRequest<MaybeEnvelopedList<PayrollEntry>>(
          `/payroll-entries?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`,
          { method: 'GET' },
          'Failed to fetch payroll entries',
        ).catch(() =>
          apiRequest<MaybeEnvelopedList<PayrollEntry>>(
            '/payroll-entries?limit=100',
            { method: 'GET' },
            'Failed to fetch payroll entries',
          ),
        ),
        apiRequest<MaybeEnvelopedList<RawCollaborator>>(
          '/collaborators?limit=100',
          { method: 'GET' },
          'Failed to fetch collaborators',
        ),
        apiRequest<MaybeEnvelopedList<PayrollRun>>(
          '/payroll-runs?limit=100',
          { method: 'GET' },
          'Failed to fetch payroll runs',
        ),
      ]);

      const collabNameMap = new Map<string, string>();
      const collabRoleMap = new Map<string, string>();
      if (collabsRes.status === 'fulfilled') {
        for (const c of unwrapList(collabsRes.value)) {
          const fullName = c.name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim();
          if (fullName) collabNameMap.set(String(c.id), fullName);
          if (c.role) collabRoleMap.set(String(c.id), c.role);
        }
      }

      if (runsRes.status === 'fulfilled') {
        const runs = unwrapList(runsRes.value);
        if (runs.length > 0) {
          const matchingPropRun = runs.find((r) => String(r.id) === String(payrollRunId));
          const latestOpenRun = runs.find((r) => String(r.status ?? '').toUpperCase() !== 'PAID');
          const resolvedRun = matchingPropRun ?? latestOpenRun ?? runs[0];
          if (resolvedRun && Number(resolvedRun.id) > 0) {
            setActiveRunId(Number(resolvedRun.id));
          }
        }
      }

      let hydratedEntries: PayrollEntry[] = [];
      if (entriesRes.status === 'fulfilled') {
        hydratedEntries = unwrapList(entriesRes.value)
          .filter(isPayrollEntryLike)
          .map((entry) => ({
            ...entry,
            collaborator_name:
              entry.collaborator_name ||
              entry.collaborator?.name ||
              (entry.collaborator_id ? collabNameMap.get(String(entry.collaborator_id)) : undefined) ||
              `Collaborator #${entry.collaborator_id ?? entry.id}`,
          }));
        setEntries(hydratedEntries);
      }

      let enrichedLogs: PayrollTimeLogEntry[] = [];
      if (logsRes.status === 'fulfilled') {
        const rawLogs = unwrapList(logsRes.value);
        enrichedLogs = rawLogs.map((log) => {
          const nestedCollab = (log as { collaborator?: { name?: string; role?: string } }).collaborator;
          const collabIdKey = log.collaborator_id !== undefined ? String(log.collaborator_id) : '';
          const reg = parseMonetaryValue(log.regular_hours);
          const ot = parseMonetaryValue(log.overtime_hours);
          const dot = parseMonetaryValue(log.double_overtime_hours);
          const total = parseMonetaryValue(log.total_hours) || Math.round((reg + ot + dot) * 100) / 100;
          const isApproved = Boolean(log.approved);
          const resolvedStatus =
            log.sync_status ||
            (log.payroll_entry_id || isApproved ? 'SYNCED' : 'PENDING');

          return {
            ...log,
            collaborator_name:
              log.collaborator_name ||
              nestedCollab?.name ||
              (collabIdKey ? collabNameMap.get(collabIdKey) : undefined) ||
              `Collaborator #${log.collaborator_id ?? log.id}`,
            collaborator_role:
              log.collaborator_role ||
              nestedCollab?.role ||
              (collabIdKey ? collabRoleMap.get(collabIdKey) : undefined),
            regular_hours: reg,
            overtime_hours: ot,
            double_overtime_hours: dot,
            total_hours: total,
            is_overridden: log.is_overridden ?? Boolean(log.is_edited),
            approved: isApproved,
            sync_status: resolvedStatus,
          };
        });

        setTimeLogs((prev) =>
          enrichedLogs.map((nextLog) => {
            const existing = prev.find((p) => String(p.id) === String(nextLog.id));
            return existing?.audit_logs?.length && !nextLog.audit_logs?.length
              ? { ...nextLog, audit_logs: existing.audit_logs }
              : nextLog;
          }),
        );
      }

      return enrichedLogs;
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to synchronize HR time entries from server.',
      );
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [payrollRunId]);

  useEffect(() => {
    if (initialTimeLogs === undefined) {
      void hydrateData();
    }
  }, [initialTimeLogs, hydrateData]);

  const showNotice = (msg: string) => {
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const showError = (msg: string) => {
    setStatusNotice(null);
    setErrorNotice(msg);
  };

  const handleFetchAndSync = async (): Promise<PayrollTimeLogEntry[]> => {
    const freshLogs = await hydrateData();
    showNotice(`HR Time tracking synchronized (${freshLogs.length} records loaded).`);
    return freshLogs;
  };

  const handleSelectTimeLog = (log: PayrollTimeLogEntry) => {
    setSelectedRowIds((prev) =>
      prev.some((id) => String(id) === String(log.id))
        ? prev.filter((id) => String(id) !== String(log.id))
        : [...prev, log.id],
    );
  };

  // Persist manual hours override to PUT /collaborator-time-entries/:id
  const handleOverrideHours = async (
    updatedEntry: PayrollTimeLogEntry,
    auditRecord: TimeLogAuditRecord,
  ): Promise<PayrollTimeLogEntry> => {
    setErrorNotice(null);
    const parsedRegular = parseMonetaryValue(updatedEntry.regular_hours);
    const parsedOvertime = parseMonetaryValue(updatedEntry.overtime_hours);
    const totalHours = parsedRegular + parsedOvertime;
    const breakMinutes = Number(updatedEntry.break_minutes ?? 0);

    const parsedClockIn = updatedEntry.clock_in ? new Date(updatedEntry.clock_in) : null;
    const baseClockIn =
      parsedClockIn && !Number.isNaN(parsedClockIn.getTime())
        ? parsedClockIn
        : new Date(new Date().setUTCHours(9, 0, 0, 0));
    const computedClockOut = new Date(
      baseClockIn.getTime() + Math.round((totalHours * 60 + breakMinutes) * 60_000),
    );

    const reasonText = auditRecord.notes
      ? `${auditRecord.reason} — ${auditRecord.notes}`
      : auditRecord.reason;

    const putOverride = (payload: Record<string, unknown>) =>
      apiRequest<{ data?: PayrollTimeLogEntry } | PayrollTimeLogEntry>(
        `/collaborator-time-entries/${encodeURIComponent(updatedEntry.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        'Failed to save hours override to server.',
      );

    let res: { data?: PayrollTimeLogEntry } | PayrollTimeLogEntry;
    try {
      res = await putOverride({
        clock_in: baseClockIn.toISOString(),
        clock_out: computedClockOut.toISOString(),
        break_minutes: breakMinutes,
        regular_hours: parsedRegular,
        overtime_hours: parsedOvertime,
        adjustment_reason: reasonText,
      });
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
      if (
        msg.includes('regular_hours') ||
        msg.includes('overtime_hours') ||
        msg.includes('should not exist')
      ) {
        // Strict UpdateTimeEntryDto recalculates hours on the server from timestamps
        res = await putOverride({
          clock_in: baseClockIn.toISOString(),
          clock_out: computedClockOut.toISOString(),
          break_minutes: breakMinutes,
          adjustment_reason: reasonText,
        });
      } else {
        throw firstErr;
      }
    }

    const serverItem = extractItem<PayrollTimeLogEntry>(res);
    const savedRegular =
      serverItem.regular_hours !== undefined
        ? parseMonetaryValue(serverItem.regular_hours)
        : parsedRegular;
    const savedOvertime =
      serverItem.overtime_hours !== undefined
        ? parseMonetaryValue(serverItem.overtime_hours)
        : parsedOvertime;
    const savedDoubleOt = parseMonetaryValue(
      serverItem.double_overtime_hours ?? updatedEntry.double_overtime_hours,
    );

    const persistedEntry: PayrollTimeLogEntry = {
      ...updatedEntry,
      ...serverItem,
      id: serverItem.id ?? updatedEntry.id,
      collaborator_name: updatedEntry.collaborator_name,
      collaborator_role: updatedEntry.collaborator_role,
      clock_in: serverItem.clock_in ?? baseClockIn.toISOString(),
      clock_out: serverItem.clock_out ?? computedClockOut.toISOString(),
      break_minutes: serverItem.break_minutes ?? breakMinutes,
      regular_hours: savedRegular,
      overtime_hours: savedOvertime,
      double_overtime_hours: savedDoubleOt,
      total_hours: Math.round((savedRegular + savedOvertime + savedDoubleOt) * 100) / 100,
      is_overridden: true,
      is_edited: true,
      adjustment_reason: serverItem.adjustment_reason ?? reasonText,
      audit_logs: updatedEntry.audit_logs,
    };

    showNotice(
      `Hours override saved to server for ${persistedEntry.collaborator_name || `Log #${persistedEntry.id}`}.`,
    );
    return persistedEntry;
  };

  // Persist CONVERT HOURS TO PAY to /payroll-entries (PUT/POST) & approve /collaborator-time-entries/:id
  const handleConvertHoursToPay = async (
    updatedEntries: PayrollEntry[],
    updatedLogs: PayrollTimeLogEntry[],
  ) => {
    setErrorNotice(null);
    const selectedSet =
      selectedRowIds.length > 0 ? new Set(selectedRowIds.map(String)) : null;

    const targetLogs = timeLogs.filter((log) => {
      if (isOpenUnfinishedTimeLog(log)) return false;
      return selectedSet ? selectedSet.has(String(log.id)) : true;
    });
    if (targetLogs.length === 0) {
      showNotice(
        'No closed time logs with hours to convert. Clock out open shifts or override hours first.',
      );
      return;
    }

    const existingEntryIds = new Set(entries.map((e) => String(e.id)));
    const targetCollabIds = new Set(
      targetLogs
        .map((l) => (l.collaborator_id !== undefined ? String(l.collaborator_id) : ''))
        .filter(Boolean),
    );
    const targetEntryIds = new Set(
      targetLogs
        .map((l) => (l.payroll_entry_id ? String(l.payroll_entry_id) : ''))
        .filter(Boolean),
    );

    const entriesToPersist = updatedEntries.filter((entry) => {
      const idStr = String(entry.id);
      if (!existingEntryIds.has(idStr)) return true;
      if (targetEntryIds.has(idStr)) return true;
      if (entry.collaborator_id && targetCollabIds.has(String(entry.collaborator_id))) return true;
      return false;
    });

    try {
      const persistedEntries: PayrollEntry[] = [...entries];

      for (const entry of entriesToPersist) {
        const numericId = Number(entry.id);
        const isExisting = existingEntryIds.has(String(entry.id)) && Number.isFinite(numericId) && numericId > 0;
        const basePayload = {
          base_pay: parseMonetaryValue(entry.base_pay),
          overtime_pay: parseMonetaryValue(entry.overtime_pay),
          double_overtime_pay: parseMonetaryValue(entry.double_overtime_pay ?? 0),
          tips_amount: parseMonetaryValue(entry.tips_amount ?? entry.tips ?? 0),
          bonuses: parseMonetaryValue(entry.bonuses ?? 0),
          deductions: parseMonetaryValue(entry.deductions ?? 0),
          tax_total: parseMonetaryValue(entry.tax_total ?? 0),
          gross_total: parseMonetaryValue(entry.gross_total),
          net_total: parseMonetaryValue(entry.net_total),
        };

        if (isExisting) {
          const putRes = await apiRequest<{ data?: PayrollEntry } | PayrollEntry>(
            `/payroll-entries/${encodeURIComponent(entry.id)}`,
            {
              method: 'PUT',
              body: JSON.stringify(basePayload),
            },
            `Failed to update payroll entry #${entry.id}.`,
          );
          const saved = extractItem<PayrollEntry>(putRes);
          const idx = persistedEntries.findIndex((e) => String(e.id) === String(entry.id));
          if (idx >= 0) {
            persistedEntries[idx] = { ...entry, ...saved };
          }
        } else if (Number(entry.collaborator_id) > 0) {
          const postRes = await apiRequest<{ data?: PayrollEntry } | PayrollEntry>(
            '/payroll-entries',
            {
              method: 'POST',
              body: JSON.stringify({
                payroll_run_id: activeRunId,
                collaborator_id: Number(entry.collaborator_id),
                ...basePayload,
              }),
            },
            `Failed to create payroll entry for collaborator #${entry.collaborator_id}.`,
          );
          const saved = extractItem<PayrollEntry>(postRes);
          persistedEntries.push({
            ...entry,
            ...saved,
            id: saved.id ?? entry.id,
          });
        }
      }

      // Mark converted time logs as approved on the backend so SYNCED status persists
      for (const log of targetLogs) {
        await apiRequest(
          `/collaborator-time-entries/${encodeURIComponent(log.id)}`,
          {
            method: 'PUT',
            body: JSON.stringify({ approved: true }),
          },
          `Failed to mark time log #${log.id} as approved.`,
        );
      }

      setEntries(persistedEntries);
      setTimeLogs(
        updatedLogs.map((log) =>
          targetLogs.some((t) => String(t.id) === String(log.id))
            ? { ...log, approved: true, sync_status: 'SYNCED' }
            : log,
        ),
      );
      setSelectedRowIds([]);

      if (initialTimeLogs === undefined) {
        await hydrateData();
      }
      showNotice(
        `Saved ${entriesToPersist.length} payroll ${
          entriesToPersist.length === 1 ? 'entry' : 'entries'
        } and synced ${targetLogs.length} time ${targetLogs.length === 1 ? 'log' : 'logs'} to backend.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to persist converted hours to server.';
      showError(msg);
      throw err;
    }
  };

  // Persist CLEAR UNPAID LOGS via DELETE /collaborator-time-entries/:id
  const handleClearUnpaidLogs = async (
    remainingLogs: PayrollTimeLogEntry[],
    clearedLogs: PayrollTimeLogEntry[],
  ) => {
    setErrorNotice(null);
    if (clearedLogs.length === 0) {
      showNotice('No pending unpaid time logs to clear.');
      return;
    }

    try {
      for (const log of clearedLogs) {
        await apiRequest(
          `/collaborator-time-entries/${encodeURIComponent(log.id)}`,
          { method: 'DELETE' },
          `Failed to delete time log #${log.id}.`,
        );
      }

      setTimeLogs(remainingLogs);
      setSelectedRowIds([]);

      if (initialTimeLogs === undefined) {
        await hydrateData();
      }
      showNotice(
        `Deleted ${clearedLogs.length} unpaid time ${
          clearedLogs.length === 1 ? 'log' : 'logs'
        } from server.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete unpaid time logs from server.';
      showError(msg);
      throw err;
    }
  };

  return (
    <div
      className="w-full space-y-6 font-['Poppins',sans-serif] pb-24"
      data-testid="payroll-time-sync-view"
    >
      {/* ── Status Banner ─────────────────────────────────────────────────── */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="time-sync-view-status-notice"
          className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in"
        >
          <span className="material-symbols-outlined text-base">info</span>
          <span>{statusNotice}</span>
        </div>
      )}

      {/* ── Error Banner ──────────────────────────────────────────────────── */}
      {errorNotice && (
        <div
          role="alert"
          data-testid="time-sync-view-error-notice"
          className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-semibold rounded-lg flex items-center justify-between gap-2 animate-in fade-in"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-red-600">error</span>
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-red-500 hover:text-red-700 p-0.5 rounded cursor-pointer"
            aria-label="Dismiss error"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* ── Dedicated Time Entries Synchronization Header ────────────────── */}
      <PayrollTimeSyncHeader
        timeEntries={timeLogs}
        payrollRunId={payrollRunId}
        onFetchAndSync={handleFetchAndSync}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      {/* ── Central Time Entries Data Grid ───────────────────────────────── */}
      <PayrollTimeSyncGrid
        payrollRunId={payrollRunId}
        timeLogs={timeLogs}
        selectedRowIds={selectedRowIds}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        syncStatusFilter={syncStatusFilter}
        onSyncStatusFilterChange={setSyncStatusFilter}
        onSelectTimeLog={handleSelectTimeLog}
        onOverrideHours={handleOverrideHours}
        onTimeLogsChange={setTimeLogs}
        onRefresh={hydrateData}
        isLoading={isLoading}
      />

      {/* ── Bottom Quick Launch Action Bar ──────────────────────────────── */}
      <PayrollTimeSyncQuickLaunch
        timeLogs={timeLogs}
        payrollEntries={entries}
        selectedRowIds={selectedRowIds}
        onConvertHoursToPay={handleConvertHoursToPay}
        onClearUnpaidLogs={handleClearUnpaidLogs}
        isPersistent={false}
      />

      {/* ── Persistent Lower Navigation Bar (NavHub) ────────────────────── */}
      <PayrollNavHub
        activeTab="payroll-time-sync"
        currentRoute="/finance-hr/payrolls/time-sync"
        onNavigate={(tabId, path) => onNavigate?.(tabId || path)}
        isPersistent={true}
      />
    </div>
  );
};

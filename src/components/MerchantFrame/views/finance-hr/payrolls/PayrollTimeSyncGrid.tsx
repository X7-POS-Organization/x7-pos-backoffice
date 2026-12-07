import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  PayrollTimeLogEntry,
  PayrollTimeSyncGridProps,
  TimeLogAuditRecord,
} from './types';
import {
  filterTimeLogs,
  formatClockTime,
  formatHours,
  formatTimeLogPeriod,
  normalizeSyncStatus,
  parseMonetaryValue,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

const COMMON_OVERRIDE_REASONS = [
  'Supervisor Authorization',
  'Missed Punch Correction',
  'Unpaid Break Adjustment',
  'System / Terminal Outage',
  'Manager Discretion',
  'Remote Shift Attendance',
];

export const PayrollTimeSyncGrid: React.FC<PayrollTimeSyncGridProps> = ({
  payrollRunId,
  timeLogs: propTimeLogs,
  timeEntries: propTimeEntries,
  entries: propEntries,
  dataset: propDataset,
  searchQuery: controlledSearchQuery,
  syncStatusFilter: controlledSyncStatusFilter,
  onSyncStatusFilterChange,
  onSearchChange,
  selectedRowIds = [],
  onSelectTimeLog,
  onOverrideHours,
  onTimeLogsChange,
  onEntriesChange,
  onRefresh,
  isLoading: propIsLoading,
  hoursSuffix = ' hrs',
  className = '',
}) => {
  const searchInputId = useId();

  // Support multiple alias props for time logs dataset
  const activePropLogs: PayrollTimeLogEntry[] | undefined = useMemo(() => {
    return propTimeLogs ?? propTimeEntries ?? propEntries ?? propDataset;
  }, [propTimeLogs, propTimeEntries, propEntries, propDataset]);

  const [internalLogs, setInternalLogs] = useState<PayrollTimeLogEntry[]>(activePropLogs ?? []);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Search and filter states (controlled or internal)
  const [internalSearch, setInternalSearch] = useState<string>('');
  const currentSearch = controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;

  const [internalStatusFilter, setInternalStatusFilter] = useState<'ALL' | 'SYNCED' | 'PENDING' | string>(
    'ALL',
  );
  const currentStatusFilter = controlledSyncStatusFilter !== undefined
    ? controlledSyncStatusFilter
    : internalStatusFilter;

  // Manual Override Modal / Drawer State
  const [selectedLogForOverride, setSelectedLogForOverride] = useState<PayrollTimeLogEntry | null>(null);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState<boolean>(false);
  const [overrideRegularHours, setOverrideRegularHours] = useState<string>('');
  const [overrideOvertimeHours, setOverrideOvertimeHours] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>(COMMON_OVERRIDE_REASONS[0]);
  const [customOverrideReason, setCustomOverrideReason] = useState<string>('');
  const [overrideNotes, setOverrideNotes] = useState<string>('');
  const [auditorName, setAuditorName] = useState<string>('Payroll Specialist');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [isSubmittingOverride, setIsSubmittingOverride] = useState<boolean>(false);

  // Audit Log Inspector State
  const [viewingAuditLogEntry, setViewingAuditLogEntry] = useState<PayrollTimeLogEntry | null>(null);

  // Sync internal dataset when prop logs change
  useEffect(() => {
    if (activePropLogs !== undefined) {
      setInternalLogs(activePropLogs);
    }
  }, [activePropLogs]);

  // Data Hydration from backend if payrollRunId is provided and no props were provided
  const fetchTimeLogs = useCallback(async (runId: string | number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<MaybeEnvelopedList<PayrollTimeLogEntry>>(
        `/collaborator-time-entries?payroll_run_id=${encodeURIComponent(runId)}&limit=100`,
        { method: 'GET' },
        'Failed to retrieve collaborator time logs for this payroll cycle.',
      ).catch(() =>
        apiRequest<MaybeEnvelopedList<PayrollTimeLogEntry>>(
          '/collaborator-time-entries?limit=100',
          { method: 'GET' },
          'Failed to retrieve collaborator time logs for this payroll cycle.',
        ),
      );
      const list = unwrapList(response);
      setInternalLogs(list);
      onTimeLogsChange?.(list);
      onEntriesChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load collaborator time entries. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onTimeLogsChange, onEntriesChange]);

  useEffect(() => {
    if (payrollRunId !== undefined && activePropLogs === undefined) {
      void fetchTimeLogs(payrollRunId);
    }
  }, [payrollRunId, activePropLogs, fetchTimeLogs]);

  const activeLoading = propIsLoading ?? loading;

  // Filtered dataset based on search query and sync status
  const visibleLogs = useMemo(() => {
    return filterTimeLogs(internalLogs, currentSearch, currentStatusFilter);
  }, [internalLogs, currentSearch, currentStatusFilter]);

  // Metric counts for filter tabs
  const statusCounts = useMemo(() => {
    let synced = 0;
    let pending = 0;
    for (const log of internalLogs) {
      const st = normalizeSyncStatus(log);
      if (st === 'SYNCED') synced++;
      else pending++;
    }
    return {
      all: internalLogs.length,
      synced,
      pending,
    };
  }, [internalLogs]);

  // Search input change handler
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledSearchQuery === undefined) {
      setInternalSearch(val);
    }
    onSearchChange?.(val);
  };

  const handleClearSearch = () => {
    if (controlledSearchQuery === undefined) {
      setInternalSearch('');
    }
    onSearchChange?.('');
  };

  const handleStatusFilterSelect = (filter: 'ALL' | 'SYNCED' | 'PENDING' | string) => {
    if (controlledSyncStatusFilter === undefined) {
      setInternalStatusFilter(filter);
    }
    onSyncStatusFilterChange?.(filter);
  };

  // Open manual override modal
  const handleOpenOverride = (e: React.MouseEvent, entry: PayrollTimeLogEntry) => {
    e.stopPropagation();
    setSelectedLogForOverride(entry);
    setOverrideRegularHours(String(entry.regular_hours ?? 0));
    setOverrideOvertimeHours(String(entry.overtime_hours ?? 0));
    setOverrideReason(entry.adjustment_reason || COMMON_OVERRIDE_REASONS[0]);
    setCustomOverrideReason('');
    setOverrideNotes('');
    setOverrideError(null);
    setIsOverrideModalOpen(true);
  };

  const handleCloseOverrideModal = () => {
    setIsOverrideModalOpen(false);
    setSelectedLogForOverride(null);
    setOverrideError(null);
  };

  // Submit manual hours override with audit logging
  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLogForOverride) return;

    const parsedRegular = parseFloat(overrideRegularHours);
    const parsedOvertime = parseFloat(overrideOvertimeHours);

    if (isNaN(parsedRegular) || parsedRegular < 0) {
      setOverrideError('Please enter a valid, non-negative regular hours value.');
      return;
    }

    if (isNaN(parsedOvertime) || parsedOvertime < 0) {
      setOverrideError('Please enter a valid, non-negative overtime hours value.');
      return;
    }

    const effectiveReason = overrideReason === 'Other' && customOverrideReason.trim()
      ? customOverrideReason.trim()
      : overrideReason;

    setIsSubmittingOverride(true);
    setOverrideError(null);

    const prevRegular = parseMonetaryValue(selectedLogForOverride.regular_hours);
    const prevOvertime = parseMonetaryValue(selectedLogForOverride.overtime_hours);
    const newTotal = parsedRegular + parsedOvertime;

    const auditRecord: TimeLogAuditRecord = {
      id: `AUD-${Date.now()}`,
      time_entry_id: selectedLogForOverride.id,
      edited_by: auditorName.trim() || 'Payroll Specialist',
      previous_regular_hours: prevRegular,
      new_regular_hours: parsedRegular,
      previous_overtime_hours: prevOvertime,
      new_overtime_hours: parsedOvertime,
      reason: effectiveReason,
      notes: overrideNotes.trim() || undefined,
      timestamp: new Date().toISOString(),
    };

    const updatedEntry: PayrollTimeLogEntry = {
      ...selectedLogForOverride,
      regular_hours: parsedRegular,
      overtime_hours: parsedOvertime,
      total_hours: newTotal,
      is_overridden: true,
      is_edited: true,
      adjustment_reason: effectiveReason,
      override_reason: effectiveReason,
      edited_by: auditorName.trim() || 'Payroll Specialist',
      edited_at: auditRecord.timestamp,
      audit_logs: [auditRecord, ...(selectedLogForOverride.audit_logs || [])],
    };

    try {
      let persistedEntry: PayrollTimeLogEntry = updatedEntry;
      if (onOverrideHours) {
        const result = await onOverrideHours(updatedEntry, auditRecord);
        if (result && typeof result === 'object' && 'id' in result) {
          persistedEntry = result;
        }
      }

      const updatedDataset = internalLogs.map((item) =>
        String(item.id) === String(persistedEntry.id) ? persistedEntry : item,
      );

      setInternalLogs(updatedDataset);
      onTimeLogsChange?.(updatedDataset);
      onEntriesChange?.(updatedDataset);

      setFeedbackMessage(
        `Hours overridden and audit logged for ${selectedLogForOverride.collaborator_name || 'Collaborator #' + selectedLogForOverride.id}.`,
      );
      setTimeout(() => setFeedbackMessage(null), 4000);
      handleCloseOverrideModal();
    } catch (err) {
      setOverrideError(
        err instanceof Error ? err.message : 'Failed to save hours override. Please retry.',
      );
    } finally {
      setIsSubmittingOverride(false);
    }
  };

  return (
    <div
      className={`w-full flex flex-col gap-4 font-['Poppins',sans-serif] text-[#1d1c17] ${className}`}
      data-testid="payroll-time-sync-grid"
    >
      {/* ── Toolbar: Search & Sync Status Filter Pills ─────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search Bar */}
        <div className="relative flex-1 max-w-md">
          <label htmlFor={searchInputId} className="sr-only">
            Search collaborator time logs
          </label>
          <span
            className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-lg pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            id={searchInputId}
            type="text"
            value={currentSearch}
            onChange={handleSearchChange}
            placeholder="Search collaborator name, ID, period, or notes…"
            data-testid="time-sync-search-input"
            className="w-full pl-9 pr-8 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#1d1c17] placeholder-zinc-400 focus:outline-none focus:border-[#ae001a] focus:bg-white transition-colors duration-200"
          />
          {currentSearch && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
              title="Clear search"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {/* Sync Status Filter Tabs (ALL / SYNCED / PENDING) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-[#8a8880] uppercase tracking-wider mr-1 hidden sm:inline">
            Status:
          </span>

          {/* ALL Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('ALL')}
            data-testid="filter-status-all"
            data-active={currentStatusFilter === 'ALL' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
              currentStatusFilter === 'ALL'
                ? 'bg-[#1d1c17] text-white shadow-xs'
                : 'bg-zinc-100 text-[#5f5e5e] hover:bg-zinc-200'
            }`}
          >
            <span>ALL</span>
            <span className="ml-1.5 text-[10px] opacity-80 font-mono">({statusCounts.all})</span>
          </button>

          {/* SYNCED Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('SYNCED')}
            data-testid="filter-status-synced"
            data-active={currentStatusFilter === 'SYNCED' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'SYNCED'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>SYNCED</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.synced})</span>
          </button>

          {/* PENDING Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('PENDING')}
            data-testid="filter-status-pending"
            data-active={currentStatusFilter === 'PENDING' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'PENDING'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>PENDING</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.pending})</span>
          </button>

          {/* Refresh Action */}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              data-testid="time-sync-refresh-btn"
              title="Refresh time logs"
              className="ml-2 p-2 rounded-lg text-zinc-500 hover:text-[#ae001a] hover:bg-red-50 border border-zinc-200 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base font-bold" aria-hidden="true">
                refresh
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ── Status Feedback Banner ────────────────────────────────────────── */}
      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="time-sync-feedback-banner"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2 animate-in fade-in"
        >
          <span className="material-symbols-outlined text-base text-emerald-600" aria-hidden="true">
            check_circle
          </span>
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          data-testid="time-sync-error-banner"
          className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-medium rounded-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-base text-red-600" aria-hidden="true">
            error
          </span>
          <span>{error}</span>
        </div>
      )}

      {/* ── Main Data Table ──────────────────────────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            {/* Table Header */}
            <thead className="bg-[#faf8f5] text-[#5f5e5e] uppercase tracking-wider text-[11px] font-bold border-b border-[#e8e2d8]">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Collaborator
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Calculation Period
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Clock In / Out
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Regular Hours
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Overtime Hours
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Total Hours
                </th>
                <th scope="col" className="px-4 py-3.5 text-center">
                  Sync Status
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-[#f0ece4]" data-testid="payroll-time-sync-tbody">
              {activeLoading ? (
                // Loading Skeleton Rows
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={`loading-row-${idx}`} className="animate-pulse bg-white">
                    {Array.from({ length: 8 }).map((_, c) => (
                      <td key={`c-${c}`} className="px-4 py-4">
                        <div className="h-3.5 bg-zinc-200 rounded w-20" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visibleLogs.length === 0 ? (
                // Empty State
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-[#5f5e5e]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span
                        className="material-symbols-outlined text-4xl text-zinc-400"
                        aria-hidden="true"
                      >
                        schedule
                      </span>
                      <p className="text-sm font-bold text-[#1d1c17]">No time logs found</p>
                      <p className="text-xs text-[#8a8880] max-w-md">
                        {currentSearch || currentStatusFilter !== 'ALL'
                          ? 'No attendance records match your current search or status filter. Try clearing filters.'
                          : 'No collaborator time entries are currently imported for this payroll calculation period.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                // Time Log Rows
                visibleLogs.map((log) => {
                  const status = normalizeSyncStatus(log);
                  const isSynced = status === 'SYNCED';
                  const regularNum = parseMonetaryValue(log.regular_hours);
                  const overtimeNum = parseMonetaryValue(log.overtime_hours);
                  const totalNum = parseMonetaryValue(log.total_hours) || (regularNum + overtimeNum);
                  const collaboratorName = log.collaborator_name || `Collaborator #${log.collaborator_id || log.id}`;
                  const periodLabel = formatTimeLogPeriod(log);
                  const clockInDisplay = formatClockTime(log.clock_in);
                  const clockOutDisplay = formatClockTime(log.clock_out);
                  const hasAuditHistory = Boolean(log.audit_logs && log.audit_logs.length > 0);
                  const isSelected = selectedRowIds.some((id) => String(id) === String(log.id));

                  return (
                    <tr
                      key={log.id}
                      data-testid={`time-log-row-${log.id}`}
                      aria-selected={isSelected}
                      onClick={() => onSelectTimeLog?.(log)}
                      className={`group transition-colors duration-150 cursor-pointer ${
                        isSelected
                          ? 'bg-red-50/60 hover:bg-red-50/80 ring-1 ring-inset ring-red-200/70'
                          : 'hover:bg-[#fcfaf7]'
                      }`}
                    >
                      {/* Column 1: Collaborator Identification */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#1d1c17] text-white flex items-center justify-center text-[10px] font-black shrink-0 shadow-2xs">
                            <span className="material-symbols-outlined text-sm font-normal" aria-hidden="true">
                              person
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#1d1c17] truncate max-w-[160px] sm:max-w-[220px]">
                              {collaboratorName}
                            </div>
                            <div className="text-[10px] text-[#5f5e5e] font-mono flex items-center gap-1.5 flex-wrap">
                              <span>Log #{log.id}</span>
                              {log.collaborator_id && (
                                <span className="text-[#8a8880]">• Collab #{log.collaborator_id}</span>
                              )}
                              {log.collaborator_role && (
                                <span className="text-zinc-500">• {log.collaborator_role}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Payroll Calculation Period */}
                      <td className="px-4 py-3.5 whitespace-nowrap" data-testid={`period-${log.id}`}>
                        <div className="font-medium text-[#1d1c17] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-xs text-zinc-400" aria-hidden="true">
                            date_range
                          </span>
                          <span>{periodLabel}</span>
                        </div>
                        {log.payroll_run_id && (
                          <div className="text-[10px] text-[#8a8880] font-mono mt-0.5">
                            Run #{log.payroll_run_id}
                          </div>
                        )}
                      </td>

                      {/* Column 3: Clock In / Out logs */}
                      <td className="px-4 py-3.5 whitespace-nowrap" data-testid={`clock-times-${log.id}`}>
                        <div className="text-[#1d1c17] font-mono text-[11px] flex items-center gap-1.5">
                          <span className="text-emerald-700 font-semibold">{clockInDisplay}</span>
                          <span className="text-zinc-400">→</span>
                          <span className="text-zinc-700">{clockOutDisplay}</span>
                        </div>
                        {typeof log.break_minutes === 'number' && log.break_minutes > 0 && (
                          <div className="text-[10px] text-[#8a8880] flex items-center gap-1 mt-0.5">
                            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                              coffee
                            </span>
                            <span>{log.break_minutes}m break</span>
                          </div>
                        )}
                      </td>

                      {/* Column 4: Regular Hours */}
                      <td
                        className="px-4 py-3.5 text-right font-mono text-zinc-900 whitespace-nowrap"
                        data-testid={`regular-hours-${log.id}`}
                      >
                        <span className="font-semibold">{formatHours(regularNum, hoursSuffix)}</span>
                      </td>

                      {/* Column 5: Overtime Hours */}
                      <td
                        className="px-4 py-3.5 text-right font-mono text-zinc-900 whitespace-nowrap"
                        data-testid={`overtime-hours-${log.id}`}
                      >
                        <span
                          className={`font-semibold ${
                            overtimeNum > 0 ? 'text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded' : 'text-zinc-600'
                          }`}
                        >
                          {formatHours(overtimeNum, hoursSuffix)}
                        </span>
                      </td>

                      {/* Column 6: Total Hours */}
                      <td
                        className="px-4 py-3.5 text-right font-mono font-bold text-zinc-900 whitespace-nowrap"
                        data-testid={`total-hours-${log.id}`}
                      >
                        <span>{formatHours(totalNum, hoursSuffix)}</span>
                        {log.is_overridden && (
                          <div className="mt-0.5">
                            <span
                              data-testid={`overridden-badge-${log.id}`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200"
                              title={log.adjustment_reason ? `Overridden: ${log.adjustment_reason}` : 'Manually overridden'}
                            >
                              <span className="material-symbols-outlined text-[10px]" aria-hidden="true">
                                edit_note
                              </span>
                              <span>OVERRIDDEN</span>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Column 7: Sync Status Indicator (Synced vs. Pending) */}
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div
                          data-testid={`sync-status-badge-${log.id}`}
                          data-status={status}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase shadow-2xs ${
                            isSynced
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 ring-1 ring-emerald-200/60'
                              : 'bg-amber-50 text-amber-800 border border-amber-300 ring-1 ring-amber-200/60'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-sm font-bold ${
                              isSynced ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                            aria-hidden="true"
                          >
                            {isSynced ? 'check_circle' : 'pending'}
                          </span>
                          <span>{isSynced ? 'SYNCED' : 'PENDING'}</span>
                        </div>

                        {isSynced && log.payroll_entry_id && (
                          <div className="text-[10px] text-zinc-400 font-mono mt-0.5">
                            Entry #{log.payroll_entry_id}
                          </div>
                        )}
                      </td>

                      {/* Column 8: Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasAuditHistory && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setViewingAuditLogEntry(log);
                              }}
                              data-testid={`view-audit-btn-${log.id}`}
                              title="View audit logs"
                              className="p-1.5 rounded-lg text-zinc-600 hover:text-purple-700 hover:bg-purple-50 border border-zinc-200 transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base font-bold" aria-hidden="true">
                                history
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => handleOpenOverride(e, log)}
                            data-testid={`override-hours-btn-${log.id}`}
                            title="Manually override hours with audit logging"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-[#ae001a] bg-red-50 hover:bg-[#ae001a] hover:text-white border border-red-200 hover:border-[#ae001a] transition-all duration-200 cursor-pointer shadow-2xs"
                          >
                            <span className="material-symbols-outlined text-xs font-bold" aria-hidden="true">
                              edit
                            </span>
                            <span>OVERRIDE</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Summary Stats */}
        <div className="bg-[#faf8f5] px-4 py-3 border-t border-[#e8e2d8] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5f5e5e]">
          <div>
            Showing <strong className="text-[#1d1c17]">{visibleLogs.length}</strong> of{' '}
            <strong className="text-[#1d1c17]">{internalLogs.length}</strong> time logs
            {currentSearch && <span> (filtered from search)</span>}
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>{statusCounts.synced} Synced</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
              <span>{statusCounts.pending} Pending</span>
            </span>
          </div>
        </div>
      </div>

      {/* ── Manual Hours Override & Audit Logging Modal ──────────────────── */}
      {isOverrideModalOpen &&
        selectedLogForOverride &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="override-modal-title"
            data-testid="time-sync-override-modal"
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
          >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#e8e2d8] flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#f0ece4] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-xl font-bold" aria-hidden="true">
                    edit_note
                  </span>
                </div>
                <div>
                  <h2
                    id="override-modal-title"
                    className="text-base font-black text-[#1d1c17] uppercase tracking-tight"
                    data-testid="override-modal-title"
                  >
                    MANUAL HOURS OVERRIDE & AUDIT
                  </h2>
                  <p className="text-xs text-[#5f5e5e]">
                    {selectedLogForOverride.collaborator_name || `Collaborator #${selectedLogForOverride.id}`} • Log #{selectedLogForOverride.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseOverrideModal}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg hover:bg-zinc-100 transition-colors"
                title="Close modal"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Error Message */}
            {overrideError && (
              <div
                role="alert"
                className="p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-sm text-red-600" aria-hidden="true">
                  error
                </span>
                <span>{overrideError}</span>
              </div>
            )}

            {/* Current Values Reference Strip */}
            <div className="bg-[#faf8f5] p-3 rounded-xl border border-[#e8e2d8] flex items-center justify-around text-center text-xs">
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">Current Regular</span>
                <span className="font-mono font-bold text-[#1d1c17] text-sm">
                  {formatHours(selectedLogForOverride.regular_hours, hoursSuffix)}
                </span>
              </div>
              <div className="h-6 w-px bg-zinc-300" aria-hidden="true" />
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">Current Overtime</span>
                <span className="font-mono font-bold text-amber-800 text-sm">
                  {formatHours(selectedLogForOverride.overtime_hours, hoursSuffix)}
                </span>
              </div>
              <div className="h-6 w-px bg-zinc-300" aria-hidden="true" />
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">Period</span>
                <span className="font-medium text-[#1d1c17]">
                  {formatTimeLogPeriod(selectedLogForOverride)}
                </span>
              </div>
            </div>

            {/* Override Form */}
            <form onSubmit={handleSaveOverride} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Regular Hours Input */}
                <div>
                  <label
                    htmlFor="override-regular-hours"
                    className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                  >
                    New Regular Hours *
                  </label>
                  <input
                    id="override-regular-hours"
                    name="regular_hours"
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={overrideRegularHours}
                    onChange={(e) => setOverrideRegularHours(e.target.value)}
                    data-testid="override-regular-hours-input"
                    className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                  />
                </div>

                {/* Overtime Hours Input */}
                <div>
                  <label
                    htmlFor="override-overtime-hours"
                    className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                  >
                    New Overtime Hours *
                  </label>
                  <input
                    id="override-overtime-hours"
                    name="overtime_hours"
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={overrideOvertimeHours}
                    onChange={(e) => setOverrideOvertimeHours(e.target.value)}
                    data-testid="override-overtime-hours-input"
                    className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                  />
                </div>
              </div>

              {/* Adjustment Reason Select */}
              <div>
                <label
                  htmlFor="override-reason"
                  className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                >
                  Adjustment Reason *
                </label>
                <select
                  id="override-reason"
                  name="adjustment_reason"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  data-testid="override-reason-select"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white cursor-pointer"
                >
                  {COMMON_OVERRIDE_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                  <option value="Other">Other (specify below)</option>
                </select>
              </div>

              {/* Custom Reason if Other */}
              {overrideReason === 'Other' && (
                <div>
                  <label
                    htmlFor="override-custom-reason"
                    className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                  >
                    Specify Custom Reason *
                  </label>
                  <input
                    id="override-custom-reason"
                    type="text"
                    required
                    value={customOverrideReason}
                    onChange={(e) => setCustomOverrideReason(e.target.value)}
                    placeholder="Enter audit reason..."
                    data-testid="override-custom-reason-input"
                    className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                  />
                </div>
              )}

              {/* Audit Notes Textarea */}
              <div>
                <label
                  htmlFor="override-notes"
                  className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                >
                  Audit Notes & Explanation
                </label>
                <textarea
                  id="override-notes"
                  name="audit_notes"
                  rows={2}
                  value={overrideNotes}
                  onChange={(e) => setOverrideNotes(e.target.value)}
                  placeholder="Detail the justification for auditing/overriding this attendance record…"
                  data-testid="override-audit-notes-input"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs text-[#1d1c17] placeholder-zinc-400 focus:outline-none focus:border-[#ae001a] focus:bg-white"
                />
              </div>

              {/* Auditor Name Input */}
              <div>
                <label
                  htmlFor="override-auditor-name"
                  className="block text-xs font-bold text-[#1d1c17] uppercase tracking-wider mb-1"
                >
                  Auditor / Specialist Name
                </label>
                <input
                  id="override-auditor-name"
                  type="text"
                  value={auditorName}
                  onChange={(e) => setAuditorName(e.target.value)}
                  data-testid="override-auditor-input"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#f0ece4]">
                <button
                  type="button"
                  onClick={handleCloseOverrideModal}
                  disabled={isSubmittingOverride}
                  className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-[#5f5e5e] hover:bg-zinc-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingOverride}
                  data-testid="save-override-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-sm font-bold" aria-hidden="true">
                    save
                  </span>
                  <span>{isSubmittingOverride ? 'SAVING OVERRIDE…' : 'SAVE OVERRIDE & LOG AUDIT'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body,
        )}

      {/* ── Audit Trail History Drawer / Modal ────────────────────────────── */}
      {viewingAuditLogEntry &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            data-testid="audit-trail-modal"
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
          >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#e8e2d8] flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#f0ece4] pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#ae001a]" aria-hidden="true">
                  history
                </span>
                <h3 className="text-sm font-bold text-[#1d1c17] uppercase tracking-wide">
                  AUDIT LOG HISTORY
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingAuditLogEntry(null)}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="text-xs text-[#5f5e5e]">
              Collaborator: <strong>{viewingAuditLogEntry.collaborator_name}</strong> (Log #{viewingAuditLogEntry.id})
            </p>

            <div className="flex flex-col gap-2.5 divide-y divide-[#f0ece4]" data-testid="audit-trail-history">
              {(viewingAuditLogEntry.audit_logs || []).map((audit, idx) => (
                <div key={audit.id || idx} className="pt-2 text-xs flex flex-col gap-1" data-testid={`audit-log-entry-${idx}`}>
                  <div className="flex items-center justify-between text-[#8a8880] text-[10px]">
                    <span className="font-semibold text-zinc-700">By {audit.edited_by || 'Specialist'}</span>
                    <span>{new Date(audit.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="text-[#1d1c17] font-semibold">Reason: {audit.reason}</div>
                  <div className="text-[11px] font-mono text-zinc-600">
                    Regular: {audit.previous_regular_hours}h → {audit.new_regular_hours}h | Overtime: {audit.previous_overtime_hours}h → {audit.new_overtime_hours}h
                  </div>
                  {audit.notes && (
                    <div className="text-[11px] text-zinc-500 italic mt-0.5">
                      &quot;{audit.notes}&quot;
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#f0ece4] flex justify-end">
              <button
                type="button"
                onClick={() => setViewingAuditLogEntry(null)}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-900 text-white text-xs font-bold uppercase rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};

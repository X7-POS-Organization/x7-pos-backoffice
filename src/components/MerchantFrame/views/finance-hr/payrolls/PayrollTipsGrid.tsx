import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type {
  CollaboratorTipAllocation,
  PayrollEntry,
  PayrollTipSettlement,
  PayrollTipsGridProps,
  TipAllocationMappingStatus,
} from './types';
import {
  aggregateTipSettlementsByCollaborator,
  applyTipAllocationToPayrollEntries,
  filterCollaboratorTipAllocations,
  formatCurrency,
  formatPayrollDate,
  normalizeTipSettlementRecord,
  parseMonetaryValue,
  persistLiquidateTipSettlements,
  persistPayrollEntryUpdate,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollTipsGrid: React.FC<PayrollTipsGridProps> = ({
  payrollRunId,
  periodStart,
  periodEnd,
  tipSettlements: propTipSettlements,
  settlements: propSettlements,
  tips: propTips,
  dataset: propDataset,
  payrollEntries: propPayrollEntries,
  entries: propEntries,
  searchQuery: controlledSearchQuery,
  statusFilter: controlledStatusFilter,
  onSearchChange,
  onStatusFilterChange,
  onSelectAllocation,
  onConfirmTipAllocation,
  onPayrollEntriesChange,
  onEntriesChange,
  onTipSettlementsChange,
  onRefresh,
  isLoading: propIsLoading,
  currency = 'USD',
  className = '',
}) => {
  const searchInputId = useId();

  // Support multiple alias props for tip settlements and payroll entries
  const activePropSettlements = useMemo<PayrollTipSettlement[] | undefined>(() => {
    return propTipSettlements ?? propSettlements ?? propTips ?? propDataset;
  }, [propTipSettlements, propSettlements, propTips, propDataset]);

  const activePropPayrollEntries = useMemo<PayrollEntry[] | undefined>(() => {
    return propPayrollEntries ?? propEntries;
  }, [propPayrollEntries, propEntries]);

  const [internalSettlements, setInternalSettlements] = useState<PayrollTipSettlement[]>(
    activePropSettlements ?? [],
  );
  const [internalPayrollEntries, setInternalPayrollEntries] = useState<PayrollEntry[]>(
    activePropPayrollEntries ?? [],
  );
  const [confirmedKeys, setConfirmedKeys] = useState<Set<string>>(() => new Set());
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [isBatchConfirming, setIsBatchConfirming] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Search and status filter states (controlled or internal)
  const [internalSearch, setInternalSearch] = useState<string>('');
  const currentSearch =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;

  const [internalStatusFilter, setInternalStatusFilter] = useState<
    'ALL' | TipAllocationMappingStatus | string
  >('ALL');
  const currentStatusFilter =
    controlledStatusFilter !== undefined ? controlledStatusFilter : internalStatusFilter;

  // Settlement Audit Detail Inspector Modal
  const [inspectingAllocation, setInspectingAllocation] =
    useState<CollaboratorTipAllocation | null>(null);

  // Sync internal state when external props update
  useEffect(() => {
    if (activePropSettlements !== undefined) {
      setInternalSettlements(activePropSettlements);
    }
  }, [activePropSettlements]);

  useEffect(() => {
    if (activePropPayrollEntries !== undefined) {
      setInternalPayrollEntries(activePropPayrollEntries);
    }
  }, [activePropPayrollEntries]);

  // Hydrate tip settlements from POS Tip Settlements API when no dataset prop was injected
  const fetchTipSettlements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      query.set('settlementMethod', 'payroll');
      query.set('limit', '100');

      const settlementsRes = await apiRequest<MaybeEnvelopedList<PayrollTipSettlement>>(
        `/tip-settlements?${query.toString()}`,
        { method: 'GET' },
        'Failed to retrieve POS tip settlement records for this payroll period.',
      );
      const list = unwrapList(settlementsRes).map(normalizeTipSettlementRecord);
      setInternalSettlements(list);
      onTipSettlementsChange?.(list);

      // If payrollRunId is present and payrollEntries weren't supplied, hydrate entries for mapping verification
      if (
        payrollRunId !== undefined &&
        payrollRunId !== '' &&
        activePropPayrollEntries === undefined
      ) {
        try {
          const entriesRes = await apiRequest<MaybeEnvelopedList<PayrollEntry>>(
            `/payroll-entries?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`,
            { method: 'GET' },
            'Failed to load payroll entries for tip mapping.',
          );
          const entriesList = unwrapList(entriesRes);
          setInternalPayrollEntries(entriesList);
          onPayrollEntriesChange?.(entriesList);
          onEntriesChange?.(entriesList);
        } catch {
          // Non-fatal: tip allocations still render even if payroll entries endpoint is unavailable
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load POS tip settlements. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    payrollRunId,
    periodStart,
    periodEnd,
    activePropPayrollEntries,
    onTipSettlementsChange,
    onPayrollEntriesChange,
    onEntriesChange,
  ]);

  useEffect(() => {
    if (activePropSettlements === undefined) {
      void fetchTipSettlements();
    }
  }, [activePropSettlements, fetchTipSettlements]);

  const activeLoading = propIsLoading ?? loading;

  // Aggregate POS tip settlements by collaborator for the active payroll period
  const aggregatedAllocations = useMemo<CollaboratorTipAllocation[]>(() => {
    return aggregateTipSettlementsByCollaborator(internalSettlements, internalPayrollEntries, {
      periodStart,
      periodEnd,
      confirmedCollaboratorKeys: confirmedKeys,
    });
  }, [internalSettlements, internalPayrollEntries, periodStart, periodEnd, confirmedKeys]);

  // Visible rows after search & status filters
  const visibleAllocations = useMemo<CollaboratorTipAllocation[]>(() => {
    return filterCollaboratorTipAllocations(
      aggregatedAllocations,
      currentSearch,
      currentStatusFilter,
    );
  }, [aggregatedAllocations, currentSearch, currentStatusFilter]);

  // Status filter counters
  const statusCounts = useMemo(() => {
    let confirmed = 0;
    let pending = 0;
    for (const row of aggregatedAllocations) {
      if (row.mappingStatus === 'CONFIRMED') confirmed++;
      else pending++;
    }
    return {
      all: aggregatedAllocations.length,
      confirmed,
      pending,
    };
  }, [aggregatedAllocations]);

  // Aggregated footer totals across visible rows (2-decimal precision)
  const visibleTotals = useMemo(() => {
    let pooled = 0;
    let direct = 0;
    let total = 0;
    let mapped = 0;
    for (const row of visibleAllocations) {
      pooled += row.pooledTipsAmount;
      direct += row.directTipsAmount;
      total += row.totalTipsAmount;
      mapped += row.currentPayrollEntryTips;
    }
    return { pooled, direct, total, mapped };
  }, [visibleAllocations]);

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

  const handleStatusFilterSelect = (filter: 'ALL' | TipAllocationMappingStatus | string) => {
    if (controlledStatusFilter === undefined) {
      setInternalStatusFilter(filter);
    }
    onStatusFilterChange?.(filter);
  };

  const handleRefreshClick = () => {
    if (onRefresh) {
      onRefresh();
    } else if (activePropSettlements === undefined) {
      void fetchTipSettlements();
    }
  };

  // Confirm a single collaborator's tip allocation and auto-update PayrollEntry.tips_amount
  const handleConfirmAllocation = async (
    allocation: CollaboratorTipAllocation,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (confirmingKey || isBatchConfirming) return;

    setConfirmingKey(allocation.collaboratorKey);
    setError(null);

    try {
      const { updatedEntry, updatedEntries } = applyTipAllocationToPayrollEntries(
        internalPayrollEntries,
        allocation,
        payrollRunId,
      );

      const nowIso = new Date().toISOString();
      const confirmedAllocation: CollaboratorTipAllocation = {
        ...allocation,
        payrollEntryId: updatedEntry.id ?? updatedEntry.entry_id ?? allocation.payrollEntryId,
        currentPayrollEntryTips: parseMonetaryValue(updatedEntry.tips_amount),
        variance: 0,
        mappingStatus: 'CONFIRMED',
        confirmedAt: nowIso,
      };

      // Update underlying settlement records to reflect confirmed mapping
      const settlementIdSet = new Set(allocation.settlements.map((s) => String(s.id)));
      const updatedSettlements = internalSettlements.map((item) => {
        if (!settlementIdSet.has(String(item.id))) return item;
        return {
          ...item,
          status: 'SETTLED',
          payroll_entry_id: updatedEntry.id ?? updatedEntry.entry_id ?? item.payroll_entry_id,
          settled_at: item.settled_at ?? nowIso,
          is_confirmed: true,
          confirmed_at: nowIso,
        };
      });

      if (onConfirmTipAllocation) {
        await onConfirmTipAllocation(updatedEntry, confirmedAllocation);
      } else if (payrollRunId !== undefined) {
        await persistPayrollEntryUpdate(updatedEntry, payrollRunId);
        const pendingIds = allocation.settlements
          .filter((s) => String(s.status ?? '').toUpperCase() !== 'SETTLED')
          .map((s) => s.id);
        if (pendingIds.length > 0) {
          await persistLiquidateTipSettlements(pendingIds).catch(() => {});
        }
      }

      setInternalPayrollEntries(updatedEntries);
      setInternalSettlements(updatedSettlements);
      setConfirmedKeys((prev) => {
        const next = new Set(prev);
        next.add(allocation.collaboratorKey);
        return next;
      });

      if (inspectingAllocation?.collaboratorKey === allocation.collaboratorKey) {
        setInspectingAllocation(confirmedAllocation);
      }

      onPayrollEntriesChange?.(updatedEntries);
      onEntriesChange?.(updatedEntries);
      onTipSettlementsChange?.(updatedSettlements);

      setFeedbackMessage(
        `Confirmed ${formatCurrency(allocation.totalTipsAmount, currency)} in tips for ${allocation.collaborator_name} — PayrollEntry.tips_amount auto-updated.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to confirm tip allocation and update PayrollEntry.tips_amount.',
      );
    } finally {
      setConfirmingKey(null);
    }
  };

  // Batch confirm all pending collaborator tip allocations
  const handleConfirmAllPending = async () => {
    const pendingRows = aggregatedAllocations.filter((row) => row.mappingStatus === 'PENDING');
    if (pendingRows.length === 0 || isBatchConfirming || confirmingKey) return;

    setIsBatchConfirming(true);
    setError(null);

    try {
      let runningEntries = [...internalPayrollEntries];
      const nowIso = new Date().toISOString();
      const confirmedSettlementMap = new Map<string, string | number>();
      const newlyConfirmedKeys = new Set(confirmedKeys);

      for (const row of pendingRows) {
        const { updatedEntry, updatedEntries } = applyTipAllocationToPayrollEntries(
          runningEntries,
          row,
          payrollRunId,
        );
        runningEntries = updatedEntries;
        newlyConfirmedKeys.add(row.collaboratorKey);

        const resolvedEntryId = updatedEntry.id ?? updatedEntry.entry_id ?? row.payrollEntryId;
        for (const s of row.settlements) {
          if (resolvedEntryId !== null && resolvedEntryId !== undefined) {
            confirmedSettlementMap.set(String(s.id), resolvedEntryId);
          } else {
            confirmedSettlementMap.set(String(s.id), '');
          }
        }

        const confirmedAllocation: CollaboratorTipAllocation = {
          ...row,
          payrollEntryId: resolvedEntryId,
          currentPayrollEntryTips: parseMonetaryValue(updatedEntry.tips_amount),
          variance: 0,
          mappingStatus: 'CONFIRMED',
          confirmedAt: nowIso,
        };

        if (onConfirmTipAllocation) {
          await onConfirmTipAllocation(updatedEntry, confirmedAllocation);
        } else if (payrollRunId !== undefined) {
          await persistPayrollEntryUpdate(updatedEntry, payrollRunId);
          const pendingIds = row.settlements
            .filter((s) => String(s.status ?? '').toUpperCase() !== 'SETTLED')
            .map((s) => s.id);
          if (pendingIds.length > 0) {
            await persistLiquidateTipSettlements(pendingIds).catch(() => {});
          }
        }
      }

      const updatedSettlements = internalSettlements.map((item) => {
        const key = String(item.id);
        if (!confirmedSettlementMap.has(key)) return item;
        const entryId = confirmedSettlementMap.get(key);
        return {
          ...item,
          status: 'SETTLED',
          payroll_entry_id: entryId || item.payroll_entry_id,
          settled_at: item.settled_at ?? nowIso,
          is_confirmed: true,
          confirmed_at: nowIso,
        };
      });

      setInternalPayrollEntries(runningEntries);
      setInternalSettlements(updatedSettlements);
      setConfirmedKeys(newlyConfirmedKeys);

      onPayrollEntriesChange?.(runningEntries);
      onEntriesChange?.(runningEntries);
      onTipSettlementsChange?.(updatedSettlements);

      setFeedbackMessage(
        `Confirmed ${pendingRows.length} collaborator tip ${pendingRows.length === 1 ? 'allocation' : 'allocations'} — PayrollEntry.tips_amount auto-updated.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to batch confirm pending tip allocations.',
      );
    } finally {
      setIsBatchConfirming(false);
    }
  };

  return (
    <div
      className={`w-full flex flex-col gap-4 font-['Poppins',sans-serif] text-[#1d1c17] ${className}`}
      data-testid="payroll-tips-grid"
    >
      {/* ── Toolbar: Search, Status Filter Pills & Batch Confirm ────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Search Bar */}
        <div className="relative flex-1 max-w-md">
          <label htmlFor={searchInputId} className="sr-only">
            Search collaborator tip allocations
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
            placeholder="Search collaborator, ID, tip pool, or entry…"
            data-testid="tips-grid-search-input"
            className="w-full pl-9 pr-8 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#1d1c17] placeholder-zinc-400 focus:outline-none focus:border-[#ae001a] focus:bg-white transition-colors duration-200"
          />
          {currentSearch && (
            <button
              type="button"
              onClick={handleClearSearch}
              data-testid="tips-grid-clear-search-btn"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors cursor-pointer"
              title="Clear search"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {/* Status Filter Tabs & Batch Confirmation */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold text-[#8a8880] uppercase tracking-wider mr-0.5 hidden sm:inline">
            Mapping:
          </span>

          {/* ALL Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('ALL')}
            data-testid="tips-filter-status-all"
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

          {/* CONFIRMED Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('CONFIRMED')}
            data-testid="tips-filter-status-confirmed"
            data-active={currentStatusFilter === 'CONFIRMED' ? 'true' : 'false'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
              currentStatusFilter === 'CONFIRMED'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>CONFIRMED</span>
            <span className="text-[10px] opacity-90 font-mono">({statusCounts.confirmed})</span>
          </button>

          {/* PENDING Tab */}
          <button
            type="button"
            onClick={() => handleStatusFilterSelect('PENDING')}
            data-testid="tips-filter-status-pending"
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

          {/* Batch Confirm Pending Action */}
          {statusCounts.pending > 0 && (
            <button
              type="button"
              onClick={handleConfirmAllPending}
              disabled={isBatchConfirming || activeLoading}
              data-testid="confirm-all-tips-btn"
              title="Confirm all pending tip distributions and auto-update PayrollEntry.tips_amount"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#ae001a] hover:bg-[#8e0015] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider shadow-xs transition-all duration-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm font-bold" aria-hidden="true">
                task_alt
              </span>
              <span>
                {isBatchConfirming ? 'CONFIRMING…' : `CONFIRM ALL (${statusCounts.pending})`}
              </span>
            </button>
          )}

          {/* Refresh Action */}
          {(onRefresh || activePropSettlements === undefined) && (
            <button
              type="button"
              onClick={handleRefreshClick}
              data-testid="tips-grid-refresh-btn"
              title="Refresh POS tip settlements"
              className="p-2 rounded-lg text-zinc-500 hover:text-[#ae001a] hover:bg-red-50 border border-zinc-200 transition-colors cursor-pointer"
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
          data-testid="tips-grid-feedback-banner"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-emerald-600" aria-hidden="true">
              check_circle
            </span>
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          data-testid="tips-grid-error-banner"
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
            <thead className="bg-[#faf8f5] text-[#5f5e5e] uppercase tracking-wider text-[11px] font-bold border-b border-[#e8e2d8]">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Collaborator
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Tip Sources / Settlements
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Pooled Tips
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Direct Tips
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Total Distribution
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  PayrollEntry.tips_amount
                </th>
                <th scope="col" className="px-4 py-3.5 text-center">
                  Mapping Status
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#f0ece4]" data-testid="payroll-tips-tbody">
              {activeLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`tips-loading-row-${idx}`} className="animate-pulse bg-white">
                    {Array.from({ length: 8 }).map((__, colIdx) => (
                      <td key={`tips-skel-${colIdx}`} className="px-4 py-4">
                        <div className="h-3.5 bg-zinc-200 rounded w-20" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visibleAllocations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-[#5f5e5e]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span
                        className="material-symbols-outlined text-4xl text-zinc-400"
                        aria-hidden="true"
                      >
                        card_giftcard
                      </span>
                      <p className="text-sm font-bold text-[#1d1c17]">
                        No tip allocations found
                      </p>
                      <p className="text-xs text-[#8a8880] max-w-md">
                        {currentSearch || currentStatusFilter !== 'ALL'
                          ? 'No collaborator tip distributions match your current search or mapping filter.'
                          : 'No POS tip settlement records are available for the active payroll period.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleAllocations.map((row) => {
                  const isConfirmed = row.mappingStatus === 'CONFIRMED';
                  const isRowConfirming = confirmingKey === row.collaboratorKey;
                  const hasVariance = Math.abs(row.variance) >= 0.005;

                  return (
                    <tr
                      key={row.collaboratorKey}
                      data-testid={`tip-allocation-row-${row.collaboratorKey}`}
                      onClick={() => onSelectAllocation?.(row)}
                      className="group hover:bg-[#fcfaf7] transition-colors duration-150 cursor-pointer"
                    >
                      {/* Column 1: Collaborator */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#1d1c17] text-white flex items-center justify-center shrink-0 shadow-2xs">
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              person
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div
                              className="font-bold text-[#1d1c17] truncate max-w-[170px] sm:max-w-[220px]"
                              data-testid={`tip-collaborator-name-${row.collaboratorKey}`}
                            >
                              {row.collaborator_name}
                            </div>
                            <div className="text-[10px] text-[#5f5e5e] font-mono flex items-center gap-1.5 flex-wrap">
                              {row.collaborator_id !== undefined && (
                                <span>Collab #{row.collaborator_id}</span>
                              )}
                              {row.collaborator_role && (
                                <span className="text-zinc-500">• {row.collaborator_role}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Settlements & Pools */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            data-testid={`tip-settlements-count-${row.collaboratorKey}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-bold text-zinc-700 font-mono"
                          >
                            {row.settlementsCount}{' '}
                            {row.settlementsCount === 1 ? 'settlement' : 'settlements'}
                          </span>
                          {row.tipPoolNames.slice(0, 2).map((poolName) => (
                            <span
                              key={poolName}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-red-50 border border-red-100 text-[10px] font-semibold text-[#ae001a] truncate max-w-[140px]"
                              title={poolName}
                            >
                              {poolName}
                            </span>
                          ))}
                          {row.tipPoolNames.length > 2 && (
                            <span className="text-[10px] text-[#8a8880] font-semibold">
                              +{row.tipPoolNames.length - 2} more
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 3: Pooled Tips (2-decimal precision) */}
                      <td
                        className="px-4 py-3.5 text-right font-mono text-zinc-900 whitespace-nowrap"
                        data-testid={`tip-pooled-amount-${row.collaboratorKey}`}
                      >
                        <span className="font-semibold">
                          {formatCurrency(row.pooledTipsAmount, currency)}
                        </span>
                      </td>

                      {/* Column 4: Direct Tips (2-decimal precision) */}
                      <td
                        className="px-4 py-3.5 text-right font-mono text-zinc-900 whitespace-nowrap"
                        data-testid={`tip-direct-amount-${row.collaboratorKey}`}
                      >
                        <span className="font-semibold">
                          {formatCurrency(row.directTipsAmount, currency)}
                        </span>
                      </td>

                      {/* Column 5: Total Distribution (2-decimal precision) */}
                      <td
                        className="px-4 py-3.5 text-right font-mono font-bold text-[#1d1c17] whitespace-nowrap"
                        data-testid={`tip-total-amount-${row.collaboratorKey}`}
                      >
                        <span>{formatCurrency(row.totalTipsAmount, currency)}</span>
                      </td>

                      {/* Column 6: Mapped PayrollEntry.tips_amount (2-decimal precision) */}
                      <td
                        className="px-4 py-3.5 text-right font-mono whitespace-nowrap"
                        data-testid={`payroll-entry-tips-${row.collaboratorKey}`}
                      >
                        <div
                          className={`font-bold ${
                            hasVariance ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatCurrency(row.currentPayrollEntryTips, currency)}
                        </div>
                        <div className="text-[10px] flex items-center justify-end gap-1 mt-0.5">
                          {row.payrollEntryId && (
                            <span className="text-zinc-400">Entry #{row.payrollEntryId}</span>
                          )}
                          {hasVariance ? (
                            <span
                              data-testid={`tip-variance-${row.collaboratorKey}`}
                              className="text-amber-800 bg-amber-50 px-1 rounded font-bold"
                            >
                              {row.variance > 0 ? '+' : ''}
                              {formatCurrency(row.variance, currency)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">Matched</span>
                          )}
                        </div>
                      </td>

                      {/* Column 7: Status */}
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div
                          data-testid={`tip-mapping-status-${row.collaboratorKey}`}
                          data-status={row.mappingStatus}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase shadow-2xs ${
                            isConfirmed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 ring-1 ring-emerald-200/60'
                              : 'bg-amber-50 text-amber-800 border border-amber-300 ring-1 ring-amber-200/60'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-sm font-bold ${
                              isConfirmed ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                            aria-hidden="true"
                          >
                            {isConfirmed ? 'check_circle' : 'pending'}
                          </span>
                          <span>{row.mappingStatus}</span>
                        </div>
                      </td>

                      {/* Column 8: Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingAllocation(row);
                            }}
                            data-testid={`inspect-settlements-btn-${row.collaboratorKey}`}
                            title="Inspect underlying POS tip settlements"
                            className="p-1.5 rounded-lg text-zinc-600 hover:text-[#ae001a] hover:bg-red-50 border border-zinc-200 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              visibility
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleConfirmAllocation(row, e)}
                            disabled={isRowConfirming || isBatchConfirming || (isConfirmed && !hasVariance)}
                            data-testid={`confirm-tip-allocation-btn-${row.collaboratorKey}`}
                            title={
                              isConfirmed && !hasVariance
                                ? 'Tip allocation confirmed and mapped to PayrollEntry.tips_amount'
                                : 'Confirm tip allocation and auto-update PayrollEntry.tips_amount'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border transition-all duration-200 ${
                              isConfirmed && !hasVariance
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default opacity-80'
                                : 'text-[#ae001a] bg-red-50 hover:bg-[#ae001a] hover:text-white border-red-200 hover:border-[#ae001a] cursor-pointer shadow-2xs disabled:opacity-60'
                            }`}
                          >
                            <span className="material-symbols-outlined text-xs font-bold" aria-hidden="true">
                              {isConfirmed && !hasVariance ? 'check' : 'task_alt'}
                            </span>
                            <span>
                              {isRowConfirming
                                ? 'UPDATING…'
                                : isConfirmed && !hasVariance
                                ? 'MAPPED'
                                : 'CONFIRM'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Table Summary Footer Row (when rows exist) */}
            {!activeLoading && visibleAllocations.length > 0 && (
              <tfoot
                className="bg-[#faf8f5] border-t-2 border-[#e8e2d8] font-bold text-xs text-[#1d1c17]"
                data-testid="payroll-tips-tfoot"
              >
                <tr>
                  <td colSpan={2} className="px-4 py-3 uppercase tracking-wider text-[11px] text-[#5f5e5e]">
                    Cycle Totals ({visibleAllocations.length}{' '}
                    {visibleAllocations.length === 1 ? 'collaborator' : 'collaborators'})
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono whitespace-nowrap"
                    data-testid="tips-footer-total-pooled"
                  >
                    {formatCurrency(visibleTotals.pooled, currency)}
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono whitespace-nowrap"
                    data-testid="tips-footer-total-direct"
                  >
                    {formatCurrency(visibleTotals.direct, currency)}
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono text-[#ae001a] whitespace-nowrap"
                    data-testid="tips-footer-total-distribution"
                  >
                    {formatCurrency(visibleTotals.total, currency)}
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap"
                    data-testid="tips-footer-total-mapped"
                  >
                    {formatCurrency(visibleTotals.mapped, currency)}
                  </td>
                  <td colSpan={2} className="px-4 py-3 text-right text-[11px] font-medium text-[#5f5e5e]">
                    {statusCounts.confirmed} Confirmed • {statusCounts.pending} Pending
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ── Settlement Audit Breakdown Modal ─────────────────────────────── */}
      {inspectingAllocation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tip-settlement-inspector-title"
          data-testid="tip-settlement-inspector-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-[#e8e2d8] flex flex-col gap-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#f0ece4] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-xl font-bold" aria-hidden="true">
                    payments
                  </span>
                </div>
                <div>
                  <h2
                    id="tip-settlement-inspector-title"
                    className="text-base font-black text-[#1d1c17] uppercase tracking-tight"
                  >
                    TIP SETTLEMENT BREAKDOWN
                  </h2>
                  <p className="text-xs text-[#5f5e5e]">
                    {inspectingAllocation.collaborator_name} •{' '}
                    {inspectingAllocation.settlementsCount}{' '}
                    {inspectingAllocation.settlementsCount === 1 ? 'settlement' : 'settlements'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingAllocation(null)}
                data-testid="close-tip-inspector-btn"
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
                title="Close breakdown"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-3 bg-[#faf8f5] p-3.5 rounded-xl border border-[#e8e2d8] text-center text-xs">
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">
                  Pooled Tips
                </span>
                <span className="font-mono font-bold text-[#1d1c17] text-sm">
                  {formatCurrency(inspectingAllocation.pooledTipsAmount, currency)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">
                  Direct Tips
                </span>
                <span className="font-mono font-bold text-[#1d1c17] text-sm">
                  {formatCurrency(inspectingAllocation.directTipsAmount, currency)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#8a8880] uppercase block font-bold">
                  Total to Map
                </span>
                <span className="font-mono font-black text-[#ae001a] text-sm">
                  {formatCurrency(inspectingAllocation.totalTipsAmount, currency)}
                </span>
              </div>
            </div>

            {/* Underlying POS Tip Settlements List */}
            <div className="border border-[#e8e2d8] rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#faf8f5] text-[#5f5e5e] uppercase text-[10px] font-bold border-b border-[#e8e2d8]">
                  <tr>
                    <th className="px-3 py-2.5">Settlement ID</th>
                    <th className="px-3 py-2.5">Source / Pool</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0ece4]">
                  {inspectingAllocation.settlements.map((s) => (
                    <tr key={s.id} className="bg-white">
                      <td className="px-3 py-2.5 font-mono font-bold text-[#1d1c17]">#{s.id}</td>
                      <td className="px-3 py-2.5 text-[#5f5e5e]">
                        {s.tip_pool_name || s.tip_source || 'Direct Tip'}
                      </td>
                      <td className="px-3 py-2.5 text-[#5f5e5e]">
                        {formatPayrollDate(s.settled_at ?? s.created_at)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold uppercase text-[10px]">
                        {s.status || 'PENDING'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1d1c17]">
                        {formatCurrency(s.total_amount ?? s.amount ?? 0, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f0ece4]">
              <button
                type="button"
                onClick={() => setInspectingAllocation(null)}
                className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-[#5f5e5e] bg-zinc-100 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Close
              </button>
              {inspectingAllocation.mappingStatus !== 'CONFIRMED' && (
                <button
                  type="button"
                  onClick={() => void handleConfirmAllocation(inspectingAllocation)}
                  data-testid="modal-confirm-tip-allocation-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#8e0015] text-white shadow-xs transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    task_alt
                  </span>
                  <span>Confirm & Map to PayrollEntry</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

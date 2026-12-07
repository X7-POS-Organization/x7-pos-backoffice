import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  PayrollRun,
  PayrollRunStatus,
  PayrollRunsGridProps,
} from './types';
import {
  filterPayrollRunsWithDateRange,
  formatPayrollDate,
  formatPayrollTimestamp,
  getPayrollRunStatusBadgeTreatment,
  isValidPayrollRunStatusTransition,
  normalizePayrollRunRecord,
  persistPayrollRunStatus,
  shouldDisplayApprovedAt,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';
import { AppModal } from '@/shared/components/AppModal';

export type * from './types';

export const PayrollRunsGrid: React.FC<PayrollRunsGridProps> = ({
  runs: propRuns,
  dataset,
  companyId,
  merchantId,
  startDate,
  endDate,
  searchQuery: propSearchQuery = '',
  selectedStatus: propSelectedStatus = 'ALL',
  hideToolbar = false,
  selectedRowIds = [],
  onSelectRun,
  onApproveRun,
  onStatusTransition,
  onRunsChange,
  onRefresh,
  isLoading: propIsLoading,
  className = '',
}) => {
  const initialData = propRuns ?? dataset;
  const [internalRuns, setInternalRuns] = useState<PayrollRun[]>(initialData ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Local filter controls if not fully controlled from parent
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [localStatusFilter, setLocalStatusFilter] = useState<'ALL' | PayrollRunStatus | string>('ALL');

  // Inspector State
  const [inspectorRun, setInspectorRun] = useState<PayrollRun | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);

  // Backoffice Approval Confirmation Modal State
  const [pendingApprovalRun, setPendingApprovalRun] = useState<PayrollRun | null>(null);

  // Active transition in flight
  const [processingId, setProcessingId] = useState<string | number | null>(null);

  // Synchronize internal runs when prop changes
  useEffect(() => {
    const updated = propRuns ?? dataset;
    if (updated !== undefined) {
      setInternalRuns(updated);
    }
  }, [propRuns, dataset]);

  // Data Hydration from API when no static runs prop is provided
  const fetchRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams = new URLSearchParams();
      if (companyId !== undefined) queryParams.set('company_id', String(companyId));
      if (merchantId !== undefined) queryParams.set('merchant_id', String(merchantId));
      queryParams.set('limit', '100');

      const response = await apiRequest<MaybeEnvelopedList<PayrollRun>>(
        `/payroll-runs?${queryParams.toString()}`,
        { method: 'GET' },
        'Failed to retrieve payroll runs data.',
      );
      const list = unwrapList(response).map(normalizePayrollRunRecord);
      setInternalRuns(list);
      onRunsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load payroll cycles. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [companyId, merchantId, onRunsChange]);

  useEffect(() => {
    if (initialData === undefined) {
      void fetchRuns();
    }
  }, [initialData, fetchRuns]);

  const activeLoading = propIsLoading ?? loading;

  // Effective search and status filters
  const effectiveSearchQuery = propSearchQuery || localSearchQuery;
  const effectiveStatusFilter = propSelectedStatus !== 'ALL' ? propSelectedStatus : localStatusFilter;

  // Filtered runs dataset
  const visibleRuns = useMemo(() => {
    let datasetList = internalRuns;

    // Filter by companyId if provided
    if (companyId !== undefined) {
      datasetList = datasetList.filter(
        (run) => String(run.company_id) === String(companyId),
      );
    }

    // Filter by merchantId if provided
    if (merchantId !== undefined) {
      datasetList = datasetList.filter(
        (run) => String(run.merchant_id) === String(merchantId),
      );
    }

    return filterPayrollRunsWithDateRange(
      datasetList,
      effectiveSearchQuery,
      effectiveStatusFilter,
      startDate,
      endDate,
    );
  }, [companyId, merchantId, internalRuns, effectiveSearchQuery, effectiveStatusFilter, startDate, endDate]);

  // Row Selection Click (toggles selection without opening inspector drawer)
  const handleRowClick = (run: PayrollRun) => {
    onSelectRun?.(run);
  };

  // Explicit Eye-Button Inspection Click (opens side-out detail inspector)
  const handleInspectRun = (run: PayrollRun, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInspectorRun(run);
    setIsInspectorOpen(true);
  };

  // Close inspector drawer or confirmation modal on Escape key press
  useEffect(() => {
    if (!isInspectorOpen && !pendingApprovalRun) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingApprovalRun) {
          setPendingApprovalRun(null);
        } else {
          handleCloseInspector();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInspectorOpen, pendingApprovalRun]);

  const handleCloseInspector = () => {
    setIsInspectorOpen(false);
    setInspectorRun(null);
  };

  // ── Opens Backoffice Confirmation Modal before Approving ──────────────────
  const handleApprove = (run: PayrollRun, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPendingApprovalRun(run);
  };

  // ── Executes Approval (sets approved_at = NOW()) after Confirmation ───────
  const executeApproveRun = async (run: PayrollRun) => {
    setPendingApprovalRun(null);
    setProcessingId(run.id);
    setError(null);
    const nowTimestamp = new Date().toISOString();

    const optimisticRun: PayrollRun = {
      ...run,
      status: 'APPROVED',
      approved_at: nowTimestamp,
    };

    try {
      let persistedRun: PayrollRun = optimisticRun;

      if (onApproveRun) {
        await onApproveRun(optimisticRun);
      } else {
        persistedRun = await persistPayrollRunStatus(run, 'APPROVED', nowTimestamp);
      }

      if (onStatusTransition) {
        await onStatusTransition(persistedRun, 'APPROVED');
      }

      const updatedList = internalRuns.map((r) =>
        r.id === run.id ? persistedRun : r,
      );
      setInternalRuns(updatedList);
      onRunsChange?.(updatedList);

      if (inspectorRun?.id === run.id) {
        setInspectorRun(persistedRun);
      }
    } catch (err) {
      console.error('Failed to approve payroll run:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to save payroll run approval to server. Please try again.',
      );
    } finally {
      setProcessingId(null);
    }
  };

  // ── Generic Status Transition Handler (DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID) ──
  const handleStatusTransition = async (
    run: PayrollRun,
    targetStatus: PayrollRunStatus,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();

    if (!isValidPayrollRunStatusTransition(String(run.status), targetStatus)) {
      setError(`Invalid status transition from ${run.status} to ${targetStatus}.`);
      return;
    }

    if (targetStatus === 'APPROVED') {
      handleApprove(run, e);
      return;
    }

    setProcessingId(run.id);
    setError(null);
    const optimisticRun: PayrollRun = {
      ...run,
      status: targetStatus,
    };

    try {
      let persistedRun: PayrollRun = optimisticRun;

      if (onStatusTransition) {
        await onStatusTransition(optimisticRun, targetStatus);
      } else {
        persistedRun = await persistPayrollRunStatus(run, targetStatus);
      }

      const updatedList = internalRuns.map((r) =>
        r.id === run.id ? persistedRun : r,
      );
      setInternalRuns(updatedList);
      onRunsChange?.(updatedList);

      if (inspectorRun?.id === run.id) {
        setInspectorRun(persistedRun);
      }
    } catch (err) {
      console.error(`Failed to transition run to ${targetStatus}:`, err);
      setError(
        err instanceof Error
          ? err.message
          : `Failed to save status change (${targetStatus}) to server. Please try again.`,
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div
      className={`relative w-full max-w-full font-['Poppins',sans-serif] text-[#1d1c17] ${className}`}
      data-testid="payroll-runs-grid"
    >
      {/* ── Table Toolbar ─────────────────────────────────────────────────── */}
      {!hideToolbar && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-white border border-[#e8e2d8] border-b-0 rounded-t-xl">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-50 text-[#ae001a] flex items-center justify-center font-bold">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                view_list
              </span>
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-[#1d1c17]">
                Payroll Cycles Control Grid
              </h2>
              <p className="text-[11px] text-[#5f5e5e]">
                Manage pay periods, verify calculations, and execute disbursement approvals
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Status Filter Buttons */}
            <div
              className="flex items-center bg-zinc-100 p-0.5 rounded-lg border border-[#e8e2d8] text-[11px]"
              role="group"
              aria-label="Filter by payroll run status"
            >
              {(['ALL', 'DRAFT', 'CALCULATED', 'APPROVED', 'PAID'] as const).map((st) => {
                const isSelected = effectiveStatusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLocalStatusFilter(st)}
                    data-testid={`filter-status-${st.toLowerCase()}`}
                    className={`px-2.5 py-1 rounded-md font-bold uppercase transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-white text-[#1d1c17] shadow-xs'
                        : 'text-zinc-500 hover:text-[#1d1c17]'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                );
              })}
            </div>

            {/* Quick Search Input */}
            <div className="relative">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 text-sm pointer-events-none">
                search
              </span>
              <input
                type="text"
                placeholder="Search cycles..."
                value={effectiveSearchQuery}
                onChange={(e) => setLocalSearchQuery(e.target.value)}
                data-testid="search-payroll-runs-input"
                className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-[#e8e2d8] rounded-lg focus:outline-none focus:border-[#ae001a] focus:bg-white w-36 sm:w-48 transition-all"
              />
            </div>

            {/* Refresh Action */}
            <button
              type="button"
              onClick={() => {
                if (onRefresh) {
                  onRefresh();
                } else {
                  void fetchRuns();
                }
              }}
              data-testid="refresh-payroll-runs-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 border border-[#e8e2d8] hover:border-[#ae001a] rounded-lg text-xs font-bold text-[#1d1c17] transition-all duration-200 cursor-pointer"
              title="Refresh payroll cycles"
            >
              <span
                className={`material-symbols-outlined text-sm ${activeLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>Refresh</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Error Banner ──────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border-x border-[#e8e2d8] border-rose-200 flex items-center justify-between text-xs text-rose-800 font-medium"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-rose-600 text-base" aria-hidden="true">
              error
            </span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchRuns()}
            className="underline uppercase font-bold text-rose-900 hover:text-rose-950"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Structured Data Grid ─────────────────────────────────────────── */}
      <div
        className={`overflow-x-auto w-full border border-[#e8e2d8] bg-white shadow-xs ${
          hideToolbar ? 'rounded-xl' : 'rounded-b-xl'
        }`}
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-[#fcfaf7] border-b border-[#e8e2d8] select-none">
            <tr>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                CYCLE ID
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                COMPANY CONTEXT
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                MERCHANT CONTEXT
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                PERIOD START
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                PERIOD END
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] text-center whitespace-nowrap">
                STATUS
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                APPROVED TIMESTAMP
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] whitespace-nowrap">
                CREATED AT
              </th>
              <th className="px-4 py-3.5 text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] text-center whitespace-nowrap">
                WORKFLOW & ACTIONS
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#f2efe9]" data-testid="payroll-runs-tbody">
            {activeLoading ? (
              // Skeleton loading rows
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`loading-row-${idx}`} className="animate-pulse bg-white">
                  {Array.from({ length: 9 }).map((_, c) => (
                    <td key={`c-${c}`} className="px-4 py-4">
                      <div className="h-3.5 bg-zinc-200 rounded w-16" />
                    </td>
                  ))}
                </tr>
              ))
            ) : visibleRuns.length === 0 ? (
              // Empty State
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-[#5f5e5e]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span
                      className="material-symbols-outlined text-4xl text-zinc-400"
                      aria-hidden="true"
                    >
                      inbox
                    </span>
                    <p className="text-sm font-bold text-[#1d1c17]">No payroll cycles found</p>
                    <p className="text-xs text-[#8a8880] max-w-md">
                      {effectiveSearchQuery || effectiveStatusFilter !== 'ALL'
                        ? 'No payroll cycles match your active search or status filters. Try clearing your search filters.'
                        : 'There are no active payroll cycle records registered in the system.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              // Rows
              visibleRuns.map((run) => {
                const treatment = getPayrollRunStatusBadgeTreatment(String(run.status));
                const isApprovedOrPaid = shouldDisplayApprovedAt(String(run.status), run.approved_at);
                const isProcessing = processingId === run.id;
                const isSelected = selectedRowIds.some((id) => String(id) === String(run.id));

                return (
                  <tr
                    key={run.id}
                    data-testid={`payroll-run-row-${run.id}`}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => handleRowClick(run)}
                    className={`group transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-red-50/50 hover:bg-red-50/70'
                        : inspectorRun?.id === run.id
                        ? 'bg-[#f7f2eb]'
                        : 'hover:bg-[#fcfaf7]'
                    }`}
                  >
                    {/* Column 1: Cycle ID & Selection Indicator */}
                    <td className="px-4 py-3.5 font-mono font-bold text-zinc-900 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`material-symbols-outlined text-base transition-colors ${
                            isSelected ? 'text-[#ae001a]' : 'text-zinc-300 group-hover:text-zinc-500'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected ? 'check_box' : 'check_box_outline_blank'}
                        </span>
                        <span data-testid={`run-id-${run.id}`}>#{run.id}</span>
                      </div>
                    </td>

                    {/* Column 2: Company Context (company_id) */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span
                          className="font-bold text-zinc-900"
                          data-testid={`company-context-${run.id}`}
                        >
                          {run.company_name || `Company #${run.company_id}`}
                        </span>
                        <span
                          className="text-[10px] text-zinc-500 font-mono"
                          data-testid={`company-id-${run.id}`}
                        >
                          ID: #{run.company_id}
                        </span>
                      </div>
                    </td>

                    {/* Column 3: Merchant Context (merchant_id) */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span
                          className="font-bold text-zinc-900"
                          data-testid={`merchant-context-${run.id}`}
                        >
                          {run.merchant_name || `Merchant #${run.merchant_id}`}
                        </span>
                        <span
                          className="text-[10px] text-zinc-500 font-mono"
                          data-testid={`merchant-id-${run.id}`}
                        >
                          ID: #{run.merchant_id}
                        </span>
                      </div>
                    </td>

                    {/* Column 4: Period Start */}
                    <td
                      className="px-4 py-3.5 font-mono text-zinc-800 whitespace-nowrap"
                      data-testid={`period-start-${run.id}`}
                    >
                      {formatPayrollDate(run.period_start)}
                    </td>

                    {/* Column 5: Period End */}
                    <td
                      className="px-4 py-3.5 font-mono text-zinc-800 whitespace-nowrap"
                      data-testid={`period-end-${run.id}`}
                    >
                      {formatPayrollDate(run.period_end)}
                    </td>

                    {/* Column 6: Status (Pill Badge with distinct color treatments) */}
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      <span
                        data-testid={`badge-status-${run.id}`}
                        data-status={String(run.status).toLowerCase()}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border shadow-2xs ${treatment.badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${treatment.dotClass}`}
                          aria-hidden="true"
                        />
                        <span>{treatment.label}</span>
                      </span>
                    </td>

                    {/* Column 7: Approved Timestamp (Displays date timestamp when status is approved or paid) */}
                    <td
                      className="px-4 py-3.5 font-mono text-xs whitespace-nowrap"
                      data-testid={`approved-at-${run.id}`}
                    >
                      {isApprovedOrPaid ? (
                        <span className="inline-flex items-center gap-1 text-purple-900 font-bold bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          <span
                            className="material-symbols-outlined text-[13px] text-purple-700"
                            aria-hidden="true"
                          >
                            verified
                          </span>
                          <span>{formatPayrollTimestamp(run.approved_at)}</span>
                        </span>
                      ) : (
                        <span className="text-zinc-400 font-mono" title="Not yet approved">
                          —
                        </span>
                      )}
                    </td>

                    {/* Column 8: Created At */}
                    <td
                      className="px-4 py-3.5 font-mono text-[11px] text-zinc-600 whitespace-nowrap"
                      data-testid={`created-at-${run.id}`}
                    >
                      {formatPayrollTimestamp(run.created_at)}
                    </td>

                    {/* Column 9: Workflow & Actions */}
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      <div
                        className="inline-flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Status Workflow Action Buttons: DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID */}
                        {String(run.status).toUpperCase() === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={(e) => handleStatusTransition(run, 'CALCULATED', e)}
                            data-testid={`action-calculate-${run.id}`}
                            disabled={isProcessing}
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                            title="Calculate line items and tax withholdings"
                          >
                            <span className="material-symbols-outlined text-sm">calculate</span>
                            <span>Calculate</span>
                          </button>
                        )}

                        {String(run.status).toUpperCase() === 'CALCULATED' && (
                          <button
                            type="button"
                            onClick={(e) => handleApprove(run, e)}
                            data-testid={`action-approve-${run.id}`}
                            disabled={isProcessing}
                            className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white rounded-md text-[11px] font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer flex items-center gap-1 shadow-xs disabled:opacity-50"
                            title="Approve disbursement (sets approved_at timestamp)"
                          >
                            <span className="material-symbols-outlined text-sm">verified</span>
                            <span>Approve</span>
                          </button>
                        )}

                        {String(run.status).toUpperCase() === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={(e) => handleStatusTransition(run, 'PAID', e)}
                            data-testid={`action-pay-${run.id}`}
                            disabled={isProcessing}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-md text-[11px] font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer flex items-center gap-1 shadow-xs disabled:opacity-50"
                            title="Execute disbursement / mark as paid"
                          >
                            <span className="material-symbols-outlined text-sm">paid</span>
                            <span>Disburse</span>
                          </button>
                        )}

                        {String(run.status).toUpperCase() === 'PAID' && (
                          <span
                            data-testid={`action-paid-complete-${run.id}`}
                            className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px] px-2 py-0.5"
                          >
                            <span className="material-symbols-outlined text-sm">check_circle</span>
                            <span>Disbursed</span>
                          </span>
                        )}

                        {/* View / Inspect Drawer Button */}
                        <button
                          type="button"
                          onClick={(e) => handleInspectRun(run, e)}
                          data-testid={`inspect-run-btn-${run.id}`}
                          aria-label={`Inspect payroll run ${run.id}`}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-[#ae001a] hover:bg-zinc-100 transition-colors cursor-pointer"
                          title="Open cycle inspector"
                        >
                          <span className="material-symbols-outlined text-base" aria-hidden="true">
                            visibility
                          </span>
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

      {/* ── Slide-Out Row Detail Inspector ─────────────────────────────────── */}
      {isInspectorOpen && inspectorRun && (
        <>
          <div
            aria-hidden="true"
            onClick={handleCloseInspector}
            data-testid="run-inspector-backdrop"
            className="fixed inset-0 top-16 z-[65] bg-black/30 backdrop-blur-[1px]"
          />
          <aside
            role="dialog"
            aria-label="Payroll Cycle Inspector"
            data-testid="payroll-run-inspector"
            className="fixed top-16 bottom-0 right-0 z-[70] w-full max-w-md bg-white border-l border-[#e8e2d8] shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200"
          >
          {/* Header */}
          <div className="p-5 border-b border-[#e8e2d8] flex items-center justify-between bg-[#fcfaf7]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#ae001a] text-white flex items-center justify-center font-bold">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  receipt_long
                </span>
              </div>
              <div>
                <h3 className="text-sm font-black text-[#1d1c17] uppercase tracking-wider">
                  Payroll Cycle #{inspectorRun.id}
                </h3>
                <p className="text-[11px] text-[#5f5e5e] font-mono">
                  {inspectorRun.period_start} → {inspectorRun.period_end}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCloseInspector}
              data-testid="close-run-inspector-btn"
              aria-label="Close cycle inspector"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-[#1d1c17] hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Inspector Content */}
          <div className="p-6 space-y-5 flex-1 overflow-y-auto">
            {/* Status Treatment Banner */}
            {(() => {
              const tr = getPayrollRunStatusBadgeTreatment(String(inspectorRun.status));
              return (
                <div
                  className={`p-4 rounded-xl border flex items-center justify-between ${tr.badgeClass}`}
                  data-testid="inspector-status-banner"
                >
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider block opacity-75">
                      Cycle Workflow Status
                    </span>
                    <span className="text-base font-black uppercase tracking-wide">
                      {tr.label}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold uppercase ${tr.badgeClass} bg-white shadow-2xs`}
                  >
                    <span className={`w-2 h-2 rounded-full ${tr.dotClass}`} />
                    <span>{tr.label}</span>
                  </span>
                </div>
              );
            })()}

            {/* Workflow Progression Stepper */}
            <div className="space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] block border-b border-[#e8e2d8] pb-1">
                Status Progression: DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID
              </span>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold">
                {(['DRAFT', 'CALCULATED', 'APPROVED', 'PAID'] as const).map((step, idx) => {
                  const currentIdx = ['DRAFT', 'CALCULATED', 'APPROVED', 'PAID'].indexOf(
                    String(inspectorRun.status).toUpperCase(),
                  );
                  const isCurrent = step === String(inspectorRun.status).toUpperCase();
                  const isPast = idx < currentIdx;

                  return (
                    <div
                      key={step}
                      className={`p-2 rounded-lg border flex flex-col items-center gap-1 ${
                        isCurrent
                          ? 'bg-[#1d1c17] text-white border-[#1d1c17]'
                          : isPast
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-zinc-50 text-zinc-400 border-zinc-200'
                      }`}
                    >
                      <span className="material-symbols-outlined text-sm">
                        {isPast ? 'check' : isCurrent ? 'play_arrow' : 'schedule'}
                      </span>
                      <span>{step}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Company & Merchant Context Cards */}
            <div className="space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] block border-b border-[#e8e2d8] pb-1">
                Context & Hierarchy
              </span>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                  <span className="text-[10px] text-[#5f5e5e] font-semibold block uppercase">
                    Company
                  </span>
                  <span className="font-bold text-zinc-900 block truncate">
                    {inspectorRun.company_name || `Company #${inspectorRun.company_id}`}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    ID: #{inspectorRun.company_id}
                  </span>
                </div>

                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                  <span className="text-[10px] text-[#5f5e5e] font-semibold block uppercase">
                    Merchant
                  </span>
                  <span className="font-bold text-zinc-900 block truncate">
                    {inspectorRun.merchant_name || `Merchant #${inspectorRun.merchant_id}`}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    ID: #{inspectorRun.merchant_id}
                  </span>
                </div>
              </div>
            </div>

            {/* Pay Period Range */}
            <div className="space-y-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] block border-b border-[#e8e2d8] pb-1">
                Pay Period Boundaries
              </span>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                  <span className="text-[10px] text-[#5f5e5e] font-semibold block uppercase">
                    Period Start
                  </span>
                  <span className="font-mono font-bold text-zinc-900 block">
                    {formatPayrollDate(inspectorRun.period_start)}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {inspectorRun.period_start}
                  </span>
                </div>

                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                  <span className="text-[10px] text-[#5f5e5e] font-semibold block uppercase">
                    Period End
                  </span>
                  <span className="font-mono font-bold text-zinc-900 block">
                    {formatPayrollDate(inspectorRun.period_end)}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {inspectorRun.period_end}
                  </span>
                </div>
              </div>
            </div>

            {/* Approval Information */}
            <div className="space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] block border-b border-[#e8e2d8] pb-1">
                Approval & Authorization Timestamps
              </span>

              <div
                className={`p-3.5 rounded-lg border ${
                  inspectorRun.approved_at
                    ? 'bg-purple-50 border-purple-200 text-purple-900'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                }`}
                data-testid="inspector-approved-at-box"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider block">
                    Approval Timestamp (approved_at)
                  </span>
                  <span className="material-symbols-outlined text-base">
                    {inspectorRun.approved_at ? 'verified' : 'pending'}
                  </span>
                </div>
                <div className="mt-1 font-mono font-bold text-sm">
                  {shouldDisplayApprovedAt(String(inspectorRun.status), inspectorRun.approved_at)
                    ? formatPayrollTimestamp(inspectorRun.approved_at)
                    : 'Pending Official Approval'}
                </div>
                {inspectorRun.approved_at && (
                  <span className="text-[10px] font-mono opacity-75 block mt-0.5">
                    ISO: {inspectorRun.approved_at}
                  </span>
                )}
              </div>
            </div>

            {/* Audit Trail */}
            <div className="space-y-1 pt-2 border-t border-[#e8e2d8] text-[11px] text-[#5f5e5e] font-mono">
              <div>Created: {formatPayrollTimestamp(inspectorRun.created_at)}</div>
              {inspectorRun.updated_at && (
                <div>Updated: {formatPayrollTimestamp(inspectorRun.updated_at)}</div>
              )}
            </div>
          </div>

          {/* Inspector Footer Actions */}
          <div className="p-4 border-t border-[#e8e2d8] flex items-center justify-between gap-2.5 bg-[#fcfaf7]">
            {String(inspectorRun.status).toUpperCase() === 'CALCULATED' && (
              <button
                type="button"
                onClick={() => handleApprove(inspectorRun)}
                data-testid="inspector-approve-btn"
                disabled={processingId === inspectorRun.id}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  verified
                </span>
                <span>Approve Disbursement (Sets approved_at = NOW)</span>
              </button>
            )}

            {String(inspectorRun.status).toUpperCase() === 'DRAFT' && (
              <button
                type="button"
                onClick={() => handleStatusTransition(inspectorRun, 'CALCULATED')}
                data-testid="inspector-calculate-btn"
                disabled={processingId === inspectorRun.id}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  calculate
                </span>
                <span>Calculate Cycle</span>
              </button>
            )}

            {String(inspectorRun.status).toUpperCase() === 'APPROVED' && (
              <button
                type="button"
                onClick={() => handleStatusTransition(inspectorRun, 'PAID')}
                data-testid="inspector-pay-btn"
                disabled={processingId === inspectorRun.id}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  paid
                </span>
                <span>Mark Cycle as Paid</span>
              </button>
            )}

            {String(inspectorRun.status).toUpperCase() === 'PAID' && (
              <div className="flex-1 py-2.5 bg-emerald-50 text-emerald-800 font-bold text-xs uppercase tracking-wider rounded-lg border border-emerald-200 text-center flex items-center justify-center gap-1.5">
                <span className="material-symbols-outlined text-base">check_circle</span>
                <span>Disbursed & Closed</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleCloseInspector}
              data-testid="inspector-footer-close-btn"
              className="px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 active:bg-zinc-300 text-[#1d1c17] font-bold text-xs uppercase tracking-wider rounded-lg border border-[#e8e2d8] transition-colors flex items-center justify-center gap-1 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                close
              </span>
              <span>Close</span>
            </button>
          </div>
          </aside>
        </>
      )}
      {/* ── Backoffice Confirmation Modal for Payroll Run Approval ─────────── */}
      {pendingApprovalRun && (
        <AppModal
          title="Confirm Payroll Approval"
          subtitle="FINANCE & HR • PAYROLL DISBURSEMENT"
          size="md"
          closeOnBackdrop={true}
          onClose={() => setPendingApprovalRun(null)}
        >
          <div
            className="p-6 space-y-5 font-['Poppins',sans-serif]"
            data-testid="confirm-approve-run-modal"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  verified
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#1d1c17]">
                  Approve Payroll Cycle #{pendingApprovalRun.id}?
                </p>
                <p className="text-xs text-[#5f5e5e] leading-relaxed">
                  This action will record the official approval timestamp (
                  <span className="font-mono font-semibold text-[#1d1c17]">approved_at</span>) and
                  authorize payroll disbursement for this cycle.
                </p>
              </div>
            </div>

            <div className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl p-3.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880] block">
                  Pay Period
                </span>
                <span className="font-mono font-bold text-[#1d1c17]">
                  {formatPayrollDate(pendingApprovalRun.period_start)} →{' '}
                  {formatPayrollDate(pendingApprovalRun.period_end)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8880] block">
                  Branch / Company
                </span>
                <span className="font-semibold text-[#1d1c17] block truncate">
                  {pendingApprovalRun.merchant_name || `Merchant #${pendingApprovalRun.merchant_id}`}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e8e2d8]">
              <button
                type="button"
                onClick={() => setPendingApprovalRun(null)}
                data-testid="cancel-approve-run-btn"
                className="px-4 py-2 rounded-lg border border-[#e8e2d8] text-xs font-bold uppercase tracking-wider text-[#5f5e5e] hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeApproveRun(pendingApprovalRun)}
                data-testid="confirm-approve-run-btn"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  verified
                </span>
                <span>Approve & Authorize</span>
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
};

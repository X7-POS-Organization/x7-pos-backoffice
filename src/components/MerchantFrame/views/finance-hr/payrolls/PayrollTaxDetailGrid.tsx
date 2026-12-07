import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  PayrollTaxDetail,
  PayrollTaxDetailGridProps,
} from './types';
import {
  formatCurrency,
  formatTaxRate,
  formatTaxTypeLabel,
  getPayrollTaxCollaboratorName,
  isPayrollTaxDetailSoftDeleted,
  normalizeTaxType,
  parseMonetaryValue,
  parseTaxRateValue,
  persistPayrollTaxDetailDelete,
} from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export type * from './types';

export const PayrollTaxDetailGrid: React.FC<PayrollTaxDetailGridProps> = ({
  payrollRunId,
  payrollEntryId,
  taxDetails: propTaxDetails,
  dataset,
  taxes,
  searchQuery = '',
  selectedTaxType = 'ALL',
  selectedTypeFilter,
  selectedRowIds = [],
  onSelectTaxDetail,
  onDeleteTaxDetail,
  onTaxDetailsChange,
  onRefresh,
  isLoading: propIsLoading,
  includeDeleted: initialIncludeDeleted = false,
  currency = 'USD',
  className = '',
}) => {
  const initialData = propTaxDetails ?? dataset ?? taxes;
  const [internalTaxes, setInternalTaxes] = useState<PayrollTaxDetail[]>(initialData ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeDeleted, setIncludeDeleted] = useState(initialIncludeDeleted);

  // Inspector Drawer State
  const [inspectorTax, setInspectorTax] = useState<PayrollTaxDetail | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);

  // Soft-deleting item tracking
  const [deletingId, setDeletingId] = useState<string | number | null>(null);

  // Sync internal tax records when external props change
  useEffect(() => {
    const updated = propTaxDetails ?? dataset ?? taxes;
    if (updated !== undefined) {
      setInternalTaxes(updated);
    }
  }, [propTaxDetails, dataset, taxes]);

  // Data Hydration from API when runId or entryId is supplied without pre-loaded dataset
  const fetchTaxDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams = new URLSearchParams();
      if (payrollRunId !== undefined) queryParams.set('payroll_run_id', String(payrollRunId));
      if (payrollEntryId !== undefined) queryParams.set('payroll_entry_id', String(payrollEntryId));
      queryParams.set('limit', '100');

      const response = await apiRequest<MaybeEnvelopedList<PayrollTaxDetail>>(
        `/payroll-tax-details?${queryParams.toString()}`,
        { method: 'GET' },
        'Failed to retrieve payroll tax withholding records.',
      ).catch(() =>
        apiRequest<MaybeEnvelopedList<PayrollTaxDetail>>(
          '/payroll-tax-details?limit=100',
          { method: 'GET' },
          'Failed to retrieve payroll tax withholding records.',
        ),
      );
      const list = unwrapList(response);
      setInternalTaxes(list);
      onTaxDetailsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load payroll tax withholding records. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [payrollRunId, payrollEntryId, onTaxDetailsChange]);

  useEffect(() => {
    if ((payrollRunId !== undefined || payrollEntryId !== undefined) && initialData === undefined) {
      void fetchTaxDetails();
    }
  }, [payrollRunId, payrollEntryId, initialData, fetchTaxDetails]);

  const activeLoading = propIsLoading ?? loading;

  // Filter tax records based on soft-delete status, entryId, search query, and tax_type
  const visibleTaxDetails = useMemo(() => {
    let list = internalTaxes;

    if (!includeDeleted) {
      list = list.filter((tax) => !isPayrollTaxDetailSoftDeleted(tax));
    }

    if (payrollEntryId !== undefined) {
      list = list.filter((tax) => String(tax.payroll_entry_id) === String(payrollEntryId));
    }

    const effectiveType = selectedTypeFilter ?? selectedTaxType;
    if (effectiveType && effectiveType !== 'ALL') {
      const normEffective = normalizeTaxType(effectiveType);
      list = list.filter((tax) => {
        const lineType = normalizeTaxType(String(tax.tax_type ?? ''));
        const lineName = String(tax.tax_name ?? '').toUpperCase();
        return (
          lineType === normEffective ||
          lineType.includes(normEffective) ||
          normEffective.includes(lineType) ||
          lineName.includes(normEffective)
        );
      });
    }

    const term = searchQuery.trim().toLowerCase();
    if (term) {
      list = list.filter((tax) => {
        const id = String(tax.id ?? '').toLowerCase();
        const entryId = String(tax.payroll_entry_id ?? '').toLowerCase();
        const collaboratorName = getPayrollTaxCollaboratorName(tax).toLowerCase();
        const taxName = String(tax.tax_name ?? '').toLowerCase();
        const taxType = String(tax.tax_type ?? '').toLowerCase();
        const jurisdiction = String(tax.jurisdiction ?? '').toLowerCase();

        return (
          id.includes(term) ||
          entryId.includes(term) ||
          collaboratorName.includes(term) ||
          taxName.includes(term) ||
          taxType.includes(term) ||
          jurisdiction.includes(term)
        );
      });
    }

    return list;
  }, [includeDeleted, internalTaxes, payrollEntryId, searchQuery, selectedTaxType, selectedTypeFilter]);

  // Calculations for summary metrics: Soft-deleted records (deleted_at !== null) EXCLUDED from calculations
  const complianceCalculations = useMemo(() => {
    let totalTaxVolume = 0;
    let sumRates = 0;
    let rateCount = 0;
    let activeLinesCount = 0;
    let deletedLinesCount = 0;

    for (const tax of internalTaxes) {
      if (isPayrollTaxDetailSoftDeleted(tax)) {
        deletedLinesCount++;
        continue; // Exclude from calculations per business logic
      }

      activeLinesCount++;
      const amt = parseMonetaryValue(tax.amount ?? tax.tax_amount);
      totalTaxVolume += amt;

      const rawRate = tax.percentage ?? tax.rate ?? tax.tax_rate;
      if (rawRate !== undefined && rawRate !== null && rawRate !== '') {
        sumRates += parseTaxRateValue(rawRate);
        rateCount++;
      }
    }

    const averageRate = rateCount > 0 ? sumRates / rateCount : 0;

    return {
      totalTaxVolume,
      averageRate,
      activeLinesCount,
      deletedLinesCount,
    };
  }, [internalTaxes]);

  // Row Selection (selects without opening inspector drawer)
  const handleRowClick = (tax: PayrollTaxDetail) => {
    onSelectTaxDetail?.(tax);
  };

  // Explicit Eye-Button Inspection
  const handleInspectTax = (tax: PayrollTaxDetail, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInspectorTax(tax);
    setIsInspectorOpen(true);
  };

  // Close inspector on Escape
  useEffect(() => {
    if (!isInspectorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseInspector();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInspectorOpen]);

  const handleCloseInspector = () => {
    setIsInspectorOpen(false);
    setInspectorTax(null);
  };

  // Soft Delete / Restore Handler
  const handleDeleteClick = async (tax: PayrollTaxDetail, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const isDeleted = isPayrollTaxDetailSoftDeleted(tax);
    setDeletingId(tax.id);
    setError(null);

    try {
      if (onDeleteTaxDetail) {
        await onDeleteTaxDetail(tax);
      } else {
        if (payrollRunId !== undefined || payrollEntryId !== undefined) {
          await persistPayrollTaxDetailDelete(tax.id, isDeleted);
        }

        // Update soft-delete state locally and notify parent
        const nextDeletedAt = isDeleted ? null : new Date().toISOString();
        const updated = internalTaxes.map((item) => {
          if (String(item.id) === String(tax.id)) {
            return {
              ...item,
              deleted_at: nextDeletedAt,
            };
          }
          return item;
        });
        setInternalTaxes(updated);
        onTaxDetailsChange?.(updated);
      }

      if (inspectorTax && String(inspectorTax.id) === String(tax.id)) {
        if (!isDeleted && !includeDeleted) {
          handleCloseInspector();
        } else {
          setInspectorTax({
            ...inspectorTax,
            deleted_at: isDeleted ? null : new Date().toISOString(),
          });
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to ${isDeleted ? 'restore' : 'soft-delete'} tax record #${tax.id}.`,
      );
    } finally {
      setDeletingId(null);
    }
  };

  const formatTaxTypeBadge = (taxType: string) => {
    const norm = normalizeTaxType(taxType);
    let colorClasses = 'bg-zinc-100 text-zinc-700 border-zinc-200';

    if (norm.includes('INCOME')) {
      colorClasses = 'bg-blue-50 text-blue-700 border-blue-200';
    } else if (norm.includes('SOCIAL') || norm.includes('FICA') || norm.includes('SEC')) {
      colorClasses = 'bg-purple-50 text-purple-700 border-purple-200';
    } else if (norm.includes('HEALTH') || norm.includes('MEDICARE') || norm.includes('CARE')) {
      colorClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    } else if (norm.includes('WITHHOLD')) {
      colorClasses = 'bg-amber-50 text-amber-800 border-amber-200';
    }

    return (
      <span
        data-testid={`badge-tax-type-${norm.toLowerCase().replace(/_/g, '-')}`}
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border tracking-wider uppercase whitespace-nowrap ${colorClasses}`}
      >
        {formatTaxTypeLabel(taxType)}
      </span>
    );
  };

  return (
    <div
      className={`w-full max-w-full bg-white border border-[#e8e2d8] rounded-xl shadow-xs overflow-hidden font-['Poppins',sans-serif] text-[#1d1c17] select-none ${className}`}
      data-testid="payroll-tax-detail-grid"
    >
      {/* ── Table Toolbar / Options Bar ──────────────────────────────────── */}
      <div className="p-4 border-b border-[#e8e2d8] bg-zinc-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#ae001a] text-lg" aria-hidden="true">
            receipt_long
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1d1c17]">
            Tax Withholding Records
          </span>
          <span
            className="px-2 py-0.5 rounded-full bg-red-50 text-[#ae001a] text-[10px] font-bold font-mono ml-1"
            data-testid="tax-records-count-badge"
          >
            {visibleTaxDetails.length} {visibleTaxDetails.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Toggle Show Soft-Deleted */}
          <label className="flex items-center gap-1.5 text-xs text-[#5f5e5e] cursor-pointer hover:text-[#1d1c17]">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(e) => setIncludeDeleted(e.target.checked)}
              data-testid="toggle-include-deleted-taxes"
              className="accent-[#ae001a] rounded cursor-pointer w-3.5 h-3.5"
            />
            <span className="text-[11px] font-medium">Show Soft-Deleted</span>
          </label>

          {/* Refresh Action */}
          <button
            type="button"
            onClick={onRefresh ?? fetchTaxDetails}
            disabled={activeLoading}
            data-testid="tax-details-refresh-btn"
            title="Refresh tax line items"
            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] hover:bg-white rounded transition-colors disabled:opacity-40 cursor-pointer"
          >
            <span
              className={`material-symbols-outlined text-lg ${activeLoading ? 'animate-spin' : ''}`}
            >
              refresh
            </span>
          </button>
        </div>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border-b border-red-200 text-red-700 text-xs flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">error</span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-800 text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Tax Details Table (Responsive Viewport Containment) ─────────── */}
      <div className="w-full max-w-full overflow-x-auto no-scrollbar">
        <table className="w-full min-w-[760px] text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#fef9f1] border-b border-[#e8e2d8] text-[10px] font-black uppercase tracking-wider text-[#5f5e5e]">
              <th scope="col" className="py-3 px-4 font-bold">
                TAX ID
              </th>
              <th scope="col" className="py-3 px-4 font-bold">
                ENTRY ID
              </th>
              <th scope="col" className="py-3 px-4 font-bold">
                COLLABORATOR
              </th>
              <th scope="col" className="py-3 px-4 font-bold">
                TAX TYPE
              </th>
              <th scope="col" className="py-3 px-4 font-bold text-right">
                PERCENTAGE
              </th>
              <th scope="col" className="py-3 px-4 font-bold text-right">
                AMOUNT
              </th>
              <th scope="col" className="py-3 px-4 font-bold">
                CREATED AT
              </th>
              <th scope="col" className="py-3 px-4 font-bold text-center">
                ACTIONS
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e8e2d8]">
            {/* Loading State */}
            {activeLoading && visibleTaxDetails.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-zinc-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-3xl animate-spin text-[#ae001a]">
                      progress_activity
                    </span>
                    <span className="text-xs font-medium">Loading tax withholding records...</span>
                  </div>
                </td>
              </tr>
            )}

            {/* Empty State */}
            {!activeLoading && visibleTaxDetails.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#8a8880]">
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <span className="material-symbols-outlined text-3xl text-zinc-300">
                      do_not_disturb_on
                    </span>
                    <span className="text-sm font-bold text-[#1d1c17]">
                      No tax withholding records found
                    </span>
                    <span className="text-[11px] max-w-sm">
                      No tax records found matching the active filter criteria or pay run.
                    </span>
                  </div>
                </td>
              </tr>
            )}

            {/* Tax Detail Rows */}
            {visibleTaxDetails.map((tax) => {
              const isDeleted = isPayrollTaxDetailSoftDeleted(tax);
              const collaboratorName =
                tax.collaborator_name ||
                getPayrollTaxCollaboratorName(tax) ||
                `Collaborator #${tax.collaborator_id || '—'}`;

              const rateValue = tax.percentage ?? tax.rate ?? tax.tax_rate;
              const formattedRate = formatTaxRate(rateValue);
              const amountValue = tax.amount ?? tax.tax_amount;
              const formattedAmount = formatCurrency(amountValue, currency);

              const createdDisplay = tax.created_at
                ? String(tax.created_at).slice(0, 10)
                : '—';
              const isSelected = selectedRowIds.some((id) => String(id) === String(tax.id));

              return (
                <tr
                  key={String(tax.id)}
                  onClick={() => handleRowClick(tax)}
                  data-testid={`tax-row-${tax.id}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  className={`group cursor-pointer transition-colors duration-150 ${
                    isDeleted
                      ? 'opacity-60 bg-zinc-50/60 line-through'
                      : isSelected
                      ? 'bg-red-50/50 hover:bg-red-50/70'
                      : 'hover:bg-amber-50/40'
                  }`}
                >
                  {/* Tax ID & Selection Indicator */}
                  <td className="py-3 px-4 font-mono font-bold text-[#ae001a] whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span
                        className={`material-symbols-outlined text-base transition-colors ${
                          isSelected ? 'text-[#ae001a]' : 'text-zinc-300 group-hover:text-zinc-500'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected ? 'check_box' : 'check_box_outline_blank'}
                      </span>
                      <span>#{tax.id}</span>
                    </div>
                  </td>

                  {/* Linked Employee Entry ID */}
                  <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap">
                    {tax.payroll_entry_id ? `#${tax.payroll_entry_id}` : '—'}
                  </td>

                  {/* Collaborator Name */}
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center text-[10px] font-bold text-[#ae001a] shrink-0">
                        {collaboratorName.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-semibold text-[#1d1c17] truncate max-w-[180px]">
                        {collaboratorName}
                      </span>
                    </div>
                  </td>

                  {/* Tax Type */}
                  <td className="py-3 px-4 whitespace-nowrap">
                    {formatTaxTypeBadge(String(tax.tax_type))}
                  </td>

                  {/* Percentage Rate (Acceptance Criteria 1) */}
                  <td
                    className="py-3 px-4 text-right font-mono font-bold text-amber-800 whitespace-nowrap"
                    data-testid={`tax-percentage-${tax.id}`}
                  >
                    {formattedRate}
                  </td>

                  {/* Calculated Amount */}
                  <td
                    className="py-3 px-4 text-right font-mono font-bold text-[#1d1c17] whitespace-nowrap"
                    data-testid={`tax-amount-${tax.id}`}
                  >
                    {formattedAmount}
                  </td>

                  {/* Created At */}
                  <td className="py-3 px-4 text-zinc-500 font-mono text-[11px] whitespace-nowrap">
                    {createdDisplay}
                  </td>

                  {/* Row Actions */}
                  <td
                    className="py-3 px-4 text-center whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      {/* Inspect details button */}
                      <button
                        type="button"
                        onClick={(e) => handleInspectTax(tax, e)}
                        title="Audit tax withholding details"
                        data-testid={`inspect-tax-btn-${tax.id}`}
                        className="p-1 text-zinc-500 hover:text-[#ae001a] hover:bg-zinc-100 rounded transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base">visibility</span>
                      </button>

                      {/* Soft Delete or Restore button */}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(tax, e)}
                        disabled={deletingId === tax.id}
                        title={isDeleted ? 'Restore tax record' : 'Soft-delete tax record'}
                        data-testid={`delete-tax-btn-${tax.id}`}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isDeleted
                            ? 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
                            : 'text-zinc-400 hover:text-red-700 hover:bg-red-50'
                        }`}
                      >
                        <span className="material-symbols-outlined text-base">
                          {isDeleted ? 'restore_from_trash' : 'delete'}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Compliance Calculations Summary Footer ──────────────────────── */}
      <div
        className="p-4 border-t border-[#e8e2d8] bg-zinc-50 flex flex-wrap items-center justify-between gap-4 text-xs"
        data-testid="tax-grid-summary-footer"
      >
        <div className="flex items-center gap-2 text-[#5f5e5e]">
          <span className="material-symbols-outlined text-[#ae001a] text-base" aria-hidden="true">
            verified_user
          </span>
          <span className="font-bold uppercase tracking-wider text-[11px]">
            Fiscal Compliance Summary:
          </span>
          <span className="text-[#1d1c17] font-semibold">
            {complianceCalculations.activeLinesCount} Active Rules
          </span>
          {complianceCalculations.deletedLinesCount > 0 && (
            <span
              className="text-zinc-400 text-[11px] font-medium"
              data-testid="summary-excluded-deleted-count"
            >
              ({complianceCalculations.deletedLinesCount} soft-deleted excluded)
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 sm:gap-6 font-mono">
          <div className="flex items-center gap-1.5">
            <span className="text-[#8a8880] text-[11px] uppercase">Effective Rate:</span>
            <span
              className="font-bold text-amber-800"
              data-testid="summary-effective-average-rate"
            >
              {complianceCalculations.averageRate.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#8a8880] text-[11px] uppercase">Total Calculated Tax:</span>
            <span
              className="font-bold text-[#ae001a] text-sm"
              data-testid="summary-total-tax-volume"
            >
              {formatCurrency(complianceCalculations.totalTaxVolume, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* ── Slide-over Inspector Drawer ─────────────────────────────────── */}
      {isInspectorOpen && inspectorTax && (
        <>
          <div
            aria-hidden="true"
            onClick={handleCloseInspector}
            className="fixed inset-0 top-16 z-[65] bg-black/30 backdrop-blur-[1px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspector-tax-title"
            data-testid="tax-inspector-drawer"
            className="fixed top-16 bottom-0 right-0 z-[70] w-full sm:w-[420px] bg-white border-l border-[#e8e2d8] shadow-2xl flex flex-col justify-between font-['Poppins',sans-serif] animate-in slide-in-from-right duration-200"
          >
          {/* Header */}
          <div className="p-5 border-b border-[#e8e2d8] bg-zinc-50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[#ae001a] text-xl">
                fact_check
              </span>
              <div>
                <h2 id="inspector-tax-title" className="text-sm font-bold text-[#1d1c17] uppercase">
                  Tax Compliance Audit
                </h2>
                <span className="text-[11px] text-[#8a8880] font-mono">
                  Record #{inspectorTax.id}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseInspector}
              aria-label="Close inspector drawer"
              data-testid="close-tax-inspector-btn"
              className="p-1 rounded text-zinc-400 hover:text-[#ae001a] hover:bg-white transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-4 text-xs">
            {/* Record Status Banner */}
            <div className="p-3 bg-zinc-50 rounded-lg border border-[#e8e2d8] flex items-center justify-between">
              <span className="text-[#8a8880] font-medium">Record Status:</span>
              <span className="font-bold">
                {isPayrollTaxDetailSoftDeleted(inspectorTax) ? (
                  <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded font-mono text-[10px]">
                    SOFT-DELETED (EXCLUDED)
                  </span>
                ) : (
                  <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-mono text-[10px]">
                    ACTIVE FOR RUN
                  </span>
                )}
              </span>
            </div>

            {/* Audit Details Grid */}
            <div className="space-y-3 divide-y divide-zinc-100">
              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Collaborator:</span>
                <span className="font-bold text-[#1d1c17]">
                  {inspectorTax.collaborator_name || getPayrollTaxCollaboratorName(inspectorTax) || '—'}
                </span>
              </div>

              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Employee Entry ID:</span>
                <span className="font-mono font-bold text-zinc-700">
                  {inspectorTax.payroll_entry_id ? `#${inspectorTax.payroll_entry_id}` : '—'}
                </span>
              </div>

              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Tax Type:</span>
                <span>{formatTaxTypeBadge(String(inspectorTax.tax_type))}</span>
              </div>

              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Tax Rule Name:</span>
                <span className="font-medium text-[#1d1c17]">
                  {inspectorTax.tax_name || inspectorTax.description || 'Statutory Withholding'}
                </span>
              </div>

              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Percentage Rate:</span>
                <span className="font-mono font-bold text-amber-800 text-sm">
                  {formatTaxRate(inspectorTax.percentage ?? inspectorTax.rate ?? inspectorTax.tax_rate)}
                </span>
              </div>

              <div className="pt-2 flex justify-between">
                <span className="text-[#8a8880]">Calculated Tax Amount:</span>
                <span className="font-mono font-bold text-[#ae001a] text-sm">
                  {formatCurrency(inspectorTax.amount ?? inspectorTax.tax_amount, currency)}
                </span>
              </div>

              {inspectorTax.taxable_amount !== undefined && (
                <div className="pt-2 flex justify-between">
                  <span className="text-[#8a8880]">Taxable Base Pay:</span>
                  <span className="font-mono text-zinc-700">
                    {formatCurrency(inspectorTax.taxable_amount, currency)}
                  </span>
                </div>
              )}

              {inspectorTax.jurisdiction && (
                <div className="pt-2 flex justify-between">
                  <span className="text-[#8a8880]">Jurisdiction:</span>
                  <span className="font-medium text-zinc-700">{inspectorTax.jurisdiction}</span>
                </div>
              )}

              {inspectorTax.created_at && (
                <div className="pt-2 flex justify-between">
                  <span className="text-[#8a8880]">Accrual Date:</span>
                  <span className="font-mono text-zinc-600">{inspectorTax.created_at}</span>
                </div>
              )}
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#e8e2d8] bg-zinc-50 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={(e) => handleDeleteClick(inspectorTax, e)}
              className={`px-3 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                isPayrollTaxDetailSoftDeleted(inspectorTax)
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              <span className="material-symbols-outlined text-base">
                {isPayrollTaxDetailSoftDeleted(inspectorTax) ? 'restore_from_trash' : 'delete'}
              </span>
              <span>
                {isPayrollTaxDetailSoftDeleted(inspectorTax) ? 'Restore Record' : 'Soft-Delete'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCloseInspector}
              className="px-4 py-2 bg-zinc-800 hover:bg-[#ae001a] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
          </div>
        </>
      )}
    </div>
  );
};


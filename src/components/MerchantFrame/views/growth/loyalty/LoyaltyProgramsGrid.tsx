import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { HeaderQuickTabs } from '@/shared/components/HeaderQuickTabs';
import {
  DEFAULT_PAGE_SIZE,
  NoColumnsEmptyState,
  TableEmptyState,
  TableOptionsMenu,
  TablePaginationFooter,
  type ColumnOption,
  type TableDensity,
} from '@/shared/components/TableOptionsMenu';
import { useTablePagination } from '@/shared/components/tableOptionsHelpers';
import {
  LoyaltyProgramStatusFilter,
  type LoyaltyProgram,
  type LoyaltyProgramsGridProps,
} from './types';
import {
  buildLoyaltyProgramsSummaryText,
  downloadLoyaltyProgramsCsv,
  filterLoyaltyPrograms,
  formatRateNumber,
  getProgramActiveEarnRule,
  getProgramEarnRatePercent,
  getProgramMinPointsToRedeem,
  getProgramPointsPerCurrency,
  getProgramRedeemPointsPerCurrency,
  getProgramRoundingMode,
  getRoundingModeBadgeClasses,
  getRoundingModeLabel,
  isLoyaltyProgramActive,
} from './loyalty-programs-helpers';
import { formatPoints } from './loyalty-customers-helpers';
import { LoyaltyProgramDetailsModal } from './LoyaltyProgramDetailsModal';

const LOYALTY_PROGRAMS_GRID_COLUMNS: ColumnOption[] = [
  { key: 'name', label: 'Name' },
  { key: 'pointsPerCurrency', label: 'Points per Currency' },
  { key: 'redeemPointsRatio', label: 'Redeem Points Ratio' },
  { key: 'minPointsToRedeem', label: 'Min Points' },
  { key: 'earnRatePercent', label: 'Earn Rate %' },
  { key: 'roundingMode', label: 'Rounding Mode' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  name: true,
  pointsPerCurrency: true,
  redeemPointsRatio: true,
  minPointsToRedeem: true,
  earnRatePercent: true,
  roundingMode: true,
  status: true,
  actions: true,
};

export const LoyaltyProgramsGrid: React.FC<LoyaltyProgramsGridProps> = ({
  programs: propPrograms,
  dataset: propDataset,
  searchQuery = '',
  statusFilter = LoyaltyProgramStatusFilter.ALL,
  selectedRowIds,
  onSelectionChange,
  onViewProgram,
  onEditProgram,
  onToggleProgramActive,
  onProgramsChange,
  onRefresh,
  isLoading: propIsLoading,
  title = 'LOYALTY PROGRAMS CATALOG',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propPrograms ?? propDataset;

  const [internalPrograms, setInternalPrograms] = useState<LoyaltyProgram[]>(
    controlledData ?? [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [viewedProgram, setViewedProgram] = useState<LoyaltyProgram | null>(
    null,
  );
  const [confirmTargetProgram, setConfirmTargetProgram] =
    useState<LoyaltyProgram | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const activeViewedProgram = useMemo(() => {
    if (!viewedProgram) return null;
    return (
      internalPrograms.find((item) => item.id === viewedProgram.id) ??
      viewedProgram
    );
  }, [internalPrograms, viewedProgram]);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalPrograms(controlledData);
    }
  }, [controlledData]);

  const fetchPrograms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<
        MaybeEnvelopedList<LoyaltyProgram>
      >(
        ['/loyalty-programs?limit=100&is_active=all'],
        'Failed to retrieve loyalty programs.',
      );
      const list = unwrapList(response);
      setInternalPrograms(list);
      onProgramsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty programs. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onProgramsChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchPrograms();
    }
  }, [controlledData, fetchPrograms]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchPrograms();
    }
  };

  const filteredPrograms = useMemo(
    () => filterLoyaltyPrograms(internalPrograms, searchQuery, statusFilter),
    [internalPrograms, searchQuery, statusFilter],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredPrograms, initialPageSize);

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(() => {
    const baseCount = LOYALTY_PROGRAMS_GRID_COLUMNS.filter(
      (col) => visibleColumns[col.key] !== false,
    ).length;
    return onSelectionChange ? baseCount + 1 : baseCount;
  }, [visibleColumns, onSelectionChange]);

  const handleToggleColumn = (key: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  const handleToggleRowSelection = (id: number | string) => {
    if (!onSelectionChange) return;
    const current = selectedRowIds ?? [];
    const exists = current.includes(id);
    const next = exists
      ? current.filter((item) => item !== id)
      : [...current, id];
    onSelectionChange(next);
  };

  const handleToggleSelectAllVisible = () => {
    if (!onSelectionChange) return;
    const current = selectedRowIds ?? [];
    const visibleIds = paginatedItems.map((item) => item.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => current.includes(id));

    if (allSelected) {
      onSelectionChange(current.filter((id) => !visibleIds.includes(id)));
    } else {
      const merged = Array.from(new Set([...current, ...visibleIds]));
      onSelectionChange(merged);
    }
  };

  const handleViewProgram = (program: LoyaltyProgram) => {
    setViewedProgram(program);
    onViewProgram?.(program);
  };

  const handleOpenConfirmToggle = (
    e: React.MouseEvent,
    program: LoyaltyProgram,
  ) => {
    e.stopPropagation();
    setToggleError(null);
    setConfirmTargetProgram(program);
  };

  const executeToggleActive = async () => {
    if (!confirmTargetProgram || isToggling) return;
    const idKey = String(confirmTargetProgram.id);
    setIsToggling(true);
    setToggleError(null);
    try {
      if (onToggleProgramActive) {
        await onToggleProgramActive(confirmTargetProgram);
      } else {
        const nextActive = !isLoyaltyProgramActive(confirmTargetProgram);
        await apiRequest<unknown>(
          `/loyalty-programs/${encodeURIComponent(idKey)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ is_active: nextActive }),
          },
          `Failed to update status for "${confirmTargetProgram.name}".`,
        );
        const updated = internalPrograms.map((item) =>
          item.id === confirmTargetProgram.id
            ? { ...item, is_active: nextActive, isActive: nextActive }
            : item,
        );
        setInternalPrograms(updated);
        onProgramsChange?.(updated);
      }
      setConfirmTargetProgram(null);
    } catch (err) {
      setToggleError(
        err instanceof Error
          ? err.message
          : 'Failed to toggle loyalty program status.',
      );
    } finally {
      setIsToggling(false);
    }
  };

  const handleExportCsv = () => {
    downloadLoyaltyProgramsCsv(filteredPrograms);
  };

  const handleCopySummary = () => {
    const summary = buildLoyaltyProgramsSummaryText(filteredPrograms);
    void navigator.clipboard?.writeText(summary);
  };

  const allVisibleSelected =
    Boolean(onSelectionChange) &&
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => (selectedRowIds ?? []).includes(item.id));

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== LoyaltyProgramStatusFilter.ALL;

  return (
    <section
      aria-label="Loyalty Programs Data Grid"
      data-testid="loyalty-programs-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${totalItems === 1 ? 'PROGRAM' : 'PROGRAMS'}`}
        tabs={[]}
        rightElement={
          <TableOptionsMenu
            onExportCSV={handleExportCsv}
            exportCSVLabel="Export Programs to CSV"
            onPrint={() => window.print()}
            printLabel="Print Loyalty Programs Catalog"
            onCopySummary={handleCopySummary}
            copySummaryLabel="Copy Programs Summary"
            onReload={handleReload}
            columns={LOYALTY_PROGRAMS_GRID_COLUMNS}
            visibleColumns={visibleColumns}
            onToggleColumn={handleToggleColumn}
            rowDensity={rowDensity}
            onChangeDensity={setRowDensity}
            totalItems={totalItems}
            pageSize={pageSize}
            onChangePageSize={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            totalPages={totalPages}
          />
        }
      />

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs text-[#ba1a1a]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              error
            </span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleReload}
            className="px-3 py-1.5 bg-white border border-red-300 rounded font-bold uppercase tracking-wider text-[11px] hover:bg-red-100 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="w-full">
        <table className="w-full table-fixed border-collapse text-left">
          <colgroup>
            {onSelectionChange && <col className="w-10" />}
            {visibleColumns.name !== false && <col className="w-[20%]" />}
            {visibleColumns.pointsPerCurrency !== false && (
              <col className="w-[14%]" />
            )}
            {visibleColumns.redeemPointsRatio !== false && (
              <col className="w-[12%]" />
            )}
            {visibleColumns.minPointsToRedeem !== false && (
              <col className="w-[9%]" />
            )}
            {visibleColumns.earnRatePercent !== false && (
              <col className="w-[12%]" />
            )}
            {visibleColumns.roundingMode !== false && (
              <col className="w-[11%]" />
            )}
            {visibleColumns.status !== false && <col className="w-[10%]" />}
            {visibleColumns.actions !== false && <col className="w-[12%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {onSelectionChange && (
                <th className="py-3 px-3 w-10 align-middle">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    aria-label="Select all visible loyalty programs"
                    className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.name !== false && (
                <th className="py-3 px-3 align-middle">Name</th>
              )}
              {visibleColumns.pointsPerCurrency !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Points per Currency
                </th>
              )}
              {visibleColumns.redeemPointsRatio !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Redeem Points Ratio
                </th>
              )}
              {visibleColumns.minPointsToRedeem !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Min Points
                </th>
              )}
              {visibleColumns.earnRatePercent !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Earn Rate %
                </th>
              )}
              {visibleColumns.roundingMode !== false && (
                <th className="py-3 px-3 align-middle text-center">
                  Rounding Mode
                </th>
              )}
              {visibleColumns.status !== false && (
                <th className="py-3 px-3 align-middle text-center">Status</th>
              )}
              {visibleColumns.actions !== false && (
                <th className="py-3 px-1 align-middle text-center">Actions</th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#e8e2d8] text-xs text-[#1d1c17]">
            {visibleColumnCount === (onSelectionChange ? 1 : 0) ? (
              <NoColumnsEmptyState colSpan={Math.max(1, visibleColumnCount)} />
            ) : activeLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="bg-white">
                  <td
                    colSpan={Math.max(1, visibleColumnCount)}
                    className="py-4 px-4"
                  >
                    <div className="h-5 w-full bg-[#f2ede5] rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : paginatedItems.length === 0 ? (
              <TableEmptyState
                icon={hasActiveFilters ? 'search_off' : 'card_membership'}
                title={
                  hasActiveFilters
                    ? 'No Matching Loyalty Programs'
                    : 'No Loyalty Programs Configured'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search query or status filter to locate other loyalty programs.'
                    : 'Create your first loyalty program to define point earning rules, rounding policies, and redemption conversion ratios.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((program) => {
                const isSelected = (selectedRowIds ?? []).includes(program.id);
                const activeRecord = isLoyaltyProgramActive(program);
                const pointsPerCurrency = getProgramPointsPerCurrency(program);
                const redeemPointsRatio =
                  getProgramRedeemPointsPerCurrency(program);
                const minPoints = getProgramMinPointsToRedeem(program);
                const earnRatePercent = getProgramEarnRatePercent(program);
                const activeEarnRule = getProgramActiveEarnRule(program);
                const isEarnRateOverride =
                  activeEarnRule.mode === 'EARN_RATE_PERCENT';
                const roundingMode = getProgramRoundingMode(program);

                return (
                  <tr
                    key={program.id}
                    onClick={() => handleViewProgram(program)}
                    data-testid={`loyalty-program-row-${program.id}`}
                    className={`transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                        : 'bg-white hover:bg-[#f8f3eb]'
                    }`}
                  >
                    {onSelectionChange && (
                      <td
                        className="py-3 px-3 align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRowSelection(program.id)}
                          aria-label={`Select loyalty program ${program.name}`}
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                        />
                      </td>
                    )}

                    {visibleColumns.name !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <div className="flex flex-col items-start gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewProgram(program);
                            }}
                            data-testid={`program-name-btn-${program.id}`}
                            className="font-bold text-[#1d1c17] hover:text-[#ae001a] hover:underline text-left break-words transition-colors cursor-pointer"
                          >
                            {program.name}
                          </button>
                          <span className="text-[11px] font-mono text-[#5f5e5e]">
                            #{program.id}
                          </span>
                        </div>
                      </td>
                    )}

                    {visibleColumns.pointsPerCurrency !== false && (
                      <td
                        data-testid={`program-points-per-currency-${program.id}`}
                        className={`${cellPadding} align-top break-words text-right`}
                      >
                        <div className="flex flex-col items-end gap-1">
                          <span
                            title={
                              isEarnRateOverride
                                ? 'Ignored: Earn Rate % is set and takes precedence'
                                : undefined
                            }
                            className={`font-mono tabular-nums ${
                              isEarnRateOverride
                                ? 'font-semibold text-[#8a8880] line-through'
                                : 'font-bold text-[#1d1c17]'
                            }`}
                          >
                            {formatRateNumber(pointsPerCurrency)}{' '}
                            <span
                              className={`text-[10px] font-sans font-semibold ${
                                isEarnRateOverride
                                  ? 'text-[#8a8880]'
                                  : 'text-[#5f5e5e]'
                              }`}
                            >
                              pts / $1
                            </span>
                          </span>
                          {isEarnRateOverride ? (
                            <span
                              data-testid={`program-points-overridden-badge-${program.id}`}
                              title="Ignored: Earn Rate % is set and takes precedence"
                              className="inline-block px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider rounded bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap"
                            >
                              OVERRIDDEN
                            </span>
                          ) : (
                            <span
                              data-testid={`program-points-active-badge-${program.id}`}
                              className="inline-block px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap"
                            >
                              ACTIVE RULE
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {visibleColumns.redeemPointsRatio !== false && (
                      <td
                        data-testid={`program-redeem-ratio-${program.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums text-[#1d1c17]`}
                      >
                        {formatRateNumber(redeemPointsRatio)}{' '}
                        <span className="text-[10px] font-sans font-semibold text-[#5f5e5e]">
                          pts = $1
                        </span>
                      </td>
                    )}

                    {visibleColumns.minPointsToRedeem !== false && (
                      <td
                        data-testid={`program-min-points-${program.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-semibold tabular-nums text-[#1d1c17]`}
                      >
                        {formatPoints(minPoints)}{' '}
                        <span className="text-[10px] font-sans font-semibold text-[#5f5e5e]">
                          pts
                        </span>
                      </td>
                    )}

                    {visibleColumns.earnRatePercent !== false && (
                      <td
                        data-testid={`program-earn-rate-${program.id}`}
                        className={`${cellPadding} align-top break-words text-right`}
                      >
                        {isEarnRateOverride && earnRatePercent !== null ? (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono font-bold tabular-nums text-[#1d1c17]">
                              {formatRateNumber(earnRatePercent)}%
                            </span>
                            <span
                              data-testid={`program-earn-rate-active-badge-${program.id}`}
                              className="inline-block px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap"
                            >
                              ACTIVE RULE
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono tabular-nums text-[#8a8880]">
                            —
                          </span>
                        )}
                      </td>
                    )}

                    {visibleColumns.roundingMode !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`program-rounding-mode-${program.id}`}
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getRoundingModeBadgeClasses(
                            roundingMode,
                          )}`}
                        >
                          {getRoundingModeLabel(roundingMode)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`program-status-${program.id}`}
                          className={`inline-block px-2.5 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                            activeRecord
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-zinc-200 text-zinc-700'
                          }`}
                        >
                          {activeRecord ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    )}

                    {visibleColumns.actions !== false && (
                      <td
                        className={`${
                          rowDensity === 'compact'
                            ? 'py-2 px-1'
                            : rowDensity === 'spacious'
                            ? 'py-4 px-1'
                            : 'py-3 px-1'
                        } align-top text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-nowrap items-center justify-center gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleViewProgram(program)}
                            title="View Loyalty Program Details"
                            aria-label={`View loyalty program ${program.name}`}
                            data-testid={`view-loyalty-program-btn-${program.id}`}
                            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              visibility
                            </span>
                          </button>

                          {activeRecord ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditProgram?.(program)}
                                title="Edit Loyalty Program"
                                aria-label={`Edit loyalty program ${program.name}`}
                                data-testid={`edit-loyalty-program-btn-${program.id}`}
                                className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                              >
                                <span
                                  className="material-symbols-outlined text-[20px]"
                                  aria-hidden="true"
                                >
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleOpenConfirmToggle(e, program)
                                }
                                title="Deactivate program"
                                aria-label={`Deactivate loyalty program ${program.name}`}
                                data-testid={`toggle-loyalty-program-btn-${program.id}`}
                                className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                              >
                                <span
                                  className="material-symbols-outlined text-[20px]"
                                  aria-hidden="true"
                                >
                                  block
                                </span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) =>
                                handleOpenConfirmToggle(e, program)
                              }
                              title="Activate program"
                              aria-label={`Activate loyalty program ${program.name}`}
                              data-testid={`toggle-loyalty-program-btn-${program.id}`}
                              className="p-1 text-[#5f5e5e] hover:text-emerald-600 transition-colors cursor-pointer"
                            >
                              <span
                                className="material-symbols-outlined text-[20px]"
                                aria-hidden="true"
                              >
                                check_circle_outline
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePaginationFooter
        currentPage={currentPage}
        totalItems={totalItems}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {/* ── Read-Only Program Details Modal ──────────────────────────────── */}
      <LoyaltyProgramDetailsModal
        isOpen={activeViewedProgram !== null}
        program={activeViewedProgram}
        onClose={() => setViewedProgram(null)}
        onEditProgram={
          onEditProgram
            ? (program) => {
                setViewedProgram(null);
                onEditProgram(program);
              }
            : undefined
        }
      />

      {/* ── Activation/Deactivation Confirmation Modal ───────────────────── */}
      {confirmTargetProgram &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[10000] overflow-y-auto flex items-center justify-center p-4 font-sans">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
              onClick={() => {
                if (!isToggling) setConfirmTargetProgram(null);
              }}
            />

            {/* Modal Box */}
            <div
              role="dialog"
              aria-modal="true"
              className="relative bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-zinc-200 animate-scale-in"
            >
              {(() => {
                const isTargetActive =
                  isLoyaltyProgramActive(confirmTargetProgram);
                return (
                  <>
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                          isTargetActive
                            ? 'bg-red-50 border border-red-100 text-[#ae001a]'
                            : 'bg-emerald-50 border border-emerald-100 text-emerald-600'
                        }`}
                      >
                        <span className="material-symbols-outlined text-2xl block">
                          {isTargetActive
                            ? 'power_settings_new'
                            : 'check_circle'}
                        </span>
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-body-md font-bold text-zinc-900 font-sans">
                          {isTargetActive
                            ? 'Confirm Deactivation'
                            : 'Confirm Activation'}
                        </h3>
                        <p className="text-body-xs text-zinc-500 leading-relaxed font-sans">
                          Are you sure you want to{' '}
                          {isTargetActive ? 'deactivate' : 'activate'} this
                          loyalty program? This action will set the status to{' '}
                          {isTargetActive ? 'inactive' : 'active'}.
                        </p>
                      </div>
                    </div>

                    {toggleError && (
                      <div
                        role="alert"
                        className="mt-4 p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg text-body-xs font-bold flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-sm block">
                          error
                        </span>
                        <span>{toggleError}</span>
                      </div>
                    )}

                    <div className="mt-6 flex justify-end gap-3">
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => setConfirmTargetProgram(null)}
                        className="px-4 py-2 text-body-xs font-bold border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50 transition-all duration-200 cursor-pointer disabled:opacity-50 font-sans"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void executeToggleActive()}
                        disabled={isToggling}
                        data-testid="confirm-toggle-loyalty-program-btn"
                        className={`px-4 py-2 text-white text-body-xs font-bold rounded-lg transition-all duration-200 disabled:opacity-50 cursor-pointer flex items-center gap-1.5 font-sans ${
                          isTargetActive
                            ? 'bg-red-600 hover:bg-[#ae001a]'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {isToggling ? (
                          <>
                            <span className="material-symbols-outlined text-sm animate-spin block">
                              sync
                            </span>
                            <span>Processing...</span>
                          </>
                        ) : (
                          <span>
                            {isTargetActive ? 'Deactivate' : 'Activate'}
                          </span>
                        )}
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
};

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
  LoyaltyRewardStatusFilter,
  LoyaltyRewardTypeFilter,
  type LoyaltyReward,
  type LoyaltyRewardsGridProps,
} from './types';
import {
  buildLoyaltyRewardsSummaryText,
  downloadLoyaltyRewardsCsv,
  filterLoyaltyRewards,
  formatRewardCurrency,
  getRewardCashbackValue,
  getRewardCostPoints,
  getRewardDiscountValue,
  getRewardFreeProductId,
  getRewardFreeProductName,
  getRewardProgramName,
  getRewardTypeBadgeClasses,
  getRewardTypeLabel,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';
import { formatPoints } from './loyalty-customers-helpers';
import { LoyaltyRewardDetailsModal } from './LoyaltyRewardDetailsModal';

const LOYALTY_REWARDS_GRID_COLUMNS: ColumnOption[] = [
  { key: 'name', label: 'Name' },
  { key: 'type', label: 'Type' },
  { key: 'costPoints', label: 'Cost Points' },
  { key: 'discountValue', label: 'Discount Value' },
  { key: 'cashbackValue', label: 'Cashback Value' },
  { key: 'freeProduct', label: 'Free Product ID' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  name: true,
  type: true,
  costPoints: true,
  discountValue: true,
  cashbackValue: true,
  freeProduct: true,
  status: true,
  actions: true,
};

export const LoyaltyRewardsGrid: React.FC<LoyaltyRewardsGridProps> = ({
  rewards: propRewards,
  dataset: propDataset,
  searchQuery = '',
  statusFilter = LoyaltyRewardStatusFilter.ALL,
  typeFilter = LoyaltyRewardTypeFilter.ALL,
  productNameById,
  selectedRowIds,
  onSelectionChange,
  onViewReward,
  onEditReward,
  onToggleRewardActive,
  onRewardsChange,
  onRefresh,
  currency = 'USD',
  isLoading: propIsLoading,
  title = 'LOYALTY REWARDS CATALOG',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propRewards ?? propDataset;

  const [internalRewards, setInternalRewards] = useState<LoyaltyReward[]>(
    controlledData ?? [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [viewedReward, setViewedReward] = useState<LoyaltyReward | null>(null);
  const [confirmTargetReward, setConfirmTargetReward] =
    useState<LoyaltyReward | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const activeViewedReward = useMemo(() => {
    if (!viewedReward) return null;
    return (
      internalRewards.find((item) => item.id === viewedReward.id) ??
      viewedReward
    );
  }, [internalRewards, viewedReward]);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalRewards(controlledData);
    }
  }, [controlledData]);

  const fetchRewards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<MaybeEnvelopedList<LoyaltyReward>>(
        ['/loyalty-rewards?limit=100&is_active=all'],
        'Failed to retrieve loyalty rewards.',
      );
      const list = unwrapList(response);
      setInternalRewards(list);
      onRewardsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty rewards. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onRewardsChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchRewards();
    }
  }, [controlledData, fetchRewards]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchRewards();
    }
  };

  const filteredRewards = useMemo(
    () =>
      filterLoyaltyRewards(
        internalRewards,
        searchQuery,
        statusFilter,
        typeFilter,
        productNameById,
      ),
    [internalRewards, searchQuery, statusFilter, typeFilter, productNameById],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredRewards, initialPageSize);

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(() => {
    const baseCount = LOYALTY_REWARDS_GRID_COLUMNS.filter(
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

  const handleViewReward = (reward: LoyaltyReward) => {
    setViewedReward(reward);
    onViewReward?.(reward);
  };

  const handleOpenConfirmToggle = (
    e: React.MouseEvent,
    reward: LoyaltyReward,
  ) => {
    e.stopPropagation();
    setToggleError(null);
    setConfirmTargetReward(reward);
  };

  const executeToggleActive = async () => {
    if (!confirmTargetReward || isToggling) return;
    const idKey = String(confirmTargetReward.id);
    setIsToggling(true);
    setToggleError(null);
    try {
      if (onToggleRewardActive) {
        await onToggleRewardActive(confirmTargetReward);
      } else {
        const nextActive = !isLoyaltyRewardActive(confirmTargetReward);
        await apiRequest<unknown>(
          `/loyalty-rewards/${encodeURIComponent(idKey)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ is_active: nextActive }),
          },
          `Failed to update status for "${confirmTargetReward.name}".`,
        );
        const updated = internalRewards.map((item) =>
          item.id === confirmTargetReward.id
            ? { ...item, is_active: nextActive, isActive: nextActive }
            : item,
        );
        setInternalRewards(updated);
        onRewardsChange?.(updated);
      }
      setConfirmTargetReward(null);
    } catch (err) {
      setToggleError(
        err instanceof Error
          ? err.message
          : 'Failed to toggle loyalty reward status.',
      );
    } finally {
      setIsToggling(false);
    }
  };

  const handleExportCsv = () => {
    downloadLoyaltyRewardsCsv(filteredRewards, productNameById, undefined, currency);
  };

  const handleCopySummary = () => {
    const summary = buildLoyaltyRewardsSummaryText(filteredRewards);
    void navigator.clipboard?.writeText(summary);
  };

  const allVisibleSelected =
    Boolean(onSelectionChange) &&
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => (selectedRowIds ?? []).includes(item.id));

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== LoyaltyRewardStatusFilter.ALL ||
    typeFilter !== LoyaltyRewardTypeFilter.ALL;

  return (
    <section
      aria-label="Loyalty Rewards Data Grid"
      data-testid="loyalty-rewards-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${totalItems === 1 ? 'REWARD' : 'REWARDS'}`}
        tabs={[]}
        rightElement={
          <TableOptionsMenu
            onExportCSV={handleExportCsv}
            exportCSVLabel="Export Rewards to CSV"
            onPrint={() => window.print()}
            printLabel="Print Loyalty Rewards Catalog"
            onCopySummary={handleCopySummary}
            copySummaryLabel="Copy Rewards Summary"
            onReload={handleReload}
            columns={LOYALTY_REWARDS_GRID_COLUMNS}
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
            {visibleColumns.name !== false && <col className="w-[21%]" />}
            {visibleColumns.type !== false && <col className="w-[13%]" />}
            {visibleColumns.costPoints !== false && <col className="w-[11%]" />}
            {visibleColumns.discountValue !== false && (
              <col className="w-[11%]" />
            )}
            {visibleColumns.cashbackValue !== false && (
              <col className="w-[11%]" />
            )}
            {visibleColumns.freeProduct !== false && <col className="w-[13%]" />}
            {visibleColumns.status !== false && <col className="w-[9%]" />}
            {visibleColumns.actions !== false && <col className="w-[11%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {onSelectionChange && (
                <th className="py-3 px-3 w-10 align-middle">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    aria-label="Select all visible loyalty rewards"
                    className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.name !== false && (
                <th className="py-3 px-3 align-middle">Name</th>
              )}
              {visibleColumns.type !== false && (
                <th className="py-3 px-3 align-middle text-center">Type</th>
              )}
              {visibleColumns.costPoints !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Cost Points
                </th>
              )}
              {visibleColumns.discountValue !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Discount Value
                </th>
              )}
              {visibleColumns.cashbackValue !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Cashback Value
                </th>
              )}
              {visibleColumns.freeProduct !== false && (
                <th className="py-3 px-3 align-middle">Free Product</th>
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
                icon={hasActiveFilters ? 'search_off' : 'card_giftcard'}
                title={
                  hasActiveFilters
                    ? 'No Matching Loyalty Rewards'
                    : 'No Loyalty Rewards Configured'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search query, type selector, or status filter to locate other catalog rewards.'
                    : 'Create your first redeemable loyalty reward item to start building your customer rewards catalog.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((reward) => {
                const isSelected = (selectedRowIds ?? []).includes(reward.id);
                const activeRecord = isLoyaltyRewardActive(reward);
                const costPoints = getRewardCostPoints(reward);
                const discountValue = getRewardDiscountValue(reward);
                const cashbackValue = getRewardCashbackValue(reward);
                const freeProductId = getRewardFreeProductId(reward);
                const freeProductName = getRewardFreeProductName(
                  reward,
                  productNameById,
                );
                const programName = getRewardProgramName(reward);

                return (
                  <tr
                    key={reward.id}
                    onClick={() => handleViewReward(reward)}
                    data-testid={`loyalty-reward-row-${reward.id}`}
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
                          onChange={() => handleToggleRowSelection(reward.id)}
                          aria-label={`Select loyalty reward ${reward.name}`}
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
                              handleViewReward(reward);
                            }}
                            data-testid={`reward-name-btn-${reward.id}`}
                            className="font-bold text-[#1d1c17] hover:text-[#ae001a] hover:underline text-left break-words transition-colors cursor-pointer"
                          >
                            {reward.name}
                          </button>
                          <span className="text-[11px] text-[#5f5e5e] break-words">
                            <span className="font-mono">#{reward.id}</span>
                            {programName !== '—' ? ` · ${programName}` : ''}
                          </span>
                        </div>
                      </td>
                    )}

                    {visibleColumns.type !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`reward-type-badge-${reward.id}`}
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getRewardTypeBadgeClasses(
                            reward.type,
                          )}`}
                        >
                          {getRewardTypeLabel(reward.type)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.costPoints !== false && (
                      <td
                        data-testid={`reward-cost-points-${reward.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums text-[#1d1c17]`}
                      >
                        {formatPoints(costPoints)}{' '}
                        <span className="text-[10px] font-sans font-semibold text-[#5f5e5e]">
                          pts
                        </span>
                      </td>
                    )}

                    {visibleColumns.discountValue !== false && (
                      <td
                        data-testid={`reward-discount-value-${reward.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono tabular-nums`}
                      >
                        {discountValue !== null ? (
                          <span className="font-bold text-[#1d1c17]">
                            {formatRewardCurrency(discountValue, currency)}
                          </span>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.cashbackValue !== false && (
                      <td
                        data-testid={`reward-cashback-value-${reward.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono tabular-nums`}
                      >
                        {cashbackValue !== null ? (
                          <span className="font-bold text-emerald-700">
                            {formatRewardCurrency(cashbackValue, currency)}
                          </span>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.freeProduct !== false && (
                      <td
                        data-testid={`reward-free-product-${reward.id}`}
                        className={`${cellPadding} align-top break-words`}
                      >
                        {freeProductId !== null ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="font-semibold text-[#1d1c17] break-words">
                              {freeProductName}
                            </span>
                            <span className="text-[10px] font-mono text-[#5f5e5e]">
                              #{freeProductId}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`reward-status-${reward.id}`}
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
                            onClick={() => handleViewReward(reward)}
                            title="View Loyalty Reward Details"
                            aria-label={`View loyalty reward ${reward.name}`}
                            data-testid={`view-loyalty-reward-btn-${reward.id}`}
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
                                onClick={() => onEditReward?.(reward)}
                                title="Edit Loyalty Reward"
                                aria-label={`Edit loyalty reward ${reward.name}`}
                                data-testid={`edit-loyalty-reward-btn-${reward.id}`}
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
                                  handleOpenConfirmToggle(e, reward)
                                }
                                title="Deactivate reward"
                                aria-label={`Deactivate loyalty reward ${reward.name}`}
                                data-testid={`toggle-loyalty-reward-btn-${reward.id}`}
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
                                handleOpenConfirmToggle(e, reward)
                              }
                              title="Activate reward"
                              aria-label={`Activate loyalty reward ${reward.name}`}
                              data-testid={`toggle-loyalty-reward-btn-${reward.id}`}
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

      {/* ── Read-Only Reward Details Modal ──────────────────────────────── */}
      <LoyaltyRewardDetailsModal
        isOpen={activeViewedReward !== null}
        reward={activeViewedReward}
        productNameById={productNameById}
        currency={currency}
        onClose={() => setViewedReward(null)}
        onEditReward={
          onEditReward
            ? (reward) => {
                setViewedReward(null);
                onEditReward(reward);
              }
            : undefined
        }
      />

      {/* ── Activation/Deactivation Confirmation Modal ───────────────────── */}
      {confirmTargetReward &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[10000] overflow-y-auto flex items-center justify-center p-4 font-sans">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
              onClick={() => {
                if (!isToggling) setConfirmTargetReward(null);
              }}
            />

            <div
              role="dialog"
              aria-modal="true"
              className="relative bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-zinc-200 animate-scale-in"
            >
              {(() => {
                const isTargetActive =
                  isLoyaltyRewardActive(confirmTargetReward);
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
                          {isTargetActive ? 'deactivate' : 'activate'} reward{' '}
                          <span className="font-bold text-zinc-800">
                            {confirmTargetReward.name}
                          </span>
                          ? This action will set the status to{' '}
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
                        onClick={() => setConfirmTargetReward(null)}
                        className="px-4 py-2 text-body-xs font-bold border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50 transition-all duration-200 cursor-pointer disabled:opacity-50 font-sans"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void executeToggleActive()}
                        disabled={isToggling}
                        data-testid="confirm-toggle-loyalty-reward-btn"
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

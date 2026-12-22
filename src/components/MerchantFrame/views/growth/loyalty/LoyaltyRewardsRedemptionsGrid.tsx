import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { SideDrawer } from '@/shared/components/SideDrawer';
import {
  LoyaltyRewardsRedemptionStatusFilter,
  type LoyaltyPointTransactionReferenceTarget,
  type LoyaltyRewardsRedemption,
  type LoyaltyRewardsRedemptionsGridProps,
} from './types';
import {
  buildLoyaltyRewardsRedemptionsSummaryText,
  downloadLoyaltyRewardsRedemptionsCsv,
  filterLoyaltyRewardsRedemptions,
  formatRewardsRedemptionDate,
  getRewardsRedemptionCustomerName,
  getRewardsRedemptionDate,
  getRewardsRedemptionLoyaltyCustomerId,
  getRewardsRedemptionOrderId,
  getRewardsRedemptionPoints,
  getRewardsRedemptionRewardId,
  getRewardsRedemptionRewardName,
  isRewardsRedemptionActive,
} from './loyalty-rewards-redemptions-helpers';
import { formatPoints } from './loyalty-customers-helpers';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';

const REWARDS_REDEMPTION_GRID_COLUMNS: ColumnOption[] = [
  { key: 'customer', label: 'Customer ID' },
  { key: 'reward', label: 'Reward ID' },
  { key: 'orderId', label: 'Order ID' },
  { key: 'redeemedPoints', label: 'Redeemed Points' },
  { key: 'redeemedAt', label: 'Redemption Date' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Inspect' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  customer: true,
  reward: true,
  orderId: true,
  redeemedPoints: true,
  redeemedAt: true,
  status: true,
  actions: true,
};

export const LoyaltyRewardsRedemptionsGrid: React.FC<
  LoyaltyRewardsRedemptionsGridProps
> = ({
  redemptions: propRedemptions,
  dataset: propDataset,
  searchQuery = '',
  statusFilter = LoyaltyRewardsRedemptionStatusFilter.ALL,
  onInspectRedemption,
  onOpenOrder,
  onRedemptionsChange,
  onRefresh,
  isLoading: propIsLoading,
  title = 'REWARDS REDEMPTIONS LEDGER',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propRedemptions ?? propDataset;

  const [internalRedemptions, setInternalRedemptions] = useState<
    LoyaltyRewardsRedemption[]
  >(controlledData ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [inspectedRedemption, setInspectedRedemption] =
    useState<LoyaltyRewardsRedemption | null>(null);
  const [referenceDrawerTarget, setReferenceDrawerTarget] =
    useState<LoyaltyPointTransactionReferenceTarget | null>(null);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalRedemptions(controlledData);
    }
  }, [controlledData]);

  const fetchRedemptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<
        MaybeEnvelopedList<LoyaltyRewardsRedemption>
      >(
        ['/loyalty-rewards-redemptions?limit=100&is_active=all'],
        'Failed to retrieve loyalty rewards redemptions.',
      );
      const list = unwrapList(response);
      setInternalRedemptions(list);
      onRedemptionsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty rewards redemptions. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onRedemptionsChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchRedemptions();
    }
  }, [controlledData, fetchRedemptions]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchRedemptions();
    }
  };

  const filteredRedemptions = useMemo(
    () =>
      filterLoyaltyRewardsRedemptions(
        internalRedemptions,
        searchQuery,
        statusFilter,
      ),
    [internalRedemptions, searchQuery, statusFilter],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredRedemptions, initialPageSize);

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(
    () =>
      REWARDS_REDEMPTION_GRID_COLUMNS.filter(
        (col) => visibleColumns[col.key] !== false,
      ).length,
    [visibleColumns],
  );

  const handleToggleColumn = (key: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  const handleInspect = (redemption: LoyaltyRewardsRedemption) => {
    setInspectedRedemption(redemption);
    onInspectRedemption?.(redemption);
  };

  const handleOrderLinkClick = (
    e: React.MouseEvent,
    orderId: number | string,
    redemption: LoyaltyRewardsRedemption,
  ) => {
    e.stopPropagation();
    if (onOpenOrder) {
      onOpenOrder(orderId, redemption);
      return;
    }
    setReferenceDrawerTarget({
      kind: 'order',
      id: orderId,
      fallback: redemption.order ?? { id: orderId },
    });
  };

  const handleExportCsv = () => {
    downloadLoyaltyRewardsRedemptionsCsv(filteredRedemptions);
  };

  const handleCopySummary = () => {
    const summary =
      buildLoyaltyRewardsRedemptionsSummaryText(filteredRedemptions);
    void navigator.clipboard?.writeText(summary);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== LoyaltyRewardsRedemptionStatusFilter.ALL;

  return (
    <section
      aria-label="Loyalty Rewards Redemptions Data Grid"
      data-testid="loyalty-rewards-redemptions-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${
          totalItems === 1 ? 'REDEMPTION' : 'REDEMPTIONS'
        }`}
        tabs={[]}
        rightElement={
          <TableOptionsMenu
            onExportCSV={handleExportCsv}
            exportCSVLabel="Export Redemptions to CSV"
            onPrint={() => window.print()}
            printLabel="Print Rewards Redemptions Ledger"
            onCopySummary={handleCopySummary}
            copySummaryLabel="Copy Redemptions Summary"
            onReload={handleReload}
            columns={REWARDS_REDEMPTION_GRID_COLUMNS}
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
            {visibleColumns.customer !== false && <col className="w-[21%]" />}
            {visibleColumns.reward !== false && <col className="w-[21%]" />}
            {visibleColumns.orderId !== false && <col className="w-[12%]" />}
            {visibleColumns.redeemedPoints !== false && (
              <col className="w-[13%]" />
            )}
            {visibleColumns.redeemedAt !== false && <col className="w-[16%]" />}
            {visibleColumns.status !== false && <col className="w-[10%]" />}
            {visibleColumns.actions !== false && <col className="w-[7%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {visibleColumns.customer !== false && (
                <th className="py-3 px-3 align-middle">Customer</th>
              )}
              {visibleColumns.reward !== false && (
                <th className="py-3 px-3 align-middle">Reward</th>
              )}
              {visibleColumns.orderId !== false && (
                <th className="py-3 px-3 align-middle">Order ID</th>
              )}
              {visibleColumns.redeemedPoints !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Redeemed Points
                </th>
              )}
              {visibleColumns.redeemedAt !== false && (
                <th className="py-3 px-3 align-middle">Redemption Date</th>
              )}
              {visibleColumns.status !== false && (
                <th className="py-3 px-3 align-middle text-center">Status</th>
              )}
              {visibleColumns.actions !== false && (
                <th className="py-3 px-2 align-middle text-center">Inspect</th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#e8e2d8] text-xs text-[#1d1c17]">
            {visibleColumnCount === 0 ? (
              <NoColumnsEmptyState colSpan={1} />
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
                icon={hasActiveFilters ? 'search_off' : 'savings'}
                title={
                  hasActiveFilters
                    ? 'No Matching Rewards Redemptions'
                    : 'No Rewards Redemptions Recorded'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your customer ID, reward ID, or status filter to locate other redemption records.'
                    : 'Catalog reward redemptions linked to POS sales orders will appear here for reconciliation.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((record) => {
                const loyaltyCustomerId =
                  getRewardsRedemptionLoyaltyCustomerId(record);
                const customerName = getRewardsRedemptionCustomerName(record);
                const rewardId = getRewardsRedemptionRewardId(record);
                const rewardName = getRewardsRedemptionRewardName(record);
                const orderId = getRewardsRedemptionOrderId(record);
                const redeemedPoints = getRewardsRedemptionPoints(record);
                const redeemedAt = getRewardsRedemptionDate(record);
                const activeRecord = isRewardsRedemptionActive(record);

                return (
                  <tr
                    key={record.id}
                    onClick={() => handleInspect(record)}
                    data-testid={`rewards-redemption-row-${record.id}`}
                    className="bg-white hover:bg-[#f8f3eb] transition-colors duration-150 cursor-pointer"
                  >
                    {visibleColumns.customer !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="font-bold text-[#1d1c17] break-words">
                            {customerName}
                          </span>
                          <span className="text-[11px] font-mono text-[#5f5e5e]">
                            {loyaltyCustomerId !== null
                              ? `Customer #${loyaltyCustomerId}`
                              : `Record #${record.id}`}
                          </span>
                        </div>
                      </td>
                    )}

                    {visibleColumns.reward !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="font-semibold text-[#1d1c17] break-words">
                            {rewardName}
                          </span>
                          <span className="text-[11px] font-mono text-[#5f5e5e]">
                            {rewardId !== null ? `Reward #${rewardId}` : '—'}
                          </span>
                        </div>
                      </td>
                    )}

                    {visibleColumns.orderId !== false && (
                      <td
                        className={`${cellPadding} align-top break-words`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {orderId !== null ? (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleOrderLinkClick(e, orderId, record)
                            }
                            data-testid={`rewards-redemption-order-link-${record.id}`}
                            title={`Open POS Order #${orderId} detail`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ae001a]/10 text-[#ae001a] hover:bg-[#ae001a] hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <span>#{orderId}</span>
                            <span
                              className="material-symbols-outlined text-[13px]"
                              aria-hidden="true"
                            >
                              open_in_new
                            </span>
                          </button>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.redeemedPoints !== false && (
                      <td
                        data-testid={`rewards-redemption-points-${record.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums text-[#1d1c17]`}
                      >
                        {formatPoints(redeemedPoints)}{' '}
                        <span className="text-[10px] font-sans font-semibold text-[#5f5e5e]">
                          pts
                        </span>
                      </td>
                    )}

                    {visibleColumns.redeemedAt !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-[#5f5e5e]`}
                      >
                        {formatRewardsRedemptionDate(redeemedAt)}
                      </td>
                    )}

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`rewards-redemption-status-${record.id}`}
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
                        className={`${cellPadding} align-top text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleInspect(record)}
                          title="Inspect Reward Redemption Record"
                          aria-label={`Inspect reward redemption #${record.id}`}
                          data-testid={`inspect-rewards-redemption-btn-${record.id}`}
                          className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-[20px]"
                            aria-hidden="true"
                          >
                            visibility
                          </span>
                        </button>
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

      {/* ── Read-Only Redemption Detail Side Drawer ─────────────────────── */}
      {inspectedRedemption && (
        <SideDrawer
          title={`Reward Redemption #${inspectedRedemption.id}`}
          subtitle="Catalog Reward Redemption Detail (Read-Only)"
          onClose={() => setInspectedRedemption(null)}
          maxWidth={500}
        >
          <div
            className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 text-sm text-[#1d1c17]"
            data-testid="rewards-redemption-detail-drawer"
          >
            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                  Redeemed Points
                </div>
                <div className="text-2xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-0.5">
                  {formatPoints(
                    getRewardsRedemptionPoints(inspectedRedemption),
                  )}{' '}
                  <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                    pts
                  </span>
                </div>
              </div>
              <span
                className={`inline-block px-2.5 py-1 text-[11px] font-bold rounded uppercase tracking-wider ${
                  isRewardsRedemptionActive(inspectedRedemption)
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-zinc-200 text-zinc-700'
                }`}
              >
                {isRewardsRedemptionActive(inspectedRedemption)
                  ? 'Active'
                  : 'Inactive'}
              </span>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Redemption ID
                </dt>
                <dd className="font-mono font-bold text-[#1d1c17]">
                  #{inspectedRedemption.id}
                </dd>
              </div>

              <div className="flex justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
                  Customer
                </dt>
                <dd className="font-semibold text-[#1d1c17] text-right break-words">
                  {getRewardsRedemptionCustomerName(inspectedRedemption)}
                  {getRewardsRedemptionLoyaltyCustomerId(
                    inspectedRedemption,
                  ) !== null && (
                    <span className="ml-1.5 font-mono text-[#5f5e5e]">
                      (#
                      {getRewardsRedemptionLoyaltyCustomerId(
                        inspectedRedemption,
                      )}
                      )
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex justify-between gap-4 px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
                  Reward
                </dt>
                <dd className="font-semibold text-[#1d1c17] text-right break-words">
                  {getRewardsRedemptionRewardName(inspectedRedemption)}
                  {getRewardsRedemptionRewardId(inspectedRedemption) !==
                    null && (
                    <span className="ml-1.5 font-mono text-[#5f5e5e]">
                      (#{getRewardsRedemptionRewardId(inspectedRedemption)})
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex justify-between items-center px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Order ID</dt>
                <dd>
                  {getRewardsRedemptionOrderId(inspectedRedemption) !== null ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleOrderLinkClick(
                          e,
                          getRewardsRedemptionOrderId(inspectedRedemption)!,
                          inspectedRedemption,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ae001a]/10 text-[#ae001a] hover:bg-[#ae001a] hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <span>
                        #{getRewardsRedemptionOrderId(inspectedRedemption)}
                      </span>
                      <span
                        className="material-symbols-outlined text-[13px]"
                        aria-hidden="true"
                      >
                        open_in_new
                      </span>
                    </button>
                  ) : (
                    <span className="text-[#8a8880]">—</span>
                  )}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Redemption Date
                </dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatRewardsRedemptionDate(
                    getRewardsRedemptionDate(inspectedRedemption),
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={() => setInspectedRedemption(null)}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </SideDrawer>
      )}

      {/* ── Built-in Order Reference Drawer ─────────────────────────────── */}
      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
      />
    </section>
  );
};

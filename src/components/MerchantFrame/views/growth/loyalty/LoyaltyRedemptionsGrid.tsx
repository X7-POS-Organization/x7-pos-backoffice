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
  LoyaltyRedemptionPeriodFilter,
  type LoyaltyPointTransactionReferenceTarget,
  type LoyaltyRedemptionAuditLog,
  type LoyaltyRedemptionsGridProps,
} from './types';
import {
  calculateLoyaltyRedemptionMetrics,
  downloadLoyaltyRedemptionsCsv,
  filterLoyaltyRedemptions,
  formatRedemptionCurrency,
  formatRedemptionPoints,
  formatRedemptionTimestamp,
  getRedemptionAmount,
  getRedemptionCashierUserId,
  getRedemptionCreatedAt,
  getRedemptionLoyaltyCustomerId,
  getRedemptionMerchantId,
  getRedemptionOrderId,
  getRedemptionPoints,
  getRedemptionPointsLockId,
} from './loyalty-redemptions-helpers';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';

const REDEMPTION_GRID_COLUMNS: ColumnOption[] = [
  { key: 'id', label: 'ID / Merchant / Lock' },
  { key: 'orderId', label: 'Order' },
  { key: 'loyaltyCustomerId', label: 'Loyalty Customer' },
  { key: 'cashierUserId', label: 'Cashier' },
  { key: 'redeemedPoints', label: 'Redeemed Points' },
  { key: 'redeemedAmount', label: 'Redeemed Amount' },
  { key: 'createdAt', label: 'Timestamp' },
  { key: 'actions', label: 'Inspect' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  id: true,
  orderId: true,
  loyaltyCustomerId: true,
  cashierUserId: true,
  redeemedPoints: true,
  redeemedAmount: true,
  createdAt: true,
  actions: true,
};

export const LoyaltyRedemptionsGrid: React.FC<LoyaltyRedemptionsGridProps> = ({
  redemptions: propRedemptions,
  dataset: propDataset,
  searchQuery = '',
  cashierFilter = 'ALL',
  periodFilter = LoyaltyRedemptionPeriodFilter.ALL,
  onInspectRedemption,
  onOpenOrder,
  onRedemptionsChange,
  onRefresh,
  currency = 'USD',
  isLoading: propIsLoading,
  title = 'LOYALTY REDEMPTION AUDIT LOG',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propRedemptions ?? propDataset;

  const [internalRedemptions, setInternalRedemptions] = useState<
    LoyaltyRedemptionAuditLog[]
  >(controlledData ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [inspectedRedemption, setInspectedRedemption] =
    useState<LoyaltyRedemptionAuditLog | null>(null);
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
        MaybeEnvelopedList<LoyaltyRedemptionAuditLog>
      >(
        ['/loyalty-points-redemption/audit-logs?limit=100'],
        'Failed to retrieve loyalty redemption audit logs.',
      );
      const list = unwrapList(response);
      setInternalRedemptions(list);
      onRedemptionsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty redemption audit logs. Please try again.',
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
      filterLoyaltyRedemptions(
        internalRedemptions,
        searchQuery,
        cashierFilter,
        periodFilter,
      ),
    [internalRedemptions, searchQuery, cashierFilter, periodFilter],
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
      REDEMPTION_GRID_COLUMNS.filter((col) => visibleColumns[col.key] !== false)
        .length,
    [visibleColumns],
  );

  const handleToggleColumn = (key: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  const handleInspect = (redemption: LoyaltyRedemptionAuditLog) => {
    setInspectedRedemption(redemption);
    onInspectRedemption?.(redemption);
  };

  const handleOrderLinkClick = (
    e: React.MouseEvent,
    orderId: number | string,
    redemption: LoyaltyRedemptionAuditLog,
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
    downloadLoyaltyRedemptionsCsv(filteredRedemptions);
  };

  const handleCopySummary = () => {
    const metrics = calculateLoyaltyRedemptionMetrics(filteredRedemptions);
    const summary = `Loyalty Redemptions: ${metrics.totalRedemptions} | Points Redeemed: ${formatRedemptionPoints(
      metrics.totalRedeemedPoints,
    )} pts | Value Redeemed: ${formatRedemptionCurrency(
      metrics.totalRedeemedValue,
      currency,
    )} | Authorizing Cashiers: ${metrics.authorizingCashiers}`;
    void navigator.clipboard?.writeText(summary);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    (cashierFilter !== '' && cashierFilter !== 'ALL') ||
    periodFilter !== LoyaltyRedemptionPeriodFilter.ALL;

  return (
    <section
      aria-label="Loyalty Redemptions Audit Data Grid"
      data-testid="loyalty-redemptions-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${
          totalItems === 1 ? 'REDEMPTION' : 'REDEMPTIONS'
        }`}
        tabs={[]}
        rightElement={
          <div className="flex items-center gap-2.5">
            <span
              data-testid="redemptions-readonly-badge"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#333333] border border-[#4a4a4a] text-[10px] font-bold uppercase tracking-wider text-zinc-200 whitespace-nowrap"
              title="Audit log entries are immutable and cannot be edited or deleted"
            >
              <span
                className="material-symbols-outlined text-[13px] text-amber-400"
                aria-hidden="true"
              >
                lock
              </span>
              <span>Read-only audit log</span>
            </span>

            <TableOptionsMenu
              onExportCSV={handleExportCsv}
              exportCSVLabel="Export Audit Log to CSV"
              onPrint={() => window.print()}
              printLabel="Print Redemption Audit Log"
              onCopySummary={handleCopySummary}
              copySummaryLabel="Copy Redemptions Summary"
              onReload={handleReload}
              columns={REDEMPTION_GRID_COLUMNS}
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
          </div>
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
            {visibleColumns.id !== false && <col className="w-[21%]" />}
            {visibleColumns.orderId !== false && <col className="w-[11%]" />}
            {visibleColumns.loyaltyCustomerId !== false && (
              <col className="w-[12%]" />
            )}
            {visibleColumns.cashierUserId !== false && (
              <col className="w-[10%]" />
            )}
            {visibleColumns.redeemedPoints !== false && (
              <col className="w-[12%]" />
            )}
            {visibleColumns.redeemedAmount !== false && (
              <col className="w-[13%]" />
            )}
            {visibleColumns.createdAt !== false && <col className="w-[14%]" />}
            {visibleColumns.actions !== false && <col className="w-[7%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {visibleColumns.id !== false && (
                <th className="py-3 px-3 align-middle">ID</th>
              )}
              {visibleColumns.orderId !== false && (
                <th className="py-3 px-3 align-middle">Order</th>
              )}
              {visibleColumns.loyaltyCustomerId !== false && (
                <th className="py-3 px-3 align-middle">Loyalty Customer</th>
              )}
              {visibleColumns.cashierUserId !== false && (
                <th className="py-3 px-3 align-middle">Cashier</th>
              )}
              {visibleColumns.redeemedPoints !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Redeemed Points
                </th>
              )}
              {visibleColumns.redeemedAmount !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Redeemed Amount
                </th>
              )}
              {visibleColumns.createdAt !== false && (
                <th className="py-3 px-3 align-middle">Timestamp</th>
              )}
              {visibleColumns.actions !== false && (
                <th className="py-3 px-3 align-middle text-center">Inspect</th>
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
                icon={hasActiveFilters ? 'search_off' : 'redeem'}
                title={
                  hasActiveFilters
                    ? 'No Matching Redemption Audit Logs'
                    : 'No Loyalty Redemptions Recorded'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search query, cashier selection, or period filter to view other audit records.'
                    : 'Completed loyalty point redemptions authorized at POS will appear in this immutable audit log.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((log) => {
                const merchantId = getRedemptionMerchantId(log);
                const orderId = getRedemptionOrderId(log);
                const loyaltyCustomerId = getRedemptionLoyaltyCustomerId(log);
                const pointsLockId = getRedemptionPointsLockId(log);
                const cashierUserId = getRedemptionCashierUserId(log);
                const redeemedPoints = getRedemptionPoints(log);
                const redeemedAmount = getRedemptionAmount(log);
                const createdAt = getRedemptionCreatedAt(log);

                return (
                  <tr
                    key={log.id}
                    onClick={() => handleInspect(log)}
                    data-testid={`loyalty-redemption-row-${log.id}`}
                    className="bg-white hover:bg-[#f8f3eb] transition-colors duration-150 cursor-pointer"
                  >
                    {visibleColumns.id !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-mono font-bold text-[#1d1c17] bg-[#f2ede5] border border-[#e8e2d8] px-2 py-0.5 rounded">
                            #{log.id}
                          </span>
                          <span className="text-[11px] font-mono text-[#5f5e5e] leading-snug break-words">
                            Merchant {merchantId !== null ? `#${merchantId}` : '—'}{' '}
                            · Lock{' '}
                            {pointsLockId !== null ? `#${pointsLockId}` : '—'}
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
                              handleOrderLinkClick(e, orderId, log)
                            }
                            data-testid={`redemption-order-link-${log.id}`}
                            title={`Inspect Order #${orderId}`}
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

                    {visibleColumns.loyaltyCustomerId !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        {loyaltyCustomerId !== null ? (
                          <span className="font-mono font-bold text-[#1d1c17]">
                            #{loyaltyCustomerId}
                          </span>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.cashierUserId !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        {cashierUserId !== null ? (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#1d1c17]">
                            #{cashierUserId}
                          </span>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.redeemedPoints !== false && (
                      <td
                        data-testid={`redemption-points-${log.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums text-[#1d1c17]`}
                      >
                        {formatRedemptionPoints(redeemedPoints)}
                      </td>
                    )}

                    {visibleColumns.redeemedAmount !== false && (
                      <td
                        data-testid={`redemption-amount-${log.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums text-emerald-700`}
                      >
                        {formatRedemptionCurrency(redeemedAmount, currency)}
                      </td>
                    )}

                    {visibleColumns.createdAt !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-[#5f5e5e]`}
                      >
                        {formatRedemptionTimestamp(createdAt)}
                      </td>
                    )}

                    {visibleColumns.actions !== false && (
                      <td
                        className={`${cellPadding} align-top text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleInspect(log)}
                          title="Inspect Redemption Audit Record"
                          aria-label={`Inspect redemption #${log.id}`}
                          data-testid={`inspect-redemption-btn-${log.id}`}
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
          title={`Redemption Audit #${inspectedRedemption.id}`}
          subtitle="Immutable Loyalty Redemption Record (Read-Only)"
          onClose={() => setInspectedRedemption(null)}
          maxWidth={500}
        >
          <div
            className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 text-sm text-[#1d1c17]"
            data-testid="redemption-detail-drawer"
          >
            <div className="flex items-center justify-between border-b border-[#e8e2d8] pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5f5e5e]">
                Audit Integrity
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded uppercase bg-zinc-100 text-[#1d1c17] border border-[#d5cfc4]">
                <span
                  className="material-symbols-outlined text-[14px] text-amber-600"
                  aria-hidden="true"
                >
                  lock
                </span>
                <span>Immutable Log</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                  Redeemed Points
                </div>
                <div className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1">
                  {formatRedemptionPoints(
                    getRedemptionPoints(inspectedRedemption),
                  )}{' '}
                  <span className="text-xs font-bold text-[#5f5e5e] uppercase">
                    pts
                  </span>
                </div>
              </div>

              <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                  Redeemed Amount
                </div>
                <div className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1">
                  {formatRedemptionCurrency(
                    getRedemptionAmount(inspectedRedemption),
                    currency,
                  )}
                </div>
              </div>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Record ID</dt>
                <dd className="font-mono font-bold text-[#1d1c17]">
                  #{inspectedRedemption.id}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Merchant</dt>
                <dd className="font-mono font-semibold text-[#1d1c17]">
                  {getRedemptionMerchantId(inspectedRedemption) !== null
                    ? `#${getRedemptionMerchantId(inspectedRedemption)}`
                    : '—'}
                </dd>
              </div>

              <div className="flex justify-between items-center px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Order</dt>
                <dd>
                  {getRedemptionOrderId(inspectedRedemption) !== null ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleOrderLinkClick(
                          e,
                          getRedemptionOrderId(inspectedRedemption)!,
                          inspectedRedemption,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ae001a]/10 text-[#ae001a] hover:bg-[#ae001a] hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <span>#{getRedemptionOrderId(inspectedRedemption)}</span>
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

              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Loyalty Customer
                </dt>
                <dd className="font-mono font-semibold text-[#1d1c17]">
                  {getRedemptionLoyaltyCustomerId(inspectedRedemption) !== null
                    ? `#${getRedemptionLoyaltyCustomerId(inspectedRedemption)}`
                    : '—'}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Points Lock
                </dt>
                <dd className="font-mono font-semibold text-[#1d1c17]">
                  {getRedemptionPointsLockId(inspectedRedemption) !== null
                    ? `#${getRedemptionPointsLockId(inspectedRedemption)}`
                    : '—'}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Authorizing Cashier
                </dt>
                <dd className="font-mono font-semibold text-[#1d1c17]">
                  {getRedemptionCashierUserId(inspectedRedemption) !== null
                    ? `Cashier #${getRedemptionCashierUserId(inspectedRedemption)}`
                    : '—'}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Timestamp
                </dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatRedemptionTimestamp(
                    getRedemptionCreatedAt(inspectedRedemption),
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

      {/* ── Built-in Order Reference Drawer (used when parent does not override) ── */}
      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
        currency={currency}
      />
    </section>
  );
};

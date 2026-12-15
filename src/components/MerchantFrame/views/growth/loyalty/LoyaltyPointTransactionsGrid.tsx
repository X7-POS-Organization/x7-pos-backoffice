import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SideDrawer } from '@/shared/components/SideDrawer';
import { AppModal } from '@/shared/components/AppModal';
import {
  LoyaltyPointsSourceFilter,
  LoyaltyPointTransactionStatusFilter,
  type LoyaltyPointTransaction,
  type LoyaltyPointTransactionReferenceTarget,
  type LoyaltyPointTransactionsGridProps,
} from './types';
import {
  calculateLoyaltyPointTransactionMetrics,
  downloadLoyaltyPointTransactionsCsv,
  filterLoyaltyPointTransactions,
  formatPointTransactionDate,
  formatSignedPoints,
  getPointTransactionCreatedAt,
  getPointTransactionCustomerSummary,
  getPointTransactionDescription,
  getPointTransactionLoyaltyCustomerId,
  getPointTransactionOrderId,
  getPointTransactionPaymentId,
  getPointTransactionPoints,
  getPointTransactionSourceBadgeClasses,
  getPointTransactionSourceLabel,
  isPointTransactionActive,
} from './loyalty-point-transactions-helpers';
import { formatPoints } from './loyalty-customers-helpers';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';

const POINT_TRANSACTION_GRID_COLUMNS: ColumnOption[] = [
  { key: 'id', label: 'ID' },
  { key: 'source', label: 'Source' },
  { key: 'points', label: 'Points' },
  { key: 'loyaltyCustomerId', label: 'Loyalty Customer' },
  { key: 'orderId', label: 'Order' },
  { key: 'paymentId', label: 'Payment' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  id: true,
  source: true,
  points: true,
  loyaltyCustomerId: true,
  orderId: true,
  paymentId: true,
  status: true,
  actions: true,
};

export const LoyaltyPointTransactionsGrid: React.FC<
  LoyaltyPointTransactionsGridProps
> = ({
  transactions: propTransactions,
  dataset: propDataset,
  searchQuery = '',
  sourceFilter = LoyaltyPointsSourceFilter.ALL,
  statusFilter = LoyaltyPointTransactionStatusFilter.ALL,
  selectedRowIds,
  onSelectionChange,
  onInspectTransaction,
  onOpenOrder,
  onOpenPayment,
  onDeleteTransaction,
  onTransactionsChange,
  onRefresh,
  currency = 'USD',
  isLoading: propIsLoading,
  title = 'LOYALTY POINT TRANSACTIONS LEDGER',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propTransactions ?? propDataset;

  const [internalTransactions, setInternalTransactions] = useState<
    LoyaltyPointTransaction[]
  >(controlledData ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [inspectedTransaction, setInspectedTransaction] =
    useState<LoyaltyPointTransaction | null>(null);
  const [referenceDrawerTarget, setReferenceDrawerTarget] =
    useState<LoyaltyPointTransactionReferenceTarget | null>(null);

  const [transactionToDelete, setTransactionToDelete] =
    useState<LoyaltyPointTransaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalTransactions(controlledData);
    }
  }, [controlledData]);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<
        MaybeEnvelopedList<LoyaltyPointTransaction>
      >(
        ['/loyalty-points-transactions?limit=100'],
        'Failed to retrieve loyalty point transactions.',
      );
      const list = unwrapList(response);
      setInternalTransactions(list);
      onTransactionsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty point transactions. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onTransactionsChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchTransactions();
    }
  }, [controlledData, fetchTransactions]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchTransactions();
    }
  };

  const filteredTransactions = useMemo(
    () =>
      filterLoyaltyPointTransactions(
        internalTransactions,
        searchQuery,
        sourceFilter,
        statusFilter,
      ),
    [internalTransactions, searchQuery, sourceFilter, statusFilter],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredTransactions, initialPageSize);

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(() => {
    const baseCount = POINT_TRANSACTION_GRID_COLUMNS.filter(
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
    const next = exists ? current.filter((item) => item !== id) : [...current, id];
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

  const handleInspect = (transaction: LoyaltyPointTransaction) => {
    setInspectedTransaction(transaction);
    onInspectTransaction?.(transaction);
  };

  const handleOrderLinkClick = (
    e: React.MouseEvent,
    orderId: number | string,
    transaction: LoyaltyPointTransaction,
  ) => {
    e.stopPropagation();
    if (onOpenOrder) {
      onOpenOrder(orderId, transaction);
      return;
    }
    setReferenceDrawerTarget({
      kind: 'order',
      id: orderId,
      fallback: transaction.order ?? { id: orderId },
      transactionId: transaction.id,
    });
  };

  const handlePaymentLinkClick = (
    e: React.MouseEvent,
    paymentId: number | string,
    transaction: LoyaltyPointTransaction,
  ) => {
    e.stopPropagation();
    if (onOpenPayment) {
      onOpenPayment(paymentId, transaction);
      return;
    }
    setReferenceDrawerTarget({
      kind: 'payment',
      id: paymentId,
      fallback: transaction.payment ?? { id: paymentId },
      transactionId: transaction.id,
    });
  };

  const handleOpenDeleteDialog = (
    e: React.MouseEvent,
    transaction: LoyaltyPointTransaction,
  ) => {
    e.stopPropagation();
    setDeleteError(null);
    setTransactionToDelete(transaction);
  };

  const handleConfirmDelete = async () => {
    if (!transactionToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      if (onDeleteTransaction) {
        await onDeleteTransaction(transactionToDelete);
      } else {
        await apiRequest<unknown>(
          `/loyalty-points-transactions/${encodeURIComponent(
            String(transactionToDelete.id),
          )}`,
          { method: 'DELETE' },
          'Failed to soft-delete loyalty point transaction.',
        );
      }

      const updated = internalTransactions.map((item) =>
        item.id === transactionToDelete.id
          ? { ...item, is_active: false, isActive: false }
          : item,
      );
      setInternalTransactions(updated);
      onTransactionsChange?.(updated);

      if (inspectedTransaction?.id === transactionToDelete.id) {
        setInspectedTransaction({
          ...transactionToDelete,
          is_active: false,
          isActive: false,
        });
      }

      setTransactionToDelete(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Failed to soft-delete point transaction. Please try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    downloadLoyaltyPointTransactionsCsv(filteredTransactions);
  };

  const handleCopySummary = () => {
    const metrics = calculateLoyaltyPointTransactionMetrics(filteredTransactions);
    const summary = `Loyalty Point Transactions: ${metrics.totalTransactions} | Issued: +${formatPoints(metrics.pointsIssued)} pts | Deducted: ${formatSignedPoints(metrics.pointsDeducted)} pts | Net: ${formatSignedPoints(metrics.netPointsBalance)} pts`;
    void navigator.clipboard?.writeText(summary);
  };

  const allVisibleSelected =
    Boolean(onSelectionChange) &&
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => (selectedRowIds ?? []).includes(item.id));

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    sourceFilter !== LoyaltyPointsSourceFilter.ALL ||
    statusFilter !== LoyaltyPointTransactionStatusFilter.ALL;

  return (
    <section
      aria-label="Loyalty Point Transactions Data Grid"
      data-testid="loyalty-point-transactions-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${
          totalItems === 1 ? 'TRANSACTION' : 'TRANSACTIONS'
        }`}
        tabs={[]}
        rightElement={
          <TableOptionsMenu
            onExportCSV={handleExportCsv}
            exportCSVLabel="Export Transactions to CSV"
            onPrint={() => window.print()}
            printLabel="Print Point Transactions Ledger"
            onCopySummary={handleCopySummary}
            copySummaryLabel="Copy Transactions Summary"
            onReload={handleReload}
            columns={POINT_TRANSACTION_GRID_COLUMNS}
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
            {visibleColumns.id !== false && <col className="w-[10%]" />}
            {visibleColumns.source !== false && <col className="w-[17%]" />}
            {visibleColumns.points !== false && <col className="w-[10%]" />}
            {visibleColumns.loyaltyCustomerId !== false && (
              <col className="w-[20%]" />
            )}
            {visibleColumns.orderId !== false && <col className="w-[11%]" />}
            {visibleColumns.paymentId !== false && <col className="w-[11%]" />}
            {visibleColumns.status !== false && <col className="w-[10%]" />}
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
                    aria-label="Select all visible point transactions"
                    className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.id !== false && (
                <th className="py-3 px-3 align-middle">ID</th>
              )}
              {visibleColumns.source !== false && (
                <th className="py-3 px-3 align-middle">Source</th>
              )}
              {visibleColumns.points !== false && (
                <th className="py-3 px-3 align-middle text-right">Points</th>
              )}
              {visibleColumns.loyaltyCustomerId !== false && (
                <th className="py-3 px-3 align-middle">Loyalty Customer</th>
              )}
              {visibleColumns.orderId !== false && (
                <th className="py-3 px-3 align-middle">Order</th>
              )}
              {visibleColumns.paymentId !== false && (
                <th className="py-3 px-3 align-middle">Payment</th>
              )}
              {visibleColumns.status !== false && (
                <th className="py-3 px-3 align-middle text-center">Status</th>
              )}
              {visibleColumns.actions !== false && (
                <th className="py-3 px-3 align-middle text-center">Actions</th>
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
                icon={hasActiveFilters ? 'search_off' : 'swap_horiz'}
                title={
                  hasActiveFilters
                    ? 'No Matching Point Transactions'
                    : 'No Loyalty Point Transactions Recorded'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search query or source filter to inspect other ledger entries.'
                    : 'Points earned from orders, payments, promotions, and manual adjustments will appear in this audit ledger.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((tx) => {
                const isSelected = (selectedRowIds ?? []).includes(tx.id);
                const pointsValue = getPointTransactionPoints(tx);
                const loyaltyCustomerId =
                  getPointTransactionLoyaltyCustomerId(tx);
                const customerSummary = getPointTransactionCustomerSummary(tx);
                const orderId = getPointTransactionOrderId(tx);
                const paymentId = getPointTransactionPaymentId(tx);
                const activeRecord = isPointTransactionActive(tx);

                const pointsColorClass =
                  pointsValue > 0
                    ? 'text-emerald-700'
                    : pointsValue < 0
                    ? 'text-[#ba1a1a]'
                    : 'text-[#5f5e5e]';

                return (
                  <tr
                    key={tx.id}
                    onClick={() => handleInspect(tx)}
                    data-testid={`loyalty-point-transaction-row-${tx.id}`}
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
                          onChange={() => handleToggleRowSelection(tx.id)}
                          aria-label={`Select point transaction #${tx.id}`}
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                        />
                      </td>
                    )}

                    {visibleColumns.id !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <span className="inline-block font-mono font-bold text-[#1d1c17] bg-[#f2ede5] border border-[#e8e2d8] px-2 py-0.5 rounded">
                          #{tx.id}
                        </span>
                      </td>
                    )}

                    {visibleColumns.source !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        <span
                          data-testid={`point-transaction-source-${tx.id}`}
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider leading-tight break-words ${getPointTransactionSourceBadgeClasses(
                            tx.source,
                          )}`}
                        >
                          {getPointTransactionSourceLabel(tx.source)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.points !== false && (
                      <td
                        data-testid={`point-transaction-points-${tx.id}`}
                        className={`${cellPadding} align-top break-words text-right font-mono font-bold tabular-nums ${pointsColorClass}`}
                      >
                        {formatSignedPoints(pointsValue)}
                      </td>
                    )}

                    {visibleColumns.loyaltyCustomerId !== false && (
                      <td className={`${cellPadding} align-top break-words`}>
                        {loyaltyCustomerId !== null ? (
                          <div className="flex flex-col">
                            <span className="font-mono font-bold text-[#1d1c17]">
                              #{loyaltyCustomerId}
                            </span>
                            {customerSummary?.customer?.name && (
                              <span className="text-[11px] text-[#5f5e5e] break-words">
                                {customerSummary.customer.name}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8a8880]">—</span>
                        )}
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
                              handleOrderLinkClick(e, orderId, tx)
                            }
                            data-testid={`point-transaction-order-link-${tx.id}`}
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

                    {visibleColumns.paymentId !== false && (
                      <td
                        className={`${cellPadding} align-top break-words`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {paymentId !== null ? (
                          <button
                            type="button"
                            onClick={(e) =>
                              handlePaymentLinkClick(e, paymentId, tx)
                            }
                            data-testid={`point-transaction-payment-link-${tx.id}`}
                            title={`Inspect Payment #${paymentId}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-800 hover:bg-sky-700 hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <span>#{paymentId}</span>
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

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-top break-words text-center`}
                      >
                        <span
                          data-testid={`point-transaction-status-${tx.id}`}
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
                            ? 'py-2 px-2'
                            : rowDensity === 'spacious'
                            ? 'py-4 px-2'
                            : 'py-3 px-2'
                        } align-top text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleInspect(tx)}
                            title="Inspect Transaction Details"
                            aria-label={`Inspect transaction #${tx.id}`}
                            data-testid={`inspect-point-transaction-btn-${tx.id}`}
                            className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-md text-[#5f5e5e] hover:text-[#ae001a] hover:bg-[#f2ede5] transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[19px]"
                              aria-hidden="true"
                            >
                              visibility
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!activeRecord}
                            onClick={(e) => handleOpenDeleteDialog(e, tx)}
                            title={
                              activeRecord
                                ? 'Soft-Delete Transaction & Revert Points'
                                : 'Transaction Already Inactive'
                            }
                            aria-label={`Soft-delete transaction #${tx.id}`}
                            data-testid={`delete-point-transaction-btn-${tx.id}`}
                            className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-md text-[#5f5e5e] hover:text-[#ae001a] hover:bg-[#f2ede5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[19px]"
                              aria-hidden="true"
                            >
                              delete
                            </span>
                          </button>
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

      {/* ── Transaction Detail Side Drawer ───────────────────────────────── */}
      {inspectedTransaction && (
        <SideDrawer
          title={`Transaction #${inspectedTransaction.id}`}
          subtitle={getPointTransactionSourceLabel(inspectedTransaction.source)}
          onClose={() => setInspectedTransaction(null)}
          maxWidth={520}
        >
          <div className="p-6 flex flex-col gap-5 text-sm text-[#1d1c17]">
            <div className="flex items-center justify-between border-b border-[#e8e2d8] pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5f5e5e]">
                Source &amp; Status
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-full uppercase ${getPointTransactionSourceBadgeClasses(
                    inspectedTransaction.source,
                  )}`}
                >
                  {getPointTransactionSourceLabel(inspectedTransaction.source)}
                </span>
                <span
                  className={`px-2.5 py-1 text-[11px] font-bold rounded uppercase ${
                    isPointTransactionActive(inspectedTransaction)
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {isPointTransactionActive(inspectedTransaction)
                    ? 'Active'
                    : 'Inactive'}
                </span>
              </div>
            </div>

            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#5f5e5e]">
                Points Delta
              </span>
              <span
                className={`text-2xl font-extrabold font-mono tabular-nums ${
                  getPointTransactionPoints(inspectedTransaction) > 0
                    ? 'text-emerald-700'
                    : getPointTransactionPoints(inspectedTransaction) < 0
                    ? 'text-[#ba1a1a]'
                    : 'text-[#1d1c17]'
                }`}
              >
                {formatSignedPoints(
                  getPointTransactionPoints(inspectedTransaction),
                )}{' '}
                pts
              </span>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between gap-4 px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
                  Description
                </dt>
                <dd className="font-semibold text-[#1d1c17] text-right break-words">
                  {getPointTransactionDescription(inspectedTransaction)}
                </dd>
              </div>

              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Loyalty Customer
                </dt>
                <dd className="font-mono font-semibold text-[#1d1c17]">
                  {getPointTransactionLoyaltyCustomerId(inspectedTransaction) !==
                  null
                    ? `#${getPointTransactionLoyaltyCustomerId(
                        inspectedTransaction,
                      )}`
                    : '—'}
                </dd>
              </div>

              {getPointTransactionCustomerSummary(inspectedTransaction) && (
                <>
                  <div className="flex justify-between px-4 py-3 bg-white">
                    <dt className="font-bold text-[#5f5e5e] uppercase">
                      Current Balance
                    </dt>
                    <dd className="font-mono font-semibold text-[#1d1c17]">
                      {formatPoints(
                        getPointTransactionCustomerSummary(inspectedTransaction)
                          ?.currentPoints ??
                          getPointTransactionCustomerSummary(
                            inspectedTransaction,
                          )?.current_points,
                      )}{' '}
                      pts
                    </dd>
                  </div>
                  <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                    <dt className="font-bold text-[#5f5e5e] uppercase">
                      Lifetime Points
                    </dt>
                    <dd className="font-mono font-semibold text-[#1d1c17]">
                      {formatPoints(
                        getPointTransactionCustomerSummary(inspectedTransaction)
                          ?.lifetimePoints ??
                          getPointTransactionCustomerSummary(
                            inspectedTransaction,
                          )?.lifetime_points,
                      )}{' '}
                      pts
                    </dd>
                  </div>
                </>
              )}

              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Created At
                </dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatPointTransactionDate(
                    getPointTransactionCreatedAt(inspectedTransaction),
                  )}
                </dd>
              </div>

              <div className="flex justify-between items-center px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Order</dt>
                <dd>
                  {getPointTransactionOrderId(inspectedTransaction) !== null ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleOrderLinkClick(
                          e,
                          getPointTransactionOrderId(inspectedTransaction)!,
                          inspectedTransaction,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ae001a]/10 text-[#ae001a] hover:bg-[#ae001a] hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <span>
                        #{getPointTransactionOrderId(inspectedTransaction)}
                      </span>
                      <span
                        className="material-symbols-outlined text-[13px]"
                        aria-hidden="true"
                      >
                        open_in_new
                      </span>
                    </button>
                  ) : (
                    <span className="text-[#8a8880]">No Order Linked</span>
                  )}
                </dd>
              </div>

              <div className="flex justify-between items-center px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Payment</dt>
                <dd>
                  {getPointTransactionPaymentId(inspectedTransaction) !==
                  null ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handlePaymentLinkClick(
                          e,
                          getPointTransactionPaymentId(inspectedTransaction)!,
                          inspectedTransaction,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-800 hover:bg-sky-700 hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <span>
                        #{getPointTransactionPaymentId(inspectedTransaction)}
                      </span>
                      <span
                        className="material-symbols-outlined text-[13px]"
                        aria-hidden="true"
                      >
                        open_in_new
                      </span>
                    </button>
                  ) : (
                    <span className="text-[#8a8880]">No Payment Linked</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </SideDrawer>
      )}

      {/* ── Built-in Reference Drawer (used when parent does not override) ── */}
      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
        currency={currency}
      />

      {/* ── Soft-Delete Confirmation Modal ───────────────────────────────── */}
      {transactionToDelete && (
        <AppModal
          title="Soft-Delete Point Transaction"
          subtitle="Revert points & deactivate ledger entry"
          size="md"
          onClose={() => !isDeleting && setTransactionToDelete(null)}
          closeDisabled={isDeleting}
        >
          <div className="p-6 flex flex-col gap-4 font-['Poppins',sans-serif]">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Are you sure you want to soft-delete transaction{' '}
              <span className="font-mono font-bold">
                #{transactionToDelete.id}
              </span>{' '}
              (
              <span className="font-mono font-bold">
                {formatSignedPoints(
                  getPointTransactionPoints(transactionToDelete),
                )}{' '}
                pts
              </span>
              )? This marks the record inactive and automatically reverts the
              customer&apos;s point balance on the backend.
            </p>

            {deleteError && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8e2d8]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setTransactionToDelete(null)}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#e8e2d8] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                data-testid="confirm-delete-point-transaction-btn"
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ba1a1a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Reverting...' : 'Confirm Soft-Delete'}
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </section>
  );
};

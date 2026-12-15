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
  LoyaltyCouponStatus,
  LoyaltyCouponStatusFilter,
  type LoyaltyCoupon,
  type LoyaltyCouponsGridProps,
} from './types';
import {
  filterLoyaltyCoupons,
  formatCouponCurrency,
  formatCouponDate,
  getCouponCreatedAt,
  getCouponCustomerId,
  getCouponDiscountValue,
  getCouponExpiresAt,
  getCouponOrderId,
  getCouponRedeemedAt,
  getCouponRewardName,
  getCouponStatusBadgeClasses,
  isCouponActiveRecord,
} from './loyalty-coupons-helpers';

const COUPON_GRID_COLUMNS: ColumnOption[] = [
  { key: 'code', label: 'Code' },
  { key: 'customerId', label: 'Customer' },
  { key: 'reward', label: 'Reward' },
  { key: 'discountValue', label: 'Discount Value' },
  { key: 'status', label: 'Status' },
  { key: 'expiresAt', label: 'Expiration' },
  { key: 'redeemedAt', label: 'Redemption Date' },
  { key: 'orderId', label: 'Order' },
  { key: 'actions', label: 'Actions' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  code: true,
  customerId: true,
  reward: true,
  discountValue: true,
  status: true,
  expiresAt: true,
  redeemedAt: true,
  orderId: true,
  actions: true,
};

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const LoyaltyCouponsGrid: React.FC<LoyaltyCouponsGridProps> = ({
  coupons: propCoupons,
  dataset: propDataset,
  searchQuery = '',
  statusFilter = LoyaltyCouponStatusFilter.ALL,
  selectedRowIds,
  onSelectionChange,
  onInspectCoupon,
  onOpenOrder,
  onDeleteCoupon,
  onCouponsChange,
  onRefresh,
  currency = 'USD',
  isLoading: propIsLoading,
  title = 'LOYALTY COUPONS LEDGER',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propCoupons ?? propDataset;

  const [internalCoupons, setInternalCoupons] = useState<LoyaltyCoupon[]>(
    controlledData ?? [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');

  const [inspectedCoupon, setInspectedCoupon] = useState<LoyaltyCoupon | null>(
    null,
  );
  const [couponToDeactivate, setCouponToDeactivate] =
    useState<LoyaltyCoupon | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalCoupons(controlledData);
    }
  }, [controlledData]);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<MaybeEnvelopedList<LoyaltyCoupon>>(
        ['/loyalty-coupons'],
        'Failed to retrieve loyalty coupons.',
      );
      const list = unwrapList(response);
      setInternalCoupons(list);
      onCouponsChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty coupons. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onCouponsChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchCoupons();
    }
  }, [controlledData, fetchCoupons]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchCoupons();
    }
  };

  const filteredCoupons = useMemo(
    () => filterLoyaltyCoupons(internalCoupons, searchQuery, statusFilter),
    [internalCoupons, searchQuery, statusFilter],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredCoupons, initialPageSize);

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(() => {
    const baseCount = COUPON_GRID_COLUMNS.filter(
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

  const handleInspect = (coupon: LoyaltyCoupon) => {
    setInspectedCoupon(coupon);
    onInspectCoupon?.(coupon);
  };

  const handleOrderLinkClick = (
    e: React.MouseEvent,
    orderId: number | string,
    coupon: LoyaltyCoupon,
  ) => {
    e.stopPropagation();
    if (onOpenOrder) {
      onOpenOrder(orderId, coupon);
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.assign(
        `/restaurant-operations/pos/orders/${encodeURIComponent(String(orderId))}`,
      );
    }
  };

  const handleOpenDeactivateDialog = (
    e: React.MouseEvent,
    coupon: LoyaltyCoupon,
  ) => {
    e.stopPropagation();
    setDeactivateError(null);
    setCouponToDeactivate(coupon);
  };

  const handleConfirmDeactivate = async () => {
    if (!couponToDeactivate) return;
    setIsDeactivating(true);
    setDeactivateError(null);

    try {
      if (onDeleteCoupon) {
        await onDeleteCoupon(couponToDeactivate);
      } else {
        await apiRequest<unknown>(
          `/loyalty-coupons/${encodeURIComponent(couponToDeactivate.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: LoyaltyCouponStatus.CANCELLED }),
          },
          'Failed to deactivate loyalty coupon.',
        );
      }

      const updated = internalCoupons.map((item) =>
        item.id === couponToDeactivate.id
          ? { ...item, status: LoyaltyCouponStatus.CANCELLED }
          : item,
      );
      setInternalCoupons(updated);
      onCouponsChange?.(updated);

      if (inspectedCoupon?.id === couponToDeactivate.id) {
        setInspectedCoupon({
          ...couponToDeactivate,
          status: LoyaltyCouponStatus.CANCELLED,
        });
      }

      setCouponToDeactivate(null);
    } catch (err) {
      setDeactivateError(
        err instanceof Error
          ? err.message
          : 'Failed to deactivate loyalty coupon. Please try again.',
      );
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Code',
      'Customer ID',
      'Reward',
      'Discount Value',
      'Status',
      'Expiration',
      'Redemption Date',
      'Order ID',
    ];
    const rows = filteredCoupons.map((coupon) => [
      escapeCsvCell(coupon.id),
      escapeCsvCell(coupon.code),
      escapeCsvCell(getCouponCustomerId(coupon)),
      escapeCsvCell(getCouponRewardName(coupon)),
      escapeCsvCell(getCouponDiscountValue(coupon).toFixed(2)),
      escapeCsvCell(coupon.status),
      escapeCsvCell(formatCouponDate(getCouponExpiresAt(coupon))),
      escapeCsvCell(formatCouponDate(getCouponRedeemedAt(coupon))),
      escapeCsvCell(getCouponOrderId(coupon) ?? ''),
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `loyalty_coupons_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = () => {
    const totalDiscount = filteredCoupons.reduce(
      (sum, c) => sum + getCouponDiscountValue(c),
      0,
    );
    const summary = `Loyalty Coupons: ${filteredCoupons.length} | Total Discount Value: ${formatCouponCurrency(totalDiscount, currency)}`;
    void navigator.clipboard?.writeText(summary);
  };

  const allVisibleSelected =
    Boolean(onSelectionChange) &&
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => (selectedRowIds ?? []).includes(item.id));

  return (
    <section
      aria-label="Loyalty Coupons Data Grid"
      data-testid="loyalty-coupons-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${totalItems === 1 ? 'COUPON' : 'COUPONS'}`}
        tabs={[]}
        rightElement={
          <TableOptionsMenu
            onExportCSV={handleExportCsv}
            exportCSVLabel="Export Coupons to CSV"
            onPrint={() => window.print()}
            printLabel="Print Coupons Ledger"
            onCopySummary={handleCopySummary}
            copySummaryLabel="Copy Coupons Summary"
            onReload={handleReload}
            columns={COUPON_GRID_COLUMNS}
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
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
            {visibleColumns.code !== false && <col className="w-[13%]" />}
            {visibleColumns.customerId !== false && <col className="w-[16%]" />}
            {visibleColumns.reward !== false && <col className="w-[14%]" />}
            {visibleColumns.discountValue !== false && (
              <col className="w-[10%]" />
            )}
            {visibleColumns.status !== false && <col className="w-[10%]" />}
            {visibleColumns.expiresAt !== false && <col className="w-[10%]" />}
            {visibleColumns.redeemedAt !== false && <col className="w-[10%]" />}
            {visibleColumns.orderId !== false && <col className="w-[9%]" />}
            {visibleColumns.actions !== false && <col className="w-[8%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {onSelectionChange && (
                <th className="py-3 px-3 w-10 align-middle">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    aria-label="Select all visible loyalty coupons"
                    className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.code !== false && (
                <th className="py-3 px-3 align-middle">Code</th>
              )}
              {visibleColumns.customerId !== false && (
                <th className="py-3 px-3 align-middle">Customer</th>
              )}
              {visibleColumns.reward !== false && (
                <th className="py-3 px-3 align-middle">Reward</th>
              )}
              {visibleColumns.discountValue !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Discount Value
                </th>
              )}
              {visibleColumns.status !== false && (
                <th className="py-3 px-3 align-middle text-center">Status</th>
              )}
              {visibleColumns.expiresAt !== false && (
                <th className="py-3 px-3 align-middle">Expiration</th>
              )}
              {visibleColumns.redeemedAt !== false && (
                <th className="py-3 px-3 align-middle">Redemption Date</th>
              )}
              {visibleColumns.orderId !== false && (
                <th className="py-3 px-3 align-middle">Order</th>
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
                icon={searchQuery.trim() ? 'search_off' : 'confirmation_number'}
                title={
                  searchQuery.trim()
                    ? 'No Matching Loyalty Coupons'
                    : 'No Loyalty Coupons Issued'
                }
                description={
                  searchQuery.trim()
                    ? 'Try adjusting your coupon code search or status filter.'
                    : 'Generate promotional loyalty coupons to track discounts and POS redemptions here.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : (
              paginatedItems.map((coupon) => {
                const isSelected = (selectedRowIds ?? []).includes(coupon.id);
                const orderId = getCouponOrderId(coupon);
                const activeRecord = isCouponActiveRecord(coupon);
                const canDeactivate =
                  activeRecord && coupon.status === LoyaltyCouponStatus.ACTIVE;
                const customerId = getCouponCustomerId(coupon);

                return (
                  <tr
                    key={coupon.id}
                    onClick={() => handleInspect(coupon)}
                    data-testid={`loyalty-coupon-row-${coupon.id}`}
                    className={`transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                        : 'bg-white hover:bg-[#f8f3eb]'
                    }`}
                  >
                    {onSelectionChange && (
                      <td
                        className="py-3 px-3 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRowSelection(coupon.id)}
                          aria-label={`Select coupon ${coupon.code}`}
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                        />
                      </td>
                    )}

                    {visibleColumns.code !== false && (
                      <td className={`${cellPadding} align-middle break-words`}>
                        <span className="inline-block max-w-full break-all font-mono font-bold text-[#1d1c17] bg-[#f2ede5] border border-[#e8e2d8] px-2 py-0.5 rounded">
                          {coupon.code}
                        </span>
                      </td>
                    )}

                    {visibleColumns.customerId !== false && (
                      <td className={`${cellPadding} align-middle break-words`}>
                        <div className="flex flex-col">
                          <span className="font-bold text-[#1d1c17] break-words">
                            {coupon.loyaltyCustomer?.customer?.name ||
                              (customerId ? `Member ${customerId}` : '—')}
                          </span>
                          {coupon.loyaltyCustomer?.customer?.email && (
                            <span className="text-[11px] text-[#5f5e5e] break-all">
                              {coupon.loyaltyCustomer.customer.email}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {visibleColumns.reward !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words font-semibold`}
                      >
                        {getCouponRewardName(coupon)}
                      </td>
                    )}

                    {visibleColumns.discountValue !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-right font-mono font-bold text-[#ae001a] tabular-nums`}
                      >
                        {formatCouponCurrency(
                          getCouponDiscountValue(coupon),
                          currency,
                        )}
                      </td>
                    )}

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-center`}
                      >
                        <span
                          data-testid={`loyalty-coupon-status-${coupon.id}`}
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${getCouponStatusBadgeClasses(
                            coupon.status,
                          )}`}
                        >
                          {coupon.status}
                        </span>
                      </td>
                    )}

                    {visibleColumns.expiresAt !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-[#5f5e5e]`}
                      >
                        {formatCouponDate(getCouponExpiresAt(coupon))}
                      </td>
                    )}

                    {visibleColumns.redeemedAt !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-[#5f5e5e]`}
                      >
                        {formatCouponDate(getCouponRedeemedAt(coupon))}
                      </td>
                    )}

                    {visibleColumns.orderId !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {orderId !== null ? (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleOrderLinkClick(e, orderId, coupon)
                            }
                            data-testid={`coupon-order-link-${coupon.id}`}
                            title={`Open POS Order #${orderId}`}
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

                    {visibleColumns.actions !== false && (
                      <td
                        className={`${cellPadding} align-middle text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInspect(coupon)}
                            title="Inspect Coupon Details"
                            aria-label={`Inspect coupon ${coupon.code}`}
                            data-testid={`inspect-coupon-btn-${coupon.id}`}
                            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              visibility
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!canDeactivate}
                            onClick={(e) => handleOpenDeactivateDialog(e, coupon)}
                            title={
                              canDeactivate
                                ? 'Deactivate Coupon'
                                : 'Coupon Already Inactive'
                            }
                            aria-label={`Deactivate coupon ${coupon.code}`}
                            data-testid={`delete-coupon-btn-${coupon.id}`}
                            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              block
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

      {/* ── Coupon Detail Side Drawer ────────────────────────────────────── */}
      {inspectedCoupon && (
        <SideDrawer
          title={inspectedCoupon.code}
          subtitle={getCouponRewardName(inspectedCoupon)}
          onClose={() => setInspectedCoupon(null)}
          maxWidth={520}
        >
          <div className="p-6 flex flex-col gap-5 text-sm text-[#1d1c17]">
            <div className="flex items-center justify-between border-b border-[#e8e2d8] pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5f5e5e]">
                Coupon Status
              </span>
              <span
                className={`px-2.5 py-1 text-[11px] font-bold rounded uppercase ${getCouponStatusBadgeClasses(
                  inspectedCoupon.status,
                )}`}
              >
                {inspectedCoupon.status}
              </span>
            </div>

            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#5f5e5e]">
                Discount Value
              </span>
              <span className="text-2xl font-extrabold font-mono text-[#ae001a]">
                {formatCouponCurrency(
                  getCouponDiscountValue(inspectedCoupon),
                  currency,
                )}
              </span>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Customer</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {inspectedCoupon.loyaltyCustomer?.customer?.name ||
                    (getCouponCustomerId(inspectedCoupon)
                      ? `Member ${getCouponCustomerId(inspectedCoupon)}`
                      : '—')}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Reward</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {getCouponRewardName(inspectedCoupon)}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Created</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatCouponDate(getCouponCreatedAt(inspectedCoupon))}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Expiration</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatCouponDate(getCouponExpiresAt(inspectedCoupon))}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Redemption Date
                </dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatCouponDate(getCouponRedeemedAt(inspectedCoupon))}
                </dd>
              </div>
              <div className="flex justify-between items-center px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">POS Order</dt>
                <dd>
                  {getCouponOrderId(inspectedCoupon) !== null ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleOrderLinkClick(
                          e,
                          getCouponOrderId(inspectedCoupon)!,
                          inspectedCoupon,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ae001a]/10 text-[#ae001a] hover:bg-[#ae001a] hover:text-white font-mono font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      <span>#{getCouponOrderId(inspectedCoupon)}</span>
                      <span
                        className="material-symbols-outlined text-[13px]"
                        aria-hidden="true"
                      >
                        open_in_new
                      </span>
                    </button>
                  ) : (
                    <span className="text-[#8a8880]">Not Redeemed</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </SideDrawer>
      )}

      {/* ── Soft-Delete Confirmation Modal ───────────────────────────────── */}
      {couponToDeactivate && (
        <AppModal
          title="Deactivate Loyalty Coupon"
          subtitle="Cancel coupon confirmation"
          size="md"
          onClose={() => !isDeactivating && setCouponToDeactivate(null)}
          closeDisabled={isDeactivating}
        >
          <div className="p-6 flex flex-col gap-4 font-['Poppins',sans-serif]">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Are you sure you want to deactivate coupon{' '}
              <span className="font-mono font-bold">
                {couponToDeactivate.code}
              </span>
              ? This sets its status to{' '}
              <code className="text-xs bg-[#f2ede5] px-1.5 py-0.5 rounded font-mono">
                CANCELLED
              </code>{' '}
              so it can no longer be redeemed while remaining visible in the ledger.
            </p>

            {deactivateError && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold">
                {deactivateError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8e2d8]">
              <button
                type="button"
                disabled={isDeactivating}
                onClick={() => setCouponToDeactivate(null)}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#e8e2d8] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeactivating}
                onClick={() => void handleConfirmDeactivate()}
                data-testid="confirm-deactivate-coupon-btn"
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ba1a1a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeactivating ? 'Deactivating...' : 'Confirm Deactivate'}
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </section>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { ModuleNavHubBar } from '@/platform/merchant-frame/layout/ModuleNavHubBar';
import { navHubById } from '@/platform/navigation/module-nav-hubs';
import {
  createOrderDiscount,
  deleteOrderDiscount,
  listOrderDiscounts,
  loadOrderDiscountCatalogs,
  syncOrderDiscountTotals,
  updateOrderDiscount,
} from '@/modules/restaurant-operations/pos/api/order-discounts';
import {
  buildOrderDiscountLookupMaps,
  calculateOrderDiscountsSummary,
  cascadeRemoveDiscountsForOrder,
  DISCOUNT_TYPE_BADGE_CLASSES,
  DISCOUNT_TYPE_FILTER_OPTIONS,
  DISCOUNT_TYPE_LABELS,
  filterOrderDiscountsLocally,
  formatDiscountOrderLabel,
  formatDiscountValue,
  hydrateOrderDiscountRelations,
  recalculateOrderAfterDiscount,
  sumOrderDiscounts,
} from '@/modules/restaurant-operations/pos/lib/order-discounts-format';
import { ORDER_DELETED_EVENT } from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import type {
  CreateOrderDiscountPayload,
  OrderDiscountCatalogOptions,
  OrderDiscountOrderRef,
  OrderDiscountsPaginationMeta,
  OrderDiscountType,
  PosOrderDiscount,
  UpdateOrderDiscountPayload,
} from '@/modules/restaurant-operations/pos/types/order-discounts';
import { OrderDiscountFormModal } from '@/modules/restaurant-operations/pos/views/OrderDiscountFormModal';
import { PosQuickLaunch } from '@/modules/restaurant-operations/pos/views/PosQuickLaunch';

export interface OrderDiscountsViewProps {
  onNavigate?: (view: string) => void;
  initialOrderId?: number;
  currency?: string;
  /**
   * MerchantFrame already renders the persistent bottom `ModuleNavHubBar` for all POS screens.
   * Set `showNavHub={true}` only when rendering `OrderDiscountsView` standalone outside MerchantFrame.
   */
  showNavHub?: boolean;
}

const PAGE_SIZE = 20;
const POS_HUB_ID = 'pos-hub';
const POS_HUB_LABEL = 'POS COMMAND HUB';

const EMPTY_CATALOG: OrderDiscountCatalogOptions = {
  orders: [],
  promoCodes: [],
};

export const OrderDiscountsView: React.FC<OrderDiscountsViewProps> = ({
  onNavigate,
  initialOrderId,
  currency = 'USD',
  showNavHub = false,
}) => {
  const [discounts, setDiscounts] = useState<PosOrderDiscount[]>([]);
  const [pagination, setPagination] = useState<OrderDiscountsPaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [catalog, setCatalog] = useState<OrderDiscountCatalogOptions>(EMPTY_CATALOG);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [orderFilter, setOrderFilter] = useState<string>(
    initialOrderId ? String(initialOrderId) : '',
  );
  const [typeFilter, setTypeFilter] = useState<'' | OrderDiscountType>('');
  const [pageNumber, setPageNumber] = useState<number>(1);

  // Modals & mutations
  const [formModal, setFormModal] = useState<{ open: boolean; record: PosOrderDiscount | null }>({
    open: false,
    record: null,
  });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<PosOrderDiscount | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const requestSeq = useRef(0);

  const lookups = useMemo(() => buildOrderDiscountLookupMaps(catalog), [catalog]);
  const lookupsRef = useRef(lookups);
  useEffect(() => {
    lookupsRef.current = lookups;
  }, [lookups]);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Hydrate active orders and promo coupon presets
  useEffect(() => {
    let cancelled = false;
    loadOrderDiscountCatalogs()
      .then((loaded) => {
        if (cancelled) return;
        setCatalog(loaded);
        const maps = buildOrderDiscountLookupMaps(loaded);
        setDiscounts((prev) => hydrateOrderDiscountRelations(prev, maps));
      })
      .catch(() => {
        // Non-fatal: rows still render inline order details
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reactive CASCADE delete listener when a parent Order is deleted
  useEffect(() => {
    const handleOrderDeleted = (event: Event) => {
      const detail = (event as CustomEvent<{ orderId?: number }>).detail;
      const deletedId = Number(detail?.orderId);
      if (!Number.isInteger(deletedId) || deletedId <= 0) return;

      setDiscounts((prev) => cascadeRemoveDiscountsForOrder(prev, deletedId));
      setCatalog((prev) => ({
        ...prev,
        orders: prev.orders.filter((o) => o.id !== deletedId),
      }));
    };

    window.addEventListener(ORDER_DELETED_EVENT, handleOrderDeleted);
    return () => window.removeEventListener(ORDER_DELETED_EVENT, handleOrderDeleted);
  }, []);

  const fetchDiscounts = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const parsedOrderId = Number(orderFilter);
      const result = await listOrderDiscounts(
        {
          page: pageNumber,
          limit: PAGE_SIZE,
          orderId:
            Number.isInteger(parsedOrderId) && parsedOrderId > 0 ? parsedOrderId : undefined,
          discountType: typeFilter,
        },
        lookupsRef.current,
      );
      if (seq !== requestSeq.current) return;
      setDiscounts(result.data);
      setPagination(result.paginationMeta);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load order discounts. Please check if the backend is running.',
      );
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [pageNumber, orderFilter, typeFilter]);

  useEffect(() => {
    void fetchDiscounts();
  }, [fetchDiscounts]);

  /** Updates cached order financials locally & persists `discount_total`/`total` on `/orders/:id`. */
  const applyOrderFinancialRecalculation = useCallback(
    async (targetOrderId: number, nextDiscountTotal: number): Promise<OrderDiscountOrderRef | null> => {
      const orderRef =
        lookupsRef.current.orders?.get(targetOrderId) ??
        discounts.find((d) => d.orderId === targetOrderId)?.order ??
        null;
      if (!orderRef) return null;

      const recalculated = recalculateOrderAfterDiscount(orderRef, nextDiscountTotal);

      // Persist recalculated discount_total & final total on parent Order entity
      try {
        await syncOrderDiscountTotals(targetOrderId, {
          discountTotal: recalculated.discountTotal,
          total: recalculated.total,
          balanceDue: recalculated.balanceDue,
        });
      } catch {
        // Non-fatal if backend already recalculated inside the discount mutation endpoint
      }

      // Immediately reflect recalculated order totals in catalog & visible rows
      setCatalog((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === targetOrderId ? recalculated : o)),
      }));
      setDiscounts((prev) =>
        prev.map((d) => (d.orderId === targetOrderId ? { ...d, order: recalculated } : d)),
      );

      return recalculated;
    },
    [discounts],
  );

  const visibleDiscounts = useMemo(
    () =>
      filterOrderDiscountsLocally(discounts, {
        search: searchQuery,
        orderId: orderFilter,
        discountType: typeFilter,
      }),
    [discounts, searchQuery, orderFilter, typeFilter],
  );

  const summary = useMemo(
    () => calculateOrderDiscountsSummary(visibleDiscounts),
    [visibleDiscounts],
  );

  const hasActiveFilter = Boolean(searchQuery.trim() || orderFilter || typeFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setOrderFilter('');
    setTypeFilter('');
    setPageNumber(1);
  };

  // Apply discount & immediately recalculate order discount_total and final total
  const handleCreateSubmit = async (payload: CreateOrderDiscountPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createOrderDiscount(payload, lookupsRef.current);
      const nextDiscounts = [created, ...discounts];
      const nextDiscountTotal = sumOrderDiscounts(nextDiscounts, created.orderId);
      const updatedOrder = await applyOrderFinancialRecalculation(
        created.orderId,
        nextDiscountTotal,
      );
      setDiscounts((prev) => [
        updatedOrder ? { ...created, order: updatedOrder } : created,
        ...prev.map((d) =>
          updatedOrder && d.orderId === created.orderId ? { ...d, order: updatedOrder } : d,
        ),
      ]);
      setFormModal({ open: false, record: null });
      showToast(
        `Applied ${created.name} (−${formatCurrency(created.amount, currency)}) to Order ${formatDiscountOrderLabel(created)}${
          updatedOrder ? ` · New Total: ${formatCurrency(updatedOrder.total, currency)}` : ''
        }.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to apply discount.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Edit discount & immediately recalculate parent order(s)
  const handleUpdateSubmit = async (id: number, payload: UpdateOrderDiscountPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const existing = discounts.find((d) => d.id === id);
      const updated = await updateOrderDiscount(id, payload, lookupsRef.current);
      const nextList = discounts.map((d) => (d.id === id ? updated : d));

      const affectedOrderIds = new Set<number>([updated.orderId]);
      if (existing && existing.orderId !== updated.orderId) {
        affectedOrderIds.add(existing.orderId);
      }

      let primaryOrder: OrderDiscountOrderRef | null = null;
      for (const oid of affectedOrderIds) {
        const nextTotal = sumOrderDiscounts(nextList, oid);
        const rec = await applyOrderFinancialRecalculation(oid, nextTotal);
        if (oid === updated.orderId) primaryOrder = rec;
      }

      setDiscounts((prev) =>
        prev.map((d) => {
          const base = d.id === id ? updated : d;
          if (primaryOrder && base.orderId === primaryOrder.id) {
            return { ...base, order: primaryOrder };
          }
          return base;
        }),
      );
      setFormModal({ open: false, record: null });
      showToast(
        `Updated discount "${updated.name}" (−${formatCurrency(updated.amount, currency)})${
          primaryOrder ? ` · Order Total: ${formatCurrency(primaryOrder.total, currency)}` : ''
        }.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update discount.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Remove discount & immediately recalculate parent order's discount_total and final total
  const handleConfirmDelete = async () => {
    if (!deletingRecord) return;
    setDeleteSubmitting(true);
    try {
      const target = deletingRecord;
      await deleteOrderDiscount(target.id);

      const remaining = discounts.filter((d) => d.id !== target.id);
      const nextDiscountTotal = sumOrderDiscounts(remaining, target.orderId);
      const updatedOrder = await applyOrderFinancialRecalculation(
        target.orderId,
        nextDiscountTotal,
      );

      setDiscounts(
        remaining.map((d) =>
          updatedOrder && d.orderId === target.orderId ? { ...d, order: updatedOrder } : d,
        ),
      );
      setDeletingRecord(null);
      showToast(
        `Removed discount "${target.name}" from Order ${formatDiscountOrderLabel(target)}${
          updatedOrder ? ` · Updated Total: ${formatCurrency(updatedOrder.total, currency)}` : ''
        }.`,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove discount.',
        'error',
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Preview of order totals after removing deletingRecord
  const deletePreviewOrder = useMemo(() => {
    if (!deletingRecord?.order) return null;
    const remainingTotal = sumOrderDiscounts(
      discounts,
      deletingRecord.orderId,
      deletingRecord.id,
    );
    return recalculateOrderAfterDiscount(deletingRecord.order, remainingTotal);
  }, [deletingRecord, discounts]);

  const posHub = useMemo(() => navHubById(POS_HUB_ID), []);
  const activeFilterOrderId =
    orderFilter && Number.isInteger(Number(orderFilter)) ? Number(orderFilter) : undefined;

  const isTrueEmpty = !loading && !loadError && discounts.length === 0 && !hasActiveFilter;
  const isFilteredEmpty =
    !loading && !loadError && visibleDiscounts.length === 0 && hasActiveFilter;

  if (loadError && discounts.length === 0) {
    return (
      <div className="flex flex-col gap-6 animate-fade-in font-poppins">
        <div className="border border-red-300 bg-red-50 p-8 text-center rounded-xl" role="alert">
          <span
            className="material-symbols-outlined text-[#ae001a] text-4xl"
            aria-hidden="true"
          >
            error
          </span>
          <p className="mt-3 text-red-800 font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={() => void fetchDiscounts()}
            className="mt-4 px-5 py-2.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
        <PosQuickLaunch activeModule="order-discounts" onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="order-discounts-view"
    >
      {/* ── Secondary Header: ORDER DISCOUNTS & PROMOTIONS, Breadcrumbs & KPIs ── */}
      <header
        data-testid="order-discounts-secondary-header"
        className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden w-full"
      >
        <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#e8e2d8]">
          <div className="min-w-0 flex-1">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(POS_HUB_ID)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 -ml-1 mb-2.5 rounded text-[10.5px] font-bold uppercase tracking-widest text-[#ae001a] hover:bg-[#ae001a] hover:text-white transition-colors duration-200 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_back
                </span>
                {POS_HUB_LABEL}
              </button>
            )}

            <nav
              aria-label="Order discounts breadcrumbs"
              data-testid="order-discounts-breadcrumbs"
              className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]"
            >
              <span>Restaurant Operations</span>
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              {onNavigate ? (
                <button
                  type="button"
                  onClick={() => onNavigate(POS_HUB_ID)}
                  className="hover:text-[#ae001a] transition-colors cursor-pointer"
                >
                  Point of Sale
                </button>
              ) : (
                <span>Point of Sale</span>
              )}
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              <span className="text-[#ae001a] font-black" aria-current="page">
                Order Discounts &amp; Promotions
              </span>
            </nav>

            <div className="flex items-center gap-3 mt-2">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  sell
                </span>
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="order-discounts-header-title"
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                >
                  ORDER DISCOUNTS &amp; PROMOTIONS
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5 max-w-3xl leading-relaxed">
                  Apply, audit, and remove promotional codes, percentage reductions, and fixed bill
                  discounts with instant subtotal cap validation and live order net total
                  recalculation.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('loyalty-coupons')}
                className={`${SECONDARY_BUTTON} rounded flex items-center gap-1.5 cursor-pointer`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  confirmation_number
                </span>
                Loyalty Coupons
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchDiscounts()}
              disabled={loading}
              aria-label="Refresh order discounts"
              className={`${SECONDARY_BUTTON} rounded flex items-center gap-1.5 cursor-pointer`}
            >
              <span
                className={`material-symbols-outlined text-base ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              Refresh
            </button>
          </div>
        </div>

        {/* Promotional KPI Summary Strip */}
        <section
          aria-label="Order discounts summary"
          data-testid="order-discounts-kpi-strip"
          className="px-5 sm:px-6 py-4 grid grid-cols-2 xl:grid-cols-4 gap-3 bg-[#fef9f1]/60"
        >
          <div
            data-testid="kpi-active-discounts"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-[#ae001a] p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Active Discounts
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                sell
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && discounts.length === 0 ? '…' : summary.totalDiscountsCount}
            </div>
            <div className="text-[10.5px] text-zinc-400">Applied bill reductions</div>
          </div>

          <div
            data-testid="kpi-discounted-orders"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-purple-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Discounted Orders
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                receipt
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && discounts.length === 0 ? '…' : summary.discountedOrdersCount}
            </div>
            <div className="text-[10.5px] text-zinc-400">Synced to orders.discount_total</div>
          </div>

          <div
            data-testid="kpi-total-savings"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-emerald-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Total Savings Applied
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                savings
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-300">
              {loading && discounts.length === 0
                ? '…'
                : `−${formatCurrency(summary.totalSavingsAmount, currency)}`}
            </div>
            <div className="text-[10.5px] text-zinc-400">Capped at order subtotals</div>
          </div>

          <div
            data-testid="kpi-average-discount"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-amber-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Avg Discount Rate
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                percent
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-amber-300">
              {loading && discounts.length === 0
                ? '…'
                : `${summary.averageDiscountPct.toFixed(2)}%`}
            </div>
            <div className="text-[10.5px] text-zinc-400">Relative to order subtotal</div>
          </div>
        </section>
      </header>

      {/* ── Filter & Search Bar ── */}
      <section
        aria-label="Order discounts filters"
        data-testid="order-discounts-filter-bar"
        className="bg-white border border-[#e8e2d8] p-4 sm:p-5 rounded-xl shadow-sm flex flex-wrap items-center gap-3"
      >
        <div className="relative flex-1 min-w-[220px]">
          <span
            className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[20px]"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by promo code, discount name, reason, or order #..."
            aria-label="Search order discounts"
            data-testid="order-discounts-search-input"
            className="w-full pl-11 pr-4 py-2 bg-[#fef9f1] rounded border border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] outline-none text-sm transition-all"
          />
        </div>

        <select
          value={orderFilter}
          onChange={(e) => {
            setOrderFilter(e.target.value);
            setPageNumber(1);
          }}
          aria-label="Filter by parent order"
          data-testid="order-discounts-order-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Orders</option>
          {catalog.orders.map((o) => (
            <option key={o.id} value={String(o.id)}>
              Order #{o.orderNumber} (ID {o.id})
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as '' | OrderDiscountType);
            setPageNumber(1);
          }}
          aria-label="Filter by discount type"
          data-testid="order-discounts-type-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          {DISCOUNT_TYPE_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={clearFilters}
            className={`${SECONDARY_BUTTON} rounded cursor-pointer`}
          >
            Clear Filters
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setFormModal({ open: true, record: null });
          }}
          data-testid="apply-discount-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          APPLY DISCOUNT
        </button>
      </section>

      {/* ── Data Body Grid ── */}
      {isTrueEmpty ? (
        <div
          data-testid="order-discounts-empty-state"
          className="bg-white border border-[#e8e2d8] p-14 flex flex-col items-center text-center rounded-xl shadow-sm"
        >
          <span
            className="material-symbols-outlined text-[#ae001a] text-6xl"
            aria-hidden="true"
          >
            sell
          </span>
          <h2 className="mt-4 text-base font-bold text-[#1d1c17]">
            No promotional discounts applied yet
          </h2>
          <p className="text-[#5f5e5e] mt-1.5 max-w-md text-sm leading-relaxed">
            Apply a percentage discount, fixed deduction, or promo code to an active order and
            automatically recalculate its net total.
          </p>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setFormModal({ open: true, record: null });
            }}
            className={`mt-6 ${PRIMARY_BUTTON} rounded cursor-pointer`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            APPLY DISCOUNT
          </button>
        </div>
      ) : (
        <section
          aria-label="Order discounts data grid"
          data-testid="order-discounts-data-grid"
          className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm"
        >
          <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-white uppercase tracking-widest">
                ACTIVE ORDER DISCOUNTS LEDGER
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
                {loading
                  ? '…'
                  : `${visibleDiscounts.length} ${
                      visibleDiscounts.length === 1 ? 'discount' : 'discounts'
                    }`}
              </span>
            </div>
            <span className="text-white/70 text-xs tabular-nums">
              Total Savings: −{formatCurrency(summary.totalSavingsAmount, currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={TH_CLASS}>Discount / Promo</th>
                  <th className={TH_CLASS}>Parent Order</th>
                  <th className={TH_CLASS}>Type &amp; Value</th>
                  <th className={`${TH_CLASS} text-right`}>Deduction</th>
                  <th className={`${TH_CLASS} text-right`}>Order Net Total</th>
                  <th className={`${TH_CLASS} text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8]">
                {loading && discounts.length === 0 ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      {[36, 36, 26, 20, 24, 18].map((w, idx) => (
                        <td key={idx} className="px-4 py-4">
                          <div
                            className="h-4 bg-[#ece8e0] rounded animate-pulse"
                            style={{ width: `${w * 3}px` }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : isFilteredEmpty ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <div
                        className="flex flex-col items-center gap-3"
                        data-testid="order-discounts-filtered-empty-state"
                      >
                        <span
                          className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <p className="text-sm text-[#5f5e5e]">
                          No discounts match your active search or filter criteria.
                        </p>
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer"
                        >
                          Clear filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleDiscounts.map((record) => {
                    const orderLabel = formatDiscountOrderLabel(record);
                    const pctOfSubtotal =
                      record.order && record.order.subtotal > 0
                        ? ((record.amount / record.order.subtotal) * 100).toFixed(1)
                        : null;

                    return (
                      <tr
                        key={record.id}
                        data-testid={`order-discount-row-${record.id}`}
                        className="hover:bg-[#f8f3eb] transition-colors"
                      >
                        {/* Column 1: Discount / Promo */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#1d1c17]">{record.name}</span>
                            {record.promoCode && (
                              <span className="text-[10px] font-bold font-mono uppercase px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 border border-purple-200">
                                {record.promoCode}
                              </span>
                            )}
                          </div>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            Discount #{record.id}
                            {record.reason ? ` · ${record.reason}` : ''}
                          </span>
                        </td>

                        {/* Column 2: Parent Order */}
                        <td className="px-4 py-3.5 align-middle">
                          <button
                            type="button"
                            onClick={() => setOrderFilter(String(record.orderId))}
                            className="font-bold text-[#ae001a] hover:underline cursor-pointer"
                            title={`Filter discounts for Order ${orderLabel}`}
                          >
                            Order {orderLabel}
                          </button>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            Order ID #{record.orderId}
                            {record.order
                              ? ` · Sub ${formatCurrency(record.order.subtotal, currency)}`
                              : ''}
                          </span>
                        </td>

                        {/* Column 3: Type & Value */}
                        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                          <span
                            className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded ${DISCOUNT_TYPE_BADGE_CLASSES[record.discountType]}`}
                          >
                            {DISCOUNT_TYPE_LABELS[record.discountType]}
                          </span>
                          <span className="block text-xs font-semibold text-[#1d1c17] mt-1 tabular-nums">
                            {formatDiscountValue(record, currency)}
                          </span>
                        </td>

                        {/* Column 4: Deduction Amount */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`order-discount-amount-${record.id}`}
                            className="block font-bold text-emerald-700 tabular-nums"
                          >
                            −{formatCurrency(record.amount, currency)}
                          </span>
                          {pctOfSubtotal && (
                            <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                              {pctOfSubtotal}% of subtotal
                            </span>
                          )}
                        </td>

                        {/* Column 5: Recalculated Order Net Total */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`order-discount-net-total-${record.id}`}
                            className="block font-black text-[#1d1c17] tabular-nums"
                          >
                            {record.order ? formatCurrency(record.order.total, currency) : '—'}
                          </span>
                          {record.order && (
                            <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                              Disc Total −{formatCurrency(record.order.discountTotal, currency)}
                            </span>
                          )}
                        </td>

                        {/* Column 6: Actions */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setFormModal({ open: true, record });
                              }}
                              aria-label={`Edit discount ${record.id}`}
                              title="Edit discount"
                              className={`${ICON_BUTTON} cursor-pointer`}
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
                              onClick={() => setDeletingRecord(record)}
                              aria-label={`Delete discount ${record.id}`}
                              title="Remove discount"
                              className={`${ICON_BUTTON} cursor-pointer`}
                            >
                              <span
                                className="material-symbols-outlined text-[20px]"
                                aria-hidden="true"
                              >
                                delete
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

          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-[#e8e2d8] flex items-center justify-between text-sm">
              <span className="text-[#5f5e5e]">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} discounts)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  disabled={pagination.page <= 1 || loading}
                  className={`${SECONDARY_BUTTON} rounded cursor-pointer`}
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPageNumber((p) => Math.min(pagination.totalPages, p + 1))}
                  disabled={pagination.page >= pagination.totalPages || loading}
                  className={`${SECONDARY_BUTTON} rounded cursor-pointer`}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Bottom-Anchored Quick Launch Bar ── */}
      <PosQuickLaunch activeModule="order-discounts" onNavigate={onNavigate} />

      {/* ── Optional Standalone Bottom NavHub ── */}
      {showNavHub && posHub && (
        <ModuleNavHubBar
          hub={posHub}
          currentFeatureId="order-discounts"
          onNavigate={(featureId) => onNavigate?.(featureId)}
        />
      )}

      {/* ── Apply / Edit Discount Modal ── */}
      {formModal.open && (
        <OrderDiscountFormModal
          record={formModal.record}
          catalog={catalog}
          existingDiscounts={discounts}
          defaultOrderId={activeFilterOrderId}
          currency={currency}
          submitting={formSubmitting}
          error={formError}
          onCancel={() => {
            if (!formSubmitting) {
              setFormModal({ open: false, record: null });
              setFormError(null);
            }
          }}
          onSubmitCreate={(payload) => void handleCreateSubmit(payload)}
          onSubmitUpdate={(id, payload) => void handleUpdateSubmit(id, payload)}
        />
      )}

      {/* ── Delete Confirmation Dialog (with live restored total preview) ── */}
      {deletingRecord && (
        <AppModal
          title={`Remove Discount #${deletingRecord.id}`}
          subtitle="CONFIRM DISCOUNT REMOVAL"
          onClose={() => {
            if (!deleteSubmitting) setDeletingRecord(null);
          }}
          closeDisabled={deleteSubmitting}
          size="md"
        >
          <div className="p-6 space-y-5 text-left">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Remove <strong>{deletingRecord.name}</strong> (−
              <strong>{formatCurrency(deletingRecord.amount, currency)}</strong>) from{' '}
              <strong>Order {formatDiscountOrderLabel(deletingRecord)}</strong>?
            </p>
            {deletePreviewOrder && (
              <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#5f5e5e]">Updated order discount_total:</span>
                  <span className="font-bold text-[#1d1c17] tabular-nums">
                    −{formatCurrency(deletePreviewOrder.discountTotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5f5e5e]">Recalculated order total:</span>
                  <span className="font-black text-[#ae001a] tabular-nums">
                    {formatCurrency(deletePreviewOrder.total, currency)}
                  </span>
                </div>
              </div>
            )}
            <ModalFormFooter
              onCancel={() => setDeletingRecord(null)}
              submitLabel={deleteSubmitting ? 'Removing…' : 'Remove Discount'}
              submitType="button"
              onSubmit={() => void handleConfirmDelete()}
              isSubmitting={deleteSubmitting}
              destructive
            />
          </div>
        </AppModal>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default OrderDiscountsView;

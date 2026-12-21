import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { ModuleNavHubBar } from '@/platform/merchant-frame/layout/ModuleNavHubBar';
import { navHubById } from '@/platform/navigation/module-nav-hubs';
import { getCurrentMerchantId } from '@/modules/platform-saas/users/api/users';
import {
  createOrder,
  deleteOrder,
  listOrders,
  loadOrderRelations,
  updateOrder,
} from '@/modules/restaurant-operations/pos/api/orders';
import {
  buildRelationLookupMaps,
  calculateOrdersSummary,
  filterOrdersLocally,
  formatCurrency,
  formatOrderNumber,
  hydrateOrderRelations,
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_FILTER_OPTIONS,
  ORDER_STATUS_LABELS,
  ORDER_TYPE_BADGE_CLASSES,
  ORDER_TYPE_FILTER_OPTIONS,
  ORDER_TYPE_ICONS,
  ORDER_TYPE_LABELS,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import { ORDER_DELETED_EVENT } from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  splitDateTime,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import type {
  CreateOrderPayload,
  OrderBusinessStatus,
  OrderRelationOptions,
  OrdersPaginationMeta,
  OrderType,
  PosOrder,
  UpdateOrderPayload,
} from '@/modules/restaurant-operations/pos/types/orders';
import { OrderDetailDrawer } from '@/modules/restaurant-operations/pos/views/OrderDetailDrawer';
import { OrderFormModal } from '@/modules/restaurant-operations/pos/views/OrderFormModal';
import { PosQuickLaunch } from '@/modules/restaurant-operations/pos/views/PosQuickLaunch';

export interface OrdersManagementViewProps {
  onNavigate?: (view: string) => void;
  merchantId?: number;
  currency?: string;
  /**
   * MerchantFrame already renders the persistent bottom `ModuleNavHubBar` for all POS screens.
   * Set `showNavHub={true}` only when rendering `OrdersManagementView` standalone outside MerchantFrame.
   */
  showNavHub?: boolean;
}

const PAGE_SIZE = 20;

const EMPTY_RELATIONS: OrderRelationOptions = {
  merchants: [],
  tables: [],
  collaborators: [],
  customers: [],
  cashShifts: [],
};

const POS_HUB_ID = 'pos-hub';
const POS_HUB_LABEL = 'POS COMMAND HUB';

export const OrdersManagementView: React.FC<OrdersManagementViewProps> = ({
  onNavigate,
  merchantId: propMerchantId,
  currency = 'USD',
  showNavHub = false,
}) => {
  const activeMerchantId = propMerchantId ?? getCurrentMerchantId() ?? 1;

  // Data state
  const [orders, setOrders] = useState<PosOrder[]>([]);
  const [pagination, setPagination] = useState<OrdersPaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [relations, setRelations] = useState<OrderRelationOptions>(EMPTY_RELATIONS);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'' | OrderBusinessStatus>('');
  const [typeFilter, setTypeFilter] = useState<'' | OrderType>('');
  const [pageNumber, setPageNumber] = useState<number>(1);

  // Modals, drawers & mutation states
  const [formModal, setFormModal] = useState<{ open: boolean; order: PosOrder | null }>({
    open: false,
    order: null,
  });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailOrder, setDetailOrder] = useState<PosOrder | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  const [deletingOrder, setDeletingOrder] = useState<PosOrder | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const requestSeq = useRef(0);

  const lookups = useMemo(() => buildRelationLookupMaps(relations), [relations]);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Load relational lookups once per merchant context
  useEffect(() => {
    let cancelled = false;
    loadOrderRelations(activeMerchantId)
      .then((loaded) => {
        if (cancelled) return;
        setRelations(loaded);
        const maps = buildRelationLookupMaps(loaded);
        setOrders((prev) => hydrateOrderRelations(prev, maps));
      })
      .catch(() => {
        // Non-fatal: individual order rows still display inline relation names/IDs
      });
    return () => {
      cancelled = true;
    };
  }, [activeMerchantId]);

  const fetchOrders = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listOrders(
        {
          page: pageNumber,
          limit: PAGE_SIZE,
          status: 'active',
          type: typeFilter,
          businessStatus: statusFilter,
          sortBy: 'createdAt',
          sortOrder: 'DESC',
        },
        lookups,
      );
      if (seq !== requestSeq.current) return;
      setOrders(result.data);
      setPagination(result.paginationMeta);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load orders. Please check if the backend is running.',
      );
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [pageNumber, typeFilter, statusFilter, lookups]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  // Apply real-time search + status/type filtering locally as well (covers backends that ignore businessStatus query params)
  const visibleOrders = useMemo(
    () =>
      filterOrdersLocally(orders, {
        search: searchQuery,
        status: statusFilter,
        type: typeFilter,
      }),
    [orders, searchQuery, statusFilter, typeFilter],
  );

  const summary = useMemo(() => calculateOrdersSummary(visibleOrders), [visibleOrders]);

  const hasActiveFilter = Boolean(searchQuery.trim() || statusFilter || typeFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setTypeFilter('');
    setPageNumber(1);
  };

  // Create order
  const handleCreateSubmit = async (payload: CreateOrderPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createOrder(payload, lookups);
      setFormModal({ open: false, order: null });
      showToast(`Order ${formatOrderNumber(created)} created successfully.`);
      await fetchOrders();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create order.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Edit order
  const handleUpdateSubmit = async (id: number, payload: UpdateOrderPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const updated = await updateOrder(id, payload, lookups);
      setFormModal({ open: false, order: null });
      if (detailOrder?.id === id) setDetailOrder(updated);
      showToast(`Order ${formatOrderNumber(updated)} updated successfully.`);
      await fetchOrders();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Real-time status lifecycle mutation
  const handleQuickStatusChange = async (order: PosOrder, nextStatus: OrderBusinessStatus) => {
    if (order.status === nextStatus) return;
    setUpdatingStatusId(order.id);
    try {
      const updated = await updateOrder(
        order.id,
        {
          businessStatus: nextStatus,
          ...(nextStatus === 'paid'
            ? { paidTotal: order.total, balanceDue: 0 }
            : {}),
        },
        lookups,
      );
      setOrders((prev) => prev.map((row) => (row.id === order.id ? updated : row)));
      if (detailOrder?.id === order.id) setDetailOrder(updated);
      showToast(
        `Order ${formatOrderNumber(updated)} marked as ${ORDER_STATUS_LABELS[updated.status]}.`,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update order status.',
        'error',
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Delete order
  const handleConfirmDelete = async () => {
    if (!deletingOrder) return;
    setDeleteSubmitting(true);
    try {
      const deletedOrderId = deletingOrder.id;
      const label = formatOrderNumber(deletingOrder);
      await deleteOrder(deletedOrderId);
      window.dispatchEvent(
        new CustomEvent(ORDER_DELETED_EVENT, { detail: { orderId: deletedOrderId } }),
      );
      if (detailOrder?.id === deletedOrderId) setDetailOrder(null);
      setDeletingOrder(null);
      showToast(`Order ${label} deleted successfully.`);
      await fetchOrders();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete order.',
        'error',
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const posHub = useMemo(() => navHubById(POS_HUB_ID), []);

  const isTrueEmpty = !loading && !loadError && orders.length === 0 && !hasActiveFilter;
  const isFilteredEmpty = !loading && !loadError && visibleOrders.length === 0 && hasActiveFilter;

  if (loadError && orders.length === 0) {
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
            onClick={() => void fetchOrders()}
            className="mt-4 px-5 py-2.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
        <PosQuickLaunch activeModule="orders" onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="orders-management-view"
    >
      {/* ── Secondary Header: Breadcrumbs, Title, Subtitle & Live Financial KPIs ── */}
      <header
        data-testid="orders-secondary-header"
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

            {/* Breadcrumbs */}
            <nav
              aria-label="Orders breadcrumbs"
              data-testid="orders-breadcrumbs"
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
                Orders Management
              </span>
            </nav>

            {/* Title & Subtitle */}
            <div className="flex items-center gap-3 mt-2">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  receipt_long
                </span>
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="orders-header-title"
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                >
                  ORDERS MANAGEMENT
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5 max-w-3xl leading-relaxed">
                  Monitor active dine-in tables, takeaway, and delivery checks in real time. Filter by
                  business status, track financial totals and balances due, and govern order lifecycles
                  across merchants, staff, and cash shifts.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={() => void fetchOrders()}
              disabled={loading}
              aria-label="Refresh orders"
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

        {/* Real-Time KPI Summary Strip */}
        <section
          aria-label="Orders financial summary"
          data-testid="orders-kpi-strip"
          className="px-5 sm:px-6 py-4 grid grid-cols-2 xl:grid-cols-4 gap-3 bg-[#fef9f1]/60"
        >
          <div
            data-testid="kpi-active-orders"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-[#ae001a] p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Active Orders
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                pending_actions
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && orders.length === 0 ? '…' : summary.activeOrders}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              {summary.totalOrders} total in current view
            </div>
          </div>

          <div
            data-testid="kpi-gross-total"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-emerald-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Order Total Volume
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                point_of_sale
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && orders.length === 0 ? '…' : formatCurrency(summary.grossTotal, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              Sub {formatCurrency(summary.subtotalTotal, currency)} · Tax{' '}
              {formatCurrency(summary.taxTotal, currency)}
            </div>
          </div>

          <div
            data-testid="kpi-balance-due"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-amber-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Balance Due
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                account_balance_wallet
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-amber-300">
              {loading && orders.length === 0
                ? '…'
                : formatCurrency(summary.balanceDueTotal, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">Pending tender collection</div>
          </div>

          <div
            data-testid="kpi-paid-total"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-blue-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Paid Total
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                payments
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-300">
              {loading && orders.length === 0 ? '…' : formatCurrency(summary.paidTotal, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              Tips {formatCurrency(summary.tipTotal, currency)} · Disc{' '}
              {formatCurrency(summary.discountTotal, currency)}
            </div>
          </div>
        </section>
      </header>

      {/* ── Filter & Search Bar ── */}
      <section
        aria-label="Order filters and search"
        data-testid="orders-filter-bar"
        className="bg-white border border-[#e8e2d8] p-4 sm:p-5 rounded-xl shadow-sm flex flex-wrap items-center gap-3"
      >
        <div className="relative flex-1 min-w-[230px]">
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
            placeholder="Search by order number (e.g. 0001), customer, table, or staff..."
            aria-label="Search orders by order number"
            data-testid="orders-search-input"
            className="w-full pl-11 pr-4 py-2 bg-[#fef9f1] rounded border border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] outline-none text-sm transition-all"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | OrderBusinessStatus);
            setPageNumber(1);
          }}
          aria-label="Filter by business status"
          data-testid="orders-status-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          {ORDER_STATUS_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as '' | OrderType);
            setPageNumber(1);
          }}
          aria-label="Filter by order type"
          data-testid="orders-type-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          {ORDER_TYPE_FILTER_OPTIONS.map((opt) => (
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
            setFormModal({ open: true, order: null });
          }}
          data-testid="new-order-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          NEW ORDER
        </button>
      </section>

      {/* ── Data Body Grid ── */}
      {isTrueEmpty ? (
        <div
          data-testid="orders-empty-state"
          className="bg-white border border-[#e8e2d8] p-14 flex flex-col items-center text-center rounded-xl shadow-sm"
        >
          <span
            className="material-symbols-outlined text-[#ae001a] text-6xl"
            aria-hidden="true"
          >
            receipt_long
          </span>
          <h2 className="mt-4 text-base font-bold text-[#1d1c17]">No orders recorded yet</h2>
          <p className="text-[#5f5e5e] mt-1.5 max-w-md text-sm leading-relaxed">
            Create your first dine-in, take-out, or delivery order to track real-time balances,
            table assignments, and cashier shifts.
          </p>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setFormModal({ open: true, order: null });
            }}
            className={`mt-6 ${PRIMARY_BUTTON} rounded cursor-pointer`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            NEW ORDER
          </button>
        </div>
      ) : (
        <section
          aria-label="Orders data grid"
          data-testid="orders-data-grid"
          className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm"
        >
          <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-white uppercase tracking-widest">
                ORDERS REGISTRY
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
                {loading ? '…' : `${visibleOrders.length} ${visibleOrders.length === 1 ? 'order' : 'orders'}`}
              </span>
            </div>
            <span className="text-white/60 text-xs">
              {pagination.total > 0 ? `${pagination.total} total records` : 'Live POS Ledger'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={TH_CLASS}>Order ID / Number</th>
                  <th className={TH_CLASS}>Customer</th>
                  <th className={TH_CLASS}>Type</th>
                  <th className={`${TH_CLASS} text-center`}>Status</th>
                  <th className={`${TH_CLASS} text-right`}>Total</th>
                  <th className={`${TH_CLASS} text-right`}>Balance Due</th>
                  <th className={`${TH_CLASS} text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8]">
                {loading && orders.length === 0 ? (
                  [1, 2, 3, 4].map((row) => (
                    <tr key={row}>
                      {[32, 36, 20, 24, 20, 20, 28].map((w, idx) => (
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
                    <td colSpan={7} className="px-6 py-12 text-center">
                      <div
                        className="flex flex-col items-center gap-3"
                        data-testid="orders-filtered-empty-state"
                      >
                        <span
                          className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <p className="text-sm text-[#5f5e5e]">
                          No orders match your current search or filter criteria.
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
                  visibleOrders.map((order) => {
                    const orderNum = formatOrderNumber(order);
                    const created = splitDateTime(order.createdAt);
                    const isUpdating = updatingStatusId === order.id;

                    return (
                      <tr
                        key={order.id}
                        data-testid={`order-row-${order.id}`}
                        className="hover:bg-[#f8f3eb] transition-colors"
                      >
                        {/* Column 1: Order ID / Number + Table / Staff / Shift bindings */}
                        <td className="px-4 py-3.5 align-middle">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(order)}
                            className="text-left group cursor-pointer"
                          >
                            <span className="block font-bold text-[#1d1c17] group-hover:text-[#ae001a] transition-colors">
                              {orderNum}
                            </span>
                            <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                              ID #{order.id} · {created.date} {created.time}
                            </span>
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {order.table && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#ece8e0] text-[#1d1c17]">
                                <span
                                  className="material-symbols-outlined text-[12px]"
                                  aria-hidden="true"
                                >
                                  table_restaurant
                                </span>
                                Table {order.table.number}
                              </span>
                            )}
                            {order.collaborator && (
                              <span className="text-[10.5px] text-[#5f5e5e]">
                                Staff: {order.collaborator.name}
                              </span>
                            )}
                            {order.cashShift && (
                              <span className="text-[10.5px] text-[#5f5e5e]">
                                · Shift #CS-{order.cashShift.id}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Column 2: Customer (+ Merchant binding) */}
                        <td className="px-4 py-3.5 align-middle">
                          <span className="block font-semibold text-[#1d1c17]">
                            {order.customer?.name ?? 'Walk-in Guest'}
                          </span>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            {order.customer?.email ||
                              order.customer?.phone ||
                              order.merchant?.name ||
                              `Merchant #${order.merchantId}`}
                          </span>
                        </td>

                        {/* Column 3: Type (dine_in, take_out, delivery) */}
                        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded ${ORDER_TYPE_BADGE_CLASSES[order.type]}`}
                          >
                            <span
                              className="material-symbols-outlined text-[13px]"
                              aria-hidden="true"
                            >
                              {ORDER_TYPE_ICONS[order.type]}
                            </span>
                            {ORDER_TYPE_LABELS[order.type]}
                          </span>
                        </td>

                        {/* Column 4: Business Status */}
                        <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                          <span
                            className={`inline-block text-[10px] font-bold uppercase px-2.5 py-0.5 rounded ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}
                          >
                            {isUpdating ? 'Updating…' : ORDER_STATUS_LABELS[order.status]}
                          </span>
                        </td>

                        {/* Column 5: Total (2-decimal precision) */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span className="block font-bold text-[#1d1c17] tabular-nums">
                            {formatCurrency(order.total, currency)}
                          </span>
                          <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                            Sub {formatCurrency(order.subtotal, currency)}
                            {order.taxTotal > 0
                              ? ` · Tax ${formatCurrency(order.taxTotal, currency)}`
                              : ''}
                          </span>
                        </td>

                        {/* Column 6: Balance Due (2-decimal precision) */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            className={`block font-black tabular-nums ${
                              order.balanceDue > 0 ? 'text-[#ae001a]' : 'text-green-700'
                            }`}
                          >
                            {formatCurrency(order.balanceDue, currency)}
                          </span>
                          <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                            Paid {formatCurrency(order.paidTotal, currency)}
                          </span>
                        </td>

                        {/* Column 7: Actions (View / Edit / Collect / Delete) */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailOrder(order)}
                              aria-label={`View order ${orderNum}`}
                              title="Inspect order details & lifecycle"
                              className={`${ICON_BUTTON} cursor-pointer`}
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
                              onClick={() => {
                                setFormError(null);
                                setFormModal({ open: true, order });
                              }}
                              aria-label={`Edit order ${orderNum}`}
                              title="Edit order"
                              className={`${ICON_BUTTON} cursor-pointer`}
                            >
                              <span
                                className="material-symbols-outlined text-[20px]"
                                aria-hidden="true"
                              >
                                edit
                              </span>
                            </button>
                            {order.balanceDue > 0 && onNavigate && (
                              <button
                                type="button"
                                onClick={() => onNavigate('order-payments')}
                                aria-label={`Collect payment for order ${orderNum}`}
                                title="Collect payment in Order Payments"
                                className={`${ICON_BUTTON} cursor-pointer`}
                              >
                                <span
                                  className="material-symbols-outlined text-[20px]"
                                  aria-hidden="true"
                                >
                                  credit_card
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingOrder(order)}
                              aria-label={`Delete order ${orderNum}`}
                              title="Delete order"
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

          {/* Pagination Footer */}
          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-[#e8e2d8] flex items-center justify-between text-sm">
              <span className="text-[#5f5e5e]">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} orders)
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
      <PosQuickLaunch activeModule="orders" onNavigate={onNavigate} />

      {/* ── Optional Standalone Bottom NavHub (MerchantFrame mounts this globally by default) ── */}
      {showNavHub && posHub && (
        <ModuleNavHubBar
          hub={posHub}
          currentFeatureId="orders"
          onNavigate={(featureId) => onNavigate?.(featureId)}
        />
      )}

      {/* ── Create / Edit Order Modal ── */}
      {formModal.open && (
        <OrderFormModal
          order={formModal.order}
          relations={relations}
          defaultMerchantId={activeMerchantId}
          currency={currency}
          submitting={formSubmitting}
          error={formError}
          onCancel={() => {
            if (!formSubmitting) {
              setFormModal({ open: false, order: null });
              setFormError(null);
            }
          }}
          onSubmitCreate={(payload) => void handleCreateSubmit(payload)}
          onSubmitUpdate={(id, payload) => void handleUpdateSubmit(id, payload)}
        />
      )}

      {/* ── Order Details & Lifecycle Drawer ── */}
      {detailOrder && (
        <OrderDetailDrawer
          order={detailOrder}
          currency={currency}
          updatingStatus={updatingStatusId === detailOrder.id}
          onClose={() => setDetailOrder(null)}
          onEdit={(target) => {
            setDetailOrder(null);
            setFormError(null);
            setFormModal({ open: true, order: target });
          }}
          onDelete={(target) => {
            setDeletingOrder(target);
          }}
          onQuickStatusChange={(target, nextStatus) =>
            void handleQuickStatusChange(target, nextStatus)
          }
          onCollectPayment={
            onNavigate
              ? () => {
                  setDetailOrder(null);
                  onNavigate('order-payments');
                }
              : undefined
          }
        />
      )}

      {/* ── Delete Confirmation Dialog ── */}
      {deletingOrder && (
        <AppModal
          title={`Delete Order ${formatOrderNumber(deletingOrder)}`}
          subtitle="CONFIRM ORDER REMOVAL"
          onClose={() => {
            if (!deleteSubmitting) setDeletingOrder(null);
          }}
          closeDisabled={deleteSubmitting}
          size="md"
        >
          <div className="p-6 space-y-5 text-left">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Are you sure you want to delete order{' '}
              <strong>{formatOrderNumber(deletingOrder)}</strong> for{' '}
              <strong>{deletingOrder.customer?.name ?? 'Walk-in Guest'}</strong> (Total:{' '}
              <strong>{formatCurrency(deletingOrder.total, currency)}</strong>)?
            </p>
            <p className="text-xs text-[#5f5e5e]">
              This removes the order from active POS operations while preserving audit records on
              the backend.
            </p>
            <ModalFormFooter
              onCancel={() => setDeletingOrder(null)}
              submitLabel={deleteSubmitting ? 'Deleting…' : 'Delete Order'}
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

export default OrdersManagementView;

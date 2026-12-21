import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { ModuleNavHubBar } from '@/platform/merchant-frame/layout/ModuleNavHubBar';
import { navHubById } from '@/platform/navigation/module-nav-hubs';
import {
  createOrderItem,
  deleteOrderItem,
  listOrderItems,
  loadOrderItemCatalogs,
  updateOrderItem,
} from '@/modules/restaurant-operations/pos/api/order-items';
import {
  buildOrderItemLookupMaps,
  calculateOrderItemsSummary,
  computeOrderItemTotals,
  filterOrderItemsLocally,
  formatLineOrderLabel,
  hydrateOrderItemRelations,
  KITCHEN_STATUS_BADGE_CLASSES,
  KITCHEN_STATUS_FILTER_OPTIONS,
  KITCHEN_STATUS_ICONS,
  KITCHEN_STATUS_LABELS,
  KITCHEN_WORKFLOW_STATUSES,
} from '@/modules/restaurant-operations/pos/lib/order-items-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import { ORDER_ITEM_DELETED_EVENT } from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import type {
  CreateOrderItemPayload,
  OrderItemCatalogOptions,
  OrderItemKitchenStatus,
  OrderItemsPaginationMeta,
  PosOrderItem,
  UpdateOrderItemPayload,
} from '@/modules/restaurant-operations/pos/types/order-items';
import { OrderItemFormModal } from '@/modules/restaurant-operations/pos/views/OrderItemFormModal';
import { PosQuickLaunch } from '@/modules/restaurant-operations/pos/views/PosQuickLaunch';

export interface OrderItemsViewProps {
  onNavigate?: (view: string) => void;
  initialOrderId?: number;
  currency?: string;
  /**
   * MerchantFrame already renders the persistent bottom `ModuleNavHubBar` for all POS screens.
   * Set `showNavHub={true}` only when rendering `OrderItemsView` standalone outside MerchantFrame.
   */
  showNavHub?: boolean;
}

const PAGE_SIZE = 20;
const POS_HUB_ID = 'pos-hub';
const POS_HUB_LABEL = 'POS COMMAND HUB';

const EMPTY_CATALOG: OrderItemCatalogOptions = {
  orders: [],
  products: [],
  variants: [],
};

export const OrderItemsView: React.FC<OrderItemsViewProps> = ({
  onNavigate,
  initialOrderId,
  currency = 'USD',
  showNavHub = false,
}) => {
  const [items, setItems] = useState<PosOrderItem[]>([]);
  const [pagination, setPagination] = useState<OrderItemsPaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [catalog, setCatalog] = useState<OrderItemCatalogOptions>(EMPTY_CATALOG);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [orderFilter, setOrderFilter] = useState<string>(
    initialOrderId ? String(initialOrderId) : '',
  );
  const [kitchenFilter, setKitchenFilter] = useState<'' | OrderItemKitchenStatus>('');
  const [pageNumber, setPageNumber] = useState<number>(1);

  // Modals & inline mutations
  const [formModal, setFormModal] = useState<{ open: boolean; item: PosOrderItem | null }>({
    open: false,
    item: null,
  });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const [deletingItem, setDeletingItem] = useState<PosOrderItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const requestSeq = useRef(0);

  const lookups = useMemo(() => buildOrderItemLookupMaps(catalog), [catalog]);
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

  // Hydrate Order, Product, and Variant lookups
  useEffect(() => {
    let cancelled = false;
    loadOrderItemCatalogs()
      .then((loaded) => {
        if (cancelled) return;
        setCatalog(loaded);
        const maps = buildOrderItemLookupMaps(loaded);
        setItems((prev) => hydrateOrderItemRelations(prev, maps));
      })
      .catch(() => {
        // Non-fatal: rows still render inline product/variant/order metadata
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchItems = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const parsedOrderId = Number(orderFilter);
      const result = await listOrderItems(
        {
          page: pageNumber,
          limit: PAGE_SIZE,
          status: 'active',
          orderId: Number.isInteger(parsedOrderId) && parsedOrderId > 0 ? parsedOrderId : undefined,
          kitchenStatus: kitchenFilter,
        },
        lookupsRef.current,
      );
      if (seq !== requestSeq.current) return;
      setItems(result.data);
      setPagination(result.paginationMeta);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load order line items. Please check if the backend is running.',
      );
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [pageNumber, orderFilter, kitchenFilter]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const visibleItems = useMemo(
    () =>
      filterOrderItemsLocally(items, {
        search: searchQuery,
        orderId: orderFilter,
        kitchenStatus: kitchenFilter,
      }),
    [items, searchQuery, orderFilter, kitchenFilter],
  );

  const summary = useMemo(() => calculateOrderItemsSummary(visibleItems), [visibleItems]);

  const hasActiveFilter = Boolean(searchQuery.trim() || orderFilter || kitchenFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setOrderFilter('');
    setKitchenFilter('');
    setPageNumber(1);
  };

  // Create line item
  const handleCreateSubmit = async (payload: CreateOrderItemPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createOrderItem(payload, lookups);
      setFormModal({ open: false, item: null });
      showToast(
        `Added ${created.quantity}× ${created.product?.name ?? `Product #${created.productId}`} to order ${formatLineOrderLabel(created)}.`,
      );
      await fetchItems();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add line item.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Update line item
  const handleUpdateSubmit = async (id: number, payload: UpdateOrderItemPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const updated = await updateOrderItem(id, payload, lookups);
      setFormModal({ open: false, item: null });
      showToast(`Line item #${updated.id} updated (${formatCurrency(updated.totalPrice, currency)}).`);
      await fetchItems();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update line item.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Inline quantity step (-1 / +1) with automatic `(quantity * price) - discount` recalculation
  const handleStepQuantity = async (item: PosOrderItem, delta: number) => {
    const nextQuantity = item.quantity + delta;
    if (nextQuantity < 1) return;
    const totals = computeOrderItemTotals({
      quantity: nextQuantity,
      price: item.price,
      discount: item.discount,
      tax: item.tax,
    });
    setMutatingId(item.id);
    try {
      const updated = await updateOrderItem(
        item.id,
        {
          quantity: totals.quantity,
          price: totals.price,
          discount: totals.discount,
          totalPrice: totals.totalPrice,
        },
        lookups,
      );
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(
        `Updated quantity to ${updated.quantity}× (${formatCurrency(updated.totalPrice, currency)}).`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update quantity.', 'error');
    } finally {
      setMutatingId(null);
    }
  };

  // Real-time kitchen prep status synchronization (`kitchen_status`)
  const handleKitchenStatusChange = async (
    item: PosOrderItem,
    nextStatus: OrderItemKitchenStatus,
  ) => {
    if (item.kitchenStatus === nextStatus) return;
    setMutatingId(item.id);
    try {
      const updated = await updateOrderItem(
        item.id,
        { kitchenStatus: nextStatus },
        lookups,
      );
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(
        `${updated.product?.name ?? `Item #${updated.id}`} kitchen status synced to ${KITCHEN_STATUS_LABELS[updated.kitchenStatus]}.`,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to sync kitchen status.',
        'error',
      );
    } finally {
      setMutatingId(null);
    }
  };

  // Delete line item
  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleteSubmitting(true);
    try {
      const name = deletingItem.product?.name ?? `Line Item #${deletingItem.id}`;
      const deletedId = deletingItem.id;
      await deleteOrderItem(deletedId);
      window.dispatchEvent(
        new CustomEvent(ORDER_ITEM_DELETED_EVENT, { detail: { orderItemId: deletedId } }),
      );
      setDeletingItem(null);
      showToast(`Removed ${name} from order ${formatLineOrderLabel(deletingItem)}.`);
      await fetchItems();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove order line item.',
        'error',
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const posHub = useMemo(() => navHubById(POS_HUB_ID), []);
  const activeFilterOrderId =
    orderFilter && Number.isInteger(Number(orderFilter)) ? Number(orderFilter) : undefined;

  const isTrueEmpty = !loading && !loadError && items.length === 0 && !hasActiveFilter;
  const isFilteredEmpty = !loading && !loadError && visibleItems.length === 0 && hasActiveFilter;

  if (loadError && items.length === 0) {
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
            onClick={() => void fetchItems()}
            className="mt-4 px-5 py-2.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
        <PosQuickLaunch activeModule="order-items" onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="order-items-view"
    >
      {/* ── Secondary Header: ORDER LINE ITEMS, Breadcrumbs & KPI Summary ── */}
      <header
        data-testid="order-items-secondary-header"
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
              aria-label="Order line items breadcrumbs"
              data-testid="order-items-breadcrumbs"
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
                Order Line Items
              </span>
            </nav>

            <div className="flex items-center gap-3 mt-2">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  restaurant_menu
                </span>
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="order-items-header-title"
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                >
                  ORDER LINE ITEMS
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5 max-w-3xl leading-relaxed">
                  Add, adjust, or remove products and variants within customer orders, apply
                  line-item discounts with automatic total calculation, and synchronize kitchen
                  preparation statuses in real time.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className={`${SECONDARY_BUTTON} rounded flex items-center gap-1.5 cursor-pointer`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  receipt_long
                </span>
                Orders
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchItems()}
              disabled={loading}
              aria-label="Refresh order items"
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
          aria-label="Order line items summary"
          data-testid="order-items-kpi-strip"
          className="px-5 sm:px-6 py-4 grid grid-cols-2 xl:grid-cols-4 gap-3 bg-[#fef9f1]/60"
        >
          <div
            data-testid="kpi-total-lines"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-[#ae001a] p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Line Items
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                format_list_numbered
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && items.length === 0 ? '…' : summary.totalLines}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              {summary.totalUnits} total {summary.totalUnits === 1 ? 'unit' : 'units'} ordered
            </div>
          </div>

          <div
            data-testid="kpi-kitchen-queue"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-amber-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                In Kitchen Prep
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                skillet
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-amber-300">
              {loading && items.length === 0 ? '…' : summary.inKitchenCount}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              {summary.readyCount} ready for pass window
            </div>
          </div>

          <div
            data-testid="kpi-line-discounts"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-blue-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Line Discounts
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                sell
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && items.length === 0
                ? '…'
                : formatCurrency(summary.totalDiscounts, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              Tax total: {formatCurrency(summary.totalTax, currency)}
            </div>
          </div>

          <div
            data-testid="kpi-net-line-total"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-emerald-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Net Line Total
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                payments
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-300">
              {loading && items.length === 0 ? '…' : formatCurrency(summary.netTotal, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              Gross subtotal: {formatCurrency(summary.grossSubtotal, currency)}
            </div>
          </div>
        </section>
      </header>

      {/* ── Filter & Search Bar ── */}
      <section
        aria-label="Order line item filters"
        data-testid="order-items-filter-bar"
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
            placeholder="Search by product, variant, SKU, order #, or kitchen note..."
            aria-label="Search order line items"
            data-testid="order-items-search-input"
            className="w-full pl-11 pr-4 py-2 bg-[#fef9f1] rounded border border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] outline-none text-sm transition-all"
          />
        </div>

        <select
          value={orderFilter}
          onChange={(e) => {
            setOrderFilter(e.target.value);
            setPageNumber(1);
          }}
          aria-label="Filter by order"
          data-testid="order-items-order-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Orders</option>
          {catalog.orders.map((o) => (
            <option key={o.id} value={String(o.id)}>
              Order #{o.orderNumber}
              {o.tableNumber ? ` · Table ${o.tableNumber}` : ''}
            </option>
          ))}
        </select>

        <select
          value={kitchenFilter}
          onChange={(e) => {
            setKitchenFilter(e.target.value as '' | OrderItemKitchenStatus);
            setPageNumber(1);
          }}
          aria-label="Filter by kitchen status"
          data-testid="order-items-kitchen-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          {KITCHEN_STATUS_FILTER_OPTIONS.map((opt) => (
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
            setFormModal({ open: true, item: null });
          }}
          data-testid="add-order-item-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          ADD LINE ITEM
        </button>
      </section>

      {/* ── Data Body Grid ── */}
      {isTrueEmpty ? (
        <div
          data-testid="order-items-empty-state"
          className="bg-white border border-[#e8e2d8] p-14 flex flex-col items-center text-center rounded-xl shadow-sm"
        >
          <span
            className="material-symbols-outlined text-[#ae001a] text-6xl"
            aria-hidden="true"
          >
            restaurant_menu
          </span>
          <h2 className="mt-4 text-base font-bold text-[#1d1c17]">No order line items yet</h2>
          <p className="text-[#5f5e5e] mt-1.5 max-w-md text-sm leading-relaxed">
            Add products and variants to an active order to calculate line totals, apply item
            discounts, and dispatch prep statuses to the kitchen.
          </p>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setFormModal({ open: true, item: null });
            }}
            className={`mt-6 ${PRIMARY_BUTTON} rounded cursor-pointer`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            ADD LINE ITEM
          </button>
        </div>
      ) : (
        <section
          aria-label="Order line items data grid"
          data-testid="order-items-data-grid"
          className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm"
        >
          <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-white uppercase tracking-widest">
                ORDER LINE ITEMS LEDGER
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
                {loading
                  ? '…'
                  : `${visibleItems.length} ${visibleItems.length === 1 ? 'line' : 'lines'}`}
              </span>
            </div>
            <span className="text-white/70 text-xs tabular-nums">
              Total: {formatCurrency(summary.netTotal, currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={TH_CLASS}>Product / Variant</th>
                  <th className={TH_CLASS}>Kitchen Status</th>
                  <th className={`${TH_CLASS} text-center`}>Quantity × Unit Price</th>
                  <th className={`${TH_CLASS} text-right`}>Tax</th>
                  <th className={`${TH_CLASS} text-right`}>Subtotal / Total</th>
                  <th className={`${TH_CLASS} text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8]">
                {loading && items.length === 0 ? (
                  [1, 2, 3, 4].map((row) => (
                    <tr key={row}>
                      {[42, 26, 28, 16, 26, 20].map((w, idx) => (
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
                        data-testid="order-items-filtered-empty-state"
                      >
                        <span
                          className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <p className="text-sm text-[#5f5e5e]">
                          No line items match your active filters.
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
                  visibleItems.map((item) => {
                    const orderLabel = formatLineOrderLabel(item);
                    const productName = item.product?.name ?? `Product #${item.productId}`;
                    const isMutating = mutatingId === item.id;

                    return (
                      <tr
                        key={item.id}
                        data-testid={`order-item-row-${item.id}`}
                        className="hover:bg-[#f8f3eb] transition-colors"
                      >
                        {/* Column 1: Product / Variant details + Order binding */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#1d1c17]">{productName}</span>
                            {item.variant && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 border border-purple-200">
                                {item.variant.name}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-[#5f5e5e]">
                            <button
                              type="button"
                              onClick={() => setOrderFilter(String(item.orderId))}
                              title={`Filter items for Order ${orderLabel}`}
                              className="inline-flex items-center gap-0.5 font-semibold text-[#ae001a] hover:underline cursor-pointer"
                            >
                              Order {orderLabel}
                            </button>
                            {item.order?.tableNumber && (
                              <span>· Table {item.order.tableNumber}</span>
                            )}
                            {item.product?.sku && <span>· SKU {item.product.sku}</span>}
                            <span>· Line #{item.id}</span>
                          </div>
                          {item.notes && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded px-2 py-0.5 mt-1.5 inline-block">
                              Note: {item.notes}
                            </p>
                          )}
                        </td>

                        {/* Column 2: Kitchen Prep Status (live sync selector) */}
                        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-1.5 items-start">
                            <span
                              data-testid={`kitchen-status-badge-${item.id}`}
                              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded ${KITCHEN_STATUS_BADGE_CLASSES[item.kitchenStatus]}`}
                            >
                              <span
                                className="material-symbols-outlined text-[13px]"
                                aria-hidden="true"
                              >
                                {KITCHEN_STATUS_ICONS[item.kitchenStatus]}
                              </span>
                              {KITCHEN_STATUS_LABELS[item.kitchenStatus]}
                            </span>
                            <select
                              aria-label={`Kitchen status for ${productName} line ${item.id}`}
                              value={item.kitchenStatus}
                              disabled={isMutating}
                              onChange={(e) =>
                                void handleKitchenStatusChange(
                                  item,
                                  e.target.value as OrderItemKitchenStatus,
                                )
                              }
                              className="text-[11px] bg-[#fef9f1] border border-[#e8e2d8] rounded px-2 py-1 text-[#1d1c17] focus:border-[#ae001a] outline-none disabled:opacity-50"
                            >
                              {(
                                KITCHEN_WORKFLOW_STATUSES.includes(item.kitchenStatus)
                                  ? KITCHEN_WORKFLOW_STATUSES
                                  : [item.kitchenStatus, ...KITCHEN_WORKFLOW_STATUSES]
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {KITCHEN_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>

                        {/* Column 3: Quantity × Unit Price */}
                        <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 bg-[#fef9f1] border border-[#e8e2d8] rounded-lg px-2 py-1">
                            <button
                              type="button"
                              onClick={() => void handleStepQuantity(item, -1)}
                              disabled={isMutating || item.quantity <= 1}
                              aria-label={`Decrease quantity for ${productName} line ${item.id}`}
                              className="w-6 h-6 rounded flex items-center justify-center text-[#1d1c17] hover:bg-[#ece8e0] hover:text-[#ae001a] disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                remove
                              </span>
                            </button>
                            <span
                              data-testid={`line-qty-price-${item.id}`}
                              className="text-xs font-bold text-[#1d1c17] tabular-nums px-1"
                            >
                              {item.quantity} × {formatCurrency(item.price, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleStepQuantity(item, 1)}
                              disabled={isMutating}
                              aria-label={`Increase quantity for ${productName} line ${item.id}`}
                              className="w-6 h-6 rounded flex items-center justify-center text-[#1d1c17] hover:bg-[#ece8e0] hover:text-[#ae001a] disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                          </div>
                        </td>

                        {/* Column 4: Tax */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap tabular-nums text-[#5f5e5e] font-medium">
                          {formatCurrency(item.tax, currency)}
                        </td>

                        {/* Column 5: Subtotal / Total */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`line-total-${item.id}`}
                            className="block font-black text-[#1d1c17] tabular-nums"
                          >
                            {formatCurrency(item.totalPrice, currency)}
                          </span>
                          <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                            Sub {formatCurrency(item.lineSubtotal, currency)}
                            {item.discount > 0 && (
                              <span className="text-emerald-700 font-semibold ml-1">
                                (−{formatCurrency(item.discount, currency)})
                              </span>
                            )}
                          </span>
                        </td>

                        {/* Column 6: Actions (Edit / Delete) */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setFormModal({ open: true, item });
                              }}
                              aria-label={`Edit line item ${item.id}`}
                              title="Edit line item"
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
                              onClick={() => setDeletingItem(item)}
                              aria-label={`Delete line item ${item.id}`}
                              title="Delete line item"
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
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} line items)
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
      <PosQuickLaunch activeModule="order-items" onNavigate={onNavigate} />

      {/* ── Optional Standalone Bottom NavHub (MerchantFrame mounts this globally by default) ── */}
      {showNavHub && posHub && (
        <ModuleNavHubBar
          hub={posHub}
          currentFeatureId="order-items"
          onNavigate={(featureId) => onNavigate?.(featureId)}
        />
      )}

      {/* ── Add / Edit Line Item Modal ── */}
      {formModal.open && (
        <OrderItemFormModal
          item={formModal.item}
          catalog={catalog}
          defaultOrderId={activeFilterOrderId}
          currency={currency}
          submitting={formSubmitting}
          error={formError}
          onCancel={() => {
            if (!formSubmitting) {
              setFormModal({ open: false, item: null });
              setFormError(null);
            }
          }}
          onSubmitCreate={(payload) => void handleCreateSubmit(payload)}
          onSubmitUpdate={(id, payload) => void handleUpdateSubmit(id, payload)}
        />
      )}

      {/* ── Delete Confirmation Dialog ── */}
      {deletingItem && (
        <AppModal
          title={`Remove Line Item #${deletingItem.id}`}
          subtitle="CONFIRM LINE ITEM REMOVAL"
          onClose={() => {
            if (!deleteSubmitting) setDeletingItem(null);
          }}
          closeDisabled={deleteSubmitting}
          size="md"
        >
          <div className="p-6 space-y-5 text-left">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Remove{' '}
              <strong>
                {deletingItem.quantity}×{' '}
                {deletingItem.product?.name ?? `Product #${deletingItem.productId}`}
                {deletingItem.variant ? ` (${deletingItem.variant.name})` : ''}
              </strong>{' '}
              from order <strong>{formatLineOrderLabel(deletingItem)}</strong> (Line Total:{' '}
              <strong>{formatCurrency(deletingItem.totalPrice, currency)}</strong>)?
            </p>
            <ModalFormFooter
              onCancel={() => setDeletingItem(null)}
              submitLabel={deleteSubmitting ? 'Removing…' : 'Delete Line Item'}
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

export default OrderItemsView;

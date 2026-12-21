import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { ModuleNavHubBar } from '@/platform/merchant-frame/layout/ModuleNavHubBar';
import { navHubById } from '@/platform/navigation/module-nav-hubs';
import {
  createOrderItemModifier,
  deleteOrderItemModifier,
  listOrderItemModifiers,
  loadOrderItemModifierCatalogs,
  updateOrderItemModifier,
} from '@/modules/restaurant-operations/pos/api/order-item-modifiers';
import {
  buildAdjustedItemTotalsMap,
  buildOrderItemModifierLookupMaps,
  calculateModifiersSummary,
  cascadeRemoveModifiersForOrderItem,
  filterOrderItemModifiersLocally,
  hydrateOrderItemModifiers,
  ORDER_ITEM_DELETED_EVENT,
} from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import type {
  CreateOrderItemModifierPayload,
  OrderItemModifierCatalogOptions,
  OrderItemModifiersPaginationMeta,
  PosOrderItemModifier,
  UpdateOrderItemModifierPayload,
} from '@/modules/restaurant-operations/pos/types/order-item-modifiers';
import { OrderItemModifierFormModal } from '@/modules/restaurant-operations/pos/views/OrderItemModifierFormModal';
import { PosQuickLaunch } from '@/modules/restaurant-operations/pos/views/PosQuickLaunch';

export interface OrderItemModifiersViewProps {
  onNavigate?: (view: string) => void;
  initialOrderItemId?: number;
  currency?: string;
  /**
   * MerchantFrame already renders the persistent bottom `ModuleNavHubBar` for all POS screens.
   * Set `showNavHub={true}` only when rendering `OrderItemModifiersView` standalone outside MerchantFrame.
   */
  showNavHub?: boolean;
}

const PAGE_SIZE = 20;
const POS_HUB_ID = 'pos-hub';
const POS_HUB_LABEL = 'POS COMMAND HUB';

const EMPTY_CATALOG: OrderItemModifierCatalogOptions = {
  orderItems: [],
  modifiers: [],
};

export const OrderItemModifiersView: React.FC<OrderItemModifiersViewProps> = ({
  onNavigate,
  initialOrderItemId,
  currency = 'USD',
  showNavHub = false,
}) => {
  const [attachments, setAttachments] = useState<PosOrderItemModifier[]>([]);
  const [pagination, setPagination] = useState<OrderItemModifiersPaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [catalog, setCatalog] = useState<OrderItemModifierCatalogOptions>(EMPTY_CATALOG);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [orderItemFilter, setOrderItemFilter] = useState<string>(
    initialOrderItemId ? String(initialOrderItemId) : '',
  );
  const [modifierFilter, setModifierFilter] = useState<string>('');
  const [pageNumber, setPageNumber] = useState<number>(1);

  // Modals & mutations
  const [formModal, setFormModal] = useState<{
    open: boolean;
    record: PosOrderItemModifier | null;
  }>({ open: false, record: null });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<PosOrderItemModifier | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const requestSeq = useRef(0);

  const lookups = useMemo(() => buildOrderItemModifierLookupMaps(catalog), [catalog]);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Load OrderItems and Modifier catalog references
  useEffect(() => {
    let cancelled = false;
    loadOrderItemModifierCatalogs()
      .then((loaded) => {
        if (cancelled) return;
        setCatalog(loaded);
        const maps = buildOrderItemModifierLookupMaps(loaded);
        setAttachments((prev) => hydrateOrderItemModifiers(prev, maps));
      })
      .catch(() => {
        // Non-fatal: individual rows still display inline modifier/item metadata
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reactive CASCADE delete listener when a parent OrderItem is removed in OrderItemsView
  useEffect(() => {
    const handleParentDeleted = (event: Event) => {
      const detail = (event as CustomEvent<{ orderItemId?: number }>).detail;
      const deletedId = Number(detail?.orderItemId);
      if (!Number.isInteger(deletedId) || deletedId <= 0) return;

      setAttachments((prev) => cascadeRemoveModifiersForOrderItem(prev, deletedId));
      setCatalog((prev) => ({
        ...prev,
        orderItems: prev.orderItems.filter((oi) => oi.id !== deletedId),
      }));
    };

    window.addEventListener(ORDER_ITEM_DELETED_EVENT, handleParentDeleted);
    return () => window.removeEventListener(ORDER_ITEM_DELETED_EVENT, handleParentDeleted);
  }, []);

  const fetchAttachments = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const parsedOrderItemId = Number(orderItemFilter);
      const parsedModifierId = Number(modifierFilter);
      const result = await listOrderItemModifiers(
        {
          page: pageNumber,
          limit: PAGE_SIZE,
          orderItemId:
            Number.isInteger(parsedOrderItemId) && parsedOrderItemId > 0
              ? parsedOrderItemId
              : undefined,
          modifierId:
            Number.isInteger(parsedModifierId) && parsedModifierId > 0
              ? parsedModifierId
              : undefined,
        },
        lookups,
      );
      if (seq !== requestSeq.current) return;
      setAttachments(result.data);
      setPagination(result.paginationMeta);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load order item modifiers. Please check if the backend is running.',
      );
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [pageNumber, orderItemFilter, modifierFilter, lookups]);

  useEffect(() => {
    void fetchAttachments();
  }, [fetchAttachments]);

  const visibleAttachments = useMemo(
    () =>
      filterOrderItemModifiersLocally(attachments, {
        search: searchQuery,
        orderItemId: orderItemFilter,
        modifierId: modifierFilter,
      }),
    [attachments, searchQuery, orderItemFilter, modifierFilter],
  );

  // Adjusted overall item totals (baseTotalPrice + attached modifier surcharges * qty)
  const adjustedTotalsMap = useMemo(
    () => buildAdjustedItemTotalsMap(attachments),
    [attachments],
  );

  const summary = useMemo(
    () => calculateModifiersSummary(visibleAttachments),
    [visibleAttachments],
  );

  const hasActiveFilter = Boolean(searchQuery.trim() || orderItemFilter || modifierFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setOrderItemFilter('');
    setModifierFilter('');
    setPageNumber(1);
  };

  // Attach modifier
  const handleCreateSubmit = async (payload: CreateOrderItemModifierPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createOrderItemModifier(payload, lookups);
      setFormModal({ open: false, record: null });
      showToast(
        `Attached "${created.modifier?.name ?? `Modifier #${created.modifierId}`}" (+${formatCurrency(created.price, currency)}) to Item #${created.orderItemId}.`,
      );
      await fetchAttachments();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to attach modifier.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Edit modifier attachment / surcharge
  const handleUpdateSubmit = async (id: number, payload: UpdateOrderItemModifierPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const updated = await updateOrderItemModifier(id, payload, lookups);
      setFormModal({ open: false, record: null });
      showToast(
        `Updated modifier #${updated.id} surcharge to +${formatCurrency(updated.price, currency)}.`,
      );
      await fetchAttachments();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update modifier attachment.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Delete modifier attachment
  const handleConfirmDelete = async () => {
    if (!deletingRecord) return;
    setDeleteSubmitting(true);
    try {
      const modName = deletingRecord.modifier?.name ?? `Modifier #${deletingRecord.modifierId}`;
      const itemId = deletingRecord.orderItemId;
      await deleteOrderItemModifier(deletingRecord.id);
      setDeletingRecord(null);
      showToast(`Removed modifier "${modName}" from Item #${itemId}.`);
      await fetchAttachments();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove modifier attachment.',
        'error',
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const posHub = useMemo(() => navHubById(POS_HUB_ID), []);
  const activeFilterItemId =
    orderItemFilter && Number.isInteger(Number(orderItemFilter))
      ? Number(orderItemFilter)
      : undefined;

  const isTrueEmpty = !loading && !loadError && attachments.length === 0 && !hasActiveFilter;
  const isFilteredEmpty =
    !loading && !loadError && visibleAttachments.length === 0 && hasActiveFilter;

  if (loadError && attachments.length === 0) {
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
            onClick={() => void fetchAttachments()}
            className="mt-4 px-5 py-2.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
        <PosQuickLaunch activeModule="order-item-modifiers" onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="order-item-modifiers-view"
    >
      {/* ── Secondary Header: ORDER ITEM MODIFIERS, Breadcrumbs & KPI Strip ── */}
      <header
        data-testid="order-item-modifiers-secondary-header"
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
              aria-label="Order item modifiers breadcrumbs"
              data-testid="order-item-modifiers-breadcrumbs"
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
                Order Item Modifiers
              </span>
            </nav>

            <div className="flex items-center gap-3 mt-2">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  tune
                </span>
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="order-item-modifiers-header-title"
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                >
                  ORDER ITEM MODIFIERS
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5 max-w-3xl leading-relaxed">
                  Attach customizable modifier options to specific order line items, snapshot or
                  override extra surcharge prices at the time of attachment, and calculate adjusted
                  item totals with cascading relational integrity.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('modifiers')}
                className={`${SECONDARY_BUTTON} rounded flex items-center gap-1.5 cursor-pointer`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  settings
                </span>
                Modifier Catalog
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchAttachments()}
              disabled={loading}
              aria-label="Refresh order item modifiers"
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
          aria-label="Order item modifiers summary"
          data-testid="order-item-modifiers-kpi-strip"
          className="px-5 sm:px-6 py-4 grid grid-cols-2 xl:grid-cols-4 gap-3 bg-[#fef9f1]/60"
        >
          <div
            data-testid="kpi-attached-modifiers"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-[#ae001a] p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Attached Modifiers
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                tune
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && attachments.length === 0 ? '…' : summary.totalAttachments}
            </div>
            <div className="text-[10.5px] text-zinc-400">Active modifier links</div>
          </div>

          <div
            data-testid="kpi-customized-items"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-purple-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Customized Items
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                restaurant_menu
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && attachments.length === 0 ? '…' : summary.customizedItemCount}
            </div>
            <div className="text-[10.5px] text-zinc-400">Parent lines with CASCADE link</div>
          </div>

          <div
            data-testid="kpi-total-surcharges"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-emerald-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Total Surcharges
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                add_card
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-300">
              {loading && attachments.length === 0
                ? '…'
                : `+${formatCurrency(summary.totalLineSurcharge, currency)}`}
            </div>
            <div className="text-[10.5px] text-zinc-400">
              Unit sum: +{formatCurrency(summary.totalUnitSurcharge, currency)}
            </div>
          </div>

          <div
            data-testid="kpi-average-surcharge"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-amber-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Avg Surcharge
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                analytics
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-amber-300">
              {loading && attachments.length === 0
                ? '…'
                : `+${formatCurrency(summary.averageSurcharge, currency)}`}
            </div>
            <div className="text-[10.5px] text-zinc-400">Per modifier attachment</div>
          </div>
        </section>
      </header>

      {/* ── Filter & Search Bar ── */}
      <section
        aria-label="Order item modifier filters"
        data-testid="order-item-modifiers-filter-bar"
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
            placeholder="Search by modifier name, parent item ID, product, or order #..."
            aria-label="Search order item modifiers"
            data-testid="oim-search-input"
            className="w-full pl-11 pr-4 py-2 bg-[#fef9f1] rounded border border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] outline-none text-sm transition-all"
          />
        </div>

        <select
          value={orderItemFilter}
          onChange={(e) => {
            setOrderItemFilter(e.target.value);
            setPageNumber(1);
          }}
          aria-label="Filter by parent order item"
          data-testid="oim-order-item-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Order Items</option>
          {catalog.orderItems.map((oi) => (
            <option key={oi.id} value={String(oi.id)}>
              Item #{oi.id} · {oi.productName}
            </option>
          ))}
        </select>

        <select
          value={modifierFilter}
          onChange={(e) => {
            setModifierFilter(e.target.value);
            setPageNumber(1);
          }}
          aria-label="Filter by modifier"
          data-testid="oim-modifier-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Modifiers</option>
          {catalog.modifiers.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.name}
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
          data-testid="attach-modifier-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          ATTACH MODIFIER
        </button>
      </section>

      {/* ── Data Body Grid ── */}
      {isTrueEmpty ? (
        <div
          data-testid="oim-empty-state"
          className="bg-white border border-[#e8e2d8] p-14 flex flex-col items-center text-center rounded-xl shadow-sm"
        >
          <span
            className="material-symbols-outlined text-[#ae001a] text-6xl"
            aria-hidden="true"
          >
            tune
          </span>
          <h2 className="mt-4 text-base font-bold text-[#1d1c17]">
            No modifiers attached to order items yet
          </h2>
          <p className="text-[#5f5e5e] mt-1.5 max-w-md text-sm leading-relaxed">
            Attach extra toppings, ingredient exclusions, or portion upgrades to an order line item
            and snapshot the surcharge price automatically.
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
            ATTACH MODIFIER
          </button>
        </div>
      ) : (
        <section
          aria-label="Order item modifiers data grid"
          data-testid="oim-data-grid"
          className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm"
        >
          <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-white uppercase tracking-widest">
                ORDER ITEM MODIFIERS LEDGER
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
                {loading
                  ? '…'
                  : `${visibleAttachments.length} ${
                      visibleAttachments.length === 1 ? 'modifier' : 'modifiers'
                    }`}
              </span>
            </div>
            <span className="text-white/70 text-xs tabular-nums">
              Surcharges: +{formatCurrency(summary.totalLineSurcharge, currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={TH_CLASS}>Modifier Name</th>
                  <th className={TH_CLASS}>Parent Item ID</th>
                  <th className={`${TH_CLASS} text-right`}>Price Surcharge</th>
                  <th className={`${TH_CLASS} text-right`}>Adjusted Item Total</th>
                  <th className={`${TH_CLASS} text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8]">
                {loading && attachments.length === 0 ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      {[36, 40, 22, 28, 18].map((w, idx) => (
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
                    <td colSpan={5} className="px-6 py-12 text-center">
                      <div
                        className="flex flex-col items-center gap-3"
                        data-testid="oim-filtered-empty-state"
                      >
                        <span
                          className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <p className="text-sm text-[#5f5e5e]">
                          No attached modifiers match your current filters.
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
                  visibleAttachments.map((record) => {
                    const modName = record.modifier?.name ?? `Modifier #${record.modifierId}`;
                    const catalogDelta = record.modifier?.priceDelta;
                    const isCustomPrice =
                      catalogDelta !== undefined && Math.abs(record.price - catalogDelta) > 0.005;
                    const parentQty = Math.max(1, record.orderItem?.quantity ?? 1);
                    const lineSurcharge = record.price * parentQty;
                    const calc = adjustedTotalsMap.get(record.orderItemId);

                    return (
                      <tr
                        key={record.id}
                        data-testid={`oim-row-${record.id}`}
                        className="hover:bg-[#f8f3eb] transition-colors"
                      >
                        {/* Column 1: Modifier Name */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#1d1c17]">{modName}</span>
                            {isCustomPrice && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-800 border border-amber-200">
                                Custom Price
                              </span>
                            )}
                          </div>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            Mod ID #{record.modifierId} · Attachment #{record.id}
                            {catalogDelta !== undefined
                              ? ` · Default +${formatCurrency(catalogDelta, currency)}`
                              : ''}
                          </span>
                        </td>

                        {/* Column 2: Parent Item ID & Order context */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setOrderItemFilter(String(record.orderItemId))}
                              className="font-bold text-[#ae001a] hover:underline cursor-pointer"
                              title={`Filter all modifiers for Item #${record.orderItemId}`}
                            >
                              Item #{record.orderItemId}
                            </button>
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#ece8e0] text-[#5f5e5e]">
                              CASCADE
                            </span>
                            <span className="text-xs font-semibold text-[#1d1c17]">
                              {record.orderItem?.productName ?? `Order Item #${record.orderItemId}`}
                              {record.orderItem?.variantName
                                ? ` (${record.orderItem.variantName})`
                                : ''}
                            </span>
                          </div>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            {record.orderItem?.orderNumber
                              ? `Order #${record.orderItem.orderNumber} · `
                              : ''}
                            Qty {parentQty}
                            {record.orderItem
                              ? ` · Base ${formatCurrency(record.orderItem.baseTotalPrice, currency)}`
                              : ''}
                          </span>
                        </td>

                        {/* Column 3: Price Surcharge */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`oim-surcharge-${record.id}`}
                            className="block font-bold text-purple-700 tabular-nums"
                          >
                            +{formatCurrency(record.price, currency)}
                          </span>
                          {parentQty > 1 && (
                            <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                              × {parentQty} = +{formatCurrency(lineSurcharge, currency)}
                            </span>
                          )}
                        </td>

                        {/* Column 4: Adjusted Overall Item Total */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`oim-overall-total-${record.id}`}
                            className="block font-black text-[#1d1c17] tabular-nums"
                          >
                            {calc ? formatCurrency(calc.overallItemTotal, currency) : '—'}
                          </span>
                          {calc && (
                            <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                              Base {formatCurrency(calc.baseTotalPrice, currency)} +{' '}
                              {formatCurrency(calc.totalModifierSurcharge, currency)}
                            </span>
                          )}
                        </td>

                        {/* Column 5: Modification Controls (Edit / Delete) */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setFormModal({ open: true, record });
                              }}
                              aria-label={`Edit modifier ${record.id}`}
                              title="Edit modifier or price surcharge"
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
                              aria-label={`Delete modifier ${record.id}`}
                              title="Remove modifier from item"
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
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} attachments)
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
      <PosQuickLaunch activeModule="order-item-modifiers" onNavigate={onNavigate} />

      {/* ── Optional Standalone Bottom NavHub ── */}
      {showNavHub && posHub && (
        <ModuleNavHubBar
          hub={posHub}
          currentFeatureId="order-item-modifiers"
          onNavigate={(featureId) => onNavigate?.(featureId)}
        />
      )}

      {/* ── Attach / Edit Modifier Modal ── */}
      {formModal.open && (
        <OrderItemModifierFormModal
          record={formModal.record}
          catalog={catalog}
          existingAttachments={attachments}
          defaultOrderItemId={activeFilterItemId}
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

      {/* ── Delete Confirmation Dialog ── */}
      {deletingRecord && (
        <AppModal
          title={`Remove Modifier #${deletingRecord.id}`}
          subtitle="CONFIRM MODIFIER DETACHMENT"
          onClose={() => {
            if (!deleteSubmitting) setDeletingRecord(null);
          }}
          closeDisabled={deleteSubmitting}
          size="md"
        >
          <div className="p-6 space-y-5 text-left">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Detach{' '}
              <strong>
                {deletingRecord.modifier?.name ?? `Modifier #${deletingRecord.modifierId}`}
              </strong>{' '}
              (+{formatCurrency(deletingRecord.price, currency)}) from{' '}
              <strong>Item #{deletingRecord.orderItemId}</strong>?
            </p>
            <ModalFormFooter
              onCancel={() => setDeletingRecord(null)}
              submitLabel={deleteSubmitting ? 'Removing…' : 'Remove Modifier'}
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

export default OrderItemModifiersView;

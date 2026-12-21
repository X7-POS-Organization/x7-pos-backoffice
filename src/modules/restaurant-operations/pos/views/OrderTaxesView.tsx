import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { ModuleNavHubBar } from '@/platform/merchant-frame/layout/ModuleNavHubBar';
import { navHubById } from '@/platform/navigation/module-nav-hubs';
import {
  createOrderTax,
  deleteOrderTax,
  listOrderTaxes,
  loadOrderTaxCatalogs,
  updateOrderTax,
} from '@/modules/restaurant-operations/pos/api/order-taxes';
import {
  buildOrderTaxLookupMaps,
  calculateOrderTaxesSummary,
  cascadeRemoveTaxesForOrder,
  filterOrderTaxesLocally,
  formatTaxOrderLabel,
  formatTaxRate,
  hydrateOrderTaxRelations,
  ORDER_DELETED_EVENT,
} from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import type {
  CreateOrderTaxPayload,
  OrderTaxCatalogOptions,
  OrderTaxesPaginationMeta,
  PosOrderTax,
  UpdateOrderTaxPayload,
} from '@/modules/restaurant-operations/pos/types/order-taxes';
import { OrderTaxFormModal } from '@/modules/restaurant-operations/pos/views/OrderTaxFormModal';
import { PosQuickLaunch } from '@/modules/restaurant-operations/pos/views/PosQuickLaunch';

export interface OrderTaxesViewProps {
  onNavigate?: (view: string) => void;
  initialOrderId?: number;
  currency?: string;
  /**
   * MerchantFrame already renders the persistent bottom `ModuleNavHubBar` for all POS screens.
   * Set `showNavHub={true}` only when rendering `OrderTaxesView` standalone outside MerchantFrame.
   */
  showNavHub?: boolean;
}

const PAGE_SIZE = 20;
const POS_HUB_ID = 'pos-hub';
const POS_HUB_LABEL = 'POS COMMAND HUB';

const EMPTY_CATALOG: OrderTaxCatalogOptions = {
  orders: [],
  taxRules: [],
};

export const OrderTaxesView: React.FC<OrderTaxesViewProps> = ({
  onNavigate,
  initialOrderId,
  currency = 'USD',
  showNavHub = false,
}) => {
  const [taxes, setTaxes] = useState<PosOrderTax[]>([]);
  const [pagination, setPagination] = useState<OrderTaxesPaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [catalog, setCatalog] = useState<OrderTaxCatalogOptions>(EMPTY_CATALOG);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [orderFilter, setOrderFilter] = useState<string>(
    initialOrderId ? String(initialOrderId) : '',
  );
  const [taxNameFilter, setTaxNameFilter] = useState<string>('');
  const [pageNumber, setPageNumber] = useState<number>(1);

  // Modals & mutations
  const [formModal, setFormModal] = useState<{ open: boolean; record: PosOrderTax | null }>({
    open: false,
    record: null,
  });
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<PosOrderTax | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const requestSeq = useRef(0);

  const lookups = useMemo(() => buildOrderTaxLookupMaps(catalog), [catalog]);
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

  // Hydrate parent orders and merchant tax rule presets
  useEffect(() => {
    let cancelled = false;
    loadOrderTaxCatalogs()
      .then((loaded) => {
        if (cancelled) return;
        setCatalog(loaded);
        const maps = buildOrderTaxLookupMaps(loaded);
        setTaxes((prev) => hydrateOrderTaxRelations(prev, maps));
      })
      .catch(() => {
        // Non-fatal: rows still display inline order references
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

      setTaxes((prev) => cascadeRemoveTaxesForOrder(prev, deletedId));
      setCatalog((prev) => ({
        ...prev,
        orders: prev.orders.filter((o) => o.id !== deletedId),
      }));
    };

    window.addEventListener(ORDER_DELETED_EVENT, handleOrderDeleted);
    return () => window.removeEventListener(ORDER_DELETED_EVENT, handleOrderDeleted);
  }, []);

  const fetchTaxes = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const parsedOrderId = Number(orderFilter);
      const result = await listOrderTaxes(
        {
          page: pageNumber,
          limit: PAGE_SIZE,
          orderId:
            Number.isInteger(parsedOrderId) && parsedOrderId > 0 ? parsedOrderId : undefined,
          name: taxNameFilter || undefined,
        },
        lookupsRef.current,
      );
      if (seq !== requestSeq.current) return;
      setTaxes(result.data);
      setPagination(result.paginationMeta);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load order taxes. Please check if the backend is running.',
      );
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [pageNumber, orderFilter, taxNameFilter]);

  useEffect(() => {
    void fetchTaxes();
  }, [fetchTaxes]);

  const distinctTaxNames = useMemo(() => {
    const names = new Set<string>();
    for (const t of taxes) {
      if (t.name) names.add(t.name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [taxes]);

  const visibleTaxes = useMemo(
    () =>
      filterOrderTaxesLocally(taxes, {
        search: searchQuery,
        orderId: orderFilter,
        taxName: taxNameFilter,
      }),
    [taxes, searchQuery, orderFilter, taxNameFilter],
  );

  const summary = useMemo(() => calculateOrderTaxesSummary(visibleTaxes), [visibleTaxes]);

  const hasActiveFilter = Boolean(searchQuery.trim() || orderFilter || taxNameFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setOrderFilter('');
    setTaxNameFilter('');
    setPageNumber(1);
  };

  // Apply new tax entry
  const handleCreateSubmit = async (payload: CreateOrderTaxPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createOrderTax(payload, lookups);
      setFormModal({ open: false, record: null });
      showToast(
        `Applied ${created.name} (${formatCurrency(created.amount, currency)}) to Order ${formatTaxOrderLabel(created)}.`,
      );
      await fetchTaxes();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to apply tax entry.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Edit tax entry
  const handleUpdateSubmit = async (id: number, payload: UpdateOrderTaxPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const updated = await updateOrderTax(id, payload, lookups);
      setFormModal({ open: false, record: null });
      showToast(
        `Updated ${updated.name} (${formatCurrency(updated.amount, currency)}) on Order ${formatTaxOrderLabel(updated)}.`,
      );
      await fetchTaxes();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update tax entry.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Remove tax entry
  const handleConfirmDelete = async () => {
    if (!deletingRecord) return;
    setDeleteSubmitting(true);
    try {
      const label = deletingRecord.name;
      const orderNum = formatTaxOrderLabel(deletingRecord);
      await deleteOrderTax(deletingRecord.id);
      setDeletingRecord(null);
      showToast(`Removed ${label} from Order ${orderNum}.`);
      await fetchTaxes();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove order tax entry.',
        'error',
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const posHub = useMemo(() => navHubById(POS_HUB_ID), []);
  const activeFilterOrderId =
    orderFilter && Number.isInteger(Number(orderFilter)) ? Number(orderFilter) : undefined;

  const isTrueEmpty = !loading && !loadError && taxes.length === 0 && !hasActiveFilter;
  const isFilteredEmpty = !loading && !loadError && visibleTaxes.length === 0 && hasActiveFilter;

  if (loadError && taxes.length === 0) {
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
            onClick={() => void fetchTaxes()}
            className="mt-4 px-5 py-2.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors rounded cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
        <PosQuickLaunch activeModule="order-taxes" onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="order-taxes-view"
    >
      {/* ── Secondary Header: ORDER TAXES & FISCAL RULES, Breadcrumbs & KPIs ── */}
      <header
        data-testid="order-taxes-secondary-header"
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
              aria-label="Order taxes breadcrumbs"
              data-testid="order-taxes-breadcrumbs"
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
                Order Taxes &amp; Fiscal Rules
              </span>
            </nav>

            <div className="flex items-center gap-3 mt-2">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  percent
                </span>
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="order-taxes-header-title"
                  className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight"
                >
                  ORDER TAXES &amp; FISCAL RULES
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5 max-w-3xl leading-relaxed">
                  Inspect and govern applied tax types, fractional or fixed tax rates, and
                  calculated monetary tax amounts bound to customer orders for accurate fiscal
                  reporting and compliance.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('merchant-tax-rules')}
                className={`${SECONDARY_BUTTON} rounded flex items-center gap-1.5 cursor-pointer`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  gavel
                </span>
                Tax Rules Matrix
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchTaxes()}
              disabled={loading}
              aria-label="Refresh order taxes"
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

        {/* Fiscal KPI Summary Strip */}
        <section
          aria-label="Order taxes fiscal summary"
          data-testid="order-taxes-kpi-strip"
          className="px-5 sm:px-6 py-4 grid grid-cols-2 xl:grid-cols-4 gap-3 bg-[#fef9f1]/60"
        >
          <div
            data-testid="kpi-tax-entries"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-[#ae001a] p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Tax Entries
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                receipt_long
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && taxes.length === 0 ? '…' : summary.totalEntries}
            </div>
            <div className="text-[10.5px] text-zinc-400">Applied fiscal lines</div>
          </div>

          <div
            data-testid="kpi-taxed-orders"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-blue-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Taxed Orders
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                link
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums">
              {loading && taxes.length === 0 ? '…' : summary.taxedOrdersCount}
            </div>
            <div className="text-[10.5px] text-zinc-400">Bound via order_id (CASCADE)</div>
          </div>

          <div
            data-testid="kpi-total-tax-collected"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-emerald-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Total Tax Collected
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                account_balance
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-emerald-300">
              {loading && taxes.length === 0
                ? '…'
                : formatCurrency(summary.totalTaxAmount, currency)}
            </div>
            <div className="text-[10.5px] text-zinc-400">2-decimal fiscal precision</div>
          </div>

          <div
            data-testid="kpi-average-tax-rate"
            className="bg-[#222222] text-white rounded-lg border-t-4 border-amber-500 p-3.5 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Avg Percentage Rate
              </span>
              <span className="material-symbols-outlined text-[18px] text-zinc-400" aria-hidden="true">
                percent
              </span>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-amber-300">
              {loading && taxes.length === 0
                ? '…'
                : `${summary.averageEffectiveRatePct.toFixed(2)}%`}
            </div>
            <div className="text-[10.5px] text-zinc-400">Across percentage tax lines</div>
          </div>
        </section>
      </header>

      {/* ── Filter & Search Bar ── */}
      <section
        aria-label="Order taxes filters"
        data-testid="order-taxes-filter-bar"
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
            placeholder="Search by tax name, order #, rate, or ID..."
            aria-label="Search order taxes"
            data-testid="order-taxes-search-input"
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
          data-testid="order-taxes-order-filter"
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
          value={taxNameFilter}
          onChange={(e) => {
            setTaxNameFilter(e.target.value);
            setPageNumber(1);
          }}
          aria-label="Filter by tax name"
          data-testid="order-taxes-name-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Tax Types</option>
          {distinctTaxNames.map((taxName) => (
            <option key={taxName} value={taxName}>
              {taxName}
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
          data-testid="apply-tax-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          APPLY TAX
        </button>
      </section>

      {/* ── Data Body Grid ── */}
      {isTrueEmpty ? (
        <div
          data-testid="order-taxes-empty-state"
          className="bg-white border border-[#e8e2d8] p-14 flex flex-col items-center text-center rounded-xl shadow-sm"
        >
          <span
            className="material-symbols-outlined text-[#ae001a] text-6xl"
            aria-hidden="true"
          >
            percent
          </span>
          <h2 className="mt-4 text-base font-bold text-[#1d1c17]">
            No tax entries recorded on orders yet
          </h2>
          <p className="text-[#5f5e5e] mt-1.5 max-w-md text-sm leading-relaxed">
            Apply a sales tax, VAT, or fixed local surcharge to an active order to track exact
            rates and monetary fiscal contributions.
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
            APPLY TAX
          </button>
        </div>
      ) : (
        <section
          aria-label="Order taxes data grid"
          data-testid="order-taxes-data-grid"
          className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm"
        >
          <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-white uppercase tracking-widest">
                ORDER TAXES FISCAL LEDGER
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
                {loading
                  ? '…'
                  : `${visibleTaxes.length} ${visibleTaxes.length === 1 ? 'entry' : 'entries'}`}
              </span>
            </div>
            <span className="text-white/70 text-xs tabular-nums">
              Total Tax: {formatCurrency(summary.totalTaxAmount, currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={TH_CLASS}>Tax Name</th>
                  <th className={TH_CLASS}>Parent Order</th>
                  <th className={`${TH_CLASS} text-right`}>Tax Rate</th>
                  <th className={`${TH_CLASS} text-right`}>Calculated Amount</th>
                  <th className={`${TH_CLASS} text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8]">
                {loading && taxes.length === 0 ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      {[34, 38, 22, 24, 18].map((w, idx) => (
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
                        data-testid="order-taxes-filtered-empty-state"
                      >
                        <span
                          className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                          aria-hidden="true"
                        >
                          search_off
                        </span>
                        <p className="text-sm text-[#5f5e5e]">
                          No tax entries match your active filters.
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
                  visibleTaxes.map((record) => {
                    const orderLabel = formatTaxOrderLabel(record);
                    const formattedRate = formatTaxRate(record.rate, record.rateType, currency);

                    return (
                      <tr
                        key={record.id}
                        data-testid={`order-tax-row-${record.id}`}
                        className="hover:bg-[#f8f3eb] transition-colors"
                      >
                        {/* Column 1: Tax Name & Type */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#1d1c17]">{record.name}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                record.rateType === 'fixed'
                                  ? 'bg-amber-500/10 text-amber-800 border border-amber-200'
                                  : 'bg-blue-500/10 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {record.rateType === 'fixed' ? 'Fixed' : 'Percentage'}
                            </span>
                          </div>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            Tax Entry #{record.id}
                          </span>
                        </td>

                        {/* Column 2: Parent Order Association */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setOrderFilter(String(record.orderId))}
                              className="font-bold text-[#ae001a] hover:underline cursor-pointer"
                              title={`Filter tax entries for Order ${orderLabel}`}
                            >
                              Order {orderLabel}
                            </button>
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#ece8e0] text-[#5f5e5e]">
                              CASCADE
                            </span>
                          </div>
                          <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                            Order ID #{record.orderId}
                            {record.order && record.order.subtotal > 0
                              ? ` · Base ${formatCurrency(record.order.subtotal, currency)}`
                              : ''}
                          </span>
                        </td>

                        {/* Column 3: Rate (precise decimal configuration) */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`order-tax-rate-${record.id}`}
                            className="block font-bold text-blue-700 tabular-nums"
                          >
                            {formattedRate}
                          </span>
                          <span className="block text-[10.5px] text-[#5f5e5e] font-mono tabular-nums mt-0.5">
                            raw {record.rate.toFixed(4)}
                          </span>
                        </td>

                        {/* Column 4: Calculated Monetary Amount */}
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <span
                            data-testid={`order-tax-amount-${record.id}`}
                            className="block font-black text-[#1d1c17] tabular-nums"
                          >
                            {formatCurrency(record.amount, currency)}
                          </span>
                          {record.order && record.order.total > 0 && (
                            <span className="block text-[10.5px] text-[#5f5e5e] tabular-nums mt-0.5">
                              Order Total {formatCurrency(record.order.total, currency)}
                            </span>
                          )}
                        </td>

                        {/* Column 5: Actions (Edit / Delete) */}
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setFormModal({ open: true, record });
                              }}
                              aria-label={`Edit tax ${record.id}`}
                              title="Edit tax entry"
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
                              aria-label={`Delete tax ${record.id}`}
                              title="Delete tax entry"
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
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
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
      <PosQuickLaunch activeModule="order-taxes" onNavigate={onNavigate} />

      {/* ── Optional Standalone Bottom NavHub ── */}
      {showNavHub && posHub && (
        <ModuleNavHubBar
          hub={posHub}
          currentFeatureId="order-taxes"
          onNavigate={(featureId) => onNavigate?.(featureId)}
        />
      )}

      {/* ── Apply / Edit Tax Modal ── */}
      {formModal.open && (
        <OrderTaxFormModal
          record={formModal.record}
          catalog={catalog}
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

      {/* ── Delete Confirmation Dialog ── */}
      {deletingRecord && (
        <AppModal
          title={`Remove Tax Entry #${deletingRecord.id}`}
          subtitle="CONFIRM TAX REMOVAL"
          onClose={() => {
            if (!deleteSubmitting) setDeletingRecord(null);
          }}
          closeDisabled={deleteSubmitting}
          size="md"
        >
          <div className="p-6 space-y-5 text-left">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Remove <strong>{deletingRecord.name}</strong> (
              {formatTaxRate(deletingRecord.rate, deletingRecord.rateType, currency)} ·{' '}
              <strong>{formatCurrency(deletingRecord.amount, currency)}</strong>) from{' '}
              <strong>Order {formatTaxOrderLabel(deletingRecord)}</strong>?
            </p>
            <ModalFormFooter
              onCancel={() => setDeletingRecord(null)}
              submitLabel={deleteSubmitting ? 'Removing…' : 'Remove Tax'}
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

export default OrderTaxesView;

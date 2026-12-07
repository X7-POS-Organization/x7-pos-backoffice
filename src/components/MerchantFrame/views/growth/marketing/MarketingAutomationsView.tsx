import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import {
  createMarketingAutomation,
  deleteMarketingAutomation,
  listMarketingAutomations,
  setMarketingAutomationActive,
  updateMarketingAutomation,
} from './marketing-automations-api';
import type {
  CreateMarketingAutomationPayload,
  MarketingAutomation,
  MarketingAutomationAction,
  MarketingAutomationTrigger,
  UpdateMarketingAutomationPayload,
} from './marketing-automations-types';
import { ACTION_OPTIONS, TRIGGER_OPTIONS, automationLabel } from './marketing-automations-helpers';
import { MarketingAutomationsGrid } from './MarketingAutomationsGrid';
import { ConfirmDeleteAutomationDialog, MarketingAutomationDetailsDrawer } from './MarketingAutomationDetailsDrawer';
import { MarketingAutomationFormDrawer } from './MarketingAutomationFormDrawer';
import { MarketingAutomationsQuickLaunch } from './MarketingAutomationsQuickLaunch';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingAutomationsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/** Título de la pantalla, en mayúsculas como el de las otras pantallas del Marketing System. */
export const MARKETING_AUTOMATIONS_TITLE = 'MARKETING AUTOMATIONS';
export const CREATE_AUTOMATION_LABEL = '+ CREATE AUTOMATION';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;

const filterControlClass =
  'h-9 px-3 rounded-lg border border-[#d5cfc4] bg-[#fcfcfb] text-xs font-semibold text-[#1d1c17] outline-none focus:border-[#ae001a] cursor-pointer font-poppins';

/**
 * Workspace de Marketing Automations (/app/marketing-system/marketing-automation): título con
 * + CREATE AUTOMATION (POST), filtros (nombre, trigger, acción) y el grid de automatizaciones del
 * merchant (Historia 10) con paginación del servidor, interruptor `active` (PUT), drawer de
 * detalle, editor (PUT) y baja lógica (DELETE); debajo, el Quick Launch (Historia 9) con PAUSE ALL AUTOMATIONS, RUN TRIGGER
 * TEST y EXPORT AUTOMATION CONFIG CSV. La barra inferior MarketingNavHub, con AUTOMATIONS activa,
 * la monta MerchantFrame.
 */
export const MarketingAutomationsView: React.FC<MarketingAutomationsViewProps> = ({ onNavigate }) => {
  // Filtros
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [triggerFilter, setTriggerFilter] = useState<MarketingAutomationTrigger | ''>('');
  const [actionFilter, setActionFilter] = useState<MarketingAutomationAction | ''>('');
  const [page, setPage] = useState(1);

  // Datos
  const [automations, setAutomations] = useState<MarketingAutomation[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Paneles
  const [detail, setDetail] = useState<MarketingAutomation | null>(null);
  const [editing, setEditing] = useState<MarketingAutomation | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MarketingAutomation | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(() => new Set());
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Búsqueda por nombre con debounce: vuelve a la primera página.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const handle = window.setTimeout(() => {
      setSearch(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [searchInput, search]);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listMarketingAutomations({
      page,
      limit: PAGE_SIZE,
      name: search,
      trigger: triggerFilter,
      action: actionFilter,
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    })
      .then((result) => {
        if (seq !== requestSeq.current) return;
        // Si la última página queda vacía (bajas desde otra sesión), se retrocede una.
        if (result.data.length === 0 && result.total > 0 && page > 1) {
          setPage(Math.max(1, result.totalPages));
          return;
        }
        setAutomations(result.data);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load marketing automations.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [page, search, triggerFilter, actionFilter, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const hasActiveFilters = Boolean(search || triggerFilter || actionFilter);

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setTriggerFilter('');
    setActionFilter('');
    setPage(1);
  };

  /** Refleja en el grid y en el drawer abierto el registro que devolvió el back-end. */
  const applyUpdate = (updated: MarketingAutomation) => {
    setAutomations((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    setDetail((current) => (current?.id === updated.id ? updated : current));
  };

  const setPending = (id: number, pending: boolean) =>
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });

  // Interruptor `active` del grid: PUT con solo ese campo y la fila toma la respuesta del back-end.
  const handleToggleActive = async (automation: MarketingAutomation, active: boolean) => {
    setPending(automation.id, true);
    try {
      const updated = await setMarketingAutomationActive(automation.id, active);
      applyUpdate(updated);
      showToast(`${automationLabel(updated)} ${updated.active ? 'activated' : 'paused'}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'The automation could not be updated.', 'error');
    } finally {
      setPending(automation.id, false);
    }
  };

  const openCreate = () => {
    setDetail(null);
    setEditing(null);
    setCreating(true);
  };

  // Alta: POST y el grid vuelve a la primera página sin filtros para que la nueva fila (la más
  // reciente) quede a la vista.
  const handleCreate = async (payload: CreateMarketingAutomationPayload) => {
    const created = await createMarketingAutomation(payload);
    setCreating(false);
    clearFilters();
    reload();
    showToast(`${automationLabel(created)} created.`);
  };

  // Editor: PUT con los campos cambiados; al guardar vuelve al detalle con los datos nuevos.
  const handleSubmitEdit = async (payload: UpdateMarketingAutomationPayload) => {
    if (!editing) return;
    const updated = await updateMarketingAutomation(editing.id, payload);
    applyUpdate(updated);
    setEditing(null);
    setDetail(updated);
    showToast(`${automationLabel(updated)} updated.`);
  };

  // Baja lógica: el registro queda con status DELETED (el listado del back-end ya no lo incluye).
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      const deleted = await deleteMarketingAutomation(deleteTarget.id);
      applyUpdate(deleted);
      setDeleteTarget(null);
      showToast(`${automationLabel(deleted)} deleted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'The automation could not be deleted.', 'error');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins pb-8"
      data-testid="marketing-automations-view"
    >
      <header
        data-testid="marketing-automations-title"
        className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm px-5 sm:px-6 py-5 font-poppins w-full min-w-0 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
      >
        <div className="min-w-0 flex-1">
          {onNavigate && <MarketingBackToHubButton onClick={() => onNavigate(MARKETING_HUB_ID)} />}
          <MarketingBreadcrumb icon="smart_toy" screen="Automations" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            {MARKETING_AUTOMATIONS_TITLE}
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Rules that run a marketing action (email, SMS, coupon or segment move) when a customer event occurs: a
            paid order, a new customer, inactivity or a birthday. Pause a rule with its Active toggle or open it to
            review and edit its configuration.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="self-start shrink-0 inline-flex items-center px-4 py-2 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer font-poppins"
        >
          {CREATE_AUTOMATION_LABEL}
        </button>
      </header>

      {/* Búsqueda y filtros */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-sm flex flex-col gap-3 w-full min-w-0">
        <div className="relative w-full">
          <span
            className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8c857b] text-[20px]"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search automations by name"
            aria-label="Search automations"
            className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#d5cfc4] bg-[#fcfcfb] text-sm text-[#1d1c17] placeholder:text-[#8c857b] outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]/30 font-poppins"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <select
              value={triggerFilter}
              onChange={(e) => {
                setTriggerFilter(e.target.value as MarketingAutomationTrigger | '');
                setPage(1);
              }}
              aria-label="Filter by trigger"
              className={filterControlClass}
            >
              <option value="">All triggers</option>
              {TRIGGER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value as MarketingAutomationAction | '');
                setPage(1);
              }}
              aria-label="Filter by action"
              className={filterControlClass}
            >
              <option value="">All actions</option>
              {ACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-3 rounded-lg border border-red-200 text-xs font-semibold text-[#ae001a] hover:bg-red-50 transition-colors cursor-pointer font-poppins"
              >
                Clear filters
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={reload}
            aria-label="Reload automations"
            title="Reload automations"
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-[#d5cfc4] bg-white text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              refresh
            </span>
          </button>
        </div>
      </div>

      <MarketingAutomationsGrid
        automations={automations}
        loading={loading}
        error={error}
        onRetry={reload}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        totalPages={totalPages}
        onPageChange={setPage}
        onSelect={(automation) => {
          setEditing(null);
          setDetail(automation);
        }}
        selectedId={detail?.id ?? editing?.id ?? null}
        onToggleActive={handleToggleActive}
        pendingIds={pendingIds}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        onCreate={openCreate}
      />

      {/* Historia 9: anclada justo encima de la MarketingNavHub mientras el área principal se desplaza. */}
      <MarketingAutomationsQuickLaunch
        onAutomationsChanged={(updated) => {
          updated.forEach(applyUpdate);
          reload();
        }}
        onNotify={showToast}
      />

      {detail && (
        <MarketingAutomationDetailsDrawer
          automation={detail}
          onClose={() => setDetail(null)}
          onEdit={(automation) => {
            setDetail(null);
            setEditing(automation);
          }}
          onDelete={setDeleteTarget}
        />
      )}

      {editing && (
        <MarketingAutomationFormDrawer
          key={editing.id}
          automation={editing}
          onSubmit={handleSubmitEdit}
          onClose={() => setEditing(null)}
        />
      )}

      {creating && (
        <MarketingAutomationFormDrawer mode="create" onSubmit={handleCreate} onClose={() => setCreating(false)} />
      )}

      {deleteTarget && (
        <ConfirmDeleteAutomationDialog
          automation={deleteTarget}
          submitting={deleteSubmitting}
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingAutomationsView;

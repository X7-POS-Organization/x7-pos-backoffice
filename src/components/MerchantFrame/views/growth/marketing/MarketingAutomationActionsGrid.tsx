import React, { useMemo, useState } from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import type { MarketingAutomationAction } from './marketing-automation-actions-types';
import {
  actionTypeBadge,
  actionTypeIcon,
  actionTypeLabel,
  formatActionDate,
  formatDelaySeconds,
  formatPayload,
  formatRawSeconds,
  sortAutomationActions,
  summarizePayload,
  targetKind,
} from './marketing-automation-actions-format';

export interface MarketingAutomationActionsGridProps {
  /** Filas a mostrar (activas y, si las hay, las borradas en esta sesión). El grid las ordena. */
  actions: readonly MarketingAutomationAction[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Acceso al alta desde el estado vacío. */
  onAddAction?: () => void;
  /** Baja lógica (DELETE): solo en acciones activas. */
  onDelete?: (action: MarketingAutomationAction) => void;
  pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 10;
const COLUMN_COUNT = 9;

const headerCell =
  'px-3 py-3 text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap';

const actionLabel = (action: MarketingAutomationAction) => `action #${action.id}`;

/** Badge de estado: active (verde) o deleted (gris), con el valor del back-end. */
const StatusBadge: React.FC<{ action: MarketingAutomationAction }> = ({ action }) => {
  const deleted = action.status === 'deleted';
  return (
    <span
      data-testid={`automation-action-${action.id}-status`}
      data-status={action.status}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-poppins ${
        deleted ? 'bg-zinc-200 text-zinc-700' : 'bg-emerald-100 text-emerald-800'
      }`}
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
        {deleted ? 'delete' : 'check_circle'}
      </span>
      {deleted ? 'Deleted' : 'Active'}
    </span>
  );
};

/** Detalle expandido: payload completo, fecha de alta y parámetros crudos. */
const ActionDetails: React.FC<{ action: MarketingAutomationAction }> = ({ action }) => {
  const payload = formatPayload(action.payload);
  const kind = targetKind(action.action_type);
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] font-poppins">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#76736a] mb-1.5">Payload</p>
        {payload ? (
          <pre
            data-testid={`automation-action-${action.id}-payload`}
            className="text-[11.5px] leading-relaxed font-mono bg-white border border-[#e8e2d8] rounded-lg p-3 max-h-60 overflow-auto whitespace-pre-wrap break-all text-[#1d1c17]"
          >
            {payload}
          </pre>
        ) : (
          <p className="text-xs italic text-[#8c857b]">No payload: the action runs with its defaults.</p>
        )}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs content-start">
        <dt className="text-[#76736a] font-semibold">Created at</dt>
        <dd className="text-[#1d1c17]" data-testid={`automation-action-${action.id}-created`}>
          {formatActionDate(action.created_at)}
        </dd>
        <dt className="text-[#76736a] font-semibold">Automation</dt>
        <dd className="text-[#1d1c17] break-words">
          {action.automation_name ?? 'Automation'} · ID {action.automation_id}
        </dd>
        <dt className="text-[#76736a] font-semibold">Step</dt>
        <dd className="text-[#1d1c17]">Sequence {action.sequence}</dd>
        <dt className="text-[#76736a] font-semibold">Target</dt>
        <dd className="text-[#1d1c17]">
          {action.target_id === null ? 'None' : `${kind ? `${kind} ` : ''}#${action.target_id}`}
        </dd>
        <dt className="text-[#76736a] font-semibold">Delay</dt>
        <dd className="text-[#1d1c17]">
          {formatDelaySeconds(action.delay_seconds)} ({formatRawSeconds(action.delay_seconds)})
        </dd>
        <dt className="text-[#76736a] font-semibold">Status</dt>
        <dd className="text-[#1d1c17]">{action.status}</dd>
      </dl>
    </div>
  );
};

/**
 * Grid central de Marketing Automation Actions (Historia 6): ID, Automation ID, Sequence,
 * Action Type, Target ID, Delay Seconds y Status, con payload y created_at en la propia fila
 * (resumen / fecha) y en el detalle expandible.
 * - Orden: sequence ascendente (desempate por automation_id y luego id); la cabecera Sequence
 *   lleva aria-sort="ascending" y cada fila indica su paso dentro del workflow ("1 of 3",
 *   donde 3 es el sequence más alto de esa automatización).
 * - delay_seconds se muestra legible (3600 → "1 hour", 90 → "1 min 30 s", 0 / null →
 *   "Immediate") sin perder los segundos crudos (línea secundaria y tooltip).
 * - Status: badge Active / Deleted según el status del back-end.
 * La paginación es local: el contenedor ya tiene todas las acciones (las usa el header).
 */
export const MarketingAutomationActionsGrid: React.FC<MarketingAutomationActionsGridProps> = ({
  actions,
  loading,
  error,
  onRetry,
  onAddAction,
  onDelete,
  pageSize = DEFAULT_PAGE_SIZE,
}) => {
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const sorted = useMemo(() => sortAutomationActions(actions), [actions]);

  // Profundidad de cada workflow (sequence más alto entre sus acciones activas).
  const depthByAutomation = useMemo(() => {
    const map = new Map<number, number>();
    for (const action of actions) {
      if (action.status === 'deleted') continue;
      map.set(action.automation_id, Math.max(map.get(action.automation_id) ?? 0, action.sequence));
    }
    return map;
  }, [actions]);

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const deletedCount = sorted.filter((action) => action.status === 'deleted').length;

  const toggleExpanded = (id: number) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <section
      aria-label="Automation actions grid"
      data-testid="marketing-automation-actions-grid"
      className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
    >
      <div className="px-4 py-3 bg-[#222222] flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">
          Workflow Execution Steps
        </span>
        <span className="text-white/60 text-xs font-poppins" aria-live="polite">
          {loading
            ? 'Loading…'
            : `${total} ${total === 1 ? 'action' : 'actions'}${deletedCount > 0 ? ` · ${deletedCount} deleted` : ''} · sequence ascending`}
        </span>
      </div>

      {error ? (
        <div className="px-6 py-12 text-center" role="alert" data-testid="automation-actions-error-state">
          <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
            error
          </span>
          <p className="mt-3 text-sm text-red-700 font-medium font-poppins">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer font-poppins"
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto" data-testid="automation-actions-scroll">
            <table className="w-full min-w-[880px] border-collapse text-sm" aria-label="Automation actions">
              <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
                <tr>
                  <th className={`${headerCell} w-10`}>
                    <span className="sr-only">Details</span>
                  </th>
                  <th className={`${headerCell} text-left`}>ID</th>
                  <th className={`${headerCell} text-left`}>Automation ID</th>
                  <th className={`${headerCell} text-left`} aria-sort="ascending">
                    <span className="inline-flex items-center gap-1 text-[#ae001a]">
                      Sequence
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_upward
                      </span>
                    </span>
                  </th>
                  <th className={`${headerCell} text-left`}>Action Type</th>
                  <th className={`${headerCell} text-left`}>Target ID</th>
                  <th className={`${headerCell} text-left`}>Delay Seconds</th>
                  <th className={`${headerCell} text-center`}>Status</th>
                  <th className={`${headerCell} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ebe3]">
                {loading && total === 0 ? (
                  [1, 2, 3].map((i) => (
                    <tr key={`skeleton-${i}`} data-testid="automation-actions-skeleton-row">
                      {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                        <td key={c} className="px-3 py-4">
                          <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : total === 0 ? (
                  <tr>
                    <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3" data-testid="automation-actions-empty-state">
                        <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                          account_tree
                        </span>
                        <p className="text-sm text-[#5f5e5e] font-poppins">
                          No automation actions yet. Add the first step of a workflow to see it here.
                        </p>
                        {onAddAction && (
                          <button
                            type="button"
                            onClick={onAddAction}
                            className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                          >
                            Add the first action
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((action) => {
                    const isExpanded = Boolean(expanded[action.id]);
                    const isDeleted = action.status === 'deleted';
                    const depth = depthByAutomation.get(action.automation_id);
                    const kind = targetKind(action.action_type);
                    const payloadSummary = summarizePayload(action.payload);
                    const detailsId = `automation-action-${action.id}-details`;
                    const rawDelay =
                      action.delay_seconds === null ? 'No delay configured' : `${action.delay_seconds} seconds`;
                    return (
                      <React.Fragment key={action.id}>
                        <tr
                          data-testid={`automation-action-row-${action.id}`}
                          className={`group border-l-2 hover:border-l-[#ae001a] hover:bg-[#ae001a]/[0.04] transition-colors duration-150 ${
                            isExpanded ? 'border-l-[#ae001a] bg-[#ae001a]/[0.03]' : 'border-l-transparent'
                          } ${isDeleted ? 'opacity-70' : ''}`}
                        >
                          <td className="pl-3 pr-0 py-3 align-top">
                            <button
                              type="button"
                              onClick={() => toggleExpanded(action.id)}
                              aria-expanded={isExpanded}
                              aria-controls={isExpanded ? detailsId : undefined}
                              aria-label={`${isExpanded ? 'Hide' : 'Show'} details of ${actionLabel(action)}`}
                              title={isExpanded ? 'Hide payload and details' : 'Show payload and details'}
                              className={`h-7 w-7 flex items-center justify-center rounded transition-colors cursor-pointer ${
                                isExpanded
                                  ? 'text-[#ae001a] bg-[#ae001a]/10'
                                  : 'text-[#5f5e5e] hover:text-[#ae001a] hover:bg-[#ae001a]/10'
                              }`}
                            >
                              <span
                                className={`material-symbols-outlined text-[20px] transition-transform duration-200 ${
                                  isExpanded ? 'rotate-90' : ''
                                }`}
                                aria-hidden="true"
                              >
                                chevron_right
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-3 align-top" data-testid={`automation-action-${action.id}-id`}>
                            <div className="font-bold text-[#1d1c17] group-hover:text-[#ae001a] transition-colors tabular-nums">
                              #{action.id}
                            </div>
                            <div className="text-[11px] text-[#8c857b] whitespace-nowrap" title="Created at">
                              {formatActionDate(action.created_at)}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top" data-testid={`automation-action-${action.id}-automation`}>
                            <div className="font-mono text-xs text-[#1d1c17]">#{action.automation_id}</div>
                            {action.automation_name && (
                              <div
                                className="text-[11px] text-[#5f5e5e] truncate max-w-[160px]"
                                title={action.automation_name}
                              >
                                {action.automation_name}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top" data-testid={`automation-action-${action.id}-sequence`}>
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <span
                                aria-hidden="true"
                                className={`h-7 min-w-7 px-1.5 inline-flex items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                                  isDeleted ? 'bg-zinc-200 text-zinc-600' : 'bg-[#ae001a] text-white'
                                }`}
                              >
                                {action.sequence}
                              </span>
                              {!isDeleted && depth ? (
                                <span className="text-[11px] text-[#8c857b]" aria-hidden="true">
                                  of {depth}
                                </span>
                              ) : null}
                              <span className="sr-only">
                                {!isDeleted && depth ? `Step ${action.sequence} of ${depth}` : `Step ${action.sequence}`}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <span
                              data-testid={`automation-action-${action.id}-type`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${actionTypeBadge(
                                action.action_type,
                              )}`}
                            >
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                {actionTypeIcon(action.action_type)}
                              </span>
                              {actionTypeLabel(action.action_type)}
                            </span>
                            {payloadSummary && (
                              <div
                                className="mt-1 text-[11px] text-[#5f5e5e] font-mono truncate max-w-[220px]"
                                title={action.payload ?? ''}
                              >
                                {payloadSummary}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top" data-testid={`automation-action-${action.id}-target`}>
                            {action.target_id === null ? (
                              <span className="text-[#a8a29a]">—</span>
                            ) : (
                              <>
                                <div className="font-mono text-xs text-[#1d1c17]">#{action.target_id}</div>
                                {kind && <div className="text-[11px] text-[#8c857b]">{kind}</div>}
                              </>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top" data-testid={`automation-action-${action.id}-delay`}>
                            <div
                              className="inline-flex items-center gap-1 font-semibold text-[#1d1c17] whitespace-nowrap"
                              title={rawDelay}
                            >
                              <span className="material-symbols-outlined text-[15px] text-[#8c857b]" aria-hidden="true">
                                {(action.delay_seconds ?? 0) > 0 ? 'schedule' : 'bolt'}
                              </span>
                              {formatDelaySeconds(action.delay_seconds)}
                            </div>
                            <div className="text-[11px] text-[#8c857b] font-mono tabular-nums whitespace-nowrap">
                              {formatRawSeconds(action.delay_seconds)}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-center">
                            <StatusBadge action={action} />
                          </td>
                          <td className="px-3 py-3 align-top">
                            <div className="flex items-center justify-end gap-0.5">
                              {onDelete && !isDeleted && (
                                <button
                                  type="button"
                                  onClick={() => onDelete(action)}
                                  aria-label={`Delete ${actionLabel(action)}`}
                                  title="Delete (logical: status becomes deleted)"
                                  className="p-1 rounded text-[#5f5e5e] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                    delete
                                  </span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr id={detailsId} data-testid={detailsId} className="bg-[#faf8f5]">
                            <td colSpan={COLUMN_COUNT} className="px-4 sm:px-6 py-4 border-l-2 border-l-[#ae001a]">
                              <div className="animate-fade-in">
                                <ActionDetails action={action} />
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePaginationFooter
            currentPage={currentPage}
            totalItems={total}
            pageSize={pageSize}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
};

export default MarketingAutomationActionsGrid;

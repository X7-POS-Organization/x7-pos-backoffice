import React from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import type { MarketingAutomation } from './marketing-automations-types';
import { automationLabel, formatAutomationDate } from './marketing-automations-helpers';
import { ActionTag, ActiveSwitch, AutomationStatusBadge, TriggerTag } from './MarketingAutomationBadges';

export interface MarketingAutomationsGridProps {
  automations: MarketingAutomation[];
  loading: boolean;
  /** Error de carga: sustituye la tabla por el aviso con "Retry". */
  error?: string | null;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Selección de fila: abre el drawer de detalle / editor de la automatización. */
  onSelect: (automation: MarketingAutomation) => void;
  /** Fila abierta en el drawer (queda resaltada). */
  selectedId?: number | null;
  /** Interruptor `active`: el contenedor hace el PUT y devuelve la fila actualizada. */
  onToggleActive: (automation: MarketingAutomation, active: boolean) => void;
  /** IDs con un PUT de `active` en curso (su interruptor queda bloqueado). */
  pendingIds?: ReadonlySet<number>;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /** Sin automatizaciones (y sin filtros): el aviso vacío ofrece crear la primera. */
  onCreate?: () => void;
}

const COLUMN_COUNT = 7;
const NO_PENDING: ReadonlySet<number> = new Set();

const headerCell =
  'px-3 py-3 text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap';

/**
 * Grid central de Marketing Automations (Historia 10): ID, Name, Trigger, Action, Active, Status
 * y Created At. Trigger y acción se muestran como tags de enum formateados ("On Order Paid"), el
 * status como badge de color (ACTIVE / DELETED) y `active` como interruptor booleano que persiste
 * con PUT. Seleccionar una fila abre el drawer de detalle / editor.
 * La paginación es del servidor: el contenedor pasa la página actual y el total.
 */
export const MarketingAutomationsGrid: React.FC<MarketingAutomationsGridProps> = ({
  automations,
  loading,
  error,
  onRetry,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onSelect,
  selectedId = null,
  onToggleActive,
  pendingIds = NO_PENDING,
  hasActiveFilters = false,
  onClearFilters,
  onCreate,
}) => (
  <section
    aria-label="Marketing automations grid"
    data-testid="marketing-automations-grid"
    className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
  >
    <div className="px-4 py-3 bg-[#222222] flex items-center justify-between gap-3">
      <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">Automation Rules</span>
      <span className="text-white/60 text-xs font-poppins" aria-live="polite">
        {loading ? 'Loading…' : error ? '—' : `${total} ${total === 1 ? 'automation' : 'automations'}`}
      </span>
    </div>

    {error ? (
      <div className="m-4 border border-red-300 bg-red-50 rounded-xl p-8 text-center" role="alert">
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="mt-3 text-red-700 font-medium">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer"
          >
            Retry
          </button>
        )}
      </div>
    ) : (
      <>
        <div className="overflow-x-auto" data-testid="marketing-automations-grid-scroll">
          <table className="w-full min-w-[760px] border-collapse text-sm" aria-label="Marketing automations">
            <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
              <tr>
                <th className={`${headerCell} text-left`}>ID</th>
                <th className={`${headerCell} text-left`}>Name</th>
                <th className={`${headerCell} text-left`}>Trigger</th>
                <th className={`${headerCell} text-left`}>Action</th>
                <th className={`${headerCell} text-left`}>Active</th>
                <th className={`${headerCell} text-center`}>Status</th>
                <th className={`${headerCell} text-left`}>Created At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ebe3]">
              {loading && automations.length === 0 ? (
                [1, 2, 3].map((i) => (
                  <tr key={`skeleton-${i}`} data-testid="marketing-automations-skeleton-row">
                    {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                      <td key={c} className="px-3 py-4">
                        <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : automations.length === 0 ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-3" data-testid="marketing-automations-empty-state">
                      <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                        {hasActiveFilters ? 'search_off' : 'smart_toy'}
                      </span>
                      <p className="text-sm text-[#5f5e5e] font-poppins">
                        {hasActiveFilters
                          ? 'No marketing automations match the current search or filters.'
                          : 'No marketing automations have been configured for this merchant yet.'}
                      </p>
                      {hasActiveFilters && onClearFilters && (
                        <button
                          type="button"
                          onClick={onClearFilters}
                          className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                        >
                          Clear filters
                        </button>
                      )}
                      {!hasActiveFilters && onCreate && (
                        <button
                          type="button"
                          onClick={onCreate}
                          className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                        >
                          Create the first automation
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                automations.map((automation) => {
                  const label = automationLabel(automation);
                  const selected = automation.id === selectedId;
                  const deleted = automation.status === 'deleted';
                  return (
                    <tr
                      key={automation.id}
                      data-testid={`automation-row-${automation.id}`}
                      data-selected={selected ? 'true' : undefined}
                      onClick={() => onSelect(automation)}
                      className={`group cursor-pointer border-l-2 hover:border-l-[#ae001a] hover:bg-[#ae001a]/[0.04] transition-colors duration-150 ${
                        selected ? 'border-l-[#ae001a] bg-[#ae001a]/[0.06]' : 'border-l-transparent'
                      } ${deleted ? 'opacity-70' : ''}`}
                    >
                      <td className="px-3 py-3 align-middle font-mono text-xs text-[#1d1c17] whitespace-nowrap">
                        #{automation.id}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          title="Open automation details"
                          onClick={(event) => {
                            // La fila también abre el drawer: se evita el doble disparo.
                            event.stopPropagation();
                            onSelect(automation);
                          }}
                          className="block min-w-[140px] max-w-[260px] break-words font-bold text-[#1d1c17] group-hover:text-[#ae001a] hover:underline transition-colors cursor-pointer text-left font-poppins"
                        >
                          {label}
                        </button>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <TriggerTag trigger={automation.trigger} testId={`automation-${automation.id}-trigger`} />
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <ActionTag action={automation.action} testId={`automation-${automation.id}-action`} />
                      </td>
                      <td className="px-3 py-3 align-middle" onClick={(event) => event.stopPropagation()}>
                        <ActiveSwitch
                          checked={automation.active}
                          label={`Active: ${label}`}
                          busy={pendingIds.has(automation.id)}
                          disabled={deleted}
                          disabledReason="Deleted automations cannot be changed"
                          onChange={(next) => onToggleActive(automation, next)}
                          testId={`automation-${automation.id}-active`}
                        />
                      </td>
                      <td className="px-3 py-3 align-middle text-center">
                        <AutomationStatusBadge status={automation.status} testId={`automation-${automation.id}-status`} />
                      </td>
                      <td className="px-3 py-3 align-middle text-[12px] text-[#5f5e5e] whitespace-nowrap">
                        {formatAutomationDate(automation.created_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePaginationFooter
          currentPage={page}
          totalItems={total}
          pageSize={pageSize}
          totalPages={Math.max(1, totalPages)}
          onPageChange={onPageChange}
        />
      </>
    )}
  </section>
);

export default MarketingAutomationsGrid;

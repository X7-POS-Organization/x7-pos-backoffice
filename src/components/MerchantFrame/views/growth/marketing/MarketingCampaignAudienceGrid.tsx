import React from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import type { MarketingCampaignAudience } from './marketing-campaign-audience-types';
import {
  AUDIENCE_STATUS_META,
  deliveryPhases,
  audienceTimestampParts,
  formatAudienceTimestamp,
  type DeliveryPhaseInfo,
  type DeliveryPhaseState,
} from './marketing-campaign-audience-format';

export interface MarketingCampaignAudienceGridProps {
  /** Filas de la página visible (ya filtradas por el header). */
  rows: readonly MarketingCampaignAudience[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  /** Filas que pasan los filtros (todas las páginas). */
  total: number;
  onPageChange: (page: number) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /**
   * Abre la ficha del cliente dentro de la SPA. El Customer ID es un enlace real a
   * /customers?customerId=<id>: sin este callback (o con Ctrl/⌘-clic) navega el navegador.
   */
  onOpenCustomer?: (customerId: number) => void;
}

const COLUMN_COUNT = 8;

const headerCell =
  'px-3 py-3 text-left text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap';

const PHASE_ICON: Record<DeliveryPhaseState, { icon: string; className: string; srText: string }> = {
  reached: { icon: 'check_circle', className: 'text-emerald-600', srText: 'reached' },
  failed: { icon: 'cancel', className: 'text-red-600', srText: 'failed' },
  pending: { icon: 'radio_button_unchecked', className: 'text-[#c9c2b6]', srText: 'not reached' },
};

/** Indicador de una fase de entrega: marca alcanzada / fallida / pendiente + su timestamp. */
const PhaseCell: React.FC<{ rowId: number; info: DeliveryPhaseInfo }> = ({ rowId, info }) => {
  const { phase, state, at } = info;
  const marker = PHASE_ICON[state];
  const parts = at ? audienceTimestampParts(at) : null;
  return (
    <td className="px-3 py-3 align-top">
      <div
        data-testid={`audience-${rowId}-phase-${phase.key}`}
        data-phase-state={state}
        className="flex items-start gap-1.5 whitespace-nowrap font-poppins"
      >
        <span className={`material-symbols-outlined text-[16px] ${marker.className}`} aria-hidden="true">
          {marker.icon}
        </span>
        <span className="sr-only">{`${phase.label}: ${marker.srText}`}</span>
        {state === 'reached' && at ? (
          <time
            dateTime={at}
            title={formatAudienceTimestamp(at)}
            className="flex flex-col text-xs leading-tight text-[#1d1c17] tabular-nums"
          >
            {parts ? (
              <>
                <span>{parts.date}</span>
                <span className="text-[11px] text-[#8c857b]">{parts.time}</span>
              </>
            ) : (
              formatAudienceTimestamp(at)
            )}
          </time>
        ) : state === 'reached' ? (
          <span className="text-[11px] italic text-[#8c857b]">No timestamp</span>
        ) : state === 'failed' ? (
          <span className="text-[11px] font-bold uppercase tracking-wider text-red-700">Failed</span>
        ) : (
          <span className="text-xs text-[#b5afa5]" aria-hidden="true">
            —
          </span>
        )}
      </div>
    </td>
  );
};

const LegendItem: React.FC<{ state: DeliveryPhaseState; label: string }> = ({ state, label }) => (
  <span className="inline-flex items-center gap-1">
    <span
      className={`material-symbols-outlined text-[14px] ${state === 'pending' ? 'text-white/40' : PHASE_ICON[state].className}`}
      aria-hidden="true"
    >
      {PHASE_ICON[state].icon}
    </span>
    {label}
  </span>
);

/**
 * Grid central de Campaign Audience (Historia 14): Campaign ID, Customer ID, Status, Sent At,
 * Delivered At, Opened At, Clicked At y Error Message (bindings id, marketing_campaign_id,
 * customer_id, status, sent_at, delivered_at, opened_at, clicked_at, error_message). Cada fase de
 * entrega muestra un indicador (alcanzada ✓ / fallida ✕ / pendiente ○) con su timestamp; los
 * mensajes de error de las filas FAILED van en rojo y el Customer ID enlaza con la ficha del
 * cliente. Estados de carga (skeleton), vacío (con o sin filtros) y error (con reintento).
 */
export const MarketingCampaignAudienceGrid: React.FC<MarketingCampaignAudienceGridProps> = ({
  rows,
  loading,
  error,
  onRetry,
  page,
  pageSize,
  total,
  onPageChange,
  hasActiveFilters = false,
  onClearFilters,
  onOpenCustomer,
}) => {
  if (error) {
    return (
      <div
        className="border border-red-300 bg-red-50 rounded-xl p-8 text-center font-poppins"
        role="alert"
        data-testid="audience-grid-error"
      >
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="mt-3 text-red-700 font-medium">{error}</p>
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
    );
  }

  const openCustomer = (event: React.MouseEvent<HTMLAnchorElement>, customerId: number) => {
    // Ctrl/⌘/Shift-clic o clic central: el navegador abre la URL directa (nueva pestaña, etc.).
    if (!onOpenCustomer || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    onOpenCustomer(customerId);
  };

  return (
    <div
      className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
      data-testid="marketing-campaign-audience-grid"
    >
      <div className="px-4 py-3 bg-[#222222] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">
          Audience Tracking Log
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/60 text-[10.5px] font-poppins">
          <LegendItem state="reached" label="Reached" />
          <LegendItem state="failed" label="Failed" />
          <LegendItem state="pending" label="Not reached" />
          <span className="text-xs" aria-live="polite">
            {loading ? 'Loading…' : `${total} ${total === 1 ? 'row' : 'rows'}`}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm" aria-label="Campaign audience tracking log">
          <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
            <tr>
              <th className={headerCell}>Campaign ID</th>
              <th className={headerCell}>Customer ID</th>
              <th className={headerCell}>Status</th>
              <th className={headerCell}>Sent At</th>
              <th className={headerCell}>Delivered At</th>
              <th className={headerCell}>Opened At</th>
              <th className={headerCell}>Clicked At</th>
              <th className={headerCell}>Error Message</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ebe3]">
            {loading && rows.length === 0 ? (
              [1, 2, 3].map((i) => (
                <tr key={`skeleton-${i}`} data-testid="audience-skeleton-row">
                  {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                    <td key={c} className="px-3 py-4">
                      <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-3" data-testid="audience-empty-state">
                    <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                      {hasActiveFilters ? 'search_off' : 'groups'}
                    </span>
                    <p className="text-sm text-[#5f5e5e] font-poppins">
                      {hasActiveFilters
                        ? 'No audience rows match the current search or filters.'
                        : 'No customers have been added to a campaign audience yet.'}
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
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const failed = row.status === 'failed';
                const meta = AUDIENCE_STATUS_META[row.status];
                return (
                  <tr
                    key={row.id}
                    data-testid={`audience-row-${row.id}`}
                    className={`border-l-2 hover:border-l-[#ae001a] hover:bg-[#ae001a]/[0.04] transition-colors duration-150 ${
                      failed ? 'border-l-red-500 bg-red-50/40' : 'border-l-transparent'
                    }`}
                  >
                    <td className="px-3 py-3 align-top">
                      <div className="font-mono text-xs font-bold text-[#1d1c17]">#{row.marketing_campaign_id}</div>
                      {row.campaign_name && (
                        <div
                          className="text-[11px] text-[#8c857b] truncate max-w-[180px] font-poppins"
                          title={row.campaign_name}
                        >
                          {row.campaign_name}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <a
                        href={customerDetailsPath(row.customer_id)}
                        onClick={(event) => openCustomer(event, row.customer_id)}
                        aria-label={`Open customer #${row.customer_id} details`}
                        title="Open customer details"
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#ae001a] hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          person
                        </span>
                        #{row.customer_id}
                      </a>
                      {row.customer_name && (
                        <div
                          className="text-[11px] text-[#8c857b] truncate max-w-[180px] font-poppins"
                          title={row.customer_name}
                        >
                          {row.customer_name}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        data-testid={`audience-${row.id}-status`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${meta.pill}`}
                      >
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          {meta.icon}
                        </span>
                        {meta.label}
                      </span>
                    </td>
                    {deliveryPhases(row).map((info) => (
                      <PhaseCell key={info.phase.key} rowId={row.id} info={info} />
                    ))}
                    <td className="px-3 py-3 align-top min-w-[200px] max-w-[280px]">
                      {row.error_message ? (
                        <p
                          data-testid={`audience-${row.id}-error`}
                          className={`flex items-start gap-1 text-xs break-words font-poppins ${
                            failed ? 'text-red-700 font-semibold' : 'text-[#5f5e5e]'
                          }`}
                        >
                          {failed && (
                            <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                              error
                            </span>
                          )}
                          <span className="min-w-0">{row.error_message}</span>
                        </p>
                      ) : failed ? (
                        <p data-testid={`audience-${row.id}-error`} className="text-xs italic text-red-700 font-poppins">
                          No error detail reported
                        </p>
                      ) : (
                        <span className="text-xs text-[#b5afa5]">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">No error</span>
                        </span>
                      )}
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
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        onPageChange={onPageChange}
      />
    </div>
  );
};

export default MarketingCampaignAudienceGrid;

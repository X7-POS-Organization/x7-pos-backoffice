import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import type { MarketingCampaign, MarketingCampaignChannel, MarketingCampaignStatus } from './marketing-campaigns-types';
import {
  CAMPAIGN_CHANNEL_ICONS,
  CAMPAIGN_STATUS_ICONS,
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUS_PILL,
  channelLabel,
  contentExcerpt,
  formatCampaignDate,
} from './marketing-campaigns-format';

export interface MarketingCampaignsGridProps {
  campaigns: MarketingCampaign[];
  loading: boolean;
  error?: string | null;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRetry?: () => void;
  /** Abre la ficha de la campaña (detalle completo y cambio de estado). */
  onView?: (campaign: MarketingCampaign) => void;
  /** Acción del estado vacío (abre + CREATE CAMPAIGN). */
  onCreateCampaign?: () => void;
}

const COLUMN_COUNT = 8;
const TOOLTIP_MAX_WIDTH = 320;
const TOOLTIP_HIDE_DELAY_MS = 120;

const headerCell =
  'px-3 py-3 text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap text-left';

/** Pill del estado de la campaña: color e icono propios de Draft, Scheduled, Sent y Cancelled. */
export const CampaignStatusPill: React.FC<{ status: MarketingCampaignStatus; testId?: string }> = ({
  status,
  testId,
}) => (
  <span
    data-testid={testId}
    data-status={status}
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${
      CAMPAIGN_STATUS_PILL[status] ?? CAMPAIGN_STATUS_PILL.draft
    }`}
  >
    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
      {CAMPAIGN_STATUS_ICONS[status] ?? 'help'}
    </span>
    {CAMPAIGN_STATUS_LABELS[status] ?? status}
  </span>
);

/** Insignia del canal (EMAIL, SMS, PUSH, INAPP, POPUP). */
export const CampaignChannelBadge: React.FC<{ channel: MarketingCampaignChannel }> = ({ channel }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#e8e2d8] bg-[#faf8f5] text-[10px] font-bold uppercase tracking-wider text-[#1d1c17] whitespace-nowrap font-poppins">
    <span className="material-symbols-outlined text-[13px] text-[#ae001a]" aria-hidden="true">
      {CAMPAIGN_CHANNEL_ICONS[channel] ?? 'campaign'}
    </span>
    {channelLabel(channel)}
  </span>
);

/**
 * Extracto del contenido. Si se recortó, el extracto es enfocable y muestra el texto completo
 * en un tooltip (role="tooltip", enlazado con aria-describedby) al pasar el ratón o al enfocar;
 * Escape lo cierra y el puntero puede moverse sobre él. Se pinta en un portal con posición fija
 * para que el scroll horizontal del grid no lo recorte.
 */
const ContentExcerpt: React.FC<{ campaign: MarketingCampaign }> = ({ campaign }) => {
  const { text, truncated } = contentExcerpt(campaign.content);
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);
  const [position, setPosition] = useState<React.CSSProperties | null>(null);
  const open = position !== null;

  const clearHideTimer = () => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    hideTimer.current = null;
  };

  const hide = useCallback(() => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setPosition(null);
  }, []);

  const scheduleHide = () => {
    clearHideTimer();
    hideTimer.current = window.setTimeout(hide, TOOLTIP_HIDE_DELAY_MS);
  };

  const show = () => {
    clearHideTimer();
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(TOOLTIP_MAX_WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const fitsBelow = window.innerHeight - rect.bottom >= 160 || rect.top < 160;
    setPosition(
      fitsBelow
        ? { top: rect.bottom + 6, left, maxWidth: width }
        : { bottom: window.innerHeight - rect.top + 6, left, maxWidth: width },
    );
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    // Un scroll de la página o del grid desplaza el extracto: el tooltip fijo se cierra.
    const onScroll = (event: Event) => {
      if (tooltipRef.current?.contains(event.target as Node)) return;
      hide();
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', hide);
    };
  }, [open, hide]);

  useEffect(
    () => () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    },
    [],
  );

  if (!truncated) {
    return (
      <span className="block max-w-[280px] text-xs text-[#1d1c17] font-poppins" data-testid={`marketing-campaign-${campaign.id}-content`}>
        {text || <span className="italic text-[#8c857b]">No content</span>}
      </span>
    );
  }

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        aria-describedby={tooltipId}
        data-testid={`marketing-campaign-${campaign.id}-content`}
        onMouseEnter={show}
        onMouseLeave={scheduleHide}
        onFocus={show}
        onBlur={hide}
        className="block max-w-[280px] text-xs text-[#1d1c17] cursor-help underline decoration-dotted decoration-[#8c857b] underline-offset-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#ae001a]/40 font-poppins"
      >
        {text}
      </span>
      {createPortal(
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          hidden={!open}
          onMouseEnter={clearHideTimer}
          onMouseLeave={scheduleHide}
          style={position ? { position: 'fixed', ...position } : undefined}
          className="z-[10000] max-h-60 overflow-y-auto rounded-lg bg-[#222222] text-white text-xs leading-relaxed px-3 py-2 shadow-2xl whitespace-pre-wrap break-words font-poppins"
        >
          {campaign.content}
        </div>,
        document.body,
      )}
    </>
  );
};

/**
 * Grid de Marketing Campaigns (Historia 4): ID, Name, Channel, Content snippet, Status, Scheduled
 * At y Created At de la entidad MarketingCampaign; cada fila muestra además merchant_id y
 * updated_at. El contenido se recorta con un tooltip accesible con el texto completo y el estado
 * es una pill con estilo propio para Draft, Scheduled, Sent y Cancelled. Estados de carga, vacío
 * y error; la tabla se desplaza en horizontal dentro de su propio contenedor (móvil).
 */
export const MarketingCampaignsGrid: React.FC<MarketingCampaignsGridProps> = ({
  campaigns,
  loading,
  error,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onRetry,
  onView,
  onCreateCampaign,
}) => (
  <section
    aria-label="Marketing campaigns grid"
    data-testid="marketing-campaigns-grid"
    className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
  >
    <div className="px-4 py-3 bg-[#222222] flex items-center justify-between gap-3">
      <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">Campaign Registry</span>
      <span className="text-white/60 text-xs font-poppins" aria-live="polite">
        {loading ? 'Loading…' : error ? 'Unavailable' : `${total} ${total === 1 ? 'campaign' : 'campaigns'}`}
      </span>
    </div>

    {error ? (
      <div role="alert" className="px-6 py-12 flex flex-col items-center gap-3 text-center" data-testid="marketing-campaigns-error">
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="text-sm text-red-700 font-medium font-poppins">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest rounded hover:bg-[#ae001a] transition-colors cursor-pointer font-poppins"
          >
            Retry
          </button>
        )}
      </div>
    ) : (
      <div className="overflow-x-auto" data-testid="marketing-campaigns-grid-scroll">
        <table className="w-full min-w-[960px] border-collapse text-sm" aria-label="Marketing campaigns" aria-busy={loading}>
          <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
            <tr>
              <th scope="col" className={headerCell}>
                ID
              </th>
              <th scope="col" className={headerCell}>
                Name
              </th>
              <th scope="col" className={headerCell}>
                Channel
              </th>
              <th scope="col" className={headerCell}>
                Content
              </th>
              <th scope="col" className={headerCell}>
                Status
              </th>
              <th scope="col" className={headerCell}>
                Scheduled At
              </th>
              <th scope="col" className={headerCell}>
                Created At
              </th>
              <th scope="col" className={`${headerCell} text-right`}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ebe3]">
            {loading && campaigns.length === 0 ? (
              [1, 2, 3].map((i) => (
                <tr key={`skeleton-${i}`} data-testid="marketing-campaigns-skeleton-row">
                  {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                    <td key={c} className="px-3 py-4">
                      <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : campaigns.length === 0 ? (
              <tr>
                <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-3" data-testid="marketing-campaigns-empty-state">
                    <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                      campaign
                    </span>
                    <p className="text-sm text-[#5f5e5e] font-poppins">No marketing campaigns yet for this merchant.</p>
                    {onCreateCampaign && (
                      <button
                        type="button"
                        onClick={onCreateCampaign}
                        className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                      >
                        Create the first campaign
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              campaigns.map((campaign) => (
                <tr
                  key={campaign.id}
                  data-testid={`marketing-campaign-row-${campaign.id}`}
                  className="group border-l-2 border-l-transparent hover:border-l-[#ae001a] hover:bg-[#ae001a]/[0.04] transition-colors duration-150"
                >
                  <td className="px-3 py-3 align-top font-mono text-xs text-[#1d1c17] whitespace-nowrap">#{campaign.id}</td>
                  <td className="px-3 py-3 align-top min-w-[180px] max-w-[260px]">
                    {onView ? (
                      <button
                        type="button"
                        onClick={() => onView(campaign)}
                        className="font-bold text-[#1d1c17] group-hover:text-[#ae001a] hover:underline transition-colors cursor-pointer text-left break-words font-poppins"
                      >
                        {campaign.name}
                      </button>
                    ) : (
                      <span className="font-bold text-[#1d1c17] break-words font-poppins">{campaign.name}</span>
                    )}
                    <div
                      className="text-[11px] text-[#8c857b] font-poppins"
                      data-testid={`marketing-campaign-${campaign.id}-meta`}
                    >
                      Merchant #{campaign.merchant_id} · Updated {formatCampaignDate(campaign.updated_at)}
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <CampaignChannelBadge channel={campaign.channel} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <ContentExcerpt campaign={campaign} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <CampaignStatusPill status={campaign.status} testId={`marketing-campaign-${campaign.id}-status`} />
                  </td>
                  <td
                    className="px-3 py-3 align-top text-xs text-[#1d1c17] whitespace-nowrap font-poppins"
                    data-testid={`marketing-campaign-${campaign.id}-scheduled`}
                  >
                    {campaign.scheduled_at ? (
                      formatCampaignDate(campaign.scheduled_at)
                    ) : (
                      <span className="italic text-[#8c857b]">Not scheduled</span>
                    )}
                  </td>
                  <td
                    className="px-3 py-3 align-top text-xs text-[#1d1c17] whitespace-nowrap font-poppins"
                    data-testid={`marketing-campaign-${campaign.id}-created`}
                  >
                    {formatCampaignDate(campaign.created_at)}
                  </td>
                  <td className="px-3 py-3 align-top text-right">
                    {onView && (
                      <button
                        type="button"
                        onClick={() => onView(campaign)}
                        aria-label={`View campaign ${campaign.name}`}
                        title="View details and change status"
                        className="p-1 rounded text-[#5f5e5e] hover:text-[#ae001a] hover:bg-[#ae001a]/10 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          visibility
                        </span>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )}

    {!error && (
      <TablePaginationFooter
        currentPage={page}
        totalItems={total}
        pageSize={pageSize}
        totalPages={Math.max(1, totalPages)}
        onPageChange={onPageChange}
      />
    )}
  </section>
);

export default MarketingCampaignsGrid;

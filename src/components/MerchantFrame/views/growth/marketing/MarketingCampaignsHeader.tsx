import React from 'react';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';
import {
  MARKETING_CAMPAIGN_CHANNELS,
  MARKETING_CAMPAIGN_STATUSES,
  type MarketingCampaignMetrics,
  type MarketingCampaignVisibleStatus,
} from './marketing-campaigns-types';
import {
  CAMPAIGN_CHANNEL_ICONS,
  CAMPAIGN_CHANNEL_LABELS,
  CAMPAIGN_STATUS_ICONS,
  CAMPAIGN_STATUS_KPI_LABELS,
  formatCampaignDate,
  percentOf,
} from './marketing-campaigns-format';

export const MARKETING_CAMPAIGNS_TITLE = 'MARKETING CAMPAIGNS COMMAND HUB';
export const CREATE_CAMPAIGN_LABEL = '+ CREATE CAMPAIGN';

export interface MarketingCampaignsHeaderProps {
  /** Métricas de todas las campañas del merchant (null mientras no hay datos). */
  metrics: MarketingCampaignMetrics | null;
  loading: boolean;
  error?: string | null;
  /** + CREATE CAMPAIGN: abre el panel de alta. */
  onCreateCampaign: () => void;
  onRefresh?: () => void;
  /** Vuelve al MARKETING SYSTEM COMMAND HUB. */
  onBackToHub?: () => void;
}

type KpiAccent = 'red' | 'sky' | 'amber' | 'emerald' | 'zinc';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  sky: 'border-sky-500',
  amber: 'border-amber-500',
  emerald: 'border-emerald-500',
  zinc: 'border-zinc-500',
};

/** Acento de cada estado: el mismo color que su pill en el grid. */
const STATUS_ACCENT: Record<MarketingCampaignVisibleStatus, KpiAccent> = {
  draft: 'sky',
  scheduled: 'amber',
  sent: 'emerald',
  cancelled: 'zinc',
};

const KpiCard: React.FC<{
  id: string;
  title: string;
  value: string;
  subtitle: string;
  icon: string;
  accent: KpiAccent;
  loading: boolean;
}> = ({ id, title, value, subtitle, icon, accent, loading }) => (
  <div
    data-testid={`marketing-campaigns-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div
      className="text-lg xl:text-xl font-extrabold leading-tight truncate tabular-nums font-poppins"
      data-testid={`marketing-campaigns-kpi-${id}-value`}
    >
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

/** Subtítulo de cada tarjeta de estado. */
function statusSubtitle(status: MarketingCampaignVisibleStatus, metrics: MarketingCampaignMetrics | null): string {
  if (status === 'scheduled') {
    const next = metrics?.next_scheduled_at;
    if (!next) return 'No sends queued';
    // La consulta ordena por scheduled_at ascendente: si el primero ya pasó, está atrasado.
    const overdue = new Date(next).getTime() < Date.now();
    return `${overdue ? 'Overdue since' : 'Next send'} ${formatCampaignDate(next)}`;
  }
  return `${percentOf(metrics?.by_status[status] ?? 0, metrics?.total ?? 0)}% of campaigns`;
}

/**
 * Header de Marketing Campaigns (Historia 3): título MARKETING CAMPAIGNS COMMAND HUB, botón
 * + CREATE CAMPAIGN, tarjetas KPI con las campañas activas y el conteo por estado (DRAFT,
 * SCHEDULED, SENT, CANCELLED) e indicadores del desglose por canal (EMAIL, SMS, PUSH, INAPP,
 * POPUP). Todas las cifras cubren todas las campañas del merchant, no solo la página del grid.
 */
export const MarketingCampaignsHeader: React.FC<MarketingCampaignsHeaderProps> = ({
  metrics,
  loading,
  error,
  onCreateCampaign,
  onRefresh,
  onBackToHub,
}) => {
  const total = metrics?.total ?? 0;
  const showValues = !loading || metrics !== null;

  return (
    <header
      data-testid="marketing-campaigns-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {onBackToHub && <MarketingBackToHubButton onClick={onBackToHub} />}
          <MarketingBreadcrumb icon="campaign" screen="Campaigns" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            {MARKETING_CAMPAIGNS_TITLE}
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Plan, schedule and audit every campaign the merchant sends by email, SMS, push, in-app message or pop-up.
            Counts cover all of the merchant&apos;s campaigns by publication status and channel; deleted campaigns are
            excluded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              Refresh metrics
            </button>
          )}
          <button
            type="button"
            onClick={onCreateCampaign}
            className="inline-flex items-center px-4 py-2 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer font-poppins"
          >
            {CREATE_CAMPAIGN_LABEL}
          </button>
        </div>
      </div>

      <section
        aria-label="Campaign status KPIs"
        className="px-5 sm:px-6 pb-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="active"
          title="ACTIVE CAMPAIGNS"
          value={String(metrics?.active ?? 0)}
          subtitle={`${total} total · ${metrics?.by_status.cancelled ?? 0} cancelled`}
          icon="campaign"
          accent="red"
          loading={!showValues}
        />
        {MARKETING_CAMPAIGN_STATUSES.map((status) => (
          <KpiCard
            key={status}
            id={status}
            title={CAMPAIGN_STATUS_KPI_LABELS[status]}
            value={String(metrics?.by_status[status] ?? 0)}
            subtitle={statusSubtitle(status, metrics)}
            icon={CAMPAIGN_STATUS_ICONS[status]}
            accent={STATUS_ACCENT[status]}
            loading={!showValues}
          />
        ))}
      </section>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            id="marketing-campaigns-channel-breakdown"
            className="text-[10px] font-bold uppercase tracking-wider text-[#76736a] font-poppins"
          >
            Channel breakdown
          </span>
          <p className="text-[11px] text-[#5f5e5e] font-poppins" aria-live="polite" role={error ? 'alert' : undefined}>
            {error
              ? error
              : loading && !metrics
                ? 'Loading campaign metrics…'
                : `${total} ${total === 1 ? 'campaign' : 'campaigns'} across ${MARKETING_CAMPAIGN_CHANNELS.length} channels`}
          </p>
        </div>
        <ul
          aria-labelledby="marketing-campaigns-channel-breakdown"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 w-full min-w-0"
        >
          {MARKETING_CAMPAIGN_CHANNELS.map((channel) => {
            const count = metrics?.by_channel[channel] ?? 0;
            const share = percentOf(count, total);
            const label = CAMPAIGN_CHANNEL_LABELS[channel];
            return (
              <li
                key={channel}
                data-testid={`marketing-campaigns-channel-${channel}`}
                className="bg-white border border-[#e8e2d8] rounded-lg px-3 py-2 min-w-0 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-bold tracking-wider text-[#1d1c17] font-poppins">
                    <span className="material-symbols-outlined text-[16px] text-[#ae001a] shrink-0" aria-hidden="true">
                      {CAMPAIGN_CHANNEL_ICONS[channel]}
                    </span>
                    <span className="truncate">{label}</span>
                  </span>
                  <span
                    className="text-sm font-extrabold tabular-nums text-[#1d1c17] font-poppins"
                    data-testid={`marketing-campaigns-channel-${channel}-count`}
                  >
                    {showValues ? count : '…'}
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label={`${label} share of campaigns`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={share}
                  aria-valuetext={`${share}% (${count} of ${total})`}
                  className="h-1.5 w-full bg-[#f1ece4] rounded-full overflow-hidden"
                >
                  <div className="h-full bg-[#ae001a] rounded-full transition-all duration-300" style={{ width: `${share}%` }} />
                </div>
                <span className="text-[10px] text-[#8c857b] font-poppins">
                  {showValues ? `${share}% of campaigns` : 'Loading…'}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </header>
  );
};

export default MarketingCampaignsHeader;

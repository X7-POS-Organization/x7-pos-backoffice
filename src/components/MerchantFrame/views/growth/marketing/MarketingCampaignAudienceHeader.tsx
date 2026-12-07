import React, { useMemo } from 'react';
import type { MarketingCampaignAudience } from './marketing-campaign-audience-types';
import {
  AUDIENCE_TRACKING_STATES,
  computeAudienceMetrics,
  formatRate,
  hasAudienceFilters,
  type AudienceTrackingState,
} from './marketing-campaign-audience-metrics';
import { AUDIENCE_STATUS_META } from './marketing-campaign-audience-format';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';

export interface MarketingCampaignAudienceHeaderProps {
  /** Toda la audiencia del merchant (todas las páginas): las métricas no siguen los filtros. */
  rows: readonly MarketingCampaignAudience[];
  loading: boolean;
  error?: string | null;
  /** Búsqueda por ID de cliente o estado (filtra el grid). */
  search: string;
  onSearchChange: (value: string) => void;
  /** Estado de seguimiento elegido en los chips ('' = todos; filtra el grid). */
  statusFilter: AudienceTrackingState | '';
  onStatusFilterChange: (status: AudienceTrackingState | '') => void;
  /** Filas que pasan los filtros (las que muestra el grid). */
  matchingCount: number;
  onClearFilters: () => void;
  onBackToHub: () => void;
  onRefresh?: () => void;
}

type KpiAccent = 'red' | 'emerald' | 'amber' | 'zinc';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  emerald: 'border-emerald-500',
  amber: 'border-amber-500',
  zinc: 'border-zinc-500',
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
    data-testid={`audience-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div
      data-testid={`audience-kpi-${id}-value`}
      className="text-lg xl:text-xl font-extrabold leading-tight truncate tabular-nums font-poppins"
      title={value}
    >
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

const chipClass = (active: boolean) =>
  `inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold tracking-wide transition-colors duration-200 cursor-pointer font-poppins ${
    active
      ? 'bg-[#ae001a] border-[#ae001a] text-white shadow-xs'
      : 'bg-white border-[#e8e2d8] text-[#1d1c17] hover:border-[#ae001a] hover:text-[#ae001a]'
  }`;

const countClass = (active: boolean) =>
  `px-1.5 rounded-full text-[10px] font-bold tabular-nums ${active ? 'bg-white/20' : 'bg-[#f1ece4] text-[#5f5e5e]'}`;

/**
 * Header de Campaign Audience (Historia 13): título CAMPAIGN AUDIENCE TRACKING HUB, KPIs de
 * engagement (audiencia total, éxito de entrega, open rate y CTR) calculados sobre TODA la
 * audiencia, resumen por estado de seguimiento (PENDING, SENT, DELIVERED, OPENED, CLICKED,
 * FAILED) y búsqueda por ID de cliente o estado. Los chips de estado y la búsqueda filtran el grid;
 * las métricas no cambian con los filtros (miden la audiencia completa).
 */
export const MarketingCampaignAudienceHeader: React.FC<MarketingCampaignAudienceHeaderProps> = ({
  rows,
  loading,
  error,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  matchingCount,
  onClearFilters,
  onBackToHub,
  onRefresh,
}) => {
  const metrics = useMemo(() => computeAudienceMetrics(rows), [rows]);
  const hasFilters = hasAudienceFilters({ search, status: statusFilter });

  return (
    <header
      data-testid="marketing-campaign-audience-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <MarketingBackToHubButton onClick={onBackToHub} />
          <MarketingBreadcrumb icon="groups" screen="Campaign Audience" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            CAMPAIGN AUDIENCE TRACKING HUB
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Delivery, open and click tracking for every customer targeted by your marketing campaigns. Metrics cover
            the whole audience; search by customer ID or status, or pick a tracking state, to narrow the log below.
          </p>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="self-start shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Refresh metrics
          </button>
        )}
      </div>

      <section
        aria-label="Audience engagement KPIs"
        className="px-5 sm:px-6 pb-5 grid grid-cols-2 xl:grid-cols-4 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="total"
          title="Total audience"
          value={String(metrics.total)}
          subtitle={`${metrics.delivered} reached · ${metrics.counts.pending} pending`}
          icon="groups"
          accent="red"
          loading={loading}
        />
        <KpiCard
          id="delivery"
          title="Delivery success"
          value={formatRate(metrics.deliverySuccessRate)}
          subtitle={
            metrics.attempted > 0
              ? `${metrics.delivered} of ${metrics.attempted} dispatched delivered`
              : 'No dispatched messages yet'
          }
          icon="mark_email_read"
          accent="emerald"
          loading={loading}
        />
        <KpiCard
          id="open-rate"
          title="Open rate"
          value={formatRate(metrics.openRate)}
          subtitle={
            metrics.delivered > 0 ? `${metrics.opened} of ${metrics.delivered} delivered opened` : 'Nothing delivered yet'
          }
          icon="drafts"
          accent="amber"
          loading={loading}
        />
        <KpiCard
          id="ctr"
          title="Click-through rate"
          value={formatRate(metrics.clickThroughRate)}
          subtitle={
            metrics.delivered > 0 ? `${metrics.clicked} of ${metrics.delivered} delivered clicked` : 'Nothing delivered yet'
          }
          icon="ads_click"
          accent="zinc"
          loading={loading}
        />
      </section>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by tracking state">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#76736a] mr-1 font-poppins">
            Tracking states
          </span>
          <button
            type="button"
            onClick={() => onStatusFilterChange('')}
            aria-pressed={statusFilter === ''}
            data-testid="audience-state-all"
            className={chipClass(statusFilter === '')}
          >
            ALL
            <span className={countClass(statusFilter === '')}>{loading ? '…' : metrics.total}</span>
          </button>
          {AUDIENCE_TRACKING_STATES.map((state) => {
            const active = statusFilter === state;
            const meta = AUDIENCE_STATUS_META[state];
            return (
              <button
                key={state}
                type="button"
                onClick={() => onStatusFilterChange(active ? '' : state)}
                aria-pressed={active}
                data-testid={`audience-state-${state}`}
                className={chipClass(active)}
              >
                <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : meta.dot}`} aria-hidden="true" />
                {meta.label}
                <span className={countClass(active)} data-testid={`audience-state-${state}-count`}>
                  {loading ? '…' : metrics.counts[state]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8c857b] text-[20px]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by customer ID or status (e.g. 42, failed)"
              aria-label="Search audience by customer ID or status"
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#d5cfc4] bg-white text-sm text-[#1d1c17] placeholder:text-[#8c857b] outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]/30 font-poppins"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[11px] text-[#5f5e5e] font-poppins" aria-live="polite" data-testid="audience-filter-summary">
              {error
                ? error
                : loading
                  ? 'Loading audience…'
                  : hasFilters
                    ? `${matchingCount} of ${metrics.total} audience rows match`
                    : `${metrics.total} audience rows · ${metrics.counts.failed} failed`}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="h-8 px-3 rounded-lg border border-red-200 text-xs font-semibold text-[#ae001a] hover:bg-red-50 transition-colors cursor-pointer font-poppins"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default MarketingCampaignAudienceHeader;

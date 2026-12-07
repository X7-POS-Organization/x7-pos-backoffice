import React, { useId, useMemo } from 'react';
import type { MarketingAutomationAction } from './marketing-automation-actions-types';
import { actionTypeIcon, actionTypeLabel } from './marketing-automation-actions-format';
import { computeAutomationActionMetrics, formatSequenceDepth } from './marketing-automation-actions-metrics';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';

export const AUTOMATION_ACTIONS_HUB_TITLE = 'AUTOMATION ACTIONS WORKFLOW HUB';
export const ADD_AUTOMATION_ACTION_LABEL = '+ ADD AUTOMATION ACTION';

export interface MarketingAutomationActionsHeaderProps {
  /** TODAS las acciones activas del merchant (todas las páginas), no solo la página visible. */
  actions: readonly MarketingAutomationAction[];
  loading: boolean;
  error?: string | null;
  /** + ADD AUTOMATION ACTION: abre el panel de alta. */
  onAddAction: () => void;
  onRefresh?: () => void;
  /** Vuelve al MARKETING SYSTEM COMMAND HUB. */
  onBackToHub?: () => void;
}

type KpiAccent = 'red' | 'emerald' | 'amber' | 'zinc';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  emerald: 'border-emerald-500',
  amber: 'border-amber-500',
  zinc: 'border-zinc-500',
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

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
    data-testid={`automation-actions-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div className="text-lg xl:text-xl font-extrabold leading-tight truncate tabular-nums font-poppins" title={value}>
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug break-words font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

/**
 * Header del workspace Marketing Automation Actions (Historia 8): título AUTOMATION ACTIONS
 * WORKFLOW HUB, botón + ADD AUTOMATION ACTION y contadores calculados sobre todas las acciones
 * activas del merchant: total de acciones, conteo por action_type y profundidad media de la
 * secuencia de ejecución (media del `sequence` más alto de cada automatización).
 * Misma estética que el Command Header de Billing (tarjetas #222222 con borde superior de color,
 * Poppins, etiquetas en mayúsculas y rojo corporativo #ae001a).
 */
export const MarketingAutomationActionsHeader: React.FC<MarketingAutomationActionsHeaderProps> = ({
  actions,
  loading,
  error,
  onAddAction,
  onRefresh,
  onBackToHub,
}) => {
  const byTypeLabelId = useId();
  const metrics = useMemo(() => computeAutomationActionMetrics(actions), [actions]);
  // Sin datos por un error de carga no se muestran ceros engañosos.
  const unavailable = Boolean(error) && actions.length === 0;
  const show = (value: string) => (unavailable ? '—' : value);

  return (
    <header
      data-testid="marketing-automation-actions-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {onBackToHub && <MarketingBackToHubButton onClick={onBackToHub} />}
          <MarketingBreadcrumb icon="account_tree" screen="Automation Actions" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            {AUTOMATION_ACTIONS_HUB_TITLE}
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Execution steps of every marketing automation. Each action runs in sequence order, optionally after a
            delay, and sends a message, moves a coupon, segment or loyalty balance, alerts a manager or calls a
            webhook. Counters cover every active action of the merchant.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              Refresh metrics
            </button>
          )}
          <button
            type="button"
            onClick={onAddAction}
            className="h-9 px-4 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest inline-flex items-center transition-colors cursor-pointer font-poppins"
          >
            {ADD_AUTOMATION_ACTION_LABEL}
          </button>
        </div>
      </div>

      <section
        aria-label="Automation action metrics"
        className="px-5 sm:px-6 pb-5 grid grid-cols-2 xl:grid-cols-4 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="total"
          title="Total actions"
          value={show(String(metrics.totalActions))}
          subtitle={`Across ${plural(metrics.automationCount, 'automation', 'automations')}`}
          icon="format_list_numbered"
          accent="red"
          loading={loading}
        />
        <KpiCard
          id="depth"
          title="Avg. sequence depth"
          value={show(formatSequenceDepth(metrics.averageSequenceDepth))}
          subtitle="Average highest step per automation"
          icon="stairs"
          accent="emerald"
          loading={loading}
        />
        <KpiCard
          id="deepest"
          title="Deepest workflow"
          value={show(metrics.deepest ? plural(metrics.deepest.depth, 'step', 'steps') : '0 steps')}
          subtitle={
            metrics.deepest
              ? `${metrics.deepest.automationName ?? 'Automation'} · ID ${metrics.deepest.automationId}`
              : 'No workflows yet'
          }
          icon="account_tree"
          accent="amber"
          loading={loading}
        />
        <KpiCard
          id="types"
          title="Action types in use"
          value={show(`${metrics.typesInUse} / ${metrics.byType.length}`)}
          subtitle={
            metrics.topType
              ? `Most used: ${actionTypeLabel(metrics.topType.type)} (${metrics.topType.count})`
              : 'No actions yet'
          }
          icon="category"
          accent="zinc"
          loading={loading}
        />
      </section>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            id={byTypeLabelId}
            className="text-[10px] font-bold uppercase tracking-wider text-[#76736a] mr-1 font-poppins"
          >
            Actions by type
          </span>
          <ul aria-labelledby={byTypeLabelId} className="flex flex-wrap items-center gap-2">
            {metrics.byType.map((entry) => (
              <li
                key={entry.type}
                data-testid={`automation-actions-type-count-${entry.type}`}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold font-poppins ${
                  entry.count > 0
                    ? 'bg-white border-[#e8e2d8] text-[#1d1c17]'
                    : 'bg-transparent border-dashed border-[#e0d9cd] text-[#8c857b]'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {actionTypeIcon(entry.type)}
                </span>
                {actionTypeLabel(entry.type)}
                <span
                  className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                    entry.count > 0 ? 'bg-[#ae001a] text-white' : 'bg-[#f1ece4] text-[#8c857b]'
                  }`}
                >
                  {loading ? '…' : show(String(entry.count))}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p
          className={`text-[11px] font-poppins ${error ? 'text-red-700 font-semibold' : 'text-[#5f5e5e]'}`}
          aria-live="polite"
        >
          {error
            ? error
            : loading
              ? 'Loading…'
              : `${metrics.delayedActions} delayed · ${metrics.immediateActions} immediate`}
        </p>
      </div>
    </header>
  );
};

export default MarketingAutomationActionsHeader;

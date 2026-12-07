import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { MARKETING_HUB_ID } from './marketing-navigation';
import {
  BroadcastIncompleteError,
  broadcastInstantCampaign,
  bulkRescheduleCampaigns,
  createMarketingCampaign,
  getMarketingCampaignMetrics,
  listAllMarketingCampaigns,
  listMarketingCampaigns,
  listReschedulableCampaigns,
  updateMarketingCampaign,
  type BulkRescheduleResult,
} from './marketing-campaigns-api';
import type {
  CreateMarketingCampaignPayload,
  MarketingCampaign,
  MarketingCampaignMetrics,
  MarketingCampaignVisibleStatus,
} from './marketing-campaigns-types';
import { CAMPAIGN_STATUS_KPI_LABELS, channelLabel } from './marketing-campaigns-format';
import { buildCampaignAnalyticsCsv, campaignAnalyticsFileName, downloadCsvFile } from './marketing-campaigns-analytics';
import { MarketingCampaignsHeader } from './MarketingCampaignsHeader';
import { MarketingCampaignCreateDrawer } from './MarketingCampaignCreateDrawer';
import { MarketingCampaignsGrid } from './MarketingCampaignsGrid';
import { MarketingCampaignDetailsDrawer } from './MarketingCampaignDetailsDrawer';
import { MarketingCampaignsQuickLaunch } from './MarketingCampaignsQuickLaunch';
import { MarketingCampaignBroadcastModal, type BroadcastPayload } from './MarketingCampaignBroadcastModal';
import { MarketingCampaignBulkRescheduleModal } from './MarketingCampaignBulkRescheduleModal';

export interface MarketingCampaignsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

const PAGE_SIZE = 10;

/**
 * Workspace de Marketing Campaigns (/app/marketing-system/marketing-campaign).
 * La barra inferior MarketingNavHub, con CAMPAIGNS activa, la monta MerchantFrame.
 *
 * Historia 3: header MARKETING CAMPAIGNS COMMAND HUB con las métricas de todas las campañas del
 * merchant (por estado y por canal) y + CREATE CAMPAIGN, que da de alta la campaña (POST) y
 * refresca header y grid.
 * Historia 4: grid paginado de campañas (más recientes primero) con extracto de contenido y
 * tooltip, pills de estado y ficha con cambio de estado (PUT); tras cada cambio se actualizan
 * la pill y las métricas.
 * Historia 2: Quick Launch fijo al pie, debajo del grid: BROADCAST INSTANT CAMPAIGN (POST + PUT
 * a SENT), BULK RESCHEDULE (un PUT por campaña) y EXPORT CAMPAIGN ANALYTICS (CSV en el cliente
 * con todas las campañas).
 */
export const MarketingCampaignsView: React.FC<MarketingCampaignsViewProps> = ({ onNavigate }) => {
  const [reloadKey, setReloadKey] = useState(0);

  // Métricas del header (conteos por estado y canal sobre todas las campañas)
  const [metrics, setMetrics] = useState<MarketingCampaignMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const metricsSeq = useRef(0);

  // Grid (paginación del servidor)
  const [page, setPage] = useState(1);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listSeq = useRef(0);

  // Paneles
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<MarketingCampaign | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const seq = ++metricsSeq.current;
    setMetricsLoading(true);
    setMetricsError(null);
    getMarketingCampaignMetrics()
      .then((data) => {
        if (seq === metricsSeq.current) setMetrics(data);
      })
      .catch((err: unknown) => {
        if (seq !== metricsSeq.current) return;
        setMetricsError(err instanceof Error ? err.message : 'Failed to load the campaign metrics.');
      })
      .finally(() => {
        if (seq === metricsSeq.current) setMetricsLoading(false);
      });
  }, [reloadKey]);

  useEffect(() => {
    const seq = ++listSeq.current;
    setLoading(true);
    setError(null);
    listMarketingCampaigns({ page, limit: PAGE_SIZE, sortBy: 'createdAt', sortOrder: 'DESC' })
      .then((result) => {
        if (seq !== listSeq.current) return;
        // Si la página actual quedó vacía (menos campañas que antes), se retrocede a la última.
        if (result.data.length === 0 && result.total > 0 && page > 1) {
          setPage(Math.max(1, result.totalPages));
          return;
        }
        setCampaigns(result.data);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      })
      .catch((err: unknown) => {
        if (seq !== listSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load marketing campaigns.');
      })
      .finally(() => {
        if (seq === listSeq.current) setLoading(false);
      });
  }, [page, reloadKey]);

  const handleCreate = async (payload: CreateMarketingCampaignPayload) => {
    const created = await createMarketingCampaign(payload);
    setCreating(false);
    showToast(`Campaign "${created.name}" created as draft.`);
    // La nueva campaña es la más reciente: aparece al principio de la primera página.
    setPage(1);
    reload();
  };

  const handleChangeStatus = async (campaign: MarketingCampaign, status: MarketingCampaignVisibleStatus) => {
    const updated = await updateMarketingCampaign(campaign.id, { status });
    setCampaigns((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    setDetail((current) => (current?.id === updated.id ? updated : current));
    showToast(`Campaign "${updated.name}" is now ${CAMPAIGN_STATUS_KPI_LABELS[status]}.`);
    reload();
  };

  // BROADCAST INSTANT CAMPAIGN: si el alta funcionó pero el PUT a SENT no, la campaña queda en
  // DRAFT; se cierra el modal (reintentar duplicaría la campaña) y se avisa del estado real.
  const handleBroadcast = async (payload: BroadcastPayload) => {
    try {
      const sent = await broadcastInstantCampaign(payload);
      showToast(`Campaign "${sent.name}" broadcast via ${channelLabel(sent.channel)}.`);
    } catch (err) {
      if (!(err instanceof BroadcastIncompleteError)) throw err;
      showToast(err.message, 'error');
    }
    setBroadcasting(false);
    setPage(1);
    reload();
  };

  const handleRescheduled = (result: BulkRescheduleResult) => {
    if (result.updated.length > 0) reload();
    if (result.failed.length === 0) {
      setRescheduling(false);
      showToast(`${result.updated.length} ${result.updated.length === 1 ? 'campaign' : 'campaigns'} rescheduled.`);
    }
  };

  // EXPORT CAMPAIGN ANALYTICS: todas las páginas de campañas → CSV descargado en el navegador.
  const handleExport = async () => {
    setExporting(true);
    try {
      const all = await listAllMarketingCampaigns({ sortBy: 'createdAt', sortOrder: 'DESC' });
      const now = new Date();
      const fileName = campaignAnalyticsFileName(now);
      downloadCsvFile(buildCampaignAnalyticsCsv(all, now), fileName);
      showToast(`Exported ${all.length} ${all.length === 1 ? 'campaign' : 'campaigns'} to ${fileName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'The campaign analytics could not be exported.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-campaigns-view"
    >
      <MarketingCampaignsHeader
        metrics={metrics}
        loading={metricsLoading}
        error={metricsError}
        onCreateCampaign={() => setCreating(true)}
        onRefresh={reload}
        onBackToHub={onNavigate ? () => onNavigate(MARKETING_HUB_ID) : undefined}
      />

      <MarketingCampaignsGrid
        campaigns={campaigns}
        loading={loading}
        error={error}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        totalPages={totalPages}
        onPageChange={setPage}
        onRetry={reload}
        onView={setDetail}
        onCreateCampaign={() => setCreating(true)}
      />

      <MarketingCampaignsQuickLaunch
        onBroadcast={() => setBroadcasting(true)}
        onBulkReschedule={() => setRescheduling(true)}
        onExport={handleExport}
        exporting={exporting}
      />

      {creating && <MarketingCampaignCreateDrawer onSubmit={handleCreate} onClose={() => setCreating(false)} />}

      {broadcasting && (
        <MarketingCampaignBroadcastModal onBroadcast={handleBroadcast} onClose={() => setBroadcasting(false)} />
      )}

      {rescheduling && (
        <MarketingCampaignBulkRescheduleModal
          loadCampaigns={listReschedulableCampaigns}
          onReschedule={bulkRescheduleCampaigns}
          onRescheduled={handleRescheduled}
          onClose={() => setRescheduling(false)}
        />
      )}

      {detail && (
        <MarketingCampaignDetailsDrawer
          key={detail.id}
          campaign={detail}
          onChangeStatus={handleChangeStatus}
          onClose={() => setDetail(null)}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingCampaignsView;

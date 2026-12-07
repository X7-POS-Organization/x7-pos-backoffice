import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import { listAllMarketingCampaignAudience } from './marketing-campaign-audience-api';
import type { MarketingCampaignAudience } from './marketing-campaign-audience-types';
import {
  filterAudienceRows,
  hasAudienceFilters,
  type AudienceTrackingState,
} from './marketing-campaign-audience-metrics';
import { MarketingCampaignAudienceHeader } from './MarketingCampaignAudienceHeader';
import { MarketingCampaignAudienceGrid } from './MarketingCampaignAudienceGrid';
import { MarketingCampaignAudienceQuickLaunch } from './MarketingCampaignAudienceQuickLaunch';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingCampaignAudienceViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

const PAGE_SIZE = 10;

/**
 * Workspace de Marketing Campaign Audience (/app/marketing-system/marketing-campaign-audience).
 * Carga TODA la audiencia del merchant (todas las páginas de GET /marketing-campaign-audience)
 * para que el header mida la audiencia completa; la búsqueda y los chips de estado del header
 * filtran el grid en cliente (paginado de 10 en 10). El Customer ID del grid abre la ficha del
 * cliente en Customers (/customers?customerId=<id>). Debajo, el Quick Launch (RETRY FAILED
 * DISPATCHES, EXPORT AUDIENCE LOGS CSV, CLEAR BOUNCED) actúa sobre las filas filtradas y recarga
 * header y grid. La barra inferior MarketingNavHub, con CAMPAIGN AUDIENCE activa, la monta
 * MerchantFrame: el Quick Launch queda fijo justo encima.
 */
export const MarketingCampaignAudienceView: React.FC<MarketingCampaignAudienceViewProps> = ({ onNavigate }) => {
  const navigate = useNavigate();
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Datos (toda la audiencia)
  const [rows, setRows] = useState<MarketingCampaignAudience[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Filtros del header y página del grid
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AudienceTrackingState | ''>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingCampaignAudience()
      .then((data) => {
        if (seq === requestSeq.current) setRows(data);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load the campaign audience.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const filteredRows = useMemo(
    () => filterAudienceRows(rows, { search, status: statusFilter }),
    [rows, search, statusFilter],
  );
  const hasFilters = hasAudienceFilters({ search, status: statusFilter });
  // Si una recarga o un filtro deja menos páginas, se muestra la última que exista.
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const changeStatusFilter = (status: AudienceTrackingState | '') => {
    setStatusFilter(status);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPage(1);
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-campaign-audience-view"
    >
      <MarketingCampaignAudienceHeader
        rows={rows}
        loading={loading}
        error={error}
        search={search}
        onSearchChange={changeSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={changeStatusFilter}
        matchingCount={filteredRows.length}
        onClearFilters={clearFilters}
        onBackToHub={() => onNavigate?.(MARKETING_HUB_ID)}
        onRefresh={reload}
      />

      <MarketingCampaignAudienceGrid
        rows={pageRows}
        loading={loading}
        error={error}
        onRetry={reload}
        page={currentPage}
        pageSize={PAGE_SIZE}
        total={filteredRows.length}
        onPageChange={setPage}
        hasActiveFilters={hasFilters}
        onClearFilters={clearFilters}
        onOpenCustomer={(customerId) => navigate(customerDetailsPath(customerId))}
      />

      <MarketingCampaignAudienceQuickLaunch
        rows={filteredRows}
        totalRows={rows.length}
        filtered={hasFilters}
        disabled={loading || Boolean(error)}
        onCompleted={reload}
        onNotify={showToast}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingCampaignAudienceView;

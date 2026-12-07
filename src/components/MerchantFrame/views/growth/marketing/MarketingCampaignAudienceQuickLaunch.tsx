import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import type { BulkAudienceResult, MarketingCampaignAudience } from './marketing-campaign-audience-types';
import { deleteAudienceRows, retryAudienceDispatches } from './marketing-campaign-audience-api';
import { downloadAudienceCsv, isBouncedAudience, isFailedAudience } from './marketing-campaign-audience-quick-actions';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';

export interface MarketingCampaignAudienceQuickLaunchProps {
  /** Filas sobre las que actúan las acciones: las que pasan la búsqueda y los chips del header. */
  rows: readonly MarketingCampaignAudience[];
  /** Filas de toda la audiencia (para indicar el alcance). */
  totalRows: number;
  /** Hay filtros activos: las acciones solo tocan las filas filtradas. */
  filtered: boolean;
  /** Bloquea las acciones (p. ej. mientras se carga la audiencia). */
  disabled?: boolean;
  /** Tras una acción que cambia datos: recarga el header y el grid desde el back-end. */
  onCompleted: () => void;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

/** Acciones asíncronas en curso (la exportación es síncrona). */
type QuickAction = 'retry' | 'clear';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const BUTTON_CLASS = QUICK_LAUNCH_BUTTON_CLASS;

const QuickLaunchButton: React.FC<{
  label: string;
  icon: string;
  title: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ label, icon, title, busy, disabled, onClick }) => (
  <button type="button" className={BUTTON_CLASS} onClick={onClick} disabled={disabled} title={title} aria-busy={busy}>
    <span aria-hidden="true" className={`material-symbols-outlined text-[18px] ${busy ? 'animate-spin' : ''}`}>
      {busy ? 'progress_activity' : icon}
    </span>
    {label}
  </button>
);

/** Mensaje de una acción masiva: éxito total, parcial o fallo total. */
function bulkMessage(result: BulkAudienceResult, noun: [string, string], done: string): { text: string; ok: boolean } {
  const total = result.succeeded.length + result.failed.length;
  const firstError = result.failed[0]?.message ?? '';
  if (result.failed.length === 0) return { text: `${plural(total, ...noun)} ${done}.`, ok: true };
  if (result.succeeded.length === 0) {
    return { text: `No ${noun[0]} could be processed: ${firstError}`, ok: false };
  }
  return {
    text: `${result.succeeded.length} of ${plural(total, ...noun)} ${done}; ${result.failed.length} failed: ${firstError}`,
    ok: false,
  };
}

/**
 * Quick Launch de Campaign Audience (Historia 15): barra inferior fija (sticky) justo encima del
 * footer MarketingNavHub con RETRY FAILED DISPATCHES, EXPORT AUDIENCE LOGS CSV y CLEAR BOUNCED.
 * Las tres actúan sobre las filas que muestra el grid (toda la audiencia si no hay filtros):
 * - RETRY FAILED DISPATCHES: PUT de cada fila FAILED a PENDING con errorMessage vacío.
 * - EXPORT AUDIENCE LOGS CSV: descarga campaign-audience-logs-<fecha>.csv.
 * - CLEAR BOUNCED: tras confirmar en un modal, DELETE (baja lógica) de cada fila rebotada
 *   (FAILED que nunca se entregó).
 * Las acciones que cambian datos recargan el header y el grid (onCompleted).
 */
export const MarketingCampaignAudienceQuickLaunch: React.FC<MarketingCampaignAudienceQuickLaunchProps> = ({
  rows,
  totalRows,
  filtered,
  disabled = false,
  onCompleted,
  onNotify,
}) => {
  const [busy, setBusy] = useState<QuickAction | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const failedRows = useMemo(() => rows.filter(isFailedAudience), [rows]);
  const bouncedRows = useMemo(() => rows.filter(isBouncedAudience), [rows]);
  const locked = disabled || busy !== null;

  const retryFailed = async () => {
    if (locked || failedRows.length === 0) return;
    setBusy('retry');
    try {
      const result = await retryAudienceDispatches(failedRows);
      const { text, ok } = bulkMessage(result, ['failed dispatch', 'failed dispatches'], 're-queued as PENDING');
      onNotify(text, ok ? 'success' : 'error');
      if (result.succeeded.length > 0) onCompleted();
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () => {
    if (locked || rows.length === 0) return;
    try {
      const filename = downloadAudienceCsv(rows);
      onNotify(`Exported ${plural(rows.length, 'audience row', 'audience rows')} to ${filename}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The audience logs could not be exported.', 'error');
    }
  };

  const clearBounced = async () => {
    if (busy !== null || bouncedRows.length === 0) return;
    setBusy('clear');
    try {
      const result = await deleteAudienceRows(bouncedRows);
      const { text, ok } = bulkMessage(result, ['bounced row', 'bounced rows'], 'cleared');
      onNotify(text, ok ? 'success' : 'error');
      if (result.succeeded.length > 0) onCompleted();
    } finally {
      setBusy(null);
      setConfirmingClear(false);
    }
  };

  const scope = filtered ? `${rows.length} of ${totalRows} rows (filtered)` : `all ${totalRows} rows`;

  return (
    <>
      <MarketingQuickLaunchBar
        label="Campaign Audience quick launch"
        testId="marketing-campaign-audience-quick-launch"
        description={`Acting on ${scope} · ${failedRows.length} failed · ${bouncedRows.length} bounced`}
        descriptionTestId="audience-quick-launch-scope"
      >
          <QuickLaunchButton
            label="RETRY FAILED DISPATCHES"
            icon="replay"
            title="Re-queue the FAILED rows as PENDING and clear their error message"
            busy={busy === 'retry'}
            disabled={locked || failedRows.length === 0}
            onClick={() => void retryFailed()}
          />
          <QuickLaunchButton
            label="EXPORT AUDIENCE LOGS CSV"
            icon="download"
            title="Download the audience tracking log as CSV"
            busy={false}
            disabled={locked || rows.length === 0}
            onClick={exportCsv}
          />
          <QuickLaunchButton
            label="CLEAR BOUNCED"
            icon="delete_sweep"
            title="Remove the bounced rows (FAILED and never delivered) from the audience"
            busy={busy === 'clear'}
            disabled={locked || bouncedRows.length === 0}
            onClick={() => setConfirmingClear(true)}
          />
      </MarketingQuickLaunchBar>

      {confirmingClear && (
        <AppModal
          title="Clear bounced"
          subtitle="CAMPAIGN AUDIENCE"
          onClose={() => setConfirmingClear(false)}
          closeDisabled={busy === 'clear'}
          size="md"
        >
          <div className="p-6 space-y-4 font-poppins">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-red-600 text-[28px]" aria-hidden="true">
                delete_sweep
              </span>
              <div className="space-y-2 text-sm text-[#1d1c17]">
                <p>
                  Remove <strong>{plural(bouncedRows.length, 'bounced row', 'bounced rows')}</strong> from the campaign
                  audience?
                </p>
                <p className="text-[12.5px] text-[#5f5e5e]">
                  Bounced rows are FAILED dispatches that never reached the customer (no delivery timestamp). Each one is
                  logically deleted: it leaves the tracking log and the engagement metrics.
                  {filtered ? ' Only the rows matching the current filters are removed.' : ''}
                </p>
              </div>
            </div>
            <ul
              className="max-h-40 overflow-y-auto divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded text-xs"
              aria-label="Bounced rows to clear"
            >
              {bouncedRows.map((row) => (
                <li key={row.id} className="px-3 py-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono font-bold text-[#1d1c17]">Customer #{row.customer_id}</span>
                  <span className="text-[#8c857b]">Campaign #{row.marketing_campaign_id}</span>
                  {row.error_message && <span className="text-red-700 break-words">{row.error_message}</span>}
                </li>
              ))}
            </ul>
            <ModalFormFooter
              onCancel={() => setConfirmingClear(false)}
              submitType="button"
              onSubmit={() => void clearBounced()}
              isSubmitting={busy === 'clear'}
              submitLabel={busy === 'clear' ? 'Clearing…' : 'CONFIRM CLEAR'}
              destructive
            />
          </div>
        </AppModal>
      )}
    </>
  );
};

export default MarketingCampaignAudienceQuickLaunch;

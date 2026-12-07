import React from 'react';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';

export const BROADCAST_INSTANT_CAMPAIGN_LABEL = 'BROADCAST INSTANT CAMPAIGN';
export const BULK_RESCHEDULE_LABEL = 'BULK RESCHEDULE';
export const EXPORT_CAMPAIGN_ANALYTICS_LABEL = 'EXPORT CAMPAIGN ANALYTICS';

export interface MarketingCampaignsQuickLaunchProps {
  /** BROADCAST INSTANT CAMPAIGN: compone una alerta y la registra como enviada ahora. */
  onBroadcast: () => void;
  /** BULK RESCHEDULE: reprograma varias campañas DRAFT / SCHEDULED a la vez. */
  onBulkReschedule: () => void;
  /** EXPORT CAMPAIGN ANALYTICS: descarga el CSV de analítica de todas las campañas. */
  onExport: () => void;
  /** Exportación en curso: el botón queda deshabilitado (aria-busy). */
  exporting?: boolean;
}

const BUTTON_CLASS = QUICK_LAUNCH_BUTTON_CLASS;

/**
 * Quick Launch de Marketing Campaigns (Historia 2): barra de acciones debajo del grid, fija al
 * pie de la pantalla (sticky justo encima de la MarketingNavHub) mientras el área principal se
 * desplaza. Acciones: BROADCAST INSTANT CAMPAIGN, BULK RESCHEDULE y EXPORT CAMPAIGN ANALYTICS.
 */
export const MarketingCampaignsQuickLaunch: React.FC<MarketingCampaignsQuickLaunchProps> = ({
  onBroadcast,
  onBulkReschedule,
  onExport,
  exporting = false,
}) => (
  <MarketingQuickLaunchBar
    label="Marketing Campaigns quick launch"
    testId="marketing-campaigns-quick-launch"
    description="Broadcast an immediate alert, bulk reschedule sends or export campaign metrics."
  >
      <button type="button" onClick={onBroadcast} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          campaign
        </span>
        {BROADCAST_INSTANT_CAMPAIGN_LABEL}
      </button>
      <button type="button" onClick={onBulkReschedule} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          event_repeat
        </span>
        {BULK_RESCHEDULE_LABEL}
      </button>
      <button type="button" onClick={onExport} disabled={exporting} aria-busy={exporting} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          {exporting ? 'progress_activity' : 'download'}
        </span>
        {EXPORT_CAMPAIGN_ANALYTICS_LABEL}
      </button>
  </MarketingQuickLaunchBar>
);

export default MarketingCampaignsQuickLaunch;

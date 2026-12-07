import React, { useState } from 'react';
import { listAllMarketingAutomations } from './marketing-automations-api';
import type { MarketingAutomation } from './marketing-automations-types';
import { automationsConfigFilename, buildAutomationsConfigCsv, downloadCsv } from './marketing-automations-helpers';
import { PauseAllAutomationsModal, RunTriggerTestModal } from './MarketingAutomationsQuickLaunchModals';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';

export interface MarketingAutomationsQuickLaunchProps {
  /** Tras PAUSE ALL AUTOMATIONS: automatizaciones que quedaron en active = false (refresca el grid). */
  onAutomationsChanged?: (updated: MarketingAutomation[]) => void;
  /** Aviso (toast) del contenedor: resultado de la exportación o error. */
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

type QuickLaunchModal = 'pause-all' | 'trigger-test' | null;

const BUTTON_CLASS = QUICK_LAUNCH_BUTTON_CLASS;

/**
 * Quick Launch de Marketing Automations (Historia 9): barra anclada justo encima de la
 * MarketingNavHub (sticky, ver MarketingQuickLaunchBar) con las operaciones por lotes del workspace.
 * - PAUSE ALL AUTOMATIONS → modal de confirmación; pone active = false en todas las activas.
 * - RUN TRIGGER TEST → modal de prueba en seco del trigger elegido.
 * - EXPORT AUTOMATION CONFIG CSV → descarga directa del CSV con la configuración de todas.
 */
export const MarketingAutomationsQuickLaunch: React.FC<MarketingAutomationsQuickLaunchProps> = ({
  onAutomationsChanged,
  onNotify,
}) => {
  const [modal, setModal] = useState<QuickLaunchModal>(null);
  const [exporting, setExporting] = useState(false);

  const exportConfigCsv = async () => {
    setExporting(true);
    try {
      const automations = await listAllMarketingAutomations();
      if (automations.length === 0) {
        onNotify?.('There are no automations to export yet.', 'error');
        return;
      }
      const filename = automationsConfigFilename();
      downloadCsv(filename, buildAutomationsConfigCsv(automations));
      onNotify?.(
        `Exported ${automations.length} ${automations.length === 1 ? 'automation' : 'automations'} to ${filename}.`,
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'The automation config could not be exported.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <MarketingQuickLaunchBar
        label="Marketing Automations quick launch"
        testId="marketing-automations-quick-launch"
        description="Pause every rule, dry-run a trigger or export the configuration."
      >
          <button type="button" className={BUTTON_CLASS} onClick={() => setModal('pause-all')}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              pause_circle
            </span>
            PAUSE ALL AUTOMATIONS
          </button>
          <button type="button" className={BUTTON_CLASS} onClick={() => setModal('trigger-test')}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              science
            </span>
            RUN TRIGGER TEST
          </button>
          <button
            type="button"
            className={BUTTON_CLASS}
            onClick={exportConfigCsv}
            disabled={exporting}
            aria-busy={exporting || undefined}
          >
            <span aria-hidden="true" className={`material-symbols-outlined text-[18px] ${exporting ? 'animate-spin' : ''}`}>
              {exporting ? 'progress_activity' : 'download'}
            </span>
            EXPORT AUTOMATION CONFIG CSV
          </button>
      </MarketingQuickLaunchBar>

      {modal === 'pause-all' && (
        <PauseAllAutomationsModal
          onClose={() => setModal(null)}
          onCompleted={(paused) => onAutomationsChanged?.(paused)}
        />
      )}
      {modal === 'trigger-test' && <RunTriggerTestModal onClose={() => setModal(null)} />}
    </>
  );
};

export default MarketingAutomationsQuickLaunch;

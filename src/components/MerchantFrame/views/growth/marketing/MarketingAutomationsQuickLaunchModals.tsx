import React, { useCallback, useEffect, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import { listAllMarketingAutomations, setMarketingAutomationActive } from './marketing-automations-api';
import type { MarketingAutomation, MarketingAutomationTrigger } from './marketing-automations-types';
import {
  TRIGGER_OPTIONS,
  automationLabel,
  formatActionPayload,
  isRunning,
  simulateTrigger,
  triggerLabel,
  type TriggerTestResult,
} from './marketing-automations-helpers';
import { ActionTag, TriggerTag } from './MarketingAutomationBadges';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; automations: MarketingAutomation[] };

/** Carga todas las automatizaciones del merchant al abrir un modal (con reintento). */
function useAllAutomations() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    listAllMarketingAutomations()
      .then((automations) => {
        if (!cancelled) setState({ status: 'ready', automations });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Failed to load marketing automations.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);
  return { state, retry: load };
}

const LoadingBlock: React.FC<{ testId: string }> = ({ testId }) => (
  <div className="flex items-center gap-2 text-sm text-[#5f5e5e]" data-testid={testId} role="status">
    <span className="material-symbols-outlined text-[18px] animate-spin text-[#ae001a]" aria-hidden="true">
      progress_activity
    </span>
    Loading automations…
  </div>
);

const ErrorBlock: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div className="border border-red-300 bg-red-50 rounded-lg p-4 text-sm text-red-700" role="alert">
    <p className="font-medium">{message}</p>
    <button
      type="button"
      onClick={onRetry}
      className="mt-3 px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer"
    >
      Retry
    </button>
  </div>
);

interface PauseFailure {
  automation: MarketingAutomation;
  message: string;
}

interface PauseAllAutomationsModalProps {
  onClose: () => void;
  /** Automatizaciones que el back-end dejó en active = false (para refrescar el grid). */
  onCompleted: (paused: MarketingAutomation[]) => void;
}

/**
 * PAUSE ALL AUTOMATIONS (Historia 9): confirma y pone active = false en todas las automatizaciones
 * en ejecución. El back-end no tiene una operación masiva, así que se hace un PUT { active: false }
 * por automatización (en secuencia, con progreso) y al final se muestra el resultado.
 */
export const PauseAllAutomationsModal: React.FC<PauseAllAutomationsModalProps> = ({ onClose, onCompleted }) => {
  const { state, retry } = useAllAutomations();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ paused: MarketingAutomation[]; failed: PauseFailure[] } | null>(null);

  const targets = state.status === 'ready' ? state.automations.filter(isRunning) : [];
  const running = progress !== null && result === null;

  const pauseAll = async () => {
    const paused: MarketingAutomation[] = [];
    const failed: PauseFailure[] = [];
    setProgress({ done: 0, total: targets.length });
    for (const automation of targets) {
      try {
        paused.push(await setMarketingAutomationActive(automation.id, false));
      } catch (err) {
        failed.push({ automation, message: err instanceof Error ? err.message : 'Request failed.' });
      }
      setProgress({ done: paused.length + failed.length, total: targets.length });
    }
    setResult({ paused, failed });
    onCompleted(paused);
  };

  return (
    <AppModal title="Pause all automations" subtitle="QUICK LAUNCH" onClose={onClose} closeDisabled={running} size="lg">
      <div className="p-6 space-y-4 font-poppins overflow-y-auto" data-testid="pause-all-automations-modal">
        {state.status === 'loading' && <LoadingBlock testId="pause-all-loading" />}
        {state.status === 'error' && <ErrorBlock message={state.message} onRetry={retry} />}

        {state.status === 'ready' && result === null && (
          <>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[#ae001a] text-[28px]" aria-hidden="true">
                pause_circle
              </span>
              <div className="space-y-2 text-sm text-[#1d1c17]">
                {targets.length > 0 ? (
                  <p data-testid="pause-all-summary">
                    <strong>{targets.length}</strong> active {targets.length === 1 ? 'automation' : 'automations'}{' '}
                    will be paused (active = false).
                  </p>
                ) : (
                  <p data-testid="pause-all-summary">All automations are already paused. There is nothing to pause.</p>
                )}
                <p className="text-[12.5px] text-[#5f5e5e]">
                  Paused automations keep their configuration and ignore their triggers until they are switched back
                  on with the Active toggle.
                </p>
              </div>
            </div>
            {targets.length > 0 && (
              <ul
                className="max-h-48 overflow-y-auto divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded-lg"
                aria-label="Automations to pause"
              >
                {targets.map((automation) => (
                  <li key={automation.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 break-words font-semibold text-[#1d1c17]">
                      <span className="font-mono text-xs text-[#8c857b] mr-1.5">#{automation.id}</span>
                      {automationLabel(automation)}
                    </span>
                    <TriggerTag trigger={automation.trigger} />
                  </li>
                ))}
              </ul>
            )}
            {progress && (
              <p className="text-sm text-[#5f5e5e]" role="status" data-testid="pause-all-progress">
                Pausing {progress.done} of {progress.total}…
              </p>
            )}
            <ModalFormFooter
              onCancel={onClose}
              submitType="button"
              onSubmit={pauseAll}
              isSubmitting={running}
              submitDisabled={targets.length === 0}
              submitLabel={running ? 'Pausing…' : 'PAUSE ALL AUTOMATIONS'}
            />
          </>
        )}

        {result && (
          <>
            <div
              data-testid="pause-all-result"
              role="status"
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
                result.failed.length === 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {result.failed.length === 0 ? 'check_circle' : 'warning'}
              </span>
              <span>
                Paused {result.paused.length} of {result.paused.length + result.failed.length}{' '}
                {result.paused.length + result.failed.length === 1 ? 'automation' : 'automations'}.
                {result.failed.length > 0 && ` ${result.failed.length} could not be paused.`}
              </span>
            </div>
            {result.failed.length > 0 && (
              <ul className="space-y-1.5 text-[12.5px] text-red-700" data-testid="pause-all-failures">
                {result.failed.map(({ automation, message }) => (
                  <li key={automation.id}>
                    <strong>{automationLabel(automation)}</strong>: {message}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end pt-2 border-t border-[#e8e2d8]">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded bg-[#ae001a] hover:bg-[#930015] text-white font-bold text-label-caps transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </AppModal>
  );
};

interface RunTriggerTestModalProps {
  onClose: () => void;
}

/**
 * RUN TRIGGER TEST (Historia 9): prueba en seco. Se elige un trigger y se listan las
 * automatizaciones activas que se dispararían con su acción y payload (y las pausadas que lo
 * ignorarían). No envía nada ni cambia datos: el back-end no expone un endpoint de prueba.
 */
export const RunTriggerTestModal: React.FC<RunTriggerTestModalProps> = ({ onClose }) => {
  const { state, retry } = useAllAutomations();
  const [trigger, setTrigger] = useState<MarketingAutomationTrigger>(TRIGGER_OPTIONS[0].value);
  const [result, setResult] = useState<TriggerTestResult | null>(null);

  const runTest = () => {
    if (state.status !== 'ready') return;
    setResult(simulateTrigger(state.automations, trigger));
  };

  return (
    <AppModal title="Run trigger test" subtitle="DRY RUN" onClose={onClose} size="2xl">
      <div className="p-6 space-y-4 font-poppins overflow-y-auto" data-testid="run-trigger-test-modal">
        <p className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[12.5px] text-sky-900">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            science
          </span>
          Dry run: no email, SMS, coupon or segment change is executed. The test evaluates the configured rules
          against the selected trigger.
        </p>

        {state.status === 'loading' && <LoadingBlock testId="trigger-test-loading" />}
        {state.status === 'error' && <ErrorBlock message={state.message} onRetry={retry} />}

        {state.status === 'ready' && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <label htmlFor="trigger-test-trigger" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Trigger
                </label>
                <select
                  id="trigger-test-trigger"
                  value={trigger}
                  onChange={(e) => {
                    setTrigger(e.target.value as MarketingAutomationTrigger);
                    setResult(null);
                  }}
                  className="bg-white text-[#1d1c17] px-3 py-2 border border-[#e8e2d8] rounded outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] w-full"
                >
                  {TRIGGER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={runTest}
                className="px-5 py-2.5 rounded bg-[#ae001a] hover:bg-[#930015] text-white font-bold text-label-caps transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  play_arrow
                </span>
                Run Test
              </button>
            </div>

            {result && (
              <section aria-label="Trigger test result" data-testid="trigger-test-result" className="space-y-3">
                <p className="text-sm text-[#1d1c17]" role="status" data-testid="trigger-test-summary">
                  {result.firing.length === 0 ? (
                    <>
                      No active automation would fire on <strong>{triggerLabel(result.trigger)}</strong>.
                    </>
                  ) : (
                    <>
                      <strong>{result.firing.length}</strong>{' '}
                      {result.firing.length === 1 ? 'automation' : 'automations'} would fire on{' '}
                      <strong>{triggerLabel(result.trigger)}</strong>.
                    </>
                  )}
                </p>
                {result.firing.length > 0 && (
                  <ul className="space-y-3">
                    {result.firing.map((automation) => {
                      const payload = formatActionPayload(automation.action_payload);
                      return (
                        <li
                          key={automation.id}
                          data-testid={`trigger-test-fires-${automation.id}`}
                          className="rounded-lg border border-[#e8e2d8] bg-[#faf8f5] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 break-words font-semibold text-sm text-[#1d1c17]">
                              <span className="font-mono text-xs text-[#8c857b] mr-1.5">#{automation.id}</span>
                              {automationLabel(automation)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <TriggerTag trigger={automation.trigger} />
                              <span className="material-symbols-outlined text-[16px] text-[#8c857b]" aria-hidden="true">
                                arrow_forward
                              </span>
                              <ActionTag action={automation.action} />
                            </span>
                          </div>
                          {payload ? (
                            <pre className="max-h-48 overflow-auto rounded bg-[#222222] text-[#f1ece4] p-2.5 text-[11.5px] leading-relaxed font-mono whitespace-pre-wrap break-all">
                              {payload}
                            </pre>
                          ) : (
                            <p className="text-[12px] italic text-[#8c857b]">No payload configured.</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {result.paused.length > 0 && (
                  <p className="text-[12.5px] text-[#5f5e5e]" data-testid="trigger-test-paused">
                    Paused with this trigger (would not fire):{' '}
                    {result.paused.map((automation) => automationLabel(automation)).join(', ')}.
                  </p>
                )}
              </section>
            )}
          </>
        )}

        <div className="flex justify-end pt-2 border-t border-[#e8e2d8]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 border border-[#e8e2d8] rounded font-semibold text-[#1d1c17] hover:bg-[#f8f3eb] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </AppModal>
  );
};

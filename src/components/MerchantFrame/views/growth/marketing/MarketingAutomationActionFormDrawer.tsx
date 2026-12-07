import React, { useEffect, useMemo, useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { FormField, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { SearchableSelect, type SearchableSelectOption } from '@/shared/components/SearchableSelect';
import { listAllMarketingAutomations } from './marketing-automation-actions-api';
import {
  MARKETING_AUTOMATION_ACTION_TYPES,
  type CreateMarketingAutomationActionPayload,
  type MarketingAutomationAction,
  type MarketingAutomationActionType,
  type MarketingAutomationOption,
} from './marketing-automation-actions-types';
import { actionTypeLabel, formatDelaySeconds } from './marketing-automation-actions-format';

/** Columnas int de Postgres (sequence, delay_seconds). */
const INT_MAX = 2_147_483_647;

interface MarketingAutomationActionFormDrawerProps {
  /** Acciones activas actuales: sirven para sugerir el siguiente paso de la automatización elegida. */
  actions: readonly MarketingAutomationAction[];
  /** Lanza si falla: el mensaje del back-end (p. ej. 404 de automatización) se muestra en el panel. */
  onSubmit: (payload: CreateMarketingAutomationActionPayload) => Promise<void>;
  onClose: () => void;
  /** Sin automatizaciones a las que añadir pasos: lleva a la pantalla Automations para crear una. */
  onCreateAutomation?: () => void;
}

interface FormErrors {
  automationId?: string;
  sequence?: string;
  actionType?: string;
  targetId?: string;
  delaySeconds?: string;
  payload?: string;
}

const isWholeNumber = (value: string) => /^\d+$/.test(value.trim());

const humanize = (value: string) => {
  const text = value.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
};

/** Pista del campo Target ID según el action_type (el back-end lo guarda sin validar su destino). */
function targetHint(type: MarketingAutomationActionType | ''): string {
  switch (type) {
    case 'assign_coupon':
    case 'remove_coupon':
      return 'Coupon ID the action applies to.';
    case 'add_to_segment':
    case 'remove_from_segment':
      return 'Segment ID the customer is added to or removed from.';
    default:
      return 'Optional reference ID (template, channel, endpoint…).';
  }
}

/**
 * Validación del alta con las reglas de CreateMarketingAutomationActionDto y del servicio:
 * automationId ≥ 1 (obligatorio), sequence ≥ 1 (obligatorio), actionType del enum
 * (obligatorio), targetId ≥ 1 (opcional), delaySeconds ≥ 0 (opcional) y payload como texto
 * JSON válido (opcional). sequence y delay_seconds son columnas int: enteros hasta 2.147.483.647.
 */
function validateAutomationActionForm(form: {
  automationId: string;
  sequence: string;
  actionType: string;
  targetId: string;
  delaySeconds: string;
  payload: string;
}): FormErrors {
  const errors: FormErrors = {};
  if (!form.automationId.trim() || !isWholeNumber(form.automationId) || Number(form.automationId) < 1) {
    errors.automationId = 'Select the automation this action belongs to.';
  }
  if (!form.sequence.trim()) {
    errors.sequence = 'Sequence is required.';
  } else if (!isWholeNumber(form.sequence) || Number(form.sequence) < 1) {
    errors.sequence = 'Sequence must be a whole number greater than 0.';
  } else if (Number(form.sequence) > INT_MAX) {
    errors.sequence = `Sequence cannot exceed ${INT_MAX.toLocaleString('en-US')}.`;
  }
  if (!form.actionType) {
    errors.actionType = 'Action type is required.';
  } else if (!(MARKETING_AUTOMATION_ACTION_TYPES as readonly string[]).includes(form.actionType)) {
    errors.actionType = 'Select a valid action type.';
  }
  if (form.targetId.trim() && (!isWholeNumber(form.targetId) || Number(form.targetId) < 1)) {
    errors.targetId = 'Target ID must be a whole number greater than 0.';
  }
  if (form.delaySeconds.trim()) {
    if (!isWholeNumber(form.delaySeconds)) {
      errors.delaySeconds = 'Delay seconds must be a whole number greater than or equal to 0.';
    } else if (Number(form.delaySeconds) > INT_MAX) {
      errors.delaySeconds = `Delay cannot exceed ${INT_MAX.toLocaleString('en-US')} seconds.`;
    }
  }
  if (form.payload.trim()) {
    try {
      JSON.parse(form.payload);
    } catch {
      errors.payload = 'Payload must be valid JSON, e.g. {"template_id": 1}.';
    }
  }
  return errors;
}

/**
 * Panel de alta de + ADD AUTOMATION ACTION: automatización padre (GET /marketing-automations),
 * paso (sequence), tipo de acción, target, payload JSON y retardo en segundos. Al elegir la
 * automatización se propone el siguiente paso libre (sequence más alto + 1).
 */
export const MarketingAutomationActionFormDrawer: React.FC<MarketingAutomationActionFormDrawerProps> = ({
  actions,
  onSubmit,
  onClose,
  onCreateAutomation,
}) => {
  const [automations, setAutomations] = useState<MarketingAutomationOption[]>([]);
  const [automationsLoading, setAutomationsLoading] = useState(true);
  const [automationsError, setAutomationsError] = useState<string | null>(null);
  const [automationId, setAutomationId] = useState('');
  const [sequence, setSequence] = useState('');
  const [sequenceTouched, setSequenceTouched] = useState(false);
  const [actionType, setActionType] = useState<MarketingAutomationActionType | ''>('');
  const [targetId, setTargetId] = useState('');
  const [delaySeconds, setDelaySeconds] = useState('');
  const [payload, setPayload] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listAllMarketingAutomations()
      .then((rows) => {
        if (!cancelled) setAutomations(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) setAutomationsError(err instanceof Error ? err.message : 'Automations could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) setAutomationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Pasos activos de cada automatización (para sugerir el siguiente y avisar de repetidos).
  const stepsByAutomation = useMemo(() => {
    const map = new Map<number, MarketingAutomationAction[]>();
    for (const action of actions) {
      if (action.status === 'deleted') continue;
      map.set(action.automation_id, [...(map.get(action.automation_id) ?? []), action]);
    }
    return map;
  }, [actions]);

  const stepsOf = (id: string) => stepsByAutomation.get(Number(id)) ?? [];
  const highestStep = (id: string) => stepsOf(id).reduce((max, action) => Math.max(max, action.sequence), 0);

  const automationOptions: SearchableSelectOption[] = useMemo(
    () =>
      automations.map((automation) => {
        const steps = stepsByAutomation.get(automation.id)?.length ?? 0;
        return {
          value: String(automation.id),
          label: automation.name,
          description: [
            `ID ${automation.id}`,
            automation.trigger ? humanize(automation.trigger) : null,
            automation.active ? 'Active' : 'Paused',
            `${steps} ${steps === 1 ? 'step' : 'steps'}`,
          ]
            .filter(Boolean)
            .join(' · '),
        };
      }),
    [automations, stepsByAutomation],
  );

  const handleAutomationChange = (value: string) => {
    setAutomationId(value);
    setErrors((prev) => ({ ...prev, automationId: undefined }));
    // Mientras no se haya escrito un paso a mano, se propone el siguiente libre.
    if (!sequenceTouched) {
      setSequence(String(highestStep(value) + 1));
      setErrors((prev) => ({ ...prev, sequence: undefined }));
    }
  };

  const noAutomations = !automationsLoading && !automationsError && automations.length === 0;
  const selectedSteps = automationId ? stepsOf(automationId) : [];
  const sharedStep =
    automationId && isWholeNumber(sequence)
      ? selectedSteps.find((action) => action.sequence === Number(sequence))
      : undefined;
  const sequenceHint = automationId
    ? selectedSteps.length > 0
      ? `This automation has ${selectedSteps.length} ${selectedSteps.length === 1 ? 'step' : 'steps'} (highest sequence ${highestStep(automationId)}). Next free step: ${highestStep(automationId) + 1}.`
      : 'First step of this automation.'
    : 'Execution order inside the automation (1 runs first).';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateAutomationActionForm({
      automationId,
      sequence,
      actionType,
      targetId,
      delaySeconds,
      payload,
    });
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0 || !actionType) return;

    const body: CreateMarketingAutomationActionPayload = {
      automationId: Number(automationId),
      sequence: Number(sequence),
      actionType,
    };
    if (targetId.trim()) body.targetId = Number(targetId);
    if (delaySeconds.trim()) body.delaySeconds = Number(delaySeconds);
    // El DTO espera un string con JSON: se envía compacto.
    if (payload.trim()) body.payload = JSON.stringify(JSON.parse(payload));

    setSubmitting(true);
    try {
      await onSubmit(body);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The automation action could not be created.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="New Automation Action"
      subtitle="ADD AUTOMATION ACTION"
      onClose={onClose}
      closeDisabled={submitting}
      maxWidth={560}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0 bg-[#faf8f5] font-poppins">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {submitError && <ModalFormError message={submitError} />}

          {noAutomations && (
            <div
              role="note"
              data-testid="automation-action-no-automations"
              className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
            >
              <span className="material-symbols-outlined text-amber-700 text-[22px] shrink-0" aria-hidden="true">
                info
              </span>
              <p className="flex-1 min-w-0 text-sm text-amber-900 leading-snug">
                Every action belongs to an automation, and this merchant has none yet. Create an automation first,
                then come back to add its steps.
              </p>
              {onCreateAutomation && (
                <button
                  type="button"
                  onClick={onCreateAutomation}
                  className="self-start sm:self-auto shrink-0 inline-flex items-center px-3 py-2 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer font-poppins"
                >
                  Create automation
                </button>
              )}
            </div>
          )}

          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <SearchableSelect
              id="automation-action-automation"
              label="Automation *"
              value={automationId}
              options={automationOptions}
              onChange={handleAutomationChange}
              loading={automationsLoading}
              placeholder={automationsLoading ? 'Loading automations…' : 'Select an automation'}
              searchPlaceholder="Name, ID or trigger"
              emptyMessage={automationsError ?? 'No automations available. Create one in Automations first.'}
              error={errors.automationId}
              hint="Only automations that are not deleted can receive new actions."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                <FormField
                  id="automation-action-sequence"
                  label="Sequence *"
                  type="number"
                  value={sequence}
                  onChange={(value) => {
                    setSequence(value);
                    setSequenceTouched(true);
                    setErrors((prev) => ({ ...prev, sequence: undefined }));
                  }}
                  error={errors.sequence}
                  placeholder="1"
                />
                {!errors.sequence && <p className="text-[11px] text-[#8c857b] leading-snug">{sequenceHint}</p>}
                {!errors.sequence && sharedStep && (
                  <p className="text-[11px] text-amber-800 leading-snug" data-testid="automation-action-shared-step">
                    Step {sharedStep.sequence} already runs “{actionTypeLabel(sharedStep.action_type)}” in this
                    automation; both actions will share that step.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <label htmlFor="automation-action-type" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Action type *
                </label>
                <select
                  id="automation-action-type"
                  value={actionType}
                  onChange={(e) => {
                    setActionType(e.target.value as MarketingAutomationActionType | '');
                    setErrors((prev) => ({ ...prev, actionType: undefined }));
                  }}
                  aria-invalid={Boolean(errors.actionType)}
                  className={`w-full min-w-0 bg-white text-[#1d1c17] px-3 py-2 border rounded outline-none ${
                    errors.actionType
                      ? 'border-error focus:ring-1 focus:ring-error'
                      : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
                  }`}
                >
                  <option value="">Select a type</option>
                  {MARKETING_AUTOMATION_ACTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {actionTypeLabel(type)}
                    </option>
                  ))}
                </select>
                {errors.actionType && (
                  <p className="text-body-sm text-error" role="alert">
                    {errors.actionType}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                <FormField
                  id="automation-action-target"
                  label="Target ID"
                  type="number"
                  value={targetId}
                  onChange={(value) => {
                    setTargetId(value);
                    setErrors((prev) => ({ ...prev, targetId: undefined }));
                  }}
                  error={errors.targetId}
                  placeholder="Optional"
                />
                {!errors.targetId && <p className="text-[11px] text-[#8c857b] leading-snug">{targetHint(actionType)}</p>}
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <FormField
                  id="automation-action-delay"
                  label="Delay seconds"
                  type="number"
                  value={delaySeconds}
                  onChange={(value) => {
                    setDelaySeconds(value);
                    setErrors((prev) => ({ ...prev, delaySeconds: undefined }));
                  }}
                  error={errors.delaySeconds}
                  placeholder="0"
                />
                {!errors.delaySeconds && (
                  <p className="text-[11px] text-[#8c857b] leading-snug" data-testid="automation-action-delay-preview">
                    {isWholeNumber(delaySeconds) && Number(delaySeconds) > 0
                      ? `Waits ${formatDelaySeconds(Number(delaySeconds))} before this step runs.`
                      : 'Wait before this step runs. Empty or 0 runs it immediately.'}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="automation-action-payload" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Payload (JSON)
              </label>
              <textarea
                id="automation-action-payload"
                value={payload}
                onChange={(e) => {
                  setPayload(e.target.value);
                  setErrors((prev) => ({ ...prev, payload: undefined }));
                }}
                rows={5}
                placeholder='{"template_id": 1, "subject": "Welcome!"}'
                aria-invalid={Boolean(errors.payload)}
                className={`w-full font-mono text-xs bg-white text-[#1d1c17] px-3 py-2 border rounded outline-none ${
                  errors.payload
                    ? 'border-error focus:ring-1 focus:ring-error'
                    : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
                }`}
              />
              {errors.payload ? (
                <p className="text-body-sm text-error" role="alert">
                  {errors.payload}
                </p>
              ) : (
                <p className="text-[11px] text-[#8c857b]">
                  Dynamic data for the action (template, message, coupon code…). Optional.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="p-4 bg-white">
          <ModalFormFooter
            onCancel={onClose}
            submitLabel={submitting ? 'Saving…' : 'Add Action'}
            isSubmitting={submitting}
          />
        </div>
      </form>
    </SideDrawer>
  );
};

export default MarketingAutomationActionFormDrawer;

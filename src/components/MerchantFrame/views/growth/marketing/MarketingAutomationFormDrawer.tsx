import React, { useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { FormField, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import type {
  CreateMarketingAutomationPayload,
  MarketingAutomation,
  MarketingAutomationAction,
  MarketingAutomationTrigger,
  UpdateMarketingAutomationPayload,
} from './marketing-automations-types';
import {
  ACTION_OPTIONS,
  AUTOMATION_NAME_MAX_LENGTH,
  TRIGGER_OPTIONS,
  actionLabel,
  automationLabel,
  formatActionPayload,
  parseActionPayloadInput,
  samePayload,
  triggerLabel,
} from './marketing-automations-helpers';
import { ActiveSwitch, AutomationStatusBadge } from './MarketingAutomationBadges';

interface EditProps {
  mode?: 'edit';
  automation: MarketingAutomation;
  /** Lanza si falla: el mensaje del back-end se muestra en el panel sin cerrarlo. */
  onSubmit: (payload: UpdateMarketingAutomationPayload) => Promise<void>;
  onClose: () => void;
}

interface CreateProps {
  mode: 'create';
  automation?: undefined;
  /** Lanza si falla: el mensaje del back-end se muestra en el panel sin cerrarlo. */
  onSubmit: (payload: CreateMarketingAutomationPayload) => Promise<void>;
  onClose: () => void;
}

type MarketingAutomationFormDrawerProps = EditProps | CreateProps;

interface FormErrors {
  name?: string;
  trigger?: string;
  action?: string;
  payload?: string;
}

const selectClass = (invalid: boolean) =>
  `bg-white text-[#1d1c17] px-3 py-2 border rounded outline-none w-full font-poppins ${
    invalid
      ? 'border-error focus:ring-1 focus:ring-error'
      : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
  }`;

/**
 * Alta y edición de una automatización (Historia 10): nombre, trigger, acción, action_payload
 * (JSON) y el interruptor active, con las mismas reglas que el back-end (nombre obligatorio
 * ≤ 255, trigger y acción del enum, payload JSON válido).
 * - mode 'create': POST /marketing-automations con todos los campos (active arranca encendido).
 * - edición (por defecto): PUT /marketing-automations/:id enviando solo los campos que cambian.
 */
export const MarketingAutomationFormDrawer: React.FC<MarketingAutomationFormDrawerProps> = (props) => {
  const { onClose } = props;
  const automation = props.mode === 'create' ? undefined : props.automation;
  const [name, setName] = useState(automation?.name ?? '');
  const [trigger, setTrigger] = useState<MarketingAutomationTrigger | ''>(automation?.trigger ?? '');
  const [action, setAction] = useState<MarketingAutomationAction | ''>(automation?.action ?? '');
  const [payloadText, setPayloadText] = useState(() => formatActionPayload(automation?.action_payload));
  const [active, setActive] = useState(automation?.active ?? true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Valores fuera del enum conocido (el back-end guarda varchar) se conservan como opción.
  const triggerOptions =
    !automation || TRIGGER_OPTIONS.some((o) => o.value === automation.trigger)
      ? TRIGGER_OPTIONS
      : [{ value: automation.trigger, label: triggerLabel(automation.trigger) }, ...TRIGGER_OPTIONS];
  const actionOptions =
    !automation || ACTION_OPTIONS.some((o) => o.value === automation.action)
      ? ACTION_OPTIONS
      : [{ value: automation.action, label: actionLabel(automation.action) }, ...ACTION_OPTIONS];

  const save = async (submit: () => Promise<void>) => {
    setSubmitting(true);
    try {
      await submit();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : automation
            ? 'The automation could not be saved.'
            : 'The automation could not be created.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName) nextErrors.name = 'Name is required.';
    else if (trimmedName.length > AUTOMATION_NAME_MAX_LENGTH) {
      nextErrors.name = `Name cannot exceed ${AUTOMATION_NAME_MAX_LENGTH} characters.`;
    }
    if (!trigger) nextErrors.trigger = 'Trigger is required.';
    if (!action) nextErrors.action = 'Action is required.';
    const parsedPayload = parseActionPayloadInput(payloadText);
    if ('error' in parsedPayload) nextErrors.payload = parsedPayload.error;
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0 || 'error' in parsedPayload || !trigger || !action) return;

    if (props.mode === 'create') {
      const body: CreateMarketingAutomationPayload = { name: trimmedName, trigger, action, active };
      if (parsedPayload.value !== null) body.actionPayload = parsedPayload.value;
      await save(() => props.onSubmit(body));
      return;
    }

    const current = props.automation;
    const changes: UpdateMarketingAutomationPayload = {};
    if (trimmedName !== current.name) changes.name = trimmedName;
    if (trigger !== current.trigger) changes.trigger = trigger;
    if (action !== current.action) changes.action = action;
    if (!samePayload(parsedPayload.value, current.action_payload)) changes.actionPayload = parsedPayload.value;
    if (active !== current.active) changes.active = active;
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    await save(() => props.onSubmit(changes));
  };

  const submitLabel = automation
    ? submitting
      ? 'Saving…'
      : 'Save Changes'
    : submitting
      ? 'Creating…'
      : 'Create Automation';

  return (
    <SideDrawer
      title={automation ? `Edit ${automationLabel(automation)}` : 'New Automation'}
      subtitle={automation ? 'UPDATE AUTOMATION' : 'CREATE AUTOMATION'}
      onClose={onClose}
      closeDisabled={submitting}
      maxWidth={560}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0 bg-[#faf8f5] font-poppins">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {submitError && <ModalFormError message={submitError} />}

          <div className="bg-white p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            {automation && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8c857b]">
                <span className="font-mono">
                  #{automation.id} · Merchant #{automation.merchant_id}
                </span>
                <AutomationStatusBadge status={automation.status} />
              </div>
            )}

            <FormField
              id="automation-name"
              label="Name *"
              value={name}
              onChange={(value) => {
                setName(value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              error={errors.name}
              placeholder="e.g. Welcome Email Campaign"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                <label htmlFor="automation-trigger" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Trigger *
                </label>
                <select
                  id="automation-trigger"
                  value={trigger}
                  onChange={(e) => {
                    setTrigger(e.target.value as MarketingAutomationTrigger | '');
                    setErrors((prev) => ({ ...prev, trigger: undefined }));
                  }}
                  aria-invalid={Boolean(errors.trigger)}
                  className={selectClass(Boolean(errors.trigger))}
                >
                  {!automation && <option value="">Select a trigger</option>}
                  {triggerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.trigger && (
                  <p className="text-body-sm text-error" role="alert">
                    {errors.trigger}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <label htmlFor="automation-action" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Action *
                </label>
                <select
                  id="automation-action"
                  value={action}
                  onChange={(e) => {
                    setAction(e.target.value as MarketingAutomationAction | '');
                    setErrors((prev) => ({ ...prev, action: undefined }));
                  }}
                  aria-invalid={Boolean(errors.action)}
                  className={selectClass(Boolean(errors.action))}
                >
                  {!automation && <option value="">Select an action</option>}
                  {actionOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.action && (
                  <p className="text-body-sm text-error" role="alert">
                    {errors.action}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#f0ebe3] bg-[#faf8f5] px-3 py-2.5">
              <span className="text-sm text-[#1d1c17]">
                <span className="font-semibold block">Active</span>
                <span className="text-[11px] text-[#8c857b]">
                  {active ? 'Fires every time its trigger occurs.' : 'Paused: the trigger is ignored.'}
                </span>
              </span>
              <ActiveSwitch checked={active} label="Active" onChange={setActive} testId="automation-form-active" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-1.5">
            <label htmlFor="automation-payload" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
              Action payload (JSON)
            </label>
            <textarea
              id="automation-payload"
              value={payloadText}
              onChange={(e) => {
                setPayloadText(e.target.value);
                setErrors((prev) => ({ ...prev, payload: undefined }));
              }}
              rows={8}
              spellCheck={false}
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
                {automation
                  ? 'Details the action needs (template, coupon, segment…). Leave it empty to remove the payload.'
                  : 'Details the action needs (template, coupon, segment…). Optional.'}
              </p>
            )}
          </div>
        </div>

        <div className="p-4 bg-white">
          <ModalFormFooter onCancel={onClose} submitLabel={submitLabel} isSubmitting={submitting} />
        </div>
      </form>
    </SideDrawer>
  );
};

export default MarketingAutomationFormDrawer;

import React, { useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { FormField, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import {
  MARKETING_CAMPAIGN_CHANNELS,
  type CreateMarketingCampaignPayload,
  type MarketingCampaignChannel,
} from './marketing-campaigns-types';
import {
  CAMPAIGN_CHANNEL_NAMES,
  CAMPAIGN_NAME_MAX_LENGTH,
  dateTimeLocalToIso,
  toDateTimeLocalValue,
  validateCampaignForm,
  type CampaignFormErrors,
  type CampaignFormValues,
} from './marketing-campaigns-format';

export interface MarketingCampaignCreateDrawerProps {
  /** Lanza si el back-end rechaza el alta: el mensaje se muestra en el panel sin cerrarlo. */
  onSubmit: (payload: CreateMarketingCampaignPayload) => Promise<void>;
  onClose: () => void;
}

const INITIAL_VALUES: CampaignFormValues = { name: '', channel: 'email', content: '', scheduledAt: '' };

const inputClass = (error?: string) =>
  `w-full bg-white text-[#1d1c17] px-3 py-2 border rounded text-body-md outline-none font-poppins ${
    error
      ? 'border-error focus:ring-1 focus:ring-error'
      : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
  }`;

const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) =>
  message ? (
    <p id={id} className="text-body-sm text-error" role="alert">
      {message}
    </p>
  ) : null;

/**
 * Panel de + CREATE CAMPAIGN (Historia 3). Valida como CreateMarketingCampaignDto: nombre
 * obligatorio de hasta 255 caracteres, canal del enum, contenido obligatorio y fecha de envío
 * opcional (futura). El back-end crea la campaña siempre en DRAFT para el merchant de la sesión.
 */
export const MarketingCampaignCreateDrawer: React.FC<MarketingCampaignCreateDrawerProps> = ({ onSubmit, onClose }) => {
  const [values, setValues] = useState<CampaignFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<CampaignFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [minSendDate] = useState(() => toDateTimeLocalValue(new Date()));

  const update = (patch: Partial<CampaignFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as Array<keyof CampaignFormValues>) delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateCampaignForm(values);
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length > 0) return;

    const payload: CreateMarketingCampaignPayload = {
      name: values.name.trim(),
      channel: values.channel as MarketingCampaignChannel,
      content: values.content.trim(),
    };
    const scheduledAt = dateTimeLocalToIso(values.scheduledAt);
    if (scheduledAt) payload.scheduledAt = scheduledAt;

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The campaign could not be created.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer title="New Campaign" subtitle="CREATE CAMPAIGN" onClose={onClose} closeDisabled={submitting} maxWidth={560}>
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Create marketing campaign"
        className="flex flex-col flex-1 min-h-0 bg-[#faf8f5] font-poppins"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {submitError && <ModalFormError message={submitError} />}

          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <FormField
              id="marketing-campaign-name"
              label="Name *"
              value={values.name}
              onChange={(name) => update({ name })}
              error={errors.name}
              placeholder="e.g. Summer Sale Campaign"
            />

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="marketing-campaign-channel" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Channel *
              </label>
              <select
                id="marketing-campaign-channel"
                value={values.channel}
                onChange={(e) => update({ channel: e.target.value })}
                aria-invalid={Boolean(errors.channel)}
                aria-describedby={errors.channel ? 'marketing-campaign-channel-error' : undefined}
                className={`${inputClass(errors.channel)} cursor-pointer`}
              >
                {MARKETING_CAMPAIGN_CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {CAMPAIGN_CHANNEL_NAMES[channel]}
                  </option>
                ))}
              </select>
              <FieldError id="marketing-campaign-channel-error" message={errors.channel} />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="marketing-campaign-content" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Content *
                </label>
                <span className="text-[10.5px] text-[#8c857b] tabular-nums" aria-hidden="true">
                  {values.content.trim().length} characters
                </span>
              </div>
              <textarea
                id="marketing-campaign-content"
                value={values.content}
                onChange={(e) => update({ content: e.target.value })}
                rows={6}
                placeholder="Get 20% off on all items this summer!"
                aria-invalid={Boolean(errors.content)}
                aria-describedby={errors.content ? 'marketing-campaign-content-error' : undefined}
                className={`${inputClass(errors.content)} resize-y`}
              />
              <FieldError id="marketing-campaign-content-error" message={errors.content} />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="marketing-campaign-scheduled-at" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Scheduled send (optional)
              </label>
              <input
                id="marketing-campaign-scheduled-at"
                type="datetime-local"
                value={values.scheduledAt}
                min={minSendDate}
                onChange={(e) => update({ scheduledAt: e.target.value })}
                aria-invalid={Boolean(errors.scheduledAt)}
                aria-describedby={errors.scheduledAt ? 'marketing-campaign-scheduled-at-error' : undefined}
                className={inputClass(errors.scheduledAt)}
              />
              <FieldError id="marketing-campaign-scheduled-at-error" message={errors.scheduledAt} />
            </div>
          </div>

          <p className="text-[11px] text-[#8c857b] leading-relaxed">
            New campaigns start as <span className="font-bold text-[#5f5e5e]">DRAFT</span> for your merchant. The name
            accepts up to {CAMPAIGN_NAME_MAX_LENGTH} characters; the scheduled send is stored with the campaign and must
            be in the future.
          </p>
        </div>

        <div className="p-4 bg-white">
          <ModalFormFooter
            onCancel={onClose}
            submitLabel={submitting ? 'Creating…' : 'Create Campaign'}
            isSubmitting={submitting}
          />
        </div>
      </form>
    </SideDrawer>
  );
};

export default MarketingCampaignCreateDrawer;

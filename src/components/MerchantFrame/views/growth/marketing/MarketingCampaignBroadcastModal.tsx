import React, { useState } from 'react';
import { AppModal, FormField, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import {
  MARKETING_CAMPAIGN_CHANNELS,
  type CreateMarketingCampaignPayload,
  type MarketingCampaignChannel,
} from './marketing-campaigns-types';
import {
  CAMPAIGN_CHANNEL_NAMES,
  validateCampaignForm,
  type CampaignFormErrors,
  type CampaignFormValues,
} from './marketing-campaigns-format';
import { CampaignChannelBadge } from './MarketingCampaignsGrid';

export type BroadcastPayload = Omit<CreateMarketingCampaignPayload, 'scheduledAt'>;

export interface MarketingCampaignBroadcastModalProps {
  /** Crea la campaña y la registra como enviada; lanza si falla (el mensaje queda en el modal). */
  onBroadcast: (payload: BroadcastPayload) => Promise<void>;
  onClose: () => void;
}

const fieldClass = (error?: string) =>
  `w-full bg-white text-[#1d1c17] px-3 py-2 border rounded text-body-md outline-none font-poppins ${
    error
      ? 'border-error focus:ring-1 focus:ring-error'
      : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
  }`;

/**
 * BROADCAST INSTANT CAMPAIGN (Historia 2): compone una alerta inmediata (nombre, canal y
 * contenido, con las reglas del DTO de alta), pide confirmación y la difunde: la campaña se crea
 * con scheduled_at = ahora y queda registrada como SENT.
 */
export const MarketingCampaignBroadcastModal: React.FC<MarketingCampaignBroadcastModalProps> = ({
  onBroadcast,
  onClose,
}) => {
  const [step, setStep] = useState<'compose' | 'confirm'>('compose');
  const [values, setValues] = useState<CampaignFormValues>({ name: '', channel: 'push', content: '', scheduledAt: '' });
  const [errors, setErrors] = useState<CampaignFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (patch: Partial<CampaignFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as Array<keyof CampaignFormValues>) delete next[key];
      return next;
    });
  };

  const review = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateCampaignForm({ ...values, scheduledAt: '' });
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.keys(nextErrors).length === 0) setStep('confirm');
  };

  const broadcast = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onBroadcast({
        name: values.name.trim(),
        channel: values.channel as MarketingCampaignChannel,
        content: values.content.trim(),
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The campaign could not be broadcast.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      title="Broadcast Instant Campaign"
      subtitle="BROADCAST INSTANT CAMPAIGN"
      onClose={onClose}
      closeDisabled={submitting}
      size="lg"
    >
      {step === 'compose' ? (
        <form
          onSubmit={review}
          noValidate
          aria-label="Compose instant campaign"
          className="flex flex-col min-h-0 font-poppins"
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {submitError && <ModalFormError message={submitError} />}
            <p className="text-[12px] text-[#5f5e5e] leading-relaxed">
              Compose an alert to send right away. It is saved as a campaign scheduled for now and recorded as{' '}
              <span className="font-bold text-[#1d1c17]">SENT</span>.
            </p>
            <FormField
              id="broadcast-campaign-name"
              label="Name *"
              value={values.name}
              onChange={(name) => update({ name })}
              error={errors.name}
              placeholder="e.g. Kitchen closes early tonight"
            />
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="broadcast-campaign-channel" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Channel *
              </label>
              <select
                id="broadcast-campaign-channel"
                value={values.channel}
                onChange={(e) => update({ channel: e.target.value })}
                className={`${fieldClass(errors.channel)} cursor-pointer`}
              >
                {MARKETING_CAMPAIGN_CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {CAMPAIGN_CHANNEL_NAMES[channel]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="broadcast-campaign-content" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Content *
              </label>
              <textarea
                id="broadcast-campaign-content"
                value={values.content}
                onChange={(e) => update({ content: e.target.value })}
                rows={4}
                placeholder="Happy hour starts now: 2x1 on every drink until 8 PM!"
                aria-invalid={Boolean(errors.content)}
                aria-describedby={errors.content ? 'broadcast-campaign-content-error' : undefined}
                className={`${fieldClass(errors.content)} resize-y`}
              />
              {errors.content && (
                <p id="broadcast-campaign-content-error" className="text-body-sm text-error" role="alert">
                  {errors.content}
                </p>
              )}
            </div>
          </div>
          <div className="px-4 sm:px-6 pb-4">
            <ModalFormFooter onCancel={onClose} submitLabel="Review broadcast" />
          </div>
        </form>
      ) : (
        <div className="flex flex-col min-h-0 font-poppins">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {submitError && <ModalFormError message={submitError} />}
            <p className="text-sm text-[#1d1c17]">Broadcast this campaign now?</p>
            <dl
              className="bg-[#faf8f5] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm"
              data-testid="broadcast-summary"
            >
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8c857b] self-center">Name</dt>
              <dd className="font-bold text-[#1d1c17] break-words min-w-0">{values.name.trim()}</dd>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8c857b] self-center">Channel</dt>
              <dd>
                <CampaignChannelBadge channel={values.channel as MarketingCampaignChannel} />
              </dd>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8c857b] self-center">Send</dt>
              <dd className="text-[#1d1c17]">Now (status SENT)</dd>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8c857b]">Content</dt>
              <dd className="text-[#1d1c17] whitespace-pre-wrap break-words max-h-40 overflow-y-auto min-w-0">
                {values.content.trim()}
              </dd>
            </dl>
            <p className="text-[11px] text-[#8c857b]">Sent campaigns are final: this cannot be undone.</p>
          </div>
          <div className="px-4 sm:px-6 pb-4">
            <ModalFormFooter
              onCancel={() => {
                setSubmitError(null);
                setStep('compose');
              }}
              cancelLabel="Back"
              submitType="button"
              onSubmit={broadcast}
              submitLabel={submitting ? 'Broadcasting…' : 'Broadcast now'}
              isSubmitting={submitting}
            />
          </div>
        </div>
      )}
    </AppModal>
  );
};

export default MarketingCampaignBroadcastModal;

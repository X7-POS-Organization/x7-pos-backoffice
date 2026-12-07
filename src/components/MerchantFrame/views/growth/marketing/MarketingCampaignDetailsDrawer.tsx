import React, { useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { ModalFormError } from '@/shared/components/AppModal';
import {
  MARKETING_CAMPAIGN_STATUSES,
  type MarketingCampaign,
  type MarketingCampaignVisibleStatus,
} from './marketing-campaigns-types';
import {
  CAMPAIGN_STATUS_ICONS,
  CAMPAIGN_STATUS_LABELS,
  formatCampaignDate,
  statusChangeBlockReason,
} from './marketing-campaigns-format';
import { CampaignChannelBadge, CampaignStatusPill } from './MarketingCampaignsGrid';

export interface MarketingCampaignDetailsDrawerProps {
  campaign: MarketingCampaign;
  /** PUT del nuevo estado; lanza si el back-end lo rechaza (el mensaje se muestra en el panel). */
  onChangeStatus: (campaign: MarketingCampaign, status: MarketingCampaignVisibleStatus) => Promise<void>;
  onClose: () => void;
}

const Field: React.FC<{ label: string; children: React.ReactNode; testId?: string }> = ({ label, children, testId }) => (
  <div className="min-w-0">
    <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8c857b]">{label}</dt>
    <dd className="mt-0.5 text-sm text-[#1d1c17] break-words" data-testid={testId}>
      {children}
    </dd>
  </div>
);

/** Ayuda bajo los botones de estado según el estado actual. */
function statusHint(campaign: MarketingCampaign): string {
  if (campaign.status === 'sent') return 'Sent campaigns are final: their status can no longer change.';
  if (campaign.status === 'cancelled') return 'Cancelled campaigns can only be reopened as DRAFT.';
  if (statusChangeBlockReason(campaign, 'scheduled')) {
    return 'SCHEDULED needs a send date in the future: set one with BULK RESCHEDULE.';
  }
  return 'Status changes are saved immediately.';
}

/**
 * Ficha de una campaña (Historia 4): todos los campos de la entidad (id, merchant_id, name,
 * channel, content completo, status, scheduled_at, created_at, updated_at) y el cambio de estado
 * con PUT /marketing-campaigns/:id. Tras guardar, la pill del grid y las métricas se actualizan.
 */
export const MarketingCampaignDetailsDrawer: React.FC<MarketingCampaignDetailsDrawerProps> = ({
  campaign,
  onChangeStatus,
  onClose,
}) => {
  const [pending, setPending] = useState<MarketingCampaignVisibleStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changeStatus = async (status: MarketingCampaignVisibleStatus) => {
    setPending(status);
    setError(null);
    try {
      await onChangeStatus(campaign, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The status could not be changed.');
    } finally {
      setPending(null);
    }
  };

  return (
    <SideDrawer title={campaign.name} subtitle={`CAMPAIGN #${campaign.id}`} onClose={onClose} closeDisabled={pending !== null} maxWidth={560}>
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#faf8f5] p-4 sm:p-6 space-y-5 font-poppins">
        {error && <ModalFormError message={error} />}

        <section aria-labelledby="campaign-details-overview" className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs">
          <h3 id="campaign-details-overview" className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider mb-3">
            Overview
          </h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Field label="ID" testId="campaign-detail-id">
              #{campaign.id}
            </Field>
            <Field label="Merchant ID" testId="campaign-detail-merchant">
              #{campaign.merchant_id}
            </Field>
            <Field label="Channel">
              <CampaignChannelBadge channel={campaign.channel} />
            </Field>
            <Field label="Status">
              <CampaignStatusPill status={campaign.status} testId="campaign-detail-status" />
            </Field>
            <Field label="Scheduled At" testId="campaign-detail-scheduled">
              {campaign.scheduled_at ? formatCampaignDate(campaign.scheduled_at) : 'Not scheduled'}
            </Field>
            <Field label="Created At" testId="campaign-detail-created">
              {formatCampaignDate(campaign.created_at)}
            </Field>
            <Field label="Updated At" testId="campaign-detail-updated">
              {formatCampaignDate(campaign.updated_at)}
            </Field>
          </dl>
        </section>

        <section aria-labelledby="campaign-details-content" className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs">
          <h3 id="campaign-details-content" className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider mb-2">
            Content
          </h3>
          <p className="text-sm text-[#1d1c17] whitespace-pre-wrap break-words leading-relaxed" data-testid="campaign-detail-content">
            {campaign.content}
          </p>
        </section>

        <section aria-labelledby="campaign-details-status" className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-3">
          <h3 id="campaign-details-status" className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
            Change status
          </h3>
          <div role="group" aria-labelledby="campaign-details-status" className="grid grid-cols-2 gap-2">
            {MARKETING_CAMPAIGN_STATUSES.map((status) => {
              const current = campaign.status === status;
              const blocked = statusChangeBlockReason(campaign, status);
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={current}
                  disabled={Boolean(blocked) || pending !== null}
                  title={blocked ?? `Mark as ${CAMPAIGN_STATUS_LABELS[status].toLowerCase()}`}
                  onClick={() => changeStatus(status)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border text-[11px] font-bold uppercase tracking-wider transition-colors font-poppins ${
                    current
                      ? 'bg-[#ae001a] border-[#ae001a] text-white'
                      : 'bg-white border-[#e8e2d8] text-[#1d1c17] hover:border-[#ae001a] hover:text-[#ae001a] cursor-pointer'
                  } disabled:cursor-not-allowed ${current ? '' : 'disabled:opacity-50'}`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {pending === status ? 'progress_activity' : CAMPAIGN_STATUS_ICONS[status]}
                  </span>
                  {CAMPAIGN_STATUS_LABELS[status]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#8c857b]">{statusHint(campaign)}</p>
        </section>
      </div>
    </SideDrawer>
  );
};

export default MarketingCampaignDetailsDrawer;

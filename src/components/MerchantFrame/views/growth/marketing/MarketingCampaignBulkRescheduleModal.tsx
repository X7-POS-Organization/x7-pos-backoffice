import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import type { MarketingCampaign } from './marketing-campaigns-types';
import type { BulkRescheduleResult } from './marketing-campaigns-api';
import {
  dateTimeLocalToIso,
  formatCampaignDate,
  toDateTimeLocalValue,
  validateSendDate,
} from './marketing-campaigns-format';
import { CampaignChannelBadge, CampaignStatusPill } from './MarketingCampaignsGrid';

export interface MarketingCampaignBulkRescheduleModalProps {
  /** Campañas reprogramables (DRAFT y SCHEDULED) de todas las páginas. */
  loadCampaigns: () => Promise<MarketingCampaign[]>;
  /** Reprograma las elegidas (un PUT por campaña) y devuelve las actualizadas y las fallidas. */
  onReschedule: (campaigns: MarketingCampaign[], scheduledAt: string) => Promise<BulkRescheduleResult>;
  /** Tras cada intento: el contenedor recarga y, si no hubo fallos, cierra el modal. */
  onRescheduled: (result: BulkRescheduleResult) => void;
  onClose: () => void;
}

const PREVIEW_LIMIT = 6;

const plural = (n: number) => `${n} ${n === 1 ? 'campaign' : 'campaigns'}`;

/**
 * BULK RESCHEDULE (Historia 2): elige varias campañas DRAFT / SCHEDULED y una nueva fecha de
 * envío futura; tras confirmar, cada una pasa a SCHEDULED con esa fecha. Si alguna falla se
 * informa cuál y por qué, y quedan seleccionadas solo las fallidas para reintentar.
 */
export const MarketingCampaignBulkRescheduleModal: React.FC<MarketingCampaignBulkRescheduleModalProps> = ({
  loadCampaigns,
  onReschedule,
  onRescheduled,
  onClose,
}) => {
  const [campaigns, setCampaigns] = useState<MarketingCampaign[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sendAt, setSendAt] = useState('');
  const [dateError, setDateError] = useState<string | undefined>();
  const [selectionError, setSelectionError] = useState<string | undefined>();
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failures, setFailures] = useState<BulkRescheduleResult['failed']>([]);
  const [minSendDate] = useState(() => toDateTimeLocalValue(new Date()));
  const selectAllRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setCampaigns(null);
    setLoadError(null);
    loadCampaigns()
      .then(setCampaigns)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Campaigns could not be loaded.'));
  }, [loadCampaigns]);

  useEffect(() => {
    load();
  }, [load]);

  const list = campaigns ?? [];
  const chosen = list.filter((campaign) => selected.has(campaign.id));
  const allSelected = list.length > 0 && chosen.length === list.length;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = chosen.length > 0 && !allSelected;
  }, [chosen.length, allSelected]);

  const toggle = (id: number) => {
    setSelectionError(undefined);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectionError(undefined);
    setSelected(allSelected ? new Set() : new Set(list.map((campaign) => campaign.id)));
  };

  const review = (event: React.FormEvent) => {
    event.preventDefault();
    const nextDateError = validateSendDate(sendAt, new Date(), true);
    const nextSelectionError = chosen.length === 0 ? 'Select at least one campaign.' : undefined;
    setDateError(nextDateError);
    setSelectionError(nextSelectionError);
    setSubmitError(null);
    if (!nextDateError && !nextSelectionError) setStep('confirm');
  };

  const confirm = async () => {
    const iso = dateTimeLocalToIso(sendAt);
    if (!iso) return;
    // La fecha pudo quedar en el pasado mientras se revisaba.
    const staleDate = validateSendDate(sendAt, new Date(), true);
    if (staleDate) {
      setDateError(staleDate);
      setStep('select');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await onReschedule(chosen, iso);
      const updatedById = new Map(result.updated.map((campaign) => [campaign.id, campaign]));
      setCampaigns((rows) => (rows ?? []).map((row) => updatedById.get(row.id) ?? row));
      setFailures(result.failed);
      if (result.failed.length > 0) {
        setSelected(new Set(result.failed.map((failure) => failure.campaign.id)));
        setSubmitError(
          `${plural(result.failed.length)} could not be rescheduled${
            result.updated.length > 0 ? ` (${plural(result.updated.length)} rescheduled)` : ''
          }. They stay selected so you can retry.`,
        );
        setStep('select');
      }
      onRescheduled(result);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The campaigns could not be rescheduled.');
    } finally {
      setSubmitting(false);
    }
  };

  const failureById = new Map(failures.map((failure) => [failure.campaign.id, failure.message]));
  const sendAtIso = dateTimeLocalToIso(sendAt);

  return (
    <AppModal title="Bulk Reschedule" subtitle="BULK RESCHEDULE" onClose={onClose} closeDisabled={submitting} size="2xl">
      {step === 'select' ? (
        <form onSubmit={review} noValidate aria-label="Bulk reschedule campaigns" className="flex flex-col min-h-0 font-poppins">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {submitError && <ModalFormError message={submitError} />}
            <p className="text-[12px] text-[#5f5e5e] leading-relaxed">
              Pick a new send date and the DRAFT or SCHEDULED campaigns to move to it. Every selected campaign becomes{' '}
              <span className="font-bold text-[#1d1c17]">SCHEDULED</span> for that date.
            </p>

            <div className="flex flex-col gap-1.5 min-w-0 max-w-xs">
              <label htmlFor="bulk-reschedule-send-at" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                New send date *
              </label>
              <input
                id="bulk-reschedule-send-at"
                type="datetime-local"
                value={sendAt}
                min={minSendDate}
                onChange={(e) => {
                  setSendAt(e.target.value);
                  setDateError(undefined);
                }}
                aria-invalid={Boolean(dateError)}
                aria-describedby={dateError ? 'bulk-reschedule-send-at-error' : undefined}
                className={`w-full bg-white text-[#1d1c17] px-3 py-2 border rounded text-body-md outline-none font-poppins ${
                  dateError
                    ? 'border-error focus:ring-1 focus:ring-error'
                    : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
                }`}
              />
              {dateError && (
                <p id="bulk-reschedule-send-at-error" className="text-body-sm text-error" role="alert">
                  {dateError}
                </p>
              )}
            </div>

            <fieldset className="border border-[#e8e2d8] rounded-lg overflow-hidden min-w-0">
              <legend className="sr-only">Campaigns to reschedule</legend>
              <div className="px-3 py-2 bg-[#faf8f5] border-b border-[#e8e2d8] flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] cursor-pointer">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={list.length === 0}
                    className="h-4 w-4 accent-[#ae001a] cursor-pointer"
                  />
                  Select all
                </label>
                <span className="text-[11px] text-[#8c857b]" aria-live="polite">
                  {campaigns ? `${chosen.length} of ${list.length} selected` : ''}
                </span>
              </div>

              {loadError ? (
                <div role="alert" className="px-4 py-6 text-center space-y-2">
                  <p className="text-sm text-red-700">{loadError}</p>
                  <button
                    type="button"
                    onClick={load}
                    className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : campaigns === null ? (
                <p className="px-4 py-6 text-center text-sm text-[#5f5e5e]" data-testid="bulk-reschedule-loading">
                  Loading campaigns…
                </p>
              ) : list.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-[#5f5e5e]" data-testid="bulk-reschedule-empty">
                  There are no DRAFT or SCHEDULED campaigns to reschedule.
                </p>
              ) : (
                <ul className="max-h-[40vh] overflow-y-auto divide-y divide-[#f0ebe3]">
                  {list.map((campaign) => (
                    <li key={campaign.id}>
                      <label className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-[#ae001a]/[0.04]">
                        <input
                          type="checkbox"
                          checked={selected.has(campaign.id)}
                          onChange={() => toggle(campaign.id)}
                          aria-label={`Select ${campaign.name} (#${campaign.id})`}
                          className="mt-1 h-4 w-4 accent-[#ae001a] cursor-pointer shrink-0"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-bold text-sm text-[#1d1c17] break-words">{campaign.name}</span>
                            <span className="font-mono text-[11px] text-[#8c857b]">#{campaign.id}</span>
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-2">
                            <CampaignChannelBadge channel={campaign.channel} />
                            <CampaignStatusPill status={campaign.status} />
                            <span className="text-[11px] text-[#5f5e5e]">
                              {campaign.scheduled_at
                                ? `Send ${formatCampaignDate(campaign.scheduled_at)}`
                                : 'Not scheduled'}
                            </span>
                          </span>
                          {failureById.has(campaign.id) && (
                            <span className="mt-1 block text-[11px] text-error">{failureById.get(campaign.id)}</span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
            {selectionError && (
              <p className="text-body-sm text-error" role="alert">
                {selectionError}
              </p>
            )}
          </div>
          <div className="px-4 sm:px-6 pb-4">
            <ModalFormFooter
              onCancel={onClose}
              submitLabel={chosen.length > 0 ? `Reschedule ${plural(chosen.length)}` : 'Reschedule'}
              submitDisabled={campaigns === null || list.length === 0}
            />
          </div>
        </form>
      ) : (
        <div className="flex flex-col min-h-0 font-poppins">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {submitError && <ModalFormError message={submitError} />}
            <p className="text-sm text-[#1d1c17]" data-testid="bulk-reschedule-confirmation">
              Reschedule {plural(chosen.length)} to{' '}
              <span className="font-bold">{sendAtIso ? formatCampaignDate(sendAtIso) : sendAt}</span>?
            </p>
            <ul className="bg-[#faf8f5] border border-[#e8e2d8] rounded-lg px-4 py-3 space-y-1 text-sm text-[#1d1c17]">
              {chosen.slice(0, PREVIEW_LIMIT).map((campaign) => (
                <li key={campaign.id} className="break-words">
                  {campaign.name} <span className="font-mono text-[11px] text-[#8c857b]">#{campaign.id}</span>
                </li>
              ))}
              {chosen.length > PREVIEW_LIMIT && (
                <li className="text-[#5f5e5e]">and {chosen.length - PREVIEW_LIMIT} more</li>
              )}
            </ul>
            <p className="text-[11px] text-[#8c857b]">
              Drafts among them become SCHEDULED; scheduled campaigns move to the new date.
            </p>
          </div>
          <div className="px-4 sm:px-6 pb-4">
            <ModalFormFooter
              onCancel={() => setStep('select')}
              cancelLabel="Back"
              submitType="button"
              onSubmit={confirm}
              submitLabel={submitting ? 'Rescheduling…' : 'Confirm reschedule'}
              isSubmitting={submitting}
            />
          </div>
        </div>
      )}
    </AppModal>
  );
};

export default MarketingCampaignBulkRescheduleModal;

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignBulkRescheduleModal } from './MarketingCampaignBulkRescheduleModal';
import type { MarketingCampaign } from './marketing-campaigns-types';
import type { BulkRescheduleResult } from './marketing-campaigns-api';
import { formatCampaignDate, toDateTimeLocalValue } from './marketing-campaigns-format';

const campaign = (id: number, overrides: Partial<MarketingCampaign> = {}): MarketingCampaign => ({
  id,
  merchant_id: 7,
  name: `Campaign ${id}`,
  channel: 'email',
  content: 'Copy',
  status: 'draft',
  scheduled_at: null,
  created_at: '2026-11-20T12:00:00.000Z',
  updated_at: '2026-11-20T12:00:00.000Z',
  ...overrides,
});

const CAMPAIGNS = [
  campaign(1, { status: 'scheduled', scheduled_at: '2099-12-24T12:00:00.000Z', name: 'Christmas Eve' }),
  campaign(2, { name: 'Welcome series' }),
  campaign(3, { name: 'App banner', channel: 'inapp' }),
];

function futureLocal(days = 5): { local: string; iso: string } {
  const date = new Date(Date.now() + days * 24 * 3600 * 1000);
  date.setSeconds(0, 0);
  return { local: toDateTimeLocalValue(date), iso: date.toISOString() };
}

type RescheduleFn = (chosen: MarketingCampaign[], scheduledAt: string) => Promise<BulkRescheduleResult>;

/** onReschedule que reprograma todas las elegidas sin fallos. */
const rescheduleAll = () =>
  vi.fn<RescheduleFn>(async (chosen, scheduledAt) => ({
    updated: chosen.map((c) => ({ ...c, status: 'scheduled', scheduled_at: scheduledAt })),
    failed: [],
  }));

function renderModal({
  load = vi.fn().mockResolvedValue(CAMPAIGNS),
  onReschedule = rescheduleAll(),
}: {
  load?: () => Promise<MarketingCampaign[]>;
  onReschedule?: ReturnType<typeof vi.fn<RescheduleFn>>;
} = {}) {
  const onRescheduled = vi.fn();
  const onClose = vi.fn();
  render(
    <MarketingCampaignBulkRescheduleModal
      loadCampaigns={load}
      onReschedule={onReschedule}
      onRescheduled={onRescheduled}
      onClose={onClose}
    />,
  );
  return { load, onReschedule, onRescheduled, onClose, dialog: screen.getByRole('dialog', { name: 'Bulk Reschedule' }) };
}

const setSendDate = (dialog: HTMLElement, value: string) =>
  fireEvent.change(within(dialog).getByLabelText('New send date *'), { target: { value } });

afterEach(cleanup);

describe('MarketingCampaignBulkRescheduleModal — BULK RESCHEDULE (Historia 2)', () => {
  it('lists the DRAFT and SCHEDULED campaigns with their channel, status and current send date', async () => {
    const { dialog } = renderModal();
    expect(within(dialog).getByTestId('bulk-reschedule-loading')).toBeInTheDocument();
    const christmas = await within(dialog).findByRole('checkbox', { name: 'Select Christmas Eve (#1)' });
    expect(christmas).not.toBeChecked();
    expect(within(dialog).getByText(`Send ${formatCampaignDate('2099-12-24T12:00:00.000Z')}`)).toBeInTheDocument();
    expect(within(dialog).getAllByText('Not scheduled')).toHaveLength(2);
    expect(within(dialog).getByText('0 of 3 selected')).toBeInTheDocument();
  });

  it('selects all, shows the partial (indeterminate) state and requires a selection and a future date', async () => {
    const { dialog, onReschedule } = renderModal();
    const selectAll = await within(dialog).findByRole('checkbox', { name: 'Select all' });
    await userEvent.click(selectAll);
    expect(within(dialog).getByText('3 of 3 selected')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select App banner (#3)' }));
    expect((selectAll as HTMLInputElement).indeterminate).toBe(true);
    await userEvent.click(selectAll);
    await userEvent.click(selectAll);
    expect(within(dialog).getByText('0 of 3 selected')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Reschedule' }));
    expect(within(dialog).getByText('Pick the send date and time.')).toBeInTheDocument();
    expect(within(dialog).getByText('Select at least one campaign.')).toBeInTheDocument();

    setSendDate(dialog, '2020-01-01T10:00');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select Welcome series (#2)' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reschedule 1 campaign' }));
    expect(within(dialog).getByText('The send date must be in the future.')).toBeInTheDocument();
    expect(onReschedule).not.toHaveBeenCalled();
  });

  it('confirms and reschedules the selected campaigns to the new ISO date', async () => {
    const { dialog, onReschedule, onRescheduled } = renderModal();
    const { local, iso } = futureLocal();
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'Select Christmas Eve (#1)' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select App banner (#3)' }));
    setSendDate(dialog, local);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reschedule 2 campaigns' }));

    expect(within(dialog).getByTestId('bulk-reschedule-confirmation')).toHaveTextContent(
      `Reschedule 2 campaigns to ${formatCampaignDate(iso)}?`,
    );
    expect(within(dialog).getByText('Christmas Eve')).toBeInTheDocument();
    expect(onReschedule).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm reschedule' }));
    await waitFor(() => expect(onRescheduled).toHaveBeenCalled());
    expect(onReschedule.mock.calls[0][0].map((c: MarketingCampaign) => c.id)).toEqual([1, 3]);
    expect(onReschedule.mock.calls[0][1]).toBe(iso);
  });

  it('reports the campaigns that failed and keeps only them selected', async () => {
    const onReschedule = vi.fn(async (chosen: MarketingCampaign[], scheduledAt: string) => ({
      updated: [{ ...chosen[0], status: 'scheduled' as const, scheduled_at: scheduledAt }],
      failed: [{ campaign: chosen[1], message: 'Marketing campaign not found' }],
    }));
    const { dialog, onRescheduled } = renderModal({ onReschedule });
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'Select Welcome series (#2)' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select App banner (#3)' }));
    setSendDate(dialog, futureLocal().local);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reschedule 2 campaigns' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm reschedule' }));

    expect(await within(dialog).findByText(/1 campaign could not be rescheduled \(1 campaign rescheduled\)/)).toBeInTheDocument();
    expect(within(dialog).getByText('Marketing campaign not found')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Select Welcome series (#2)' })).not.toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Select App banner (#3)' })).toBeChecked();
    expect(onRescheduled).toHaveBeenCalledWith(expect.objectContaining({ failed: expect.any(Array) }));
  });

  it('shows the empty list and the load error with Retry', async () => {
    const empty = renderModal({ load: vi.fn().mockResolvedValue([]) });
    expect(await within(empty.dialog).findByTestId('bulk-reschedule-empty')).toHaveTextContent(
      'There are no DRAFT or SCHEDULED campaigns to reschedule.',
    );
    expect(within(empty.dialog).getByRole('button', { name: 'Reschedule' })).toBeDisabled();
    cleanup();

    const load = vi.fn().mockRejectedValueOnce(new Error('Database unavailable')).mockResolvedValueOnce(CAMPAIGNS);
    const failing = renderModal({ load });
    expect(await within(failing.dialog).findByRole('alert')).toHaveTextContent('Database unavailable');
    await userEvent.click(within(failing.dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(failing.dialog).findByRole('checkbox', { name: 'Select Christmas Eve (#1)' })).toBeInTheDocument();
  });
});

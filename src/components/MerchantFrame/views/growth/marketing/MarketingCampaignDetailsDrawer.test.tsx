import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignDetailsDrawer } from './MarketingCampaignDetailsDrawer';
import type { MarketingCampaign } from './marketing-campaigns-types';
import { formatCampaignDate } from './marketing-campaigns-format';

const base: MarketingCampaign = {
  id: 21,
  merchant_id: 7,
  name: 'Holiday menu',
  channel: 'email',
  content: 'Line one\nLine two with the full copy',
  status: 'draft',
  scheduled_at: '2099-12-24T12:00:00.000Z',
  created_at: '2026-11-20T12:00:00.000Z',
  updated_at: '2026-11-21T12:00:00.000Z',
};

function renderDrawer(campaign: MarketingCampaign = base, onChangeStatus = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(<MarketingCampaignDetailsDrawer campaign={campaign} onChangeStatus={onChangeStatus} onClose={onClose} />);
  const dialog = screen.getByRole('dialog', { name: campaign.name });
  const statusGroup = within(dialog).getByRole('group', { name: 'Change status' });
  return { dialog, statusGroup, onChangeStatus, onClose };
}

const statusButton = (group: HTMLElement, label: string) => within(group).getByRole('button', { name: label });

afterEach(cleanup);

describe('MarketingCampaignDetailsDrawer (Historia 4)', () => {
  it('shows every bound field of the campaign, including merchant_id, updated_at and the full content', () => {
    const { dialog } = renderDrawer();
    expect(within(dialog).getByText('CAMPAIGN #21')).toBeInTheDocument();
    expect(within(dialog).getByTestId('campaign-detail-id')).toHaveTextContent('#21');
    expect(within(dialog).getByTestId('campaign-detail-merchant')).toHaveTextContent('#7');
    expect(within(dialog).getByText('EMAIL')).toBeInTheDocument();
    expect(within(dialog).getByTestId('campaign-detail-status')).toHaveTextContent('Draft');
    expect(within(dialog).getByTestId('campaign-detail-scheduled')).toHaveTextContent(
      formatCampaignDate(base.scheduled_at),
    );
    expect(within(dialog).getByTestId('campaign-detail-created')).toHaveTextContent(formatCampaignDate(base.created_at));
    expect(within(dialog).getByTestId('campaign-detail-updated')).toHaveTextContent(formatCampaignDate(base.updated_at));
    expect(within(dialog).getByTestId('campaign-detail-content').textContent).toBe(base.content);
  });

  it('changes the status and marks the current one as pressed', async () => {
    const { statusGroup, onChangeStatus } = renderDrawer();
    expect(statusButton(statusGroup, 'Draft')).toHaveAttribute('aria-pressed', 'true');
    expect(statusButton(statusGroup, 'Draft')).toBeDisabled();

    await userEvent.click(statusButton(statusGroup, 'Scheduled'));
    expect(onChangeStatus).toHaveBeenCalledWith(base, 'scheduled');
  });

  it('requires a future send date to schedule', () => {
    const { statusGroup, dialog } = renderDrawer({ ...base, scheduled_at: null });
    expect(statusButton(statusGroup, 'Scheduled')).toBeDisabled();
    expect(statusButton(statusGroup, 'Scheduled')).toHaveAttribute('title', 'Scheduling needs a send date.');
    expect(statusButton(statusGroup, 'Sent')).toBeEnabled();
    expect(statusButton(statusGroup, 'Cancelled')).toBeEnabled();
    expect(
      within(dialog).getByText('SCHEDULED needs a send date in the future: set one with BULK RESCHEDULE.'),
    ).toBeInTheDocument();
  });

  it('treats SENT as final', () => {
    const { statusGroup, dialog } = renderDrawer({ ...base, status: 'sent' });
    for (const label of ['Draft', 'Scheduled', 'Sent', 'Cancelled']) expect(statusButton(statusGroup, label)).toBeDisabled();
    expect(within(dialog).getByText('Sent campaigns are final: their status can no longer change.')).toBeInTheDocument();
  });

  it('only reopens a cancelled campaign as draft', async () => {
    const { statusGroup, onChangeStatus } = renderDrawer({ ...base, status: 'cancelled' });
    expect(statusButton(statusGroup, 'Scheduled')).toBeDisabled();
    expect(statusButton(statusGroup, 'Sent')).toBeDisabled();
    await userEvent.click(statusButton(statusGroup, 'Draft'));
    expect(onChangeStatus).toHaveBeenCalledWith(expect.objectContaining({ id: 21 }), 'draft');
  });

  it('shows the backend error when the change fails', async () => {
    const { statusGroup, dialog } = renderDrawer(base, vi.fn().mockRejectedValue(new Error('Marketing campaign not found')));
    await userEvent.click(statusButton(statusGroup, 'Cancelled'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Marketing campaign not found');
    await waitFor(() => expect(statusButton(statusGroup, 'Cancelled')).toBeEnabled());
  });
});

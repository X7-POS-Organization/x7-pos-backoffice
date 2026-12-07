import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignBroadcastModal } from './MarketingCampaignBroadcastModal';

afterEach(cleanup);

function renderModal(onBroadcast = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(<MarketingCampaignBroadcastModal onBroadcast={onBroadcast} onClose={onClose} />);
  return { onBroadcast, onClose, dialog: screen.getByRole('dialog', { name: 'Broadcast Instant Campaign' }) };
}

async function compose(dialog: HTMLElement, name: string, content: string, channel?: string) {
  if (name) await userEvent.type(within(dialog).getByLabelText('Name *'), name);
  if (channel) await userEvent.selectOptions(within(dialog).getByLabelText('Channel *'), channel);
  if (content) await userEvent.type(within(dialog).getByLabelText('Content *'), content);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Review broadcast' }));
}

describe('MarketingCampaignBroadcastModal — BROADCAST INSTANT CAMPAIGN (Historia 2)', () => {
  it('validates the alert like the create DTO before broadcasting', async () => {
    const { dialog, onBroadcast } = renderModal();
    expect(within(dialog).getByText('BROADCAST INSTANT CAMPAIGN')).toBeInTheDocument();
    await compose(dialog, '', '  ');
    expect(within(dialog).getByText('Name cannot be empty.')).toBeInTheDocument();
    expect(within(dialog).getByText('Content cannot be empty.')).toBeInTheDocument();
    expect(onBroadcast).not.toHaveBeenCalled();
  });

  it('asks for confirmation and broadcasts the trimmed alert', async () => {
    const { dialog, onBroadcast } = renderModal();
    await compose(dialog, ' Kitchen closes early ', ' Last orders at 9 PM ', 'sms');

    const summary = within(dialog).getByTestId('broadcast-summary');
    expect(within(summary).getByText('Kitchen closes early')).toBeInTheDocument();
    expect(within(summary).getByText('SMS')).toBeInTheDocument();
    expect(within(summary).getByText('Now (status SENT)')).toBeInTheDocument();
    expect(within(summary).getByText('Last orders at 9 PM')).toBeInTheDocument();
    expect(onBroadcast).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Broadcast now' }));
    expect(onBroadcast).toHaveBeenCalledWith({ name: 'Kitchen closes early', channel: 'sms', content: 'Last orders at 9 PM' });
  });

  it('goes back to the composer keeping what was typed', async () => {
    const { dialog } = renderModal();
    await compose(dialog, 'Happy hour', '2x1 on drinks');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(within(dialog).getByLabelText('Name *')).toHaveValue('Happy hour');
    expect(within(dialog).getByLabelText('Content *')).toHaveValue('2x1 on drinks');
  });

  it('shows the backend error and lets the user retry', async () => {
    const onBroadcast = vi.fn().mockRejectedValueOnce(new Error('Merchant not found')).mockResolvedValueOnce(undefined);
    const { dialog } = renderModal(onBroadcast);
    await compose(dialog, 'Happy hour', '2x1 on drinks');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Broadcast now' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Merchant not found');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Broadcast now' }));
    await waitFor(() => expect(onBroadcast).toHaveBeenCalledTimes(2));
  });

  it('closes with Cancel', async () => {
    const { dialog, onClose } = renderModal();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});

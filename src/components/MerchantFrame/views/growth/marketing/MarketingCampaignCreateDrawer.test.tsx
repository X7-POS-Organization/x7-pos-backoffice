import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignCreateDrawer } from './MarketingCampaignCreateDrawer';
import { toDateTimeLocalValue } from './marketing-campaigns-format';

afterEach(cleanup);

function renderDrawer(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(<MarketingCampaignCreateDrawer onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose, dialog: screen.getByRole('dialog', { name: 'New Campaign' }) };
}

describe('MarketingCampaignCreateDrawer — + CREATE CAMPAIGN (Historia 3)', () => {
  it('offers the five backend channels and starts on EMAIL', () => {
    const { dialog } = renderDrawer();
    const channel = within(dialog).getByLabelText('Channel *') as HTMLSelectElement;
    expect([...channel.options].map((option) => option.value)).toEqual(['email', 'sms', 'push', 'inapp', 'popup']);
    expect(channel.value).toBe('email');
    expect(within(dialog).getByText('DRAFT')).toBeInTheDocument();
  });

  it('validates like CreateMarketingCampaignDto: name and content are required', async () => {
    const { dialog, onSubmit } = renderDrawer();
    await userEvent.type(within(dialog).getByLabelText('Content *'), '   ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    expect(within(dialog).getByText('Name cannot be empty.')).toBeInTheDocument();
    expect(within(dialog).getByText('Content cannot be empty.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name *')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects names longer than 255 characters and send dates in the past', async () => {
    const { dialog, onSubmit } = renderDrawer();
    fireEvent.change(within(dialog).getByLabelText('Name *'), { target: { value: 'x'.repeat(256) } });
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'Hello');
    fireEvent.change(within(dialog).getByLabelText('Scheduled send (optional)'), {
      target: { value: '2020-01-01T10:00' },
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    expect(within(dialog).getByText('Name cannot exceed 255 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('The send date must be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the trimmed payload with the scheduled send as ISO 8601', async () => {
    const { dialog, onSubmit } = renderDrawer();
    const sendAt = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    sendAt.setSeconds(0, 0);
    await userEvent.type(within(dialog).getByLabelText('Name *'), '  Summer Sale  ');
    await userEvent.selectOptions(within(dialog).getByLabelText('Channel *'), 'sms');
    await userEvent.type(within(dialog).getByLabelText('Content *'), ' Get 20% off! ');
    fireEvent.change(within(dialog).getByLabelText('Scheduled send (optional)'), {
      target: { value: toDateTimeLocalValue(sendAt) },
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Summer Sale',
        channel: 'sms',
        content: 'Get 20% off!',
        scheduledAt: sendAt.toISOString(),
      }),
    );
  });

  it('omits scheduledAt when no send date is chosen', async () => {
    const { dialog, onSubmit } = renderDrawer();
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Flash');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'Flash sale');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Flash', channel: 'email', content: 'Flash sale' }));
  });

  it('keeps the drawer open and shows the backend error', async () => {
    const { dialog } = renderDrawer(vi.fn().mockRejectedValue(new Error('Merchant not found')));
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Flash');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'Flash sale');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));
    expect(await within(dialog).findByText('Merchant not found')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'New Campaign' })).toBeInTheDocument();
  });

  it('closes with Cancel', async () => {
    const { dialog, onClose } = renderDrawer();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});

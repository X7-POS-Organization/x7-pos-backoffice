import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsQuickLaunch } from './MarketingCampaignsQuickLaunch';

afterEach(cleanup);

function renderQuickLaunch(exporting = false) {
  const handlers = { onBroadcast: vi.fn(), onBulkReschedule: vi.fn(), onExport: vi.fn() };
  render(<MarketingCampaignsQuickLaunch {...handlers} exporting={exporting} />);
  return { ...handlers, toolbar: screen.getByRole('toolbar', { name: 'Marketing Campaigns quick launch' }) };
}

describe('MarketingCampaignsQuickLaunch (Historia 2)', () => {
  it('renders the actions BROADCAST INSTANT CAMPAIGN, BULK RESCHEDULE and EXPORT CAMPAIGN ANALYTICS', () => {
    const { toolbar } = renderQuickLaunch();
    expect(within(toolbar).getByRole('heading', { name: 'Quick Launch' })).toBeInTheDocument();
    expect(within(toolbar).getAllByRole('button').map((button) => button.textContent?.replace(/^[a-z_]+/, ''))).toEqual([
      'BROADCAST INSTANT CAMPAIGN',
      'BULK RESCHEDULE',
      'EXPORT CAMPAIGN ANALYTICS',
    ]);
    for (const name of ['BROADCAST INSTANT CAMPAIGN', 'BULK RESCHEDULE', 'EXPORT CAMPAIGN ANALYTICS']) {
      expect(within(toolbar).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('renders persistently at the bottom of the screen, just above the MarketingNavHub', () => {
    const { toolbar } = renderQuickLaunch();
    expect(toolbar).toHaveAttribute('data-testid', 'marketing-campaigns-quick-launch');
    expect(toolbar).toHaveClass('sticky', 'bottom-10', 'md:bottom-6', 'z-30', 'bg-[#2a2a2a]', 'rounded-xl', 'flex-wrap');
  });

  it('uses the shared quick-launch button style of the marketing screens', () => {
    const { toolbar } = renderQuickLaunch();
    for (const button of within(toolbar).getAllByRole('button')) {
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveClass('quick-launch-btn', 'bg-white', 'border-b-4', 'border-[#ae001a]', 'text-label-caps');
      expect(button.querySelector('.material-symbols-outlined')).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('launches each action', async () => {
    const { toolbar, onBroadcast, onBulkReschedule, onExport } = renderQuickLaunch();
    await userEvent.click(within(toolbar).getByRole('button', { name: 'BROADCAST INSTANT CAMPAIGN' }));
    await userEvent.click(within(toolbar).getByRole('button', { name: 'BULK RESCHEDULE' }));
    await userEvent.click(within(toolbar).getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' }));
    expect(onBroadcast).toHaveBeenCalledTimes(1);
    expect(onBulkReschedule).toHaveBeenCalledTimes(1);
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it('disables the export while it runs', () => {
    const { toolbar } = renderQuickLaunch(true);
    const exportButton = within(toolbar).getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' });
    expect(exportButton).toBeDisabled();
    expect(exportButton).toHaveAttribute('aria-busy', 'true');
    expect(within(toolbar).getByRole('button', { name: 'BULK RESCHEDULE' })).toBeEnabled();
  });
});

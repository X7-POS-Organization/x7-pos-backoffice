import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsGrid, type MarketingCampaignsGridProps } from './MarketingCampaignsGrid';
import type { MarketingCampaign } from './marketing-campaigns-types';
import { formatCampaignDate } from './marketing-campaigns-format';

const LONG_CONTENT =
  'Celebrate the season with 25% off every main course this weekend.\nShow this message at the counter to redeem the offer before Sunday night.';

const campaign = (overrides: Partial<MarketingCampaign> & { id: number }): MarketingCampaign => ({
  merchant_id: 7,
  name: `Campaign ${overrides.id}`,
  channel: 'email',
  content: 'Short copy',
  status: 'draft',
  scheduled_at: null,
  created_at: '2026-11-20T12:00:00.000Z',
  updated_at: '2026-11-21T12:00:00.000Z',
  ...overrides,
});

const CAMPAIGNS: MarketingCampaign[] = [
  campaign({ id: 11, name: 'Holiday menu', channel: 'email', content: LONG_CONTENT, status: 'draft' }),
  campaign({
    id: 12,
    name: 'Christmas Eve',
    channel: 'push',
    status: 'scheduled',
    scheduled_at: '2099-12-24T12:00:00.000Z',
  }),
  campaign({ id: 13, name: 'Black Friday', channel: 'sms', status: 'sent', scheduled_at: '2026-11-27T12:00:00.000Z' }),
  campaign({ id: 14, name: 'Old promo', channel: 'popup', status: 'cancelled' }),
  campaign({ id: 15, name: 'App banner', channel: 'inapp', status: 'draft' }),
];

function renderGrid(overrides: Partial<MarketingCampaignsGridProps> = {}) {
  const props: MarketingCampaignsGridProps = {
    campaigns: CAMPAIGNS,
    loading: false,
    page: 1,
    pageSize: 10,
    total: CAMPAIGNS.length,
    totalPages: 1,
    onPageChange: vi.fn(),
    ...overrides,
  };
  const utils = render(<MarketingCampaignsGrid {...props} />);
  return { ...utils, props };
}

afterEach(cleanup);

describe('MarketingCampaignsGrid (Historia 4)', () => {
  it('lists the columns ID, Name, Channel, Content snippet, Status, Scheduled At and Created At', () => {
    renderGrid();
    const table = screen.getByRole('table', { name: 'Marketing campaigns' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((th) => th.textContent);
    expect(headers).toEqual(['ID', 'Name', 'Channel', 'Content', 'Status', 'Scheduled At', 'Created At', 'Actions']);
  });

  it('binds id, merchant_id, name, channel, content, status, scheduled_at, created_at and updated_at', () => {
    renderGrid();
    const row = screen.getByTestId('marketing-campaign-row-12');
    expect(within(row).getByText('#12')).toBeInTheDocument();
    expect(within(row).getByText('Christmas Eve')).toBeInTheDocument();
    expect(within(row).getByText('PUSH')).toBeInTheDocument();
    expect(within(row).getByText('Short copy')).toBeInTheDocument();
    expect(screen.getByTestId('marketing-campaign-12-status')).toHaveTextContent('Scheduled');
    expect(screen.getByTestId('marketing-campaign-12-scheduled')).toHaveTextContent(
      formatCampaignDate('2099-12-24T12:00:00.000Z'),
    );
    expect(screen.getByTestId('marketing-campaign-12-created')).toHaveTextContent(
      formatCampaignDate('2026-11-20T12:00:00.000Z'),
    );
    expect(screen.getByTestId('marketing-campaign-12-meta')).toHaveTextContent(
      `Merchant #7 · Updated ${formatCampaignDate('2026-11-21T12:00:00.000Z')}`,
    );
    expect(screen.getByTestId('marketing-campaign-14-scheduled')).toHaveTextContent('Not scheduled');
  });

  it('shows a truncated content excerpt with the full text in a tooltip on hover', async () => {
    renderGrid();
    const excerpt = screen.getByTestId('marketing-campaign-11-content');
    expect(excerpt.textContent).toMatch(/…$/);
    expect(excerpt.textContent!.length).toBeLessThanOrEqual(61);
    expect(excerpt.textContent).not.toContain('\n');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await userEvent.hover(excerpt);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toBe(LONG_CONTENT);
    expect(excerpt).toHaveAttribute('aria-describedby', tooltip.id);
    expect(tooltip.style.position).toBe('fixed');

    await userEvent.unhover(excerpt);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  it('opens the tooltip with the keyboard (focus) and dismisses it with Escape', async () => {
    renderGrid();
    await userEvent.tab();
    const excerpt = screen.getByTestId('marketing-campaign-11-content');
    expect(excerpt).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Show this message at the counter');

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await userEvent.tab();
    expect(excerpt).not.toHaveFocus();
  });

  it('keeps the tooltip open while the pointer moves onto it', async () => {
    renderGrid();
    const excerpt = screen.getByTestId('marketing-campaign-11-content');
    await userEvent.hover(excerpt);
    const tooltip = screen.getByRole('tooltip');
    await userEvent.unhover(excerpt);
    await userEvent.hover(tooltip);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('does not add a tooltip (nor a tab stop) to content that fits', () => {
    renderGrid({ campaigns: [CAMPAIGNS[1]], total: 1 });
    const excerpt = screen.getByTestId('marketing-campaign-12-content');
    expect(excerpt).toHaveTextContent('Short copy');
    expect(excerpt).not.toHaveAttribute('tabindex');
    expect(excerpt).not.toHaveAttribute('aria-describedby');
  });

  it('styles each status badge by campaign state (Draft, Scheduled, Sent, Cancelled)', () => {
    renderGrid();
    const pills = {
      Draft: screen.getByTestId('marketing-campaign-11-status'),
      Scheduled: screen.getByTestId('marketing-campaign-12-status'),
      Sent: screen.getByTestId('marketing-campaign-13-status'),
      Cancelled: screen.getByTestId('marketing-campaign-14-status'),
    };
    for (const [label, pill] of Object.entries(pills)) {
      expect(pill).toHaveTextContent(label);
      expect(pill).toHaveAttribute('data-status', label.toLowerCase());
    }
    expect(pills.Draft).toHaveClass('bg-sky-50', 'text-sky-800');
    expect(pills.Scheduled).toHaveClass('bg-amber-50', 'text-amber-800');
    expect(pills.Sent).toHaveClass('bg-emerald-50', 'text-emerald-800');
    expect(pills.Cancelled).toHaveClass('bg-zinc-100', 'text-zinc-600');
    expect(new Set(Object.values(pills).map((pill) => pill.className)).size).toBe(4);
  });

  it('updates the status pill when the campaign status changes', () => {
    const { rerender, props } = renderGrid();
    expect(screen.getByTestId('marketing-campaign-11-status')).toHaveTextContent('Draft');

    const next = CAMPAIGNS.map((row) => (row.id === 11 ? { ...row, status: 'cancelled' as const } : row));
    rerender(<MarketingCampaignsGrid {...props} campaigns={next} />);
    const pill = screen.getByTestId('marketing-campaign-11-status');
    expect(pill).toHaveTextContent('Cancelled');
    expect(pill).toHaveAttribute('data-status', 'cancelled');
    expect(pill).toHaveClass('bg-zinc-100');
    expect(pill).not.toHaveClass('bg-sky-50');
  });

  it('shows skeleton rows while the first page loads', () => {
    renderGrid({ campaigns: [], loading: true, total: 0 });
    expect(screen.getAllByTestId('marketing-campaigns-skeleton-row')).toHaveLength(3);
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });

  it('shows the empty state with a shortcut to create the first campaign', async () => {
    const onCreateCampaign = vi.fn();
    renderGrid({ campaigns: [], total: 0, onCreateCampaign });
    expect(screen.getByTestId('marketing-campaigns-empty-state')).toHaveTextContent(
      'No marketing campaigns yet for this merchant.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Create the first campaign' }));
    expect(onCreateCampaign).toHaveBeenCalled();
  });

  it('shows the error state with Retry', async () => {
    const onRetry = vi.fn();
    renderGrid({ error: 'Failed to load marketing campaigns.', onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load marketing campaigns.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('paginates with the server totals', async () => {
    const { props } = renderGrid({ total: 23, totalPages: 3 });
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
  });

  it('opens the campaign from its name or the view action', async () => {
    const onView = vi.fn();
    renderGrid({ onView });
    await userEvent.click(screen.getByRole('button', { name: 'Black Friday' }));
    await userEvent.click(screen.getByRole('button', { name: 'View campaign Old promo' }));
    expect(onView.mock.calls.map(([row]) => row.id)).toEqual([13, 14]);
  });

  it('scrolls horizontally inside its own container on phones', () => {
    renderGrid();
    expect(screen.getByTestId('marketing-campaigns-grid-scroll')).toHaveClass('overflow-x-auto');
    expect(screen.getByRole('table')).toHaveClass('min-w-[960px]');
    expect(screen.getByTestId('marketing-campaigns-grid')).toHaveClass('min-w-0', 'overflow-hidden');
  });
});

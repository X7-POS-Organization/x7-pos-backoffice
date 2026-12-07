import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsHeader, type MarketingCampaignsHeaderProps } from './MarketingCampaignsHeader';
import type { MarketingCampaignMetrics } from './marketing-campaigns-types';

const metrics: MarketingCampaignMetrics = {
  total: 20,
  active: 17,
  by_status: { draft: 5, scheduled: 4, sent: 8, cancelled: 3 },
  by_channel: { email: 8, sms: 5, push: 4, inapp: 2, popup: 1 },
  next_scheduled_at: '2099-12-24T12:00:00.000Z',
};

function renderHeader(overrides: Partial<MarketingCampaignsHeaderProps> = {}) {
  const props: MarketingCampaignsHeaderProps = {
    metrics,
    loading: false,
    onCreateCampaign: vi.fn(),
    onRefresh: vi.fn(),
    onBackToHub: vi.fn(),
    ...overrides,
  };
  render(<MarketingCampaignsHeader {...props} />);
  return props;
}

const kpiValue = (id: string) => screen.getByTestId(`marketing-campaigns-kpi-${id}-value`);

afterEach(cleanup);

describe('MarketingCampaignsHeader (Historia 3)', () => {
  it('renders the title MARKETING CAMPAIGNS COMMAND HUB', () => {
    renderHeader();
    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING CAMPAIGNS COMMAND HUB' })).toBeInTheDocument();
  });

  it('aggregates the count of campaigns by status: DRAFT, SCHEDULED, SENT, CANCELLED', () => {
    renderHeader();
    const kpis = screen.getByRole('region', { name: 'Campaign status KPIs' });
    for (const [id, label, value] of [
      ['draft', 'DRAFT', '5'],
      ['scheduled', 'SCHEDULED', '4'],
      ['sent', 'SENT', '8'],
      ['cancelled', 'CANCELLED', '3'],
    ]) {
      const card = within(kpis).getByTestId(`marketing-campaigns-kpi-${id}`);
      expect(within(card).getByText(label)).toBeInTheDocument();
      expect(kpiValue(id)).toHaveTextContent(value);
    }
    expect(within(screen.getByTestId('marketing-campaigns-kpi-draft')).getByText('25% of campaigns')).toBeInTheDocument();
  });

  it('shows the active campaigns and the scheduled count with the next send', () => {
    renderHeader();
    const active = screen.getByTestId('marketing-campaigns-kpi-active');
    expect(within(active).getByText('ACTIVE CAMPAIGNS')).toBeInTheDocument();
    expect(kpiValue('active')).toHaveTextContent('17');
    expect(within(active).getByText('20 total · 3 cancelled')).toBeInTheDocument();
    expect(kpiValue('scheduled')).toHaveTextContent('4');
    expect(within(screen.getByTestId('marketing-campaigns-kpi-scheduled')).getByText(/^Next send Dec 24, 2099/)).toBeInTheDocument();
  });

  it('flags an overdue scheduled send and an empty queue', () => {
    const { rerender } = render(
      <MarketingCampaignsHeader
        metrics={{ ...metrics, next_scheduled_at: '2020-01-01T12:00:00.000Z' }}
        loading={false}
        onCreateCampaign={vi.fn()}
      />,
    );
    expect(screen.getByText(/^Overdue since Jan 01, 2020/)).toBeInTheDocument();
    rerender(
      <MarketingCampaignsHeader metrics={{ ...metrics, next_scheduled_at: null }} loading={false} onCreateCampaign={vi.fn()} />,
    );
    expect(screen.getByText('No sends queued')).toBeInTheDocument();
  });

  it('renders the channel breakdown indicators accurately (EMAIL, SMS, PUSH, INAPP, POPUP)', () => {
    renderHeader();
    const breakdown = screen.getByRole('list', { name: 'Channel breakdown' });
    const expected = [
      ['email', 'EMAIL', 8, 40],
      ['sms', 'SMS', 5, 25],
      ['push', 'PUSH', 4, 20],
      ['inapp', 'INAPP', 2, 10],
      ['popup', 'POPUP', 1, 5],
    ] as const;
    expect(within(breakdown).getAllByRole('listitem')).toHaveLength(5);
    for (const [channel, label, count, share] of expected) {
      const item = within(breakdown).getByTestId(`marketing-campaigns-channel-${channel}`);
      expect(within(item).getByText(label)).toBeInTheDocument();
      expect(screen.getByTestId(`marketing-campaigns-channel-${channel}-count`)).toHaveTextContent(String(count));
      expect(within(item).getByText(`${share}% of campaigns`)).toBeInTheDocument();
      const meter = within(item).getByRole('meter', { name: `${label} share of campaigns` });
      expect(meter).toHaveAttribute('aria-valuenow', String(share));
      expect(meter).toHaveAttribute('aria-valuetext', `${share}% (${count} of 20)`);
      expect((meter.firstElementChild as HTMLElement).style.width).toBe(`${share}%`);
    }
    expect(screen.getByText('20 campaigns across 5 channels')).toBeInTheDocument();
  });

  it('shows zero shares without dividing by zero when the merchant has no campaigns', () => {
    renderHeader({
      metrics: {
        total: 0,
        active: 0,
        by_status: { draft: 0, scheduled: 0, sent: 0, cancelled: 0 },
        by_channel: { email: 0, sms: 0, push: 0, inapp: 0, popup: 0 },
        next_scheduled_at: null,
      },
    });
    expect(screen.getAllByText('0% of campaigns')).toHaveLength(8);
    expect(screen.getByText('0 campaigns across 5 channels')).toBeInTheDocument();
  });

  it('has the + CREATE CAMPAIGN action button', async () => {
    const props = renderHeader();
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    expect(props.onCreateCampaign).toHaveBeenCalledTimes(1);
  });

  it('refreshes the metrics and goes back to the MARKETING SYSTEM COMMAND HUB', async () => {
    const props = renderHeader();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh metrics' }));
    expect(props.onRefresh).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(props.onBackToHub).toHaveBeenCalledTimes(1);
  });

  it('shows a loading placeholder before the first metrics arrive and keeps old values while refreshing', () => {
    const { rerender } = render(<MarketingCampaignsHeader metrics={null} loading onCreateCampaign={vi.fn()} />);
    expect(kpiValue('active')).toHaveTextContent('…');
    expect(screen.getByTestId('marketing-campaigns-channel-email-count')).toHaveTextContent('…');
    expect(screen.getByText('Loading campaign metrics…')).toBeInTheDocument();

    rerender(<MarketingCampaignsHeader metrics={metrics} loading onCreateCampaign={vi.fn()} />);
    expect(kpiValue('active')).toHaveTextContent('17');
  });

  it('announces a metrics error', () => {
    renderHeader({ metrics: null, error: 'Failed to load marketing campaigns.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load marketing campaigns.');
  });

  it('uses the Billing look: dark KPI cards with coloured top border and 2 columns on phones', () => {
    renderHeader();
    const active = screen.getByTestId('marketing-campaigns-kpi-active');
    expect(active).toHaveClass('bg-[#222222]', 'border-t-4', 'border-[#ae001a]');
    expect(screen.getByRole('region', { name: 'Campaign status KPIs' })).toHaveClass('grid-cols-2');
    expect(screen.getByRole('list', { name: 'Channel breakdown' })).toHaveClass('grid-cols-2');
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingCampaignAudienceHeader,
  type MarketingCampaignAudienceHeaderProps,
} from './MarketingCampaignAudienceHeader';
import { rowsWithStatus } from './marketing-campaign-audience-fixtures';
import { MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(cleanup);

/** 20 filas: 4 pending, 3 sent, 5 delivered, 3 opened, 2 clicked, 3 failed. */
const audience = [
  ...rowsWithStatus('pending', 4, 100),
  ...rowsWithStatus('sent', 3, 200),
  ...rowsWithStatus('delivered', 5, 300),
  ...rowsWithStatus('opened', 3, 400),
  ...rowsWithStatus('clicked', 2, 500),
  ...rowsWithStatus('failed', 3, 600),
];

function renderHeader(overrides: Partial<MarketingCampaignAudienceHeaderProps> = {}) {
  const props: MarketingCampaignAudienceHeaderProps = {
    rows: audience,
    loading: false,
    error: null,
    search: '',
    onSearchChange: vi.fn(),
    statusFilter: '',
    onStatusFilterChange: vi.fn(),
    matchingCount: audience.length,
    onClearFilters: vi.fn(),
    onBackToHub: vi.fn(),
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<MarketingCampaignAudienceHeader {...props} />);
  return props;
}

const kpi = (id: string) => screen.getByTestId(`audience-kpi-${id}-value`);

describe('Historia 13 — MarketingCampaignAudienceHeader', () => {
  it('renders the title CAMPAIGN AUDIENCE TRACKING HUB', () => {
    renderHeader();
    expect(screen.getByRole('heading', { level: 1, name: 'CAMPAIGN AUDIENCE TRACKING HUB' })).toBeInTheDocument();
  });

  it('calculates the engagement metrics: total audience, delivery success, open rate and CTR', () => {
    renderHeader();
    expect(kpi('total')).toHaveTextContent('20');
    expect(screen.getByTestId('audience-kpi-total')).toHaveTextContent('10 reached · 4 pending');
    // 10 entregados (delivered + opened + clicked) de 16 despachados (todo salvo pending)
    expect(kpi('delivery')).toHaveTextContent('62.5%');
    expect(screen.getByTestId('audience-kpi-delivery')).toHaveTextContent('10 of 16 dispatched delivered');
    // 5 abiertos (opened + clicked) de 10 entregados
    expect(kpi('open-rate')).toHaveTextContent('50%');
    // 2 clics de 10 entregados
    expect(kpi('ctr')).toHaveTextContent('20%');
    expect(screen.getByTestId('audience-kpi-ctr')).toHaveTextContent('2 of 10 delivered clicked');
  });

  it('summarizes every tracking state (PENDING, SENT, DELIVERED, OPENED, CLICKED, FAILED)', () => {
    renderHeader();
    const expected = { pending: 4, sent: 3, delivered: 5, opened: 3, clicked: 2, failed: 3 };
    for (const [state, count] of Object.entries(expected)) {
      expect(screen.getByTestId(`audience-state-${state}`)).toHaveTextContent(state.toUpperCase());
      expect(screen.getByTestId(`audience-state-${state}-count`)).toHaveTextContent(String(count));
    }
    expect(screen.getByTestId('audience-state-all')).toHaveTextContent('ALL20');
  });

  it('shows a dash instead of dividing by zero when nothing was dispatched or delivered', () => {
    renderHeader({ rows: rowsWithStatus('pending', 2, 1), matchingCount: 2 });
    expect(kpi('total')).toHaveTextContent('2');
    expect(kpi('delivery')).toHaveTextContent('—');
    expect(kpi('open-rate')).toHaveTextContent('—');
    expect(kpi('ctr')).toHaveTextContent('—');
    expect(screen.getByTestId('audience-kpi-delivery')).toHaveTextContent('No dispatched messages yet');
  });

  it('shows a loading placeholder while the audience loads', () => {
    renderHeader({ rows: [], loading: true });
    expect(kpi('total')).toHaveTextContent('…');
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('Loading audience…');
  });

  it('filters by status from the tracking state chips (clicking the active chip clears it)', async () => {
    const props = renderHeader();
    await userEvent.click(screen.getByTestId('audience-state-failed'));
    expect(props.onStatusFilterChange).toHaveBeenCalledWith('failed');

    cleanup();
    const filtered = renderHeader({ statusFilter: 'failed', matchingCount: 3 });
    const chip = screen.getByTestId('audience-state-failed');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(chip.className).toContain('bg-[#ae001a]');
    expect(screen.getByTestId('audience-state-all')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(chip);
    expect(filtered.onStatusFilterChange).toHaveBeenCalledWith('');
  });

  it('searches by customer ID or status and reports how many rows match', async () => {
    const props = renderHeader({ search: '42', matchingCount: 1 });
    const input = screen.getByRole('searchbox', { name: 'Search audience by customer ID or status' });
    fireEvent.change(input, { target: { value: 'failed' } });
    expect(props.onSearchChange).toHaveBeenCalledWith('failed');
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('1 of 20 audience rows match');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(props.onClearFilters).toHaveBeenCalled();
    // Las métricas siguen midiendo toda la audiencia aunque haya filtro.
    expect(kpi('total')).toHaveTextContent('20');
  });

  it('shows the load error and links back to the Marketing System hub', async () => {
    const props = renderHeader({ rows: [], error: 'Failed to load the campaign audience.' });
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('Failed to load the campaign audience.');
    await userEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(props.onBackToHub).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /refresh metrics/i }));
    expect(props.onRefresh).toHaveBeenCalled();
  });
});

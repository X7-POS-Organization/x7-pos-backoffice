import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingCampaignAudienceGrid,
  type MarketingCampaignAudienceGridProps,
} from './MarketingCampaignAudienceGrid';
import { audienceRow, rowsWithStatus } from './marketing-campaign-audience-fixtures';

afterEach(cleanup);

const clicked = audienceRow({
  id: 1,
  marketing_campaign_id: 7,
  customer_id: 42,
  status: 'clicked',
  sent_at: '2026-12-01T10:00:00.000Z',
  delivered_at: '2026-12-01T10:01:00.000Z',
  opened_at: '2026-12-01T10:05:00.000Z',
  clicked_at: '2026-12-01T10:10:00.000Z',
});
const failed = audienceRow({
  id: 2,
  marketing_campaign_id: 8,
  campaign_name: 'Winter Promo',
  customer_id: 43,
  customer_name: 'Luis Gómez',
  status: 'failed',
  sent_at: '2026-12-02T09:00:00.000Z',
  error_message: 'Mailbox does not exist',
});
const sentWithWarning = audienceRow({
  id: 3,
  customer_id: 44,
  status: 'sent',
  sent_at: '2026-12-02T09:30:00.000Z',
  error_message: 'Soft bounce, retrying',
});
const failedWithoutDetail = audienceRow({ id: 4, customer_id: 45, status: 'failed' });

function renderGrid(overrides: Partial<MarketingCampaignAudienceGridProps> = {}) {
  const rows = overrides.rows ?? [clicked, failed, sentWithWarning, failedWithoutDetail];
  const props: MarketingCampaignAudienceGridProps = {
    rows,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    page: 1,
    pageSize: 10,
    total: rows.length,
    onPageChange: vi.fn(),
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
    onOpenCustomer: vi.fn(),
    ...overrides,
  };
  render(<MarketingCampaignAudienceGrid {...props} />);
  return props;
}

const phase = (rowId: number, key: string) => screen.getByTestId(`audience-${rowId}-phase-${key}`);

describe('Historia 14 — MarketingCampaignAudienceGrid', () => {
  it('shows the audience log columns in order', () => {
    renderGrid();
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Campaign ID',
      'Customer ID',
      'Status',
      'Sent At',
      'Delivered At',
      'Opened At',
      'Clicked At',
      'Error Message',
    ]);
  });

  it('binds campaign, customer, status and error message of each row', () => {
    renderGrid();
    const row = screen.getByTestId('audience-row-2');
    expect(within(row).getByText('#8')).toBeInTheDocument();
    expect(within(row).getByText('Winter Promo')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Open customer #43 details' })).toHaveTextContent('#43');
    expect(within(row).getByText('Luis Gómez')).toBeInTheDocument();
    expect(screen.getByTestId('audience-2-status')).toHaveTextContent('FAILED');
    expect(screen.getByTestId('audience-1-status')).toHaveTextContent('CLICKED');
    expect(screen.getByTestId('audience-2-error')).toHaveTextContent('Mailbox does not exist');
  });

  it('displays a timestamp indicator for each phase of message delivery', () => {
    renderGrid();
    for (const key of ['sent', 'delivered', 'opened', 'clicked']) {
      const cell = phase(1, key);
      expect(cell).toHaveAttribute('data-phase-state', 'reached');
      expect(cell.querySelector('time')).toHaveAttribute('dateTime', clicked[`${key}_at` as 'sent_at']);
      expect(cell).toHaveTextContent(`${key.charAt(0).toUpperCase()}${key.slice(1)}: reached`);
    }
    // Fila FAILED: enviada, la entrega falló y el resto no ocurrió.
    expect(phase(2, 'sent')).toHaveAttribute('data-phase-state', 'reached');
    expect(phase(2, 'sent').querySelector('time')).toHaveAttribute('dateTime', '2026-12-02T09:00:00.000Z');
    expect(phase(2, 'delivered')).toHaveAttribute('data-phase-state', 'failed');
    expect(phase(2, 'delivered')).toHaveTextContent('Failed');
    expect(phase(2, 'opened')).toHaveAttribute('data-phase-state', 'pending');
    expect(phase(2, 'opened')).toHaveTextContent('Opened: not reached');
    expect(phase(2, 'clicked').querySelector('time')).toBeNull();
  });

  it('highlights error messages in red for failed statuses only', () => {
    renderGrid();
    expect(screen.getByTestId('audience-2-error').className).toContain('text-red-700');
    expect(screen.getByTestId('audience-4-error')).toHaveTextContent('No error detail reported');
    expect(screen.getByTestId('audience-4-error').className).toContain('text-red-700');
    // Un mensaje en una fila que no falló no se pinta de rojo.
    expect(screen.getByTestId('audience-3-error').className).not.toContain('text-red');
    expect(screen.getByTestId('audience-row-2').className).toContain('border-l-red-500');
  });

  it('links the Customer ID to the customer details (real URL + SPA navigation)', async () => {
    const props = renderGrid();
    const link = screen.getByRole('link', { name: 'Open customer #42 details' });
    expect(link).toHaveAttribute('href', '/customers?customerId=42');

    await userEvent.click(link);
    expect(props.onOpenCustomer).toHaveBeenCalledWith(42);

    // Ctrl/⌘-clic deja al navegador abrir la URL (p. ej. en otra pestaña): el grid no lo intercepta.
    // (El listener de document corre después del de React: ve si el grid canceló la navegación.)
    let browserNavigation = false;
    const observe = (event: MouseEvent) => {
      browserNavigation = !event.defaultPrevented;
      event.preventDefault(); // jsdom no navega
    };
    document.addEventListener('click', observe);
    fireEvent.click(link, { ctrlKey: true });
    document.removeEventListener('click', observe);
    expect(props.onOpenCustomer).toHaveBeenCalledTimes(1);
    expect(browserNavigation).toBe(true);
  });

  it('shows skeleton rows while loading', () => {
    renderGrid({ rows: [], total: 0, loading: true });
    expect(screen.getAllByTestId('audience-skeleton-row')).toHaveLength(3);
  });

  it('shows the empty state, and a clear-filters action when filters hide every row', async () => {
    renderGrid({ rows: [], total: 0 });
    expect(screen.getByTestId('audience-empty-state')).toHaveTextContent(
      'No customers have been added to a campaign audience yet.',
    );

    cleanup();
    const props = renderGrid({ rows: [], total: 0, hasActiveFilters: true });
    expect(screen.getByTestId('audience-empty-state')).toHaveTextContent(
      'No audience rows match the current search or filters.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(props.onClearFilters).toHaveBeenCalled();
  });

  it('shows the error state with a retry action', async () => {
    const props = renderGrid({ error: 'Failed to load the campaign audience.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load the campaign audience.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(props.onRetry).toHaveBeenCalled();
  });

  it('paginates the filtered rows', async () => {
    const props = renderGrid({ rows: rowsWithStatus('sent', 10, 1), total: 25 });
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
  });

  it('scrolls horizontally inside its own container (no page overflow on phones)', () => {
    renderGrid();
    expect(screen.getByRole('table').parentElement?.className).toContain('overflow-x-auto');
    expect(screen.getByTestId('marketing-campaign-audience-grid').className).toContain('min-w-0');
  });
});

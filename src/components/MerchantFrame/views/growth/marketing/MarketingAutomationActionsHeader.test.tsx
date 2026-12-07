import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingAutomationActionsHeader,
  type MarketingAutomationActionsHeaderProps,
} from './MarketingAutomationActionsHeader';
import { ACTIONS } from './marketing-automation-actions-fixtures';

function renderHeader(overrides: Partial<MarketingAutomationActionsHeaderProps> = {}) {
  const props: MarketingAutomationActionsHeaderProps = {
    actions: ACTIONS,
    loading: false,
    error: null,
    onAddAction: vi.fn(),
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<MarketingAutomationActionsHeader {...props} />);
  return props;
}

afterEach(cleanup);

describe('MarketingAutomationActionsHeader (Historia 8)', () => {
  it('shares the marketing screen header: breadcrumb and back link to the hub', async () => {
    const onBackToHub = vi.fn();
    renderHeader({ onBackToHub });
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Automation Actions');
    await userEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onBackToHub).toHaveBeenCalledTimes(1);
  });

  describe('Criterio: renders title AUTOMATION ACTIONS WORKFLOW HUB', () => {
    it('renders the exact title as the page heading', () => {
      renderHeader();

      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toHaveTextContent(/^AUTOMATION ACTIONS WORKFLOW HUB$/);
    });
  });

  describe('Criterio: displays accurate summary counters', () => {
    it('shows the total action count across automations', () => {
      renderHeader();

      const card = screen.getByTestId('automation-actions-kpi-total');
      expect(card).toHaveTextContent('Total actions');
      expect(within(card).getByText('7')).toBeInTheDocument();
      expect(card).toHaveTextContent('Across 3 automations');
    });

    it('shows the count of every action_type (zeros included)', () => {
      renderHeader();

      const list = screen.getByRole('list', { name: 'Actions by type' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(10);
      const expected: Record<string, string> = {
        send_email: 'Send email2',
        send_sms: 'Send SMS1',
        send_push: 'Send push1',
        assign_coupon: 'Assign coupon1',
        remove_coupon: 'Remove coupon0',
        add_to_segment: 'Add to segment1',
        remove_from_segment: 'Remove from segment0',
        add_loyalty_points: 'Add loyalty points0',
        notify_manager: 'Notify manager0',
        webhook: 'Webhook1',
      };
      for (const [type, text] of Object.entries(expected)) {
        // El icono (material symbol) va delante de la etiqueta.
        expect(screen.getByTestId(`automation-actions-type-count-${type}`).textContent).toMatch(new RegExp(`${text}$`));
      }
      expect(screen.getByTestId('automation-actions-kpi-types')).toHaveTextContent('6 / 10');
      expect(screen.getByTestId('automation-actions-kpi-types')).toHaveTextContent('Most used: Send email (2)');
    });

    it('shows the average execution sequence depth (mean of the highest step per automation)', () => {
      renderHeader();

      // Welcome Journey 3, Win-back 2, Birthday Treat 2 → 7 / 3 = 2.3
      const card = screen.getByTestId('automation-actions-kpi-depth');
      expect(card).toHaveTextContent('Avg. sequence depth');
      expect(within(card).getByText('2.3')).toBeInTheDocument();
      expect(card).toHaveTextContent('Average highest step per automation');
      expect(screen.getByTestId('automation-actions-kpi-deepest')).toHaveTextContent('3 steps');
      expect(screen.getByTestId('automation-actions-kpi-deepest')).toHaveTextContent('Welcome Journey · ID 4');
    });

    it('summarizes delayed versus immediate actions', () => {
      renderHeader();
      expect(screen.getByText('4 delayed · 3 immediate')).toBeInTheDocument();
    });

    it('does not count logically deleted actions', () => {
      renderHeader({ actions: [...ACTIONS, { ...ACTIONS[0], id: 99, sequence: 9, status: 'deleted' }] });

      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('7')).toBeInTheDocument();
      expect(screen.getByTestId('automation-actions-kpi-deepest')).toHaveTextContent('3 steps');
    });

    it('shows zeros without actions, placeholders while loading and a dash on load errors', () => {
      renderHeader({ actions: [] });
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('0')).toBeInTheDocument();
      expect(within(screen.getByTestId('automation-actions-kpi-depth')).getByText('0.0')).toBeInTheDocument();
      expect(screen.getByTestId('automation-actions-kpi-deepest')).toHaveTextContent('No workflows yet');
      cleanup();

      renderHeader({ actions: [], loading: true });
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('…')).toBeInTheDocument();
      cleanup();

      renderHeader({ actions: [], error: 'Failed to load the automation actions.' });
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('—')).toBeInTheDocument();
      expect(screen.getByText('Failed to load the automation actions.')).toBeInTheDocument();
    });
  });

  describe('Regla: action button + ADD AUTOMATION ACTION', () => {
    it('renders the exact label and opens the add flow', async () => {
      const props = renderHeader();

      const button = screen.getByRole('button', { name: '+ ADD AUTOMATION ACTION' });
      expect(button).toHaveTextContent(/^\+ ADD AUTOMATION ACTION$/);
      await userEvent.click(button);

      expect(props.onAddAction).toHaveBeenCalledTimes(1);
    });

    it('refreshes the metrics on demand', async () => {
      const props = renderHeader();

      await userEvent.click(screen.getByRole('button', { name: /refresh metrics/i }));

      expect(props.onRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it('follows the Billing look: Poppins, dark KPI cards with a coloured top border, corporate red', () => {
    renderHeader();

    expect(screen.getByTestId('marketing-automation-actions-header').className).toContain('font-poppins');
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('font-poppins');
    const total = screen.getByTestId('automation-actions-kpi-total');
    expect(total.className).toContain('bg-[#222222]');
    expect(total.className).toContain('border-t-4');
    expect(total.className).toContain('border-[#ae001a]');
    expect(screen.getByRole('button', { name: '+ ADD AUTOMATION ACTION' }).className).toContain('bg-[#ae001a]');
    // Tarjetas en 2 columnas en móvil y 4 en escritorio.
    expect(screen.getByRole('region', { name: 'Automation action metrics' }).className).toContain('grid-cols-2');
  });
});

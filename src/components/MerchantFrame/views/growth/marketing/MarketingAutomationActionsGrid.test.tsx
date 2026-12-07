import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingAutomationActionsGrid,
  type MarketingAutomationActionsGridProps,
} from './MarketingAutomationActionsGrid';
import { ACTIONS } from './marketing-automation-actions-fixtures';
import type { MarketingAutomationAction } from './marketing-automation-actions-types';

function renderGrid(overrides: Partial<MarketingAutomationActionsGridProps> = {}) {
  const props: MarketingAutomationActionsGridProps = {
    actions: ACTIONS,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    onAddAction: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<MarketingAutomationActionsGrid {...props} />);
  return props;
}

const rowIds = () =>
  screen
    .getAllByTestId(/^automation-action-row-\d+$/)
    .map((row) => Number(row.getAttribute('data-testid')?.replace('automation-action-row-', '')));

const deletedAction: MarketingAutomationAction = { ...ACTIONS[2], id: 14, sequence: 4, status: 'deleted' };

afterEach(cleanup);

describe('MarketingAutomationActionsGrid (Historia 6)', () => {
  describe('Columnas y data binding', () => {
    it('renders the ID, Automation ID, Sequence, Action Type, Target ID, Delay Seconds and Status columns', () => {
      renderGrid();

      const headers = within(screen.getByRole('table', { name: 'Automation actions' }))
        .getAllByRole('columnheader')
        .map((th) => th.textContent?.replace('arrow_upward', '').trim());
      expect(headers).toEqual([
        'Details',
        'ID',
        'Automation ID',
        'Sequence',
        'Action Type',
        'Target ID',
        'Delay Seconds',
        'Status',
        'Actions',
      ]);
    });

    it('binds id, automation_id, sequence, action_type, target_id, payload, delay_seconds, status and created_at', async () => {
      renderGrid();

      const row = screen.getByTestId('automation-action-row-12');
      expect(screen.getByTestId('automation-action-12-id')).toHaveTextContent('#12');
      expect(screen.getByTestId('automation-action-12-automation')).toHaveTextContent('#4');
      expect(screen.getByTestId('automation-action-12-automation')).toHaveTextContent('Welcome Journey');
      expect(screen.getByTestId('automation-action-12-sequence')).toHaveTextContent('Step 2 of 3');
      // action_type como tag formateado (icono + etiqueta legible).
      const tag = screen.getByTestId('automation-action-12-type');
      expect(tag).toHaveTextContent('Assign coupon');
      expect(tag.className).toContain('uppercase');
      expect(screen.getByTestId('automation-action-12-target')).toHaveTextContent('#12');
      expect(screen.getByTestId('automation-action-12-target')).toHaveTextContent('Coupon');
      expect(screen.getByTestId('automation-action-12-delay')).toHaveTextContent('1 hour');
      expect(screen.getByTestId('automation-action-12-status')).toHaveTextContent('Active');
      // payload resumido en la fila (con el JSON completo en el tooltip) y created_at bajo el ID.
      const summary = within(row).getByText('coupon_code: WELCOME10');
      expect(summary).toHaveAttribute('title', '{"coupon_code":"WELCOME10"}');
      expect(within(row).getByText(/2026/)).toBeInTheDocument();

      // Detalle expandible: payload indentado y fecha de alta.
      await userEvent.click(within(row).getByRole('button', { name: 'Show details of action #12' }));
      expect(screen.getByTestId('automation-action-12-payload').textContent).toBe('{\n  "coupon_code": "WELCOME10"\n}');
      expect(screen.getByTestId('automation-action-12-created')).toHaveTextContent(/2026/);
      expect(screen.getByTestId('automation-action-12-details')).toHaveTextContent('Coupon #12');
    });

    it('shows a dash for actions without target and a note when there is no payload', async () => {
      renderGrid();

      expect(screen.getByTestId('automation-action-13-target')).toHaveTextContent('—');
      await userEvent.click(screen.getByRole('button', { name: 'Show details of action #13' }));
      expect(screen.getByTestId('automation-action-13-details')).toHaveTextContent('No payload');
    });
  });

  describe('Criterio: displays sequence ordering clearly in ascending order', () => {
    it('sorts by sequence ascending (ties by automation id) whatever the input order', () => {
      renderGrid({ actions: [...ACTIONS].reverse() });

      expect(rowIds()).toEqual([11, 21, 31, 12, 22, 32, 13]);
      const sequences = rowIds().map((id) => Number(screen.getByTestId(`automation-action-${id}-sequence`).textContent?.match(/\d+/)?.[0]));
      expect(sequences).toEqual([1, 1, 1, 2, 2, 2, 3]);
    });

    it('marks the Sequence column as sorted ascending and shows each step within its workflow', () => {
      renderGrid();

      expect(screen.getByRole('columnheader', { name: /sequence/i })).toHaveAttribute('aria-sort', 'ascending');
      expect(screen.getByTestId('automation-action-11-sequence')).toHaveTextContent('Step 1 of 3');
      expect(screen.getByTestId('automation-action-13-sequence')).toHaveTextContent('Step 3 of 3');
      expect(screen.getByTestId('automation-action-22-sequence')).toHaveTextContent('Step 2 of 2');
      expect(screen.getByText(/sequence ascending/)).toBeInTheDocument();
    });

    it('keeps the ascending order across pages', async () => {
      const many = Array.from({ length: 12 }, (_, i) => ({ ...ACTIONS[0], id: 100 + i, sequence: 12 - i }));
      renderGrid({ actions: many });

      expect(rowIds()).toHaveLength(10);
      expect(screen.getByTestId('automation-action-111-sequence')).toHaveTextContent('Step 1');
      await userEvent.click(screen.getByRole('button', { name: /next/i }));
      expect(rowIds()).toEqual([101, 100]);
      expect(screen.getByTestId('automation-action-100-sequence')).toHaveTextContent('Step 12 of 12');
    });
  });

  describe('Regla: formats delay_seconds into human-readable time intervals', () => {
    it.each([
      [11, '0 s', 'Immediate', '0 seconds'],
      [12, '3,600 s', '1 hour', '3600 seconds'],
      [13, '90 s', '1 min 30 s', '90 seconds'],
      [21, 'not set', 'Immediate', 'No delay configured'],
      [22, '86,400 s', '1 day', '86400 seconds'],
      [32, '5,400 s', '1 hour 30 min', '5400 seconds'],
    ])('action #%s: raw %s → "%s"', (id, raw, human, tooltip) => {
      renderGrid();

      const cell = screen.getByTestId(`automation-action-${id}-delay`);
      expect(cell.firstElementChild).toHaveTextContent(human);
      expect(cell.firstElementChild).toHaveAttribute('title', tooltip);
      expect(cell).toHaveTextContent(raw);
    });
  });

  describe('Criterio: status badge reflects active or deleted state', () => {
    it('renders an Active badge for active actions and a Deleted badge for deleted ones', () => {
      renderGrid({ actions: [...ACTIONS, deletedAction] });

      const active = screen.getByTestId('automation-action-11-status');
      expect(active).toHaveTextContent('Active');
      expect(active).toHaveAttribute('data-status', 'active');
      expect(active.className).toContain('bg-emerald-100');

      const deleted = screen.getByTestId('automation-action-14-status');
      expect(deleted).toHaveTextContent('Deleted');
      expect(deleted).toHaveAttribute('data-status', 'deleted');
      expect(deleted.className).toContain('bg-zinc-200');
      expect(screen.getByTestId('automation-action-row-14').className).toContain('opacity-70');
      expect(screen.getByText(/1 deleted/)).toBeInTheDocument();
    });

    it('offers the logical delete only on active actions', async () => {
      const props = renderGrid({ actions: [...ACTIONS, deletedAction] });

      expect(screen.queryByRole('button', { name: 'Delete action #14' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Delete action #12' }));

      expect(props.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
    });
  });

  describe('Estados', () => {
    it('shows skeleton rows while loading', () => {
      renderGrid({ actions: [], loading: true });
      expect(screen.getAllByTestId('automation-actions-skeleton-row')).toHaveLength(3);
    });

    it('shows the empty state with a shortcut to add the first action', async () => {
      const props = renderGrid({ actions: [] });

      expect(screen.getByTestId('automation-actions-empty-state')).toHaveTextContent('No automation actions yet');
      await userEvent.click(screen.getByRole('button', { name: 'Add the first action' }));
      expect(props.onAddAction).toHaveBeenCalledTimes(1);
    });

    it('shows the error state with Retry', async () => {
      const props = renderGrid({ actions: [], error: 'Failed to load the automation actions.' });

      expect(screen.getByRole('alert')).toHaveTextContent('Failed to load the automation actions.');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(props.onRetry).toHaveBeenCalledTimes(1);
    });
  });

  it('scrolls horizontally inside its own container on narrow screens', () => {
    renderGrid();

    expect(screen.getByTestId('automation-actions-scroll').className).toContain('overflow-x-auto');
    expect(screen.getByTestId('marketing-automation-actions-grid').className).toContain('overflow-hidden');
    expect(screen.getByTestId('marketing-automation-actions-grid').className).toContain('min-w-0');
  });
});

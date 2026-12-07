import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTipsGrid } from './PayrollTipsGrid';
import {
  aggregateTipSettlementsByCollaborator,
  applyTipAllocationToPayrollEntries,
} from './payroll-entries-helpers';
import type { PayrollEntry, PayrollTipSettlement } from './types';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: vi.fn((json: unknown) => {
    if (Array.isArray(json)) return json;
    const obj = json as { data?: unknown[]; items?: unknown[] };
    return obj?.data ?? obj?.items ?? [];
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const MOCK_TIP_SETTLEMENTS: PayrollTipSettlement[] = [
  {
    id: 'TS-201',
    collaborator_id: 10,
    collaborator_name: 'Elena Vargas',
    collaborator_role: 'Lead Server',
    tip_source: 'POOLED',
    tip_pool_id: 1,
    tip_pool_name: 'Main Dining Dinner Pool',
    settlement_method: 'PAYROLL',
    total_amount: 320,
    status: 'SETTLED',
    settled_at: '2026-11-20T22:00:00Z',
  },
  {
    id: 'TS-202',
    collaborator_id: 10,
    collaborator_name: 'Elena Vargas',
    collaborator_role: 'Lead Server',
    tip_source: 'DIRECT',
    settlement_method: 'PAYROLL',
    total_amount: 85.5,
    status: 'PENDING',
    created_at: '2026-11-22T21:15:00Z',
  },
  {
    id: 'TS-203',
    collaborator_id: 11,
    collaborator_name: 'Diego Navarro',
    collaborator_role: 'Bartender',
    tip_source: 'POOLED',
    tip_pool_id: 2,
    tip_pool_name: 'Bar Shift Pool',
    settlement_method: 'PAYROLL',
    total_amount: 199.996,
    status: 'SETTLED',
    settled_at: '2026-11-21T23:30:00Z',
    payroll_entry_id: 'PE-502',
  },
  {
    id: 'TS-204',
    collaborator_id: 12,
    collaborator_name: 'Lucia Mendoza',
    collaborator_role: 'Server',
    tip_source: 'DIRECT',
    settlement_method: 'PAYROLL',
    total_amount: 140.4,
    status: 'PENDING',
    created_at: '2026-11-24T19:00:00Z',
  },
  {
    id: 'TS-205',
    collaborator_id: 10,
    collaborator_name: 'Elena Vargas',
    tip_source: 'POOLED',
    total_amount: 999.99,
    status: 'CANCELLED',
    created_at: '2026-11-22T20:00:00Z',
  },
  {
    id: 'TS-206',
    collaborator_id: 10,
    collaborator_name: 'Elena Vargas',
    tip_source: 'POOLED',
    total_amount: 500,
    status: 'SETTLED',
    settled_at: '2026-10-05T20:00:00Z', // Outside Nov 16 - Nov 30 period
  },
];

const MOCK_PAYROLL_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-501',
    payroll_run_id: 7,
    collaborator_id: 10,
    collaborator_name: 'Elena Vargas',
    base_pay: 1200,
    overtime_pay: 150,
    tips_amount: 0,
    bonuses: 50,
    deductions: 0,
    gross_total: 1400,
    tax_total: 200,
    net_total: 1200,
  },
  {
    id: 'PE-502',
    payroll_run_id: 7,
    collaborator_id: 11,
    collaborator_name: 'Diego Navarro',
    base_pay: 1100,
    overtime_pay: 0,
    tips_amount: 200,
    bonuses: 0,
    deductions: 0,
    gross_total: 1300,
    tax_total: 180,
    net_total: 1120,
  },
  {
    id: 'PE-503',
    payroll_run_id: 7,
    collaborator_id: 12,
    collaborator_name: 'Lucia Mendoza',
    base_pay: 950,
    overtime_pay: 0,
    tips_amount: 0,
    bonuses: 0,
    deductions: 25,
    gross_total: 925,
    tax_total: 100,
    net_total: 825,
  },
];

describe('PayrollTipsGrid Component', () => {
  // ── Acceptance Criteria: 2-Decimal Precision ───────────────────────────────
  describe('Acceptance Criteria: Lists Tip Distribution Amounts with 2-Decimal Precision', () => {
    it('aggregates settlements by collaborator for active period and formats all amounts with exact 2-decimal precision', () => {
      render(
        <PayrollTipsGrid
          tipSettlements={MOCK_TIP_SETTLEMENTS}
          payrollEntries={MOCK_PAYROLL_ENTRIES}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
        />,
      );

      expect(screen.getByTestId('payroll-tips-grid')).toBeInTheDocument();

      // Elena Vargas (collab-10): Pooled 320.00 + Direct 85.50 = 405.50 (ignores CANCELLED 999.99 & Oct 05 500.00)
      expect(screen.getByTestId('tip-pooled-amount-collab-10')).toHaveTextContent('$320.00');
      expect(screen.getByTestId('tip-direct-amount-collab-10')).toHaveTextContent('$85.50');
      expect(screen.getByTestId('tip-total-amount-collab-10')).toHaveTextContent('$405.50');
      expect(screen.getByTestId('tip-settlements-count-collab-10')).toHaveTextContent(
        '2 settlements',
      );
      expect(screen.getByTestId('payroll-entry-tips-collab-10')).toHaveTextContent('$0.00');

      // Diego Navarro (collab-11): 199.996 rounds cleanly to 200.00
      expect(screen.getByTestId('tip-pooled-amount-collab-11')).toHaveTextContent('$200.00');
      expect(screen.getByTestId('tip-direct-amount-collab-11')).toHaveTextContent('$0.00');
      expect(screen.getByTestId('tip-total-amount-collab-11')).toHaveTextContent('$200.00');
      expect(screen.getByTestId('payroll-entry-tips-collab-11')).toHaveTextContent('$200.00');
      expect(screen.getByTestId('tip-mapping-status-collab-11')).toHaveTextContent('CONFIRMED');

      // Lucia Mendoza (collab-12): Direct 140.4 -> $140.40
      expect(screen.getByTestId('tip-pooled-amount-collab-12')).toHaveTextContent('$0.00');
      expect(screen.getByTestId('tip-direct-amount-collab-12')).toHaveTextContent('$140.40');
      expect(screen.getByTestId('tip-total-amount-collab-12')).toHaveTextContent('$140.40');

      // Footer totals with 2-decimal precision
      expect(screen.getByTestId('tips-footer-total-pooled')).toHaveTextContent('$520.00');
      expect(screen.getByTestId('tips-footer-total-direct')).toHaveTextContent('$225.90');
      expect(screen.getByTestId('tips-footer-total-distribution')).toHaveTextContent('$745.90');
      expect(screen.getByTestId('tips-footer-total-mapped')).toHaveTextContent('$200.00');
    });
  });

  // ── Business Logic: Auto-Update PayrollEntry.tips_amount Upon Confirmation ─
  describe('Business Logic: Auto-Updates PayrollEntry.tips_amount Upon Confirmation', () => {
    it('auto-updates PayrollEntry.tips_amount, gross_total, and net_total when confirming a single collaborator row', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      const onPayrollEntriesChange = vi.fn();
      const onTipSettlementsChange = vi.fn();

      render(
        <PayrollTipsGrid
          tipSettlements={MOCK_TIP_SETTLEMENTS}
          payrollEntries={MOCK_PAYROLL_ENTRIES}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
          onConfirmTipAllocation={onConfirm}
          onPayrollEntriesChange={onPayrollEntriesChange}
          onTipSettlementsChange={onTipSettlementsChange}
        />,
      );

      // Elena Vargas is initially PENDING with $0.00 mapped
      expect(screen.getByTestId('tip-mapping-status-collab-10')).toHaveTextContent('PENDING');
      expect(screen.getByTestId('tip-variance-collab-10')).toHaveTextContent('+$405.50');

      await user.click(screen.getByTestId('confirm-tip-allocation-btn-collab-10'));

      // Callback received updated PayrollEntry with tips_amount = 405.5, gross_total = 1805.5, net_total = 1605.5
      await waitFor(() => {
        expect(onConfirm).toHaveBeenCalledTimes(1);
      });

      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'PE-501',
          collaborator_id: 10,
          tips_amount: 405.5,
          tips: 405.5,
          gross_total: 1805.5,
          net_total: 1605.5,
        }),
        expect.objectContaining({
          collaboratorKey: 'collab-10',
          totalTipsAmount: 405.5,
          mappingStatus: 'CONFIRMED',
        }),
      );

      expect(onPayrollEntriesChange).toHaveBeenCalledTimes(1);
      expect(onTipSettlementsChange).toHaveBeenCalledTimes(1);

      // UI row updates immediately to CONFIRMED and shows $405.50 mapped
      expect(screen.getByTestId('payroll-entry-tips-collab-10')).toHaveTextContent('$405.50');
      expect(screen.getByTestId('tip-mapping-status-collab-10')).toHaveTextContent('CONFIRMED');
      expect(screen.getByTestId('tips-grid-feedback-banner')).toHaveTextContent(
        /Confirmed \$405\.50 in tips for Elena Vargas/i,
      );
    });

    it('confirms all pending allocations in batch via CONFIRM ALL button', async () => {
      const user = userEvent.setup();
      const onPayrollEntriesChange = vi.fn();

      render(
        <PayrollTipsGrid
          tipSettlements={MOCK_TIP_SETTLEMENTS}
          payrollEntries={MOCK_PAYROLL_ENTRIES}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
          onPayrollEntriesChange={onPayrollEntriesChange}
        />,
      );

      const batchBtn = screen.getByTestId('confirm-all-tips-btn');
      expect(batchBtn).toHaveTextContent('CONFIRM ALL (2)');

      await user.click(batchBtn);

      await waitFor(() => {
        expect(screen.getByTestId('tip-mapping-status-collab-10')).toHaveTextContent('CONFIRMED');
        expect(screen.getByTestId('tip-mapping-status-collab-12')).toHaveTextContent('CONFIRMED');
      });

      expect(screen.getByTestId('payroll-entry-tips-collab-10')).toHaveTextContent('$405.50');
      expect(screen.getByTestId('payroll-entry-tips-collab-12')).toHaveTextContent('$140.40');
      expect(screen.getByTestId('tips-footer-total-mapped')).toHaveTextContent('$745.90');
      expect(onPayrollEntriesChange).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ id: 'PE-501', tips_amount: 405.5 }),
          expect.objectContaining({ id: 'PE-502', tips_amount: 200 }),
          expect.objectContaining({ id: 'PE-503', tips_amount: 140.4 }),
        ]),
      );
    });
  });

  // ── Business Logic: API Hydration, Filtering & Breakdown Inspector ─────────
  describe('Business Logic: API Hydration, Filters & Settlement Breakdown Inspector', () => {
    it('fetches tip settlement records from POS API when no dataset prop is provided', async () => {
      const apiMock = vi.mocked(httpModule.apiRequest);
      apiMock
        .mockResolvedValueOnce({
          data: [
            {
              id: 'TS-API-1',
              collaborator_id: 20,
              collaborator_name: 'Mateo Silva',
              tip_source: 'POOLED',
              tip_pool_name: 'Lunch Pool',
              total_amount: 125.75,
              status: 'PENDING',
              created_at: '2026-11-18T15:00:00Z',
            },
          ],
        })
        .mockResolvedValueOnce({
          data: [
            {
              id: 'PE-API-1',
              collaborator_id: 20,
              collaborator_name: 'Mateo Silva',
              base_pay: 800,
              tips_amount: 0,
              gross_total: 800,
              tax_total: 80,
              net_total: 720,
            },
          ],
        });

      render(
        <PayrollTipsGrid
          payrollRunId={7}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
        />,
      );

      await waitFor(() => {
        expect(screen.getByText('Mateo Silva')).toBeInTheDocument();
      });

      expect(apiMock).toHaveBeenCalledWith(
        expect.stringContaining('/tip-settlements?settlementMethod=payroll'),
        { method: 'GET' },
        expect.any(String),
      );
      expect(screen.getByTestId('tip-total-amount-collab-20')).toHaveTextContent('$125.75');
    });

    it('filters collaborator rows by search query and mapping status tabs', async () => {
      const user = userEvent.setup();
      render(
        <PayrollTipsGrid
          tipSettlements={MOCK_TIP_SETTLEMENTS}
          payrollEntries={MOCK_PAYROLL_ENTRIES}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
        />,
      );

      // Filter by CONFIRMED
      await user.click(screen.getByTestId('tips-filter-status-confirmed'));
      expect(screen.getByTestId('tip-allocation-row-collab-11')).toBeInTheDocument();
      expect(screen.queryByTestId('tip-allocation-row-collab-10')).not.toBeInTheDocument();
      expect(screen.queryByTestId('tip-allocation-row-collab-12')).not.toBeInTheDocument();

      // Filter by PENDING
      await user.click(screen.getByTestId('tips-filter-status-pending'));
      expect(screen.getByTestId('tip-allocation-row-collab-10')).toBeInTheDocument();
      expect(screen.getByTestId('tip-allocation-row-collab-12')).toBeInTheDocument();
      expect(screen.queryByTestId('tip-allocation-row-collab-11')).not.toBeInTheDocument();

      // Back to ALL and search by pool name
      await user.click(screen.getByTestId('tips-filter-status-all'));
      await user.type(screen.getByTestId('tips-grid-search-input'), 'Bar Shift');
      expect(screen.getByTestId('tip-allocation-row-collab-11')).toBeInTheDocument();
      expect(screen.queryByTestId('tip-allocation-row-collab-10')).not.toBeInTheDocument();
    });

    it('opens the settlement breakdown inspector modal and allows confirming from inside the modal', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();

      render(
        <PayrollTipsGrid
          tipSettlements={MOCK_TIP_SETTLEMENTS}
          payrollEntries={MOCK_PAYROLL_ENTRIES}
          periodStart="2026-11-16"
          periodEnd="2026-11-30"
          onConfirmTipAllocation={onConfirm}
        />,
      );

      await user.click(screen.getByTestId('inspect-settlements-btn-collab-10'));

      const modal = screen.getByTestId('tip-settlement-inspector-modal');
      expect(modal).toBeInTheDocument();
      const modalTable = within(modal).getByRole('table');
      expect(within(modalTable).getByText('#TS-201')).toBeInTheDocument();
      expect(within(modalTable).getByText('#TS-202')).toBeInTheDocument();
      expect(within(modalTable).getByText('$320.00')).toBeInTheDocument();
      expect(within(modalTable).getByText('$85.50')).toBeInTheDocument();

      await user.click(screen.getByTestId('modal-confirm-tip-allocation-btn'));
      expect(onConfirm).toHaveBeenCalledTimes(1);

      await user.click(screen.getByTestId('close-tip-inspector-btn'));
      expect(screen.queryByTestId('tip-settlement-inspector-modal')).not.toBeInTheDocument();
    });
  });

  // ── Pure Helper Unit Tests ─────────────────────────────────────────────────
  describe('Helper Functions: aggregateTipSettlementsByCollaborator & applyTipAllocationToPayrollEntries', () => {
    it('aggregates settlements with 2-decimal rounding and maps tips_amount cleanly into PayrollEntry', () => {
      const aggregated = aggregateTipSettlementsByCollaborator(
        [
          {
            id: 1,
            collaborator_id: 55,
            collaborator_name: 'Carlos Vega',
            tip_source: 'POOLED',
            total_amount: '33.334',
            status: 'PENDING',
          },
          {
            id: 2,
            collaborator_id: 55,
            collaborator_name: 'Carlos Vega',
            tip_source: 'DIRECT',
            total_amount: '66.668',
            status: 'PENDING',
          },
        ],
        [
          {
            id: 'PE-55',
            collaborator_id: 55,
            collaborator_name: 'Carlos Vega',
            base_pay: 500,
            overtime_pay: 50,
            tips_amount: 0,
            bonuses: 0,
            deductions: 10,
            gross_total: 540,
            tax_total: 40,
            net_total: 500,
          },
        ],
      );

      expect(aggregated).toHaveLength(1);
      expect(aggregated[0].pooledTipsAmount).toBe(33.33);
      expect(aggregated[0].directTipsAmount).toBe(66.67);
      expect(aggregated[0].totalTipsAmount).toBe(100);

      const { updatedEntry } = applyTipAllocationToPayrollEntries(
        [
          {
            id: 'PE-55',
            collaborator_id: 55,
            collaborator_name: 'Carlos Vega',
            base_pay: 500,
            overtime_pay: 50,
            tips_amount: 0,
            bonuses: 0,
            deductions: 10,
            gross_total: 540,
            tax_total: 40,
            net_total: 500,
          },
        ],
        aggregated[0],
      );

      expect(updatedEntry.tips_amount).toBe(100);
      expect(updatedEntry.gross_total).toBe(640);
      expect(updatedEntry.net_total).toBe(600);
    });
  });
});

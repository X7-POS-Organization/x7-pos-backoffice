import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTipsHeader } from './PayrollTipsHeader';
import { calculatePayrollTipsMetrics } from './payroll-entries-helpers';
import type { PayrollTipSettlement } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_TIP_SETTLEMENTS: PayrollTipSettlement[] = [
  {
    id: 'TS-101',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    tip_source: 'POOLED',
    tip_pool_id: 10,
    tip_pool_name: 'Main Dining Dinner Pool',
    settlement_method: 'PAYROLL',
    total_amount: 850.0,
    status: 'SETTLED',
    settled_at: '2026-11-28T23:30:00Z',
  },
  {
    id: 'TS-102',
    collaborator_id: 2,
    collaborator_name: 'Carlos Ruiz',
    tip_source: 'DIRECT',
    settlement_method: 'PAYROLL',
    total_amount: 420.5,
    status: 'SETTLED',
    settled_at: '2026-11-28T23:45:00Z',
  },
  {
    id: 'TS-103',
    collaborator_id: 3,
    collaborator_name: 'Ana Lopez',
    tip_source: 'POOLED',
    tip_pool_id: 11,
    tip_pool_name: 'Bar & Patio Shift Pool',
    settlement_method: 'PAYROLL',
    total_amount: 310.25,
    status: 'PENDING',
    settled_at: null,
  },
  {
    id: 'TS-104',
    collaborator_id: 4,
    collaborator_name: 'Luis Morales',
    tip_source: 'DIRECT',
    settlement_method: 'PAYROLL',
    total_amount: 140.0,
    status: 'PENDING',
    settled_at: null,
  },
  {
    id: 'TS-105',
    collaborator_id: 5,
    collaborator_name: 'Cancelled Void',
    tip_source: 'POOLED',
    total_amount: 999.0,
    status: 'CANCELLED',
  },
];

describe('PayrollTipsHeader Component', () => {
  // ── Acceptance Criteria: Title Display & Breadcrumbs ───────────────────────
  describe('Acceptance Criteria: Title, Cycle Context & Breadcrumbs', () => {
    it('displays title POS TIPS & POOL INTEGRATION HUB', () => {
      render(<PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} />);

      const titleHeading = screen.getByRole('heading', {
        name: /POS TIPS & POOL INTEGRATION HUB/i,
      });
      expect(titleHeading).toBeInTheDocument();
      expect(screen.getByTestId('payroll-tips-header-title')).toHaveTextContent(
        'POS TIPS & POOL INTEGRATION HUB',
      );
      expect(screen.getByTestId('payroll-tips-header')).toBeInTheDocument();
    });

    it('renders breadcrumbs navigation: Finance & HR / Payroll / POS Tips & Pool', () => {
      const handleNavigate = vi.fn();
      render(
        <PayrollTipsHeader
          tipSettlements={SAMPLE_TIP_SETTLEMENTS}
          onNavigate={handleNavigate}
        />,
      );

      const nav = screen.getByRole('navigation', { name: /Breadcrumb/i });
      expect(nav).toBeInTheDocument();

      const financeBtn = within(nav).getByRole('button', { name: /Finance & HR/i });
      const payrollBtn = within(nav).getByRole('button', { name: /Payroll/i });
      const currentSpan = within(nav).getByText(/POS Tips & Pool/i);

      expect(financeBtn).toBeInTheDocument();
      expect(payrollBtn).toBeInTheDocument();
      expect(currentSpan).toBeInTheDocument();

      fireEvent.click(financeBtn);
      expect(handleNavigate).toHaveBeenCalledWith('finance-hr');

      fireEvent.click(payrollBtn);
      expect(handleNavigate).toHaveBeenCalledWith('payrolls');
    });

    it('renders optional payroll cycle badge from payrollCycleLabel, date range, or payrollRunId', () => {
      const { rerender } = render(
        <PayrollTipsHeader payrollCycleLabel="Nov 16 – Nov 30, 2026" />,
      );
      expect(screen.getByTestId('tips-payroll-cycle-badge')).toHaveTextContent(
        'Nov 16 – Nov 30, 2026',
      );

      rerender(<PayrollTipsHeader payrollRunId="PR-2026-11" />);
      expect(screen.getByTestId('tips-payroll-cycle-badge')).toHaveTextContent(
        'Cycle #PR-2026-11',
      );

      rerender(<PayrollTipsHeader periodStart="2026-11-01" periodEnd="2026-11-15" />);
      expect(screen.getByTestId('tips-payroll-cycle-badge')).toHaveTextContent(
        /Nov 1, 2026 – Nov 15, 2026/i,
      );
    });

    it('allows custom title override when provided', () => {
      render(
        <PayrollTipsHeader
          title="CUSTOM TIP POOL AUDIT HEADER"
          tipSettlements={SAMPLE_TIP_SETTLEMENTS}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /CUSTOM TIP POOL AUDIT HEADER/i }),
      ).toBeInTheDocument();
    });
  });

  // ── Technical Details: Icons (payments, card_giftcard, swap_horiz) ─────────
  describe('Technical Details: Required Icons (payments, card_giftcard, swap_horiz)', () => {
    it('renders all required icons with material-symbols-outlined class', () => {
      render(<PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} />);

      const cardGiftcardIcons = screen.getAllByText('card_giftcard');
      expect(cardGiftcardIcons.length).toBeGreaterThanOrEqual(1);
      cardGiftcardIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      const paymentsIcons = screen.getAllByText('payments');
      expect(paymentsIcons.length).toBeGreaterThanOrEqual(1);
      paymentsIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      const swapHorizIcons = screen.getAllByText('swap_horiz');
      expect(swapHorizIcons.length).toBeGreaterThanOrEqual(1);
      swapHorizIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });
    });
  });

  // ── Business Logic: KPI Counters ───────────────────────────────────────────
  describe('Business Logic: KPI Counters (Total Tips Pooled, Total Tips Distributed, Pending Settlements)', () => {
    it('calculates and displays accurate KPI counters from tipSettlements', () => {
      render(<PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} />);

      // Pooled: 850.00 + 310.25 = 1,160.25 (ignores CANCELLED 999)
      // Distributed (SETTLED): 850.00 + 420.50 = 1,270.50
      // Pending Settlements: 310.25 + 140.00 = 450.25 (2 settlements pending)

      const pooledCard = screen.getByTestId('kpi-total-tips-pooled');
      const distributedCard = screen.getByTestId('kpi-total-tips-distributed');
      const pendingCard = screen.getByTestId('kpi-pending-settlements');

      expect(pooledCard).toHaveTextContent(/Total Tips Pooled/i);
      expect(distributedCard).toHaveTextContent(/Total Tips Distributed/i);
      expect(pendingCard).toHaveTextContent(/Pending Settlements/i);

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,160.25');
      expect(screen.getByTestId('metric-value-total-tips-distributed')).toHaveTextContent(
        '$1,270.50',
      );
      expect(screen.getByTestId('metric-value-pending-settlements')).toHaveTextContent('$450.25');
      expect(screen.getByTestId('metric-count-pending-settlements')).toHaveTextContent(
        '2 settlements pending',
      );
    });

    it('supports alias dataset props: settlements, tips, dataset', () => {
      const { rerender } = render(<PayrollTipsHeader settlements={SAMPLE_TIP_SETTLEMENTS} />);
      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,160.25');

      rerender(<PayrollTipsHeader tips={SAMPLE_TIP_SETTLEMENTS} />);
      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,160.25');

      rerender(<PayrollTipsHeader dataset={SAMPLE_TIP_SETTLEMENTS} />);
      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,160.25');
    });

    it('allows explicit metrics override via metrics prop', () => {
      render(
        <PayrollTipsHeader
          metrics={{
            totalTipsPooled: 4500,
            totalTipsDistributed: 3950.75,
            pendingSettlementsAmount: 549.25,
            pendingSettlementsCount: 1,
          }}
        />,
      );

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$4,500.00');
      expect(screen.getByTestId('metric-value-total-tips-distributed')).toHaveTextContent(
        '$3,950.75',
      );
      expect(screen.getByTestId('metric-value-pending-settlements')).toHaveTextContent('$549.25');
      expect(screen.getByTestId('metric-count-pending-settlements')).toHaveTextContent(
        '1 settlement pending',
      );
    });
  });

  // ── Business Logic: Action [ IMPORT TIP SETTLEMENTS ] ──────────────────────
  describe('Business Logic: Action [ IMPORT TIP SETTLEMENTS ]', () => {
    it('renders the [ IMPORT TIP SETTLEMENTS ] button with swap_horiz icon', () => {
      render(<PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} />);

      const importBtn = screen.getByTestId('import-tip-settlements-btn');
      expect(importBtn).toBeInTheDocument();
      expect(importBtn).toHaveTextContent(/IMPORT TIP SETTLEMENTS/i);
      expect(within(importBtn).getByText('swap_horiz')).toHaveClass('material-symbols-outlined');
    });

    it('updates KPI counters dynamically when onImportTipSettlements returns updated dataset', async () => {
      const user = userEvent.setup();
      const onImportComplete = vi.fn();

      const updatedSettlements: PayrollTipSettlement[] = [
        ...SAMPLE_TIP_SETTLEMENTS,
        {
          id: 'TS-106',
          tip_source: 'POOLED',
          tip_pool_name: 'Late Night Bar Pool',
          total_amount: 500.0,
          status: 'SETTLED',
        },
      ];

      const handleImport = vi.fn().mockResolvedValue(updatedSettlements);

      render(
        <PayrollTipsHeader
          tipSettlements={SAMPLE_TIP_SETTLEMENTS}
          onImportTipSettlements={handleImport}
          onImportComplete={onImportComplete}
        />,
      );

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,160.25');

      const importBtn = screen.getByTestId('import-tip-settlements-btn');
      await user.click(importBtn);

      expect(handleImport).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$1,660.25');
        expect(screen.getByTestId('metric-value-total-tips-distributed')).toHaveTextContent(
          '$1,770.50',
        );
      });

      expect(onImportComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          totalTipsPooled: 1660.25,
          totalTipsDistributed: 1770.5,
          pendingSettlementsAmount: 450.25,
          pendingSettlementsCount: 2,
        }),
        updatedSettlements,
      );

      expect(screen.getByTestId('tips-import-feedback-banner')).toHaveTextContent(
        /POS tip settlements imported/i,
      );
      expect(screen.getByTestId('last-imported-indicator')).toHaveTextContent(/Last imported:/i);
    });

    it('updates KPI counters when onImport alias returns a metrics object', async () => {
      const user = userEvent.setup();
      const onImportComplete = vi.fn();

      const nextMetrics = {
        totalTipsPooled: 2200,
        totalTipsDistributed: 2000,
        pendingSettlementsAmount: 200,
        pendingSettlementsCount: 1,
      };

      const handleImport = vi.fn().mockResolvedValue(nextMetrics);

      render(
        <PayrollTipsHeader
          tipSettlements={[]}
          onImport={handleImport}
          onImportComplete={onImportComplete}
        />,
      );

      await user.click(screen.getByTestId('import-tip-settlements-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$2,200.00');
        expect(screen.getByTestId('metric-value-total-tips-distributed')).toHaveTextContent(
          '$2,000.00',
        );
        expect(screen.getByTestId('metric-value-pending-settlements')).toHaveTextContent('$200.00');
      });

      expect(onImportComplete).toHaveBeenCalledWith(
        expect.objectContaining(nextMetrics),
        undefined,
      );
    });

    it('displays error feedback banner when import handler throws', async () => {
      const user = userEvent.setup();
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const handleImport = vi.fn().mockRejectedValue(new Error('POS sync timeout'));

      render(
        <PayrollTipsHeader
          tipSettlements={SAMPLE_TIP_SETTLEMENTS}
          onImportTipSettlements={handleImport}
        />,
      );

      await user.click(screen.getByTestId('import-tip-settlements-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('tips-import-feedback-banner')).toHaveTextContent(
          /Failed to import tip settlements/i,
        );
      });

      consoleErrorSpy.mockRestore();
    });

    it('executes standalone fallback import when clicked without handlers', async () => {
      const user = userEvent.setup();

      render(<PayrollTipsHeader tipSettlements={[]} />);

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('$0.00');

      await user.click(screen.getByTestId('import-tip-settlements-btn'));

      await waitFor(() => {
        expect(
          Number(
            screen
              .getByTestId('metric-value-total-tips-pooled')
              .getAttribute('data-raw-value'),
          ),
        ).toBeGreaterThan(0);
      });
    });

    it('shows loading indicator and disables action button when isLoading or isImporting is true', () => {
      const { rerender } = render(
        <PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} isLoading={true} />,
      );

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('Loading…');
      expect(screen.getByTestId('import-tip-settlements-btn')).toBeDisabled();

      rerender(
        <PayrollTipsHeader tipSettlements={SAMPLE_TIP_SETTLEMENTS} isImporting={true} />,
      );

      expect(screen.getByTestId('metric-value-total-tips-pooled')).toHaveTextContent('Loading…');
      expect(screen.getByTestId('import-tip-settlements-btn')).toBeDisabled();
      expect(screen.getByTestId('import-tip-settlements-btn')).toHaveTextContent(
        /IMPORTING SETTLEMENTS/i,
      );
      expect(screen.getByTestId('tips-integration-status-badge')).toHaveTextContent(/IMPORTING/i);
    });
  });

  // ── Helper Unit Tests ──────────────────────────────────────────────────────
  describe('Helper Function: calculatePayrollTipsMetrics', () => {
    it('aggregates pooled, direct, distributed, and pending settlements while excluding cancelled and soft-deleted rows', () => {
      const metrics = calculatePayrollTipsMetrics([
        { id: 1, tip_source: 'POOLED', total_amount: '500.50', status: 'SETTLED' },
        { id: 2, tip_source: 'DIRECT', total_amount: 250, status: 'DISTRIBUTED' },
        { id: 3, tip_pool_id: 99, total_amount: 175.25, status: 'PENDING' },
        { id: 4, tip_source: 'POOLED', total_amount: 900, status: 'CANCELLED' },
        {
          id: 5,
          tip_source: 'POOLED',
          total_amount: 300,
          status: 'SETTLED',
          deleted_at: '2026-11-20T00:00:00Z',
        },
      ]);

      expect(metrics.totalTipsPooled).toBe(675.75);
      expect(metrics.totalTipsDistributed).toBe(750.5);
      expect(metrics.pendingSettlementsAmount).toBe(175.25);
      expect(metrics.pendingSettlementsCount).toBe(1);
      expect(metrics.directTipsTotal).toBe(250);
      expect(metrics.pooledRecordsCount).toBe(2);
      expect(metrics.distributedRecordsCount).toBe(2);
      expect(metrics.totalRecordsCount).toBe(3);
    });

    it('supports explicit pooled_amount, direct_amount, and distributed_amount fields', () => {
      const metrics = calculatePayrollTipsMetrics([
        {
          id: 'AGG-1',
          pooled_amount: 1200,
          direct_amount: 300,
          distributed_amount: 1350,
          total_amount: 1500,
          status: 'PENDING',
        },
      ]);

      expect(metrics.totalTipsPooled).toBe(1200);
      expect(metrics.directTipsTotal).toBe(300);
      expect(metrics.totalTipsDistributed).toBe(1350);
      expect(metrics.pendingSettlementsAmount).toBe(150);
      expect(metrics.pendingSettlementsCount).toBe(1);
    });
  });
});

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTipsQuickLaunch } from './PayrollTipsQuickLaunch';
import {
  generateTipReportCsv,
  reconcileTipsWithCashDrawers,
  syncTipsToPayrollEntries,
} from './payroll-entries-helpers';
import type {
  PayrollEntry,
  PayrollTipSettlement,
  PayrollTipsCashMovement,
} from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const MOCK_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-301',
    payroll_run_id: 9,
    collaborator_id: 1,
    collaborator_name: 'Elena Vargas',
    base_pay: 1000,
    overtime_pay: 120,
    tips_amount: 0,
    bonuses: 0,
    deductions: 0,
    gross_total: 1120,
    tax_total: 150,
    net_total: 970,
  },
  {
    id: 'PE-302',
    payroll_run_id: 9,
    collaborator_id: 2,
    collaborator_name: 'Diego Navarro',
    base_pay: 950,
    overtime_pay: 0,
    tips_amount: 0,
    bonuses: 50,
    deductions: 0,
    gross_total: 1000,
    tax_total: 120,
    net_total: 880,
  },
];

const MOCK_SETTLEMENTS: PayrollTipSettlement[] = [
  {
    id: 'TS-301',
    collaborator_id: 1,
    collaborator_name: 'Elena Vargas',
    collaborator_role: 'Server',
    tip_source: 'POOLED',
    tip_pool_name: 'Main Dining Pool',
    settlement_method: 'PAYROLL',
    total_amount: 215.5,
    status: 'PENDING',
    created_at: '2026-11-20T22:00:00Z',
  },
  {
    id: 'TS-302',
    collaborator_id: 1,
    collaborator_name: 'Elena Vargas',
    collaborator_role: 'Server',
    tip_source: 'DIRECT',
    settlement_method: 'PAYROLL',
    total_amount: 84.5,
    status: 'PENDING',
    created_at: '2026-11-22T21:00:00Z',
  },
  {
    id: 'TS-303',
    collaborator_id: 2,
    collaborator_name: 'Diego Navarro',
    collaborator_role: 'Bartender',
    tip_source: 'POOLED',
    tip_pool_name: 'Bar Shift Pool',
    settlement_method: 'CASH',
    total_amount: 150.0,
    status: 'SETTLED',
    settled_at: '2026-11-21T23:00:00Z',
  },
];

describe('PayrollTipsQuickLaunch Component', () => {
  // ── Acceptance Criteria: Persistence & Successful Synchronization ──────────
  describe('Acceptance Criteria: Persistent Bar & Successful Tip Synchronization', () => {
    it('remains persistent at the bottom by default and supports non-persistent override', () => {
      const { rerender } = render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
        />,
      );

      const bar = screen.getByTestId('payroll-tips-quick-launch');
      expect(bar).toBeInTheDocument();
      expect(bar).toHaveAttribute('data-persistent', 'true');
      expect(bar.className).toContain('sticky');

      rerender(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          isPersistent={false}
        />,
      );

      expect(screen.getByTestId('payroll-tips-quick-launch')).toHaveAttribute(
        'data-persistent',
        'false',
      );
      expect(screen.getByTestId('payroll-tips-quick-launch').className).toContain('relative');
    });

    it('executes [ SYNC TIPS TO PAYROLL ENTRIES ] and updates PayrollEntry.tips_amount, gross_total, and net_total', async () => {
      const user = userEvent.setup();
      const handleSync = vi.fn();
      const handleEntriesChange = vi.fn();
      const handleSettlementsChange = vi.fn();

      render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          onSyncTipsToPayrollEntries={handleSync}
          onPayrollEntriesChange={handleEntriesChange}
          onTipSettlementsChange={handleSettlementsChange}
        />,
      );

      const syncBtn = screen.getByTestId('quick-action-sync-tips');
      expect(syncBtn).toHaveTextContent('SYNC TIPS TO PAYROLL ENTRIES');

      await user.click(syncBtn);

      await waitFor(() => {
        expect(handleSync).toHaveBeenCalledTimes(1);
      });

      const [updatedEntries, updatedSettlements, syncedCount] = handleSync.mock.calls[0];

      // Elena Vargas: 215.50 + 84.50 = 300.00 -> gross 1420.00, net 1270.00
      const elena = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-301');
      expect(elena.tips_amount).toBe(300);
      expect(elena.gross_total).toBe(1420);
      expect(elena.net_total).toBe(1270);

      // Diego Navarro: 150.00 -> gross 1150.00, net 1030.00
      const diego = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-302');
      expect(diego.tips_amount).toBe(150);
      expect(diego.gross_total).toBe(1150);
      expect(diego.net_total).toBe(1030);

      expect(syncedCount).toBe(2);
      expect(handleEntriesChange).toHaveBeenCalledWith(updatedEntries);
      expect(handleSettlementsChange).toHaveBeenCalledTimes(1);

      const syncedTs301 = updatedSettlements.find(
        (s: PayrollTipSettlement) => s.id === 'TS-301',
      );
      expect(syncedTs301.status).toBe('SETTLED');
      expect(syncedTs301.payroll_entry_id).toBe('PE-301');

      expect(screen.getByTestId('tips-quick-launch-feedback')).toHaveTextContent(
        /Synced \$450\.00 across 2 collaborators into PayrollEntry\.tips_amount/i,
      );
    });

    it('synchronizes only selected settlements when selectedRowIds is provided', async () => {
      const user = userEvent.setup();
      const handleSync = vi.fn();

      render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          selectedRowIds={['TS-301']}
          onSyncTipsToPayrollEntries={handleSync}
        />,
      );

      expect(screen.getByTestId('tips-quick-launch-scope-badge')).toHaveTextContent('1 Selected');

      await user.click(screen.getByTestId('quick-action-sync-tips'));

      await waitFor(() => {
        expect(handleSync).toHaveBeenCalledTimes(1);
      });

      const [updatedEntries, , syncedCount] = handleSync.mock.calls[0];
      expect(syncedCount).toBe(1);
      expect(updatedEntries.find((e: PayrollEntry) => e.id === 'PE-301').tips_amount).toBe(215.5);
      expect(updatedEntries.find((e: PayrollEntry) => e.id === 'PE-302').tips_amount).toBe(0);
    });
  });

  // ── Business Logic: 3 Required Actions ─────────────────────────────────────
  describe('Business Logic: Actions [ SYNC TIPS TO PAYROLL ENTRIES ], [ RECONCILE WITH CASH DRAWERS ], [ TIP REPORT ]', () => {
    it('renders all 3 required actions and disables them when dataset is empty or loading', () => {
      const { rerender } = render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
        />,
      );

      expect(screen.getByTestId('quick-action-sync-tips')).toHaveTextContent(
        'SYNC TIPS TO PAYROLL ENTRIES',
      );
      expect(screen.getByTestId('quick-action-reconcile-cash-drawers')).toHaveTextContent(
        'RECONCILE WITH CASH DRAWERS',
      );
      expect(screen.getByTestId('quick-action-tip-report')).toHaveTextContent('TIP REPORT');

      rerender(<PayrollTipsQuickLaunch tipSettlements={[]} payrollEntries={MOCK_ENTRIES} />);
      expect(screen.getByTestId('quick-action-sync-tips')).toBeDisabled();
      expect(screen.getByTestId('quick-action-reconcile-cash-drawers')).toBeDisabled();
      expect(screen.getByTestId('quick-action-tip-report')).toBeDisabled();

      rerender(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          isLoading={true}
        />,
      );
      expect(screen.getByTestId('quick-action-sync-tips')).toBeDisabled();
    });

    it('reconciles cleanly with cash drawers when cash tip payouts match drawer movements', async () => {
      const user = userEvent.setup();
      const handleReconcile = vi.fn();

      const matchingMovements: PayrollTipsCashMovement[] = [
        { id: 1, cash_drawer_id: 5, movement_type: 'OUT', amount: 150.0 },
      ];

      render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          cashTipMovements={matchingMovements}
          onReconcileWithCashDrawers={handleReconcile}
        />,
      );

      await user.click(screen.getByTestId('quick-action-reconcile-cash-drawers'));

      await waitFor(() => {
        expect(handleReconcile).toHaveBeenCalledTimes(1);
      });

      expect(handleReconcile).toHaveBeenCalledWith(
        expect.objectContaining({
          reconciled: true,
          totalCashTipsSettled: 150,
          totalCashDrawerTipOut: 150,
          totalPayrollTips: 300,
          discrepancyAmount: 0,
        }),
      );

      expect(screen.queryByTestId('cash-drawer-discrepancy-panel')).not.toBeInTheDocument();
      expect(screen.getByTestId('tips-quick-launch-feedback')).toHaveTextContent(
        /Cash drawers reconciled cleanly/i,
      );
    });

    it('surfaces cash drawer discrepancies and displays a dismissible alert strip when variance exists', async () => {
      const user = userEvent.setup();
      const handleReconcile = vi.fn();

      // Cash settled is $150.00, but cash drawer only recorded $125.00 OUT -> $25.00 discrepancy
      const mismatchedMovements: PayrollTipsCashMovement[] = [
        { id: 1, cash_drawer_id: 5, movement_type: 'OUT', amount: 125.0 },
      ];

      render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          cashTipMovements={mismatchedMovements}
          onReconcileWithCashDrawers={handleReconcile}
        />,
      );

      await user.click(screen.getByTestId('quick-action-reconcile-cash-drawers'));

      await waitFor(() => {
        expect(handleReconcile).toHaveBeenCalledTimes(1);
      });

      expect(handleReconcile).toHaveBeenCalledWith(
        expect.objectContaining({
          reconciled: false,
          discrepancyAmount: 25,
        }),
      );

      const panel = screen.getByTestId('cash-drawer-discrepancy-panel');
      expect(panel).toBeInTheDocument();
      expect(panel).toHaveTextContent('$25.00');

      await user.click(screen.getByTestId('dismiss-discrepancy-panel-btn'));
      expect(screen.queryByTestId('cash-drawer-discrepancy-panel')).not.toBeInTheDocument();
    });

    it('generates a 2-decimal CSV report when [ TIP REPORT ] is clicked', async () => {
      const user = userEvent.setup();
      const handleTipReport = vi.fn();

      render(
        <PayrollTipsQuickLaunch
          tipSettlements={MOCK_SETTLEMENTS}
          payrollEntries={MOCK_ENTRIES}
          exportFilename="nov_tips_report.csv"
          onTipReport={handleTipReport}
        />,
      );

      await user.click(screen.getByTestId('quick-action-tip-report'));

      await waitFor(() => {
        expect(handleTipReport).toHaveBeenCalledTimes(1);
      });

      const csvContent: string = handleTipReport.mock.calls[0][0];
      expect(csvContent).toContain('Collaborator Name');
      expect(csvContent).toContain('Elena Vargas');
      expect(csvContent).toContain('300.00');
      expect(csvContent).toContain('Diego Navarro');
      expect(csvContent).toContain('150.00');

      expect(screen.getByTestId('tips-quick-launch-feedback')).toHaveTextContent(
        /Generated Tip Report \(nov_tips_report\.csv\)/i,
      );
    });
  });

  // ── Pure Helper Unit Tests ─────────────────────────────────────────────────
  describe('Helper Functions: syncTipsToPayrollEntries, reconcileTipsWithCashDrawers, generateTipReportCsv', () => {
    it('syncs, reconciles, and exports CSV with 2-decimal precision', () => {
      const syncResult = syncTipsToPayrollEntries(MOCK_ENTRIES, MOCK_SETTLEMENTS);
      expect(syncResult.syncedCollaboratorsCount).toBe(2);
      expect(syncResult.totalTipsSynced).toBe(450);

      const recon = reconcileTipsWithCashDrawers(
        [
          ...MOCK_SETTLEMENTS,
          {
            id: 'TS-304',
            collaborator_id: 3,
            settlement_method: 'CASH',
            total_amount: 40,
            status: 'PENDING',
          },
        ],
        [{ id: 1, movement_type: 'OUT', amount: 150 }],
      );
      expect(recon.reconciled).toBe(false);
      expect(recon.discrepancyAmount).toBe(40);
      expect(recon.discrepancies[0]).toContain('pending drawer payout');

      const csv = generateTipReportCsv(MOCK_SETTLEMENTS, syncResult.updatedEntries);
      expect(csv).toContain('"Elena Vargas"');
      expect(csv).toContain('"300.00"');
    });
  });
});

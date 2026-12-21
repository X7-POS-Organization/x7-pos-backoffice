import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollDisbursementsQuickLaunch } from './PayrollDisbursementsQuickLaunch';
import {
  generateDisbursementsBankReportCsv,
  retryFailedDisbursements,
  transmitDisbursementsAchBatch,
} from './payroll-entries-helpers';
import type { PayrollDisbursement, PayrollEntry } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-101',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    base_pay: 2800,
    overtime_pay: 200,
    gross_total: 3000,
    tax_total: 550,
    net_total: 2450.0,
  },
  {
    id: 'PE-102',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 2,
    collaborator_name: 'Carlos Ruiz',
    base_pay: 2000,
    overtime_pay: 150,
    gross_total: 2150,
    tax_total: 299.5,
    net_total: 1850.5,
  },
  {
    id: 'PE-103',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 3,
    collaborator_name: 'Elena Navarro',
    base_pay: 1400,
    overtime_pay: 0,
    gross_total: 1400,
    tax_total: 274.25,
    net_total: 1125.75,
  },
];

const SAMPLE_DISBURSEMENTS: PayrollDisbursement[] = [
  {
    id: 'DISB-101',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-101',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    bank_name: 'Chase Commercial',
    account_number_last4: '4821',
    routing_number: '021000021',
    ach_trace_number: 'TRC-000101',
    payment_method: 'ACH',
    net_amount: 2450.0,
    status: 'SUCCESSFUL',
    disbursed_at: '2026-12-15T14:30:00Z',
  },
  {
    id: 'DISB-102',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-102',
    collaborator_id: 2,
    collaborator_name: 'Carlos Ruiz',
    bank_name: 'Bank of America',
    account_number_last4: '9012',
    routing_number: '026009593',
    ach_trace_number: 'TRC-000102',
    payment_method: 'ACH',
    net_amount: 1850.5,
    status: 'PENDING',
    disbursed_at: null,
  },
  {
    id: 'DISB-103',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-103',
    collaborator_id: 3,
    collaborator_name: 'Elena Navarro',
    bank_name: 'Capital One',
    account_number_last4: '1122',
    routing_number: '051405515',
    ach_trace_number: 'TRC-000103',
    payment_method: 'ACH',
    net_amount: 1125.75,
    status: 'FAILED',
    rejection_reason: 'R03 - No Account / Unable to Locate Account',
    disbursed_at: null,
  },
];

describe('PayrollDisbursementsQuickLaunch Component', () => {
  // ── Acceptance Criteria: Positioned Above NavHub Footer ────────────────────
  describe('Acceptance Criteria: Positioned Securely Above NavHub Footer', () => {
    it('renders sticky above the NavHub footer by default and supports non-persistent override', () => {
      const { rerender } = render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_ENTRIES}
        />,
      );

      const bar = screen.getByTestId('payroll-disbursements-quick-launch');
      expect(bar).toBeInTheDocument();
      expect(bar).toHaveAttribute('data-persistent', 'true');
      expect(bar.className).toContain('sticky');
      expect(bar.className).toContain('bottom-12');
      expect(bar.className).toContain('sm:bottom-[46px]');
      expect(bar.className).toContain('z-30');

      rerender(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_ENTRIES}
          isPersistent={false}
        />,
      );

      expect(screen.getByTestId('payroll-disbursements-quick-launch')).toHaveAttribute(
        'data-persistent',
        'false',
      );
      expect(screen.getByTestId('payroll-disbursements-quick-launch').className).toContain(
        'relative',
      );
    });
  });

  // ── Business Logic: 3 Required Banking Actions ─────────────────────────────
  describe('Business Logic: Banking Quick Launch Actions', () => {
    it('renders all 3 required buttons: TRANSMIT ACH BATCH, RETRY FAILED TRANSFERS, EXPORT BANK REPORT', () => {
      render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_ENTRIES}
        />,
      );

      const transmitBtn = screen.getByTestId('quick-action-transmit-ach-batch');
      expect(transmitBtn).toBeInTheDocument();
      expect(transmitBtn).toHaveTextContent(/TRANSMIT ACH BATCH/i);

      const retryBtn = screen.getByTestId('quick-action-retry-failed-transfers');
      expect(retryBtn).toBeInTheDocument();
      expect(retryBtn).toHaveTextContent(/RETRY FAILED TRANSFERS \(1\)/i);

      const exportBtn = screen.getByTestId('quick-action-export-bank-report');
      expect(exportBtn).toBeInTheDocument();
      expect(exportBtn).toHaveTextContent(/EXPORT BANK REPORT/i);

      expect(screen.getByTestId('disbursements-quick-launch-scope-badge')).toHaveTextContent(
        '3 Transfers',
      );
      expect(screen.getByTestId('disbursements-quick-launch-failed-badge')).toHaveTextContent(
        '1 Failed',
      );
    });

    it('executes [ TRANSMIT ACH BATCH ], stamps batch ID, and notifies parent callbacks', async () => {
      const user = userEvent.setup();
      const onTransmitAchBatch = vi.fn();
      const onDisbursementsChange = vi.fn();

      render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_ENTRIES}
          payrollRunId="PR-2026-12"
          onTransmitAchBatch={onTransmitAchBatch}
          onDisbursementsChange={onDisbursementsChange}
        />,
      );

      await user.click(screen.getByTestId('quick-action-transmit-ach-batch'));

      await waitFor(() => {
        expect(onTransmitAchBatch).toHaveBeenCalledTimes(1);
      });

      const result = onTransmitAchBatch.mock.calls[0][0];
      // Excludes FAILED DISB-103 -> transmits DISB-101 (2450) + DISB-102 (1850.50) = 4300.50
      expect(result.transmittedCount).toBe(2);
      expect(result.totalAmount).toBe(4300.5);
      expect(result.achContent).toContain('BANK ACH CLEARINGHOUSE');
      expect(result.achContent).toContain('CARLOS RUIZ');

      const updatedPending = result.updatedDisbursements.find(
        (d: PayrollDisbursement) => d.id === 'DISB-102',
      );
      expect(updatedPending.status).toBe('SUBMITTED');
      expect(updatedPending.ach_batch_id).toBe(result.batchId);

      expect(onDisbursementsChange).toHaveBeenCalledWith(result.updatedDisbursements);
      expect(screen.getByTestId('disbursements-quick-launch-feedback')).toHaveTextContent(
        /Transmitted ACH batch .* \(2 transfers • \$4,300\.50\)/i,
      );
    });

    it('executes [ RETRY FAILED TRANSFERS ] and re-queues FAILED transfers to PENDING', async () => {
      const user = userEvent.setup();
      const onRetryFailedTransfers = vi.fn();
      const onDisbursementsChange = vi.fn();

      render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          onRetryFailedTransfers={onRetryFailedTransfers}
          onDisbursementsChange={onDisbursementsChange}
        />,
      );

      await user.click(screen.getByTestId('quick-action-retry-failed-transfers'));

      await waitFor(() => {
        expect(onRetryFailedTransfers).toHaveBeenCalledTimes(1);
      });

      const [retriedList, updatedAll] = onRetryFailedTransfers.mock.calls[0];
      expect(retriedList).toHaveLength(1);
      expect(retriedList[0].id).toBe('DISB-103');
      expect(retriedList[0].status).toBe('PENDING');
      expect(retriedList[0].rejection_reason).toBeNull();

      expect(onDisbursementsChange).toHaveBeenCalledWith(updatedAll);
      expect(screen.getByTestId('disbursements-quick-launch-feedback')).toHaveTextContent(
        /Re-queued 1 failed transfer \(\$1,125\.75\) as PENDING/i,
      );
    });

    it('executes [ EXPORT BANK REPORT ] and generates CSV mapped with PayrollEntry net_total', async () => {
      const user = userEvent.setup();
      const onExportBankReport = vi.fn();

      render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_ENTRIES}
          exportFilename="dec_2026_bank_report.csv"
          onExportBankReport={onExportBankReport}
        />,
      );

      await user.click(screen.getByTestId('quick-action-export-bank-report'));

      expect(onExportBankReport).toHaveBeenCalledTimes(1);
      const csvContent: string = onExportBankReport.mock.calls[0][0];
      expect(csvContent).toContain('Disbursement ID,Payroll Run ID,Payroll Entry ID');
      expect(csvContent).toContain('Maria Gomez');
      expect(csvContent).toContain('Chase Commercial');
      expect(csvContent).toContain('2450.00');
      expect(csvContent).toContain('R03 - No Account / Unable to Locate Account');

      expect(screen.getByTestId('disbursements-quick-launch-feedback')).toHaveTextContent(
        /Exported Bank Report \(dec_2026_bank_report\.csv\) for 3 transfers/i,
      );
    });

    it('respects selectedRowIds scope and disables RETRY FAILED TRANSFERS when no failed items are in scope', () => {
      render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          selectedRowIds={['DISB-101', 'DISB-102']}
        />,
      );

      expect(screen.getByTestId('disbursements-quick-launch-scope-badge')).toHaveTextContent(
        '2 Selected',
      );
      expect(
        screen.queryByTestId('disbursements-quick-launch-failed-badge'),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId('quick-action-retry-failed-transfers')).toBeDisabled();
      expect(screen.getByTestId('quick-action-transmit-ach-batch')).not.toBeDisabled();
    });

    it('supports error handling when handlers throw and disables buttons when loading or empty', async () => {
      const user = userEvent.setup();
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const failingTransmit = vi.fn().mockRejectedValue(new Error('ACH gateway unavailable'));

      const { rerender } = render(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          onTransmitAchBatch={failingTransmit}
        />,
      );

      await user.click(screen.getByTestId('quick-action-transmit-ach-batch'));

      await waitFor(() => {
        expect(screen.getByTestId('disbursements-quick-launch-feedback')).toHaveTextContent(
          /Failed to transmit ACH batch file: ACH gateway unavailable/i,
        );
      });

      consoleErrorSpy.mockRestore();

      rerender(
        <PayrollDisbursementsQuickLaunch
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollRunStatus="PAID"
        />,
      );
      expect(screen.getByTestId('quick-action-transmit-ach-batch')).toBeDisabled();
      expect(screen.getByTestId('quick-action-export-bank-report')).not.toBeDisabled();

      rerender(<PayrollDisbursementsQuickLaunch disbursements={[]} isLoading={false} />);
      expect(screen.getByTestId('quick-action-transmit-ach-batch')).toBeDisabled();
      expect(screen.getByTestId('quick-action-retry-failed-transfers')).toBeDisabled();
      expect(screen.getByTestId('quick-action-export-bank-report')).toBeDisabled();
    });
  });

  // ── Helper Unit Tests ──────────────────────────────────────────────────────
  describe('Helper Functions: ACH Transmission, Retry Failed & Bank Report CSV', () => {
    it('transmitDisbursementsAchBatch scopes correctly and excludes failed records', () => {
      const res = transmitDisbursementsAchBatch(SAMPLE_DISBURSEMENTS, {
        payrollRunId: 'PR-2026-12',
        selectedIds: ['DISB-102'],
      });
      expect(res.transmittedCount).toBe(1);
      expect(res.totalAmount).toBe(1850.5);
      expect(res.filename).toContain('PR-2026-12');
    });

    it('retryFailedDisbursements transitions only failed transfers to PENDING', () => {
      const res = retryFailedDisbursements(SAMPLE_DISBURSEMENTS);
      expect(res.retriedCount).toBe(1);
      expect(res.retriedAmount).toBe(1125.75);
      expect(res.retriedDisbursements[0].status).toBe('PENDING');
    });

    it('generateDisbursementsBankReportCsv produces header + 1 row per active disbursement', () => {
      const csv = generateDisbursementsBankReportCsv(SAMPLE_DISBURSEMENTS, SAMPLE_ENTRIES);
      const lines = csv.split('\n');
      expect(lines).toHaveLength(4);
    });
  });
});

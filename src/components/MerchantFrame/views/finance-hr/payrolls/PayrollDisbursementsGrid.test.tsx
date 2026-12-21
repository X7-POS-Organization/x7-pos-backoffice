import { render, screen, cleanup, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollDisbursementsGrid } from './PayrollDisbursementsGrid';
import {
  confirmDisbursementBatch,
  getDisbursementStatusBadgeTreatment,
  mapDisbursementsToPayrollEntries,
} from './payroll-entries-helpers';
import type { PayrollDisbursement, PayrollEntry, PayrollRun } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_PAYROLL_RUN: PayrollRun = {
  id: 'PR-2026-12',
  company_id: 1,
  merchant_id: 10,
  period_start: '2026-12-01',
  period_end: '2026-12-15',
  status: 'APPROVED',
  total_net: 7046.5,
};

const SAMPLE_PAYROLL_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-1',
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
    id: 'PE-2',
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
    id: 'PE-3',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 3,
    collaborator_name: 'Ana Lopez',
    base_pay: 1900,
    overtime_pay: 100,
    gross_total: 2000,
    tax_total: 379.75,
    net_total: 1620.25,
  },
  {
    id: 'PE-4',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 4,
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
    id: 'DISB-1',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-1',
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
    id: 'DISB-2',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-2',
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
    id: 'DISB-3',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-3',
    collaborator_id: 3,
    collaborator_name: 'Ana Lopez',
    bank_name: 'Wells Fargo',
    account_number_last4: '3310',
    routing_number: '121000248',
    ach_trace_number: 'TRC-000103',
    payment_method: 'ACH',
    net_amount: 1600.25, // $20.00 variance vs PE-3 net_total (1620.25)
    status: 'PENDING_BANK_APPROVAL',
    disbursed_at: null,
  },
  {
    id: 'DISB-4',
    payroll_run_id: 'PR-2026-12',
    payroll_entry_id: 'PE-4',
    collaborator_id: 4,
    collaborator_name: 'Elena Navarro',
    bank_name: 'Capital One',
    account_number_last4: '1122',
    routing_number: '051405515',
    ach_trace_number: 'TRC-000104',
    payment_method: 'ACH',
    net_amount: 1125.75,
    status: 'FAILED',
    rejection_reason: 'R03 - No Account / Unable to Locate Account',
    disbursed_at: null,
  },
];

describe('PayrollDisbursementsGrid Component', () => {
  // ── Acceptance Criteria: Color-Coded Status Badges ─────────────────────────
  describe('Acceptance Criteria: Color-Coded Status Badges', () => {
    it('renders color-coded badges for SUCCESSFUL, PENDING, and FAILED transfer states', () => {
      render(
        <PayrollDisbursementsGrid
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
          payrollRun={SAMPLE_PAYROLL_RUN}
        />,
      );

      // SUCCESSFUL -> emerald/green
      const successBadge = screen.getByTestId('disbursement-status-badge-DISB-1');
      expect(successBadge).toHaveTextContent('SUCCESSFUL');
      expect(successBadge).toHaveAttribute('data-status', 'SUCCESSFUL');
      expect(successBadge).toHaveAttribute('data-badge-color', 'emerald');
      expect(successBadge.className).toContain('bg-emerald-50');
      expect(successBadge.className).toContain('text-emerald-800');

      // PENDING -> amber
      const pendingBadge = screen.getByTestId('disbursement-status-badge-DISB-2');
      expect(pendingBadge).toHaveTextContent('PENDING');
      expect(pendingBadge).toHaveAttribute('data-status', 'PENDING');
      expect(pendingBadge).toHaveAttribute('data-badge-color', 'amber');
      expect(pendingBadge.className).toContain('bg-amber-50');
      expect(pendingBadge.className).toContain('text-amber-800');

      // PENDING_BANK_APPROVAL maps to canonical PENDING -> amber
      const pendingBankBadge = screen.getByTestId('disbursement-status-badge-DISB-3');
      expect(pendingBankBadge).toHaveTextContent('PENDING');
      expect(pendingBankBadge).toHaveAttribute('data-badge-color', 'amber');

      // FAILED -> rose/red
      const failedBadge = screen.getByTestId('disbursement-status-badge-DISB-4');
      expect(failedBadge).toHaveTextContent('FAILED');
      expect(failedBadge).toHaveAttribute('data-status', 'FAILED');
      expect(failedBadge).toHaveAttribute('data-badge-color', 'rose');
      expect(failedBadge.className).toContain('bg-rose-50');
      expect(failedBadge.className).toContain('text-rose-800');
      expect(screen.getByTestId('disbursement-rejection-reason-DISB-4')).toHaveTextContent(
        /R03 - No Account/i,
      );
    });
  });

  // ── Business Logic: Collaborator, Bank Reference & net_total Mapping ───────
  describe('Business Logic: Collaborator Details, Bank Reference & PayrollEntry net_total Mapping', () => {
    it('displays collaborator name, bank routing reference, net amount, and PayrollEntry reconciliation', () => {
      render(
        <PayrollDisbursementsGrid
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
          payrollRun={SAMPLE_PAYROLL_RUN}
        />,
      );

      // Collaborator 1 (matched)
      expect(screen.getByTestId('disbursement-collaborator-DISB-1')).toHaveTextContent(
        'Maria Gomez',
      );
      const bankCell1 = screen.getByTestId('disbursement-bank-ref-DISB-1');
      expect(bankCell1).toHaveTextContent('Chase Commercial');
      expect(bankCell1).toHaveTextContent('••••4821');
      expect(bankCell1).toHaveTextContent('ABA: 021000021');
      expect(bankCell1).toHaveTextContent('Ref: TRC-000101');

      const netCell1 = screen.getByTestId('disbursement-net-amount-DISB-1');
      expect(netCell1).toHaveTextContent('$2,450.00');
      expect(screen.getByTestId('disbursement-matched-DISB-1')).toHaveTextContent(
        'net_total Matched',
      );

      // Collaborator 3 (variance -$20.00 against PE-3)
      const netCell3 = screen.getByTestId('disbursement-net-amount-DISB-3');
      expect(netCell3).toHaveTextContent('$1,600.25');
      expect(screen.getByTestId('disbursement-variance-DISB-3')).toHaveTextContent('-$20.00');

      // Footer sum: 2450 + 1850.50 + 1600.25 + 1125.75 = 7,026.50
      expect(screen.getByTestId('disbursements-footer-net-total')).toHaveTextContent('$7,026.50');
    });

    it('supports alias props transfers, payments, and dataset', () => {
      const { rerender } = render(
        <PayrollDisbursementsGrid transfers={SAMPLE_DISBURSEMENTS.slice(0, 1)} />,
      );
      expect(screen.getByTestId('disbursement-collaborator-DISB-1')).toHaveTextContent(
        'Maria Gomez',
      );

      rerender(<PayrollDisbursementsGrid payments={SAMPLE_DISBURSEMENTS.slice(0, 1)} />);
      expect(screen.getByTestId('disbursement-collaborator-DISB-1')).toHaveTextContent(
        'Maria Gomez',
      );

      rerender(<PayrollDisbursementsGrid dataset={SAMPLE_DISBURSEMENTS.slice(0, 1)} />);
      expect(screen.getByTestId('disbursement-collaborator-DISB-1')).toHaveTextContent(
        'Maria Gomez',
      );
    });
  });

  // ── Business Logic: Updates PayrollRun status to PAID on Batch Confirmation ──
  describe('Business Logic: Batch Confirmation & PayrollRun PAID Transition', () => {
    it('updates PayrollRun status to PAID upon successful batch confirmation when all transfers succeed', async () => {
      const user = userEvent.setup();
      const onConfirmBatch = vi.fn();
      const onPayrollRunPaid = vi.fn();
      const onPayrollRunChange = vi.fn();
      const onDisbursementsChange = vi.fn();

      // Dataset with only SUCCESSFUL + PENDING (no FAILED blockers)
      const cleanBatch = SAMPLE_DISBURSEMENTS.slice(0, 3);

      render(
        <PayrollDisbursementsGrid
          disbursements={cleanBatch}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
          payrollRun={SAMPLE_PAYROLL_RUN}
          onConfirmBatch={onConfirmBatch}
          onPayrollRunPaid={onPayrollRunPaid}
          onPayrollRunChange={onPayrollRunChange}
          onDisbursementsChange={onDisbursementsChange}
        />,
      );

      expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
        'data-run-status',
        'APPROVED',
      );

      const confirmBatchBtn = screen.getByTestId('confirm-batch-disbursements-btn');
      expect(confirmBatchBtn).toHaveTextContent(/CONFIRM BATCH \(2\)/i);

      await user.click(confirmBatchBtn);

      await waitFor(() => {
        expect(onConfirmBatch).toHaveBeenCalledTimes(1);
        expect(onPayrollRunPaid).toHaveBeenCalledTimes(1);
      });

      const [paidRun, confirmedList] = onPayrollRunPaid.mock.calls[0];
      expect(paidRun.status).toBe('PAID');
      expect(paidRun.id).toBe('PR-2026-12');
      expect(confirmedList).toHaveLength(2);

      expect(onPayrollRunChange).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'PR-2026-12', status: 'PAID' }),
      );
      expect(onDisbursementsChange).toHaveBeenCalledTimes(1);

      expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
        'data-run-status',
        'PAID',
      );
      expect(screen.getByTestId('disbursement-status-badge-DISB-2')).toHaveAttribute(
        'data-status',
        'SUCCESSFUL',
      );
      expect(screen.getByTestId('disbursement-status-badge-DISB-3')).toHaveAttribute(
        'data-status',
        'SUCCESSFUL',
      );
      expect(screen.getByTestId('disbursements-grid-feedback-banner')).toHaveTextContent(
        /status updated to PAID/i,
      );
    });

    it('keeps PayrollRun as APPROVED if FAILED transfers remain, then marks PAID after retry and confirmation', async () => {
      const user = userEvent.setup();
      const onPayrollRunPaid = vi.fn();

      render(
        <PayrollDisbursementsGrid
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
          payrollRun={SAMPLE_PAYROLL_RUN}
          onPayrollRunPaid={onPayrollRunPaid}
        />,
      );

      // Step 1: Confirm the 2 PENDING items while DISB-4 is still FAILED
      await user.click(screen.getByTestId('confirm-batch-disbursements-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('disbursement-status-badge-DISB-2')).toHaveAttribute(
          'data-status',
          'SUCCESSFUL',
        );
      });
      expect(onPayrollRunPaid).not.toHaveBeenCalled();
      expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
        'data-run-status',
        'APPROVED',
      );

      // Step 2: Retry FAILED transfer DISB-4 -> moves to PENDING
      await user.click(screen.getByTestId('retry-transfer-btn-DISB-4'));
      await waitFor(() => {
        expect(screen.getByTestId('disbursement-status-badge-DISB-4')).toHaveAttribute(
          'data-status',
          'PENDING',
        );
      });

      // Step 3: Confirm individual transfer DISB-4 -> all 4 now SUCCESSFUL -> PayrollRun becomes PAID
      await user.click(screen.getByTestId('confirm-transfer-btn-DISB-4'));
      await waitFor(() => {
        expect(onPayrollRunPaid).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
          'data-run-status',
          'PAID',
        );
      });
    });
  });

  // ── Filtering, Search & Inspector Modal ────────────────────────────────────
  describe('Filtering, Search & Transaction Inspector', () => {
    it('filters rows by transfer status tabs and search query', async () => {
      const user = userEvent.setup();

      render(
        <PayrollDisbursementsGrid
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
        />,
      );

      // Filter by FAILED
      await user.click(screen.getByTestId('disbursements-filter-status-failed'));
      expect(screen.getByTestId('disbursement-row-DISB-4')).toBeInTheDocument();
      expect(screen.queryByTestId('disbursement-row-DISB-1')).not.toBeInTheDocument();

      // Back to ALL, then search by routing number
      await user.click(screen.getByTestId('disbursements-filter-status-all'));
      const searchInput = screen.getByTestId('disbursements-grid-search-input');
      await user.type(searchInput, '026009593');

      expect(screen.getByTestId('disbursement-row-DISB-2')).toBeInTheDocument();
      expect(screen.queryByTestId('disbursement-row-DISB-1')).not.toBeInTheDocument();

      await user.click(screen.getByTestId('disbursements-grid-clear-search-btn'));
      expect(screen.getByTestId('disbursement-row-DISB-1')).toBeInTheDocument();
    });

    it('opens and closes the transaction inspector modal', async () => {
      const user = userEvent.setup();

      render(
        <PayrollDisbursementsGrid
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollEntries={SAMPLE_PAYROLL_ENTRIES}
        />,
      );

      await user.click(screen.getByTestId('inspect-disbursement-btn-DISB-4'));
      const modal = screen.getByTestId('disbursement-inspector-modal');
      expect(modal).toBeInTheDocument();
      expect(within(modal).getByText(/Elena Navarro/i)).toBeInTheDocument();
      expect(within(modal).getByText(/051405515/)).toBeInTheDocument();
      expect(within(modal).getByText(/R03 - No Account/i)).toBeInTheDocument();

      await user.click(screen.getByTestId('close-disbursement-inspector-btn'));
      expect(screen.queryByTestId('disbursement-inspector-modal')).not.toBeInTheDocument();
    });

    it('renders loading skeletons and empty state properly', () => {
      const { rerender } = render(
        <PayrollDisbursementsGrid disbursements={[]} isLoading={true} />,
      );
      expect(screen.getByTestId('payroll-disbursements-tbody').querySelectorAll('tr')).toHaveLength(
        4,
      );

      rerender(<PayrollDisbursementsGrid disbursements={[]} isLoading={false} />);
      expect(screen.getByText(/No bank disbursement records found/i)).toBeInTheDocument();
    });
  });

  // ── Helper Unit Tests ──────────────────────────────────────────────────────
  describe('Helper Functions: Status Badge Treatment, Mapping & Batch Confirmation', () => {
    it('returns distinct color-coded badge treatments for SUCCESSFUL, PENDING, and FAILED', () => {
      const s = getDisbursementStatusBadgeTreatment('COMPLETED');
      const p = getDisbursementStatusBadgeTreatment('PENDING_BANK_APPROVAL');
      const f = getDisbursementStatusBadgeTreatment('REJECTED');

      expect(s.canonicalStatus).toBe('SUCCESSFUL');
      expect(s.colorName).toBe('emerald');
      expect(p.canonicalStatus).toBe('PENDING');
      expect(p.colorName).toBe('amber');
      expect(f.canonicalStatus).toBe('FAILED');
      expect(f.colorName).toBe('rose');
    });

    it('maps disbursement rows to PayrollEntry.net_total and computes variance', () => {
      const rows = mapDisbursementsToPayrollEntries(SAMPLE_DISBURSEMENTS, SAMPLE_PAYROLL_ENTRIES);
      expect(rows).toHaveLength(4);
      expect(rows[0].payrollEntryNetTotal).toBe(2450);
      expect(rows[0].variance).toBe(0);
      expect(rows[2].payrollEntryNetTotal).toBe(1620.25);
      expect(rows[2].variance).toBe(-20);
    });

    it('transitions PayrollRun to PAID in confirmDisbursementBatch only when all active transfers succeed', () => {
      const blocked = confirmDisbursementBatch(SAMPLE_DISBURSEMENTS, SAMPLE_PAYROLL_RUN);
      expect(blocked.confirmedDisbursements).toHaveLength(2);
      expect(blocked.payrollRunMarkedPaid).toBe(false);
      expect(blocked.updatedPayrollRun?.status).toBe('APPROVED');

      const resolved = confirmDisbursementBatch(
        SAMPLE_DISBURSEMENTS.slice(0, 3),
        SAMPLE_PAYROLL_RUN,
      );
      expect(resolved.confirmedDisbursements).toHaveLength(2);
      expect(resolved.payrollRunMarkedPaid).toBe(true);
      expect(resolved.updatedPayrollRun?.status).toBe('PAID');
    });
  });
});

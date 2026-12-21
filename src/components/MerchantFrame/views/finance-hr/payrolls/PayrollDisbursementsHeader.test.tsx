import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollDisbursementsHeader } from './PayrollDisbursementsHeader';
import {
  calculatePayrollDisbursementMetrics,
  generateDisbursementsAchBatchContent,
  normalizePayrollDisbursementRecord,
} from './payroll-entries-helpers';
import type { PayrollDisbursement } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_DISBURSEMENTS: PayrollDisbursement[] = [
  {
    id: 'DISB-101',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    bank_name: 'Chase Commercial',
    account_number_last4: '4821',
    routing_number: '021000021',
    payment_method: 'ACH',
    net_amount: 2450.0,
    status: 'SUCCESSFUL',
    disbursed_at: '2026-12-01T14:15:00Z',
  },
  {
    id: 'DISB-102',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 2,
    collaborator_name: 'Carlos Ruiz',
    bank_name: 'Bank of America',
    account_number_last4: '9012',
    routing_number: '026009593',
    payment_method: 'ACH',
    net_amount: 1850.5,
    status: 'COMPLETED',
    disbursed_at: '2026-12-01T14:16:00Z',
  },
  {
    id: 'DISB-103',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 3,
    collaborator_name: 'Ana Lopez',
    bank_name: 'Wells Fargo',
    account_number_last4: '3310',
    routing_number: '121000248',
    payment_method: 'ACH',
    net_amount: 1620.25,
    status: 'PENDING_BANK_APPROVAL',
    disbursed_at: null,
  },
  {
    id: 'DISB-104',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 4,
    collaborator_name: 'Luis Morales',
    bank_name: 'Citibank',
    account_number_last4: '7745',
    routing_number: '021000089',
    payment_method: 'ACH',
    net_amount: 980.0,
    status: 'SUBMITTED',
    disbursed_at: null,
  },
  {
    id: 'DISB-105',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 5,
    collaborator_name: 'Elena Navarro',
    bank_name: 'Capital One',
    account_number_last4: '1122',
    routing_number: '051405515',
    payment_method: 'ACH',
    net_amount: 1125.75,
    status: 'REJECTED',
    rejection_reason: 'R03 - No Account / Unable to Locate Account',
    disbursed_at: null,
  },
  {
    id: 'DISB-106',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 6,
    collaborator_name: 'Voided Entry',
    payment_method: 'ACH',
    net_amount: 5000.0,
    status: 'CANCELLED',
  },
];

describe('PayrollDisbursementsHeader Component', () => {
  // ── Acceptance Criteria: Title Display & Breadcrumbs ───────────────────────
  describe('Acceptance Criteria: Title, Cycle Context & Breadcrumbs', () => {
    it('displays title PAYROLL BANK DISBURSEMENTS & ACH CONTROL', () => {
      render(<PayrollDisbursementsHeader disbursements={SAMPLE_DISBURSEMENTS} />);

      const titleHeading = screen.getByRole('heading', {
        name: /PAYROLL BANK DISBURSEMENTS & ACH CONTROL/i,
      });
      expect(titleHeading).toBeInTheDocument();
      expect(screen.getByTestId('payroll-disbursements-header-title')).toHaveTextContent(
        'PAYROLL BANK DISBURSEMENTS & ACH CONTROL',
      );
      expect(screen.getByTestId('payroll-disbursements-header')).toBeInTheDocument();
    });

    it('renders breadcrumbs navigation: Finance & HR / Payroll / Bank Disbursements & ACH', () => {
      const handleNavigate = vi.fn();
      render(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          onNavigate={handleNavigate}
        />,
      );

      const nav = screen.getByRole('navigation', { name: /Breadcrumb/i });
      expect(nav).toBeInTheDocument();

      const financeBtn = within(nav).getByRole('button', { name: /Finance & HR/i });
      const payrollBtn = within(nav).getByRole('button', { name: /Payroll/i });
      const currentSpan = within(nav).getByText(/Bank Disbursements & ACH/i);

      expect(financeBtn).toBeInTheDocument();
      expect(payrollBtn).toBeInTheDocument();
      expect(currentSpan).toBeInTheDocument();

      fireEvent.click(financeBtn);
      expect(handleNavigate).toHaveBeenCalledWith('finance-hr');

      fireEvent.click(payrollBtn);
      expect(handleNavigate).toHaveBeenCalledWith('payrolls');
    });

    it('renders optional payroll cycle badge from payrollCycleLabel, payrollRunId, or date range', () => {
      const { rerender } = render(
        <PayrollDisbursementsHeader payrollCycleLabel="Dec 1 – Dec 15, 2026" />,
      );
      expect(screen.getByTestId('disbursements-payroll-cycle-badge')).toHaveTextContent(
        'Dec 1 – Dec 15, 2026',
      );

      rerender(<PayrollDisbursementsHeader payrollRunId="PR-2026-12" />);
      expect(screen.getByTestId('disbursements-payroll-cycle-badge')).toHaveTextContent(
        'Run #PR-2026-12',
      );

      rerender(<PayrollDisbursementsHeader periodStart="2026-12-01" periodEnd="2026-12-15" />);
      expect(screen.getByTestId('disbursements-payroll-cycle-badge')).toHaveTextContent(
        /Dec 1, 2026 – Dec 15, 2026/i,
      );
    });

    it('allows custom title override when provided', () => {
      render(
        <PayrollDisbursementsHeader
          title="EXECUTIVE ACH DISBURSEMENT CONTROL"
          disbursements={SAMPLE_DISBURSEMENTS}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /EXECUTIVE ACH DISBURSEMENT CONTROL/i }),
      ).toBeInTheDocument();
    });
  });

  // ── Technical Details: Required Icons (account_balance, send_to_mobile, verified) ──
  describe('Technical Details: Required Icons (account_balance, send_to_mobile, verified)', () => {
    it('renders all required icons with material-symbols-outlined class', () => {
      render(<PayrollDisbursementsHeader disbursements={SAMPLE_DISBURSEMENTS} />);

      const accountBalanceIcons = screen.getAllByText('account_balance');
      expect(accountBalanceIcons.length).toBeGreaterThanOrEqual(1);
      accountBalanceIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      const sendToMobileIcons = screen.getAllByText('send_to_mobile');
      expect(sendToMobileIcons.length).toBeGreaterThanOrEqual(1);
      sendToMobileIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      const verifiedIcons = screen.getAllByText('verified');
      expect(verifiedIcons.length).toBeGreaterThanOrEqual(1);
      verifiedIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });
    });
  });

  // ── Business Logic: Disbursement KPIs ──────────────────────────────────────
  describe('Business Logic: Disbursement KPI Metrics', () => {
    it('calculates and displays Disbursed Volume ($), Successful Transfers Count, Pending Bank Approval, and Failed/Rejected ACH', () => {
      render(<PayrollDisbursementsHeader disbursements={SAMPLE_DISBURSEMENTS} />);

      // Successful: 2450.00 + 1850.50 = 4,300.50 (2 transfers)
      // Pending Bank Approval: 1620.25 + 980.00 = 2,600.25 (2 transfers)
      // Failed / Rejected ACH: 1125.75 (1 transfer)
      // Cancelled 5000.00 excluded

      expect(screen.getByTestId('kpi-disbursed-volume')).toHaveTextContent(/Disbursed Volume/i);
      expect(screen.getByTestId('kpi-successful-transfers')).toHaveTextContent(
        /Successful Transfers/i,
      );
      expect(screen.getByTestId('kpi-pending-bank-approval')).toHaveTextContent(
        /Pending Bank Approval/i,
      );
      expect(screen.getByTestId('kpi-failed-rejected-ach')).toHaveTextContent(
        /Failed \/ Rejected ACH/i,
      );

      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$4,300.50');
      expect(screen.getByTestId('metric-value-successful-transfers')).toHaveTextContent('2');
      expect(screen.getByTestId('metric-value-pending-bank-approval')).toHaveTextContent('2');
      expect(screen.getByTestId('metric-amount-pending-bank-approval')).toHaveTextContent(
        '$2,600.25',
      );
      expect(screen.getByTestId('metric-value-failed-rejected-ach')).toHaveTextContent('1');
      expect(screen.getByTestId('metric-amount-failed-rejected-ach')).toHaveTextContent(
        '$1,125.75',
      );
      expect(screen.getByTestId('ach-control-status-badge')).toHaveTextContent(/1 ACH ATTENTION/i);
    });

    it('supports alias dataset props: transfers, payments, dataset', () => {
      const { rerender } = render(<PayrollDisbursementsHeader transfers={SAMPLE_DISBURSEMENTS} />);
      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$4,300.50');

      rerender(<PayrollDisbursementsHeader payments={SAMPLE_DISBURSEMENTS} />);
      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$4,300.50');

      rerender(<PayrollDisbursementsHeader dataset={SAMPLE_DISBURSEMENTS} />);
      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$4,300.50');
    });

    it('allows explicit metrics override via metrics prop', () => {
      render(
        <PayrollDisbursementsHeader
          metrics={{
            disbursedVolume: 82500.4,
            successfulTransfersCount: 42,
            pendingBankApprovalCount: 5,
            pendingBankApprovalAmount: 9420.0,
            failedRejectedCount: 0,
            failedRejectedAmount: 0,
          }}
        />,
      );

      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$82,500.40');
      expect(screen.getByTestId('metric-value-successful-transfers')).toHaveTextContent('42');
      expect(screen.getByTestId('metric-value-pending-bank-approval')).toHaveTextContent('5');
      expect(screen.getByTestId('metric-amount-pending-bank-approval')).toHaveTextContent(
        '$9,420.00',
      );
      expect(screen.getByTestId('metric-value-failed-rejected-ach')).toHaveTextContent('0');
      expect(screen.getByTestId('ach-control-status-badge')).toHaveTextContent(
        /ACH CONTROL VERIFIED/i,
      );
    });
  });

  // ── Business Logic: Action [ GENERATE ACH BATCH FILE ] ─────────────────────
  describe('Business Logic: Action [ GENERATE ACH BATCH FILE ]', () => {
    it('renders the [ GENERATE ACH BATCH FILE ] button with send_to_mobile icon', () => {
      render(<PayrollDisbursementsHeader disbursements={SAMPLE_DISBURSEMENTS} />);

      const generateBtn = screen.getByTestId('generate-ach-batch-btn');
      expect(generateBtn).toBeInTheDocument();
      expect(generateBtn).toHaveTextContent(/GENERATE ACH BATCH FILE/i);
      expect(within(generateBtn).getByText('send_to_mobile')).toHaveClass(
        'material-symbols-outlined',
      );
    });

    it('invokes onGenerateAchBatch and updates KPIs when handler returns updated disbursements', async () => {
      const user = userEvent.setup();
      const onBatchGenerated = vi.fn();

      const updatedDisbursements: PayrollDisbursement[] = SAMPLE_DISBURSEMENTS.map((item) =>
        item.id === 'DISB-103' ? { ...item, status: 'SUCCESSFUL' } : item,
      );

      const handleGenerate = vi.fn().mockResolvedValue(updatedDisbursements);

      render(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollRunId="PR-2026-12"
          onGenerateAchBatch={handleGenerate}
          onBatchGenerated={onBatchGenerated}
        />,
      );

      await user.click(screen.getByTestId('generate-ach-batch-btn'));

      expect(handleGenerate).toHaveBeenCalledTimes(1);
      const [passedDisbursements, generatedAchContent] = handleGenerate.mock.calls[0];
      expect(passedDisbursements).toHaveLength(5); // excludes CANCELLED row
      expect(generatedAchContent).toContain('BANK ACH CLEARINGHOUSE');

      await waitFor(() => {
        expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$5,920.75');
        expect(screen.getByTestId('metric-value-successful-transfers')).toHaveTextContent('3');
        expect(screen.getByTestId('metric-value-pending-bank-approval')).toHaveTextContent('1');
      });

      expect(onBatchGenerated).toHaveBeenCalledWith(
        expect.objectContaining({
          recordCount: 5,
          disbursements: expect.any(Array),
        }),
        expect.objectContaining({
          disbursedVolume: 5920.75,
          successfulTransfersCount: 3,
          pendingBankApprovalCount: 1,
        }),
      );

      expect(screen.getByTestId('ach-batch-feedback-banner')).toHaveTextContent(
        /ACH batch file .* generated for 5 transfers/i,
      );
      expect(screen.getByTestId('last-batch-generated-indicator')).toHaveTextContent(/Last batch:/i);
    });

    it('supports onGenerateAch alias returning a metrics override object', async () => {
      const user = userEvent.setup();
      const handleGenerate = vi.fn().mockResolvedValue({
        disbursedVolume: 12000,
        successfulTransfersCount: 6,
        pendingBankApprovalCount: 0,
        pendingBankApprovalAmount: 0,
        failedRejectedCount: 0,
        failedRejectedAmount: 0,
      });

      render(<PayrollDisbursementsHeader disbursements={[]} onGenerateAch={handleGenerate} />);

      await user.click(screen.getByTestId('generate-ach-batch-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('$12,000.00');
        expect(screen.getByTestId('metric-value-successful-transfers')).toHaveTextContent('6');
        expect(screen.getByTestId('metric-value-pending-bank-approval')).toHaveTextContent('0');
      });
    });

    it('supports standalone ACH file download and invokes onBatchGenerated when no custom handler is provided', async () => {
      const user = userEvent.setup();
      const onBatchGenerated = vi.fn();

      render(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          achBatchFilename="custom_dec_2026.ach"
          onBatchGenerated={onBatchGenerated}
        />,
      );

      await user.click(screen.getByTestId('generate-ach-batch-btn'));

      await waitFor(() => {
        expect(onBatchGenerated).toHaveBeenCalledTimes(1);
      });

      const [result] = onBatchGenerated.mock.calls[0];
      expect(result.filename).toBe('custom_dec_2026.ach');
      expect(result.recordCount).toBe(5);
      expect(result.achContent).toContain('MARIA GOMEZ');
      expect(screen.getByTestId('ach-batch-feedback-banner')).toHaveTextContent(
        /custom_dec_2026\.ach/i,
      );
    });

    it('displays error feedback banner when batch generation throws', async () => {
      const user = userEvent.setup();
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const handleGenerate = vi.fn().mockRejectedValue(new Error('Bank clearing gateway error'));

      render(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          onGenerateAchBatch={handleGenerate}
        />,
      );

      await user.click(screen.getByTestId('generate-ach-batch-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('ach-batch-feedback-banner')).toHaveTextContent(
          /Failed to generate ACH batch file: Bank clearing gateway error/i,
        );
      });

      consoleErrorSpy.mockRestore();
    });

    it('disables ACH generation and shows run status notice when payrollRunStatus is PAID or DRAFT', () => {
      const handleNavigate = vi.fn();
      const { rerender } = render(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollRunId={5}
          payrollRunStatus="PAID"
          onNavigate={handleNavigate}
        />,
      );

      expect(screen.getByTestId('header-payroll-run-status-badge')).toHaveTextContent(
        /Run #5 • PAID/i,
      );
      expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();
      expect(screen.getByTestId('generate-ach-batch-btn')).toHaveTextContent(
        /ACH ALREADY DISBURSED \(PAID\)/i,
      );
      expect(screen.getByTestId('ach-run-ineligible-banner')).toHaveTextContent(
        /Payroll Run #5 is already PAID/i,
      );

      rerender(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          payrollRunId={6}
          payrollRunStatus="DRAFT"
          onNavigate={handleNavigate}
        />,
      );

      expect(screen.getByTestId('header-payroll-run-status-badge')).toHaveTextContent(
        /Run #6 • DRAFT/i,
      );
      expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();
      expect(screen.getByTestId('ach-run-ineligible-banner')).toHaveTextContent(
        /Payroll Run #6 is currently DRAFT/i,
      );

      rerender(
        <PayrollDisbursementsHeader
          disbursements={[]}
          payrollRunId={6}
          payrollRunStatus="APPROVED"
          onNavigate={handleNavigate}
        />,
      );

      expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();
      expect(screen.getByTestId('ach-run-ineligible-banner')).toHaveTextContent(
        /Payroll Run #6 has no payable payroll entries \(net_total > 0\) to disburse/i,
      );
      fireEvent.click(screen.getByRole('button', { name: /Go to Payroll Entries/i }));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-entries');
    });

    it('shows loading indicator and disables action button when isLoading or isGeneratingBatch is true', () => {
      const { rerender } = render(
        <PayrollDisbursementsHeader disbursements={SAMPLE_DISBURSEMENTS} isLoading={true} />,
      );

      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('Loading…');
      expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();

      rerender(
        <PayrollDisbursementsHeader
          disbursements={SAMPLE_DISBURSEMENTS}
          isGeneratingBatch={true}
        />,
      );

      expect(screen.getByTestId('metric-value-disbursed-volume')).toHaveTextContent('Loading…');
      expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();
      expect(screen.getByTestId('generate-ach-batch-btn')).toHaveTextContent(
        /GENERATING ACH BATCH/i,
      );
      expect(screen.getByTestId('ach-control-status-badge')).toHaveTextContent(/GENERATING ACH/i);
    });
  });

  // ── Helper Unit Tests ──────────────────────────────────────────────────────
  describe('Helper Functions: Disbursement Normalization, Metrics & NACHA ACH Generation', () => {
    it('normalizes camelCase DTO records and calculates disbursement KPIs accurately', () => {
      const normalized = [
        normalizePayrollDisbursementRecord({
          id: 1,
          collaboratorId: 10,
          collaboratorName: 'Sofia Chen',
          netAmount: '3100.40',
          status: 'PAID',
        }),
        normalizePayrollDisbursementRecord({
          id: 2,
          collaboratorId: 11,
          collaboratorName: 'David Park',
          netAmount: 1450,
          status: 'PENDING_BANK_APPROVAL',
        }),
        normalizePayrollDisbursementRecord({
          id: 3,
          collaboratorId: 12,
          collaboratorName: 'Marco Silva',
          netAmount: 780.6,
          status: 'FAILED',
        }),
        normalizePayrollDisbursementRecord({
          id: 4,
          collaboratorId: 13,
          collaboratorName: 'Soft Deleted',
          netAmount: 9999,
          status: 'SUCCESSFUL',
          deletedAt: '2026-12-01T00:00:00Z',
        }),
      ];

      const metrics = calculatePayrollDisbursementMetrics(normalized);
      expect(metrics.disbursedVolume).toBe(3100.4);
      expect(metrics.successfulTransfersCount).toBe(1);
      expect(metrics.pendingBankApprovalCount).toBe(1);
      expect(metrics.pendingBankApprovalAmount).toBe(1450);
      expect(metrics.failedRejectedCount).toBe(1);
      expect(metrics.failedRejectedAmount).toBe(780.6);
      expect(metrics.totalTransfersCount).toBe(3);
      expect(metrics.totalScheduledVolume).toBe(5331);
    });

    it('generates structured NACHA ACH file lines (Type 1, 5, 6, 8, 9) excluding cancelled entries', () => {
      const content = generateDisbursementsAchBatchContent(SAMPLE_DISBURSEMENTS, {
        payrollRunId: 'PR-2026-12',
        batchId: 'ACH-0001234',
      });

      const lines = content.split('\n');
      // 1 File Header + 1 Batch Header + 5 active entries + 1 Batch Control + 1 File Control = 9 lines
      expect(lines).toHaveLength(9);
      expect(lines[0].startsWith('101 ')).toBe(true);
      expect(lines[1].startsWith('5200')).toBe(true);
      expect(lines[2].startsWith('622')).toBe(true);
      expect(lines[7].startsWith('8200')).toBe(true);
      expect(lines[8].startsWith('9000001')).toBe(true);
      expect(content).not.toContain('VOIDED ENTRY');
    });
  });
});

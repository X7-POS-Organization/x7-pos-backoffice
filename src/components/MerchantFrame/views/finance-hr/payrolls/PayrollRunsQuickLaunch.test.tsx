import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { PayrollRunsQuickLaunch } from './PayrollRunsQuickLaunch';
import type { PayrollRun } from './types';

const SAMPLE_PAYROLL_RUNS: PayrollRun[] = [
  {
    id: 1,
    company_id: 'COMP-10',
    merchant_id: 'M-501',
    period_start: '2026-11-01',
    period_end: '2026-11-15',
    status: 'DRAFT',
    total_net: 5000,
    created_at: '2026-11-01T08:00:00Z',
  },
  {
    id: 2,
    company_id: 'COMP-10',
    merchant_id: 'M-501',
    period_start: '2026-10-16',
    period_end: '2026-10-31',
    status: 'CALCULATED',
    total_net: 7500,
    created_at: '2026-10-16T08:00:00Z',
  },
  {
    id: 3,
    company_id: 'COMP-20',
    merchant_id: 'M-702',
    period_start: '2026-10-01',
    period_end: '2026-10-15',
    status: 'APPROVED',
    approved_at: '2026-10-16T14:30:00Z',
    total_net: 12000,
    created_at: '2026-10-01T08:00:00Z',
  },
];

describe('PayrollRunsQuickLaunch', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // ── 4 Buttons & 4 Required Icons ──────────────────────────────────────────
  it('renders all 4 required operational buttons with exact labels and icons', () => {
    render(<PayrollRunsQuickLaunch runs={SAMPLE_PAYROLL_RUNS} />);

    // Button 1: [ PROCESS CALCULATIONS ] with icon 'memory'
    const calcBtn = screen.getByTestId('quick-action-process-calculations');
    expect(calcBtn).toBeInTheDocument();
    expect(calcBtn).toHaveTextContent('PROCESS CALCULATIONS');
    expect(calcBtn).toHaveTextContent('memory');

    // Button 2: [ APPROVE SELECTED RUNS ] with icon 'task_alt'
    const approveBtn = screen.getByTestId('quick-action-approve-runs');
    expect(approveBtn).toBeInTheDocument();
    expect(approveBtn).toHaveTextContent('APPROVE SELECTED RUNS');
    expect(approveBtn).toHaveTextContent('task_alt');

    // Button 3: [ DISBURSE PAYMENTS ] with icon 'account_balance_wallet'
    const disburseBtn = screen.getByTestId('quick-action-disburse-payments');
    expect(disburseBtn).toBeInTheDocument();
    expect(disburseBtn).toHaveTextContent('DISBURSE PAYMENTS');
    expect(disburseBtn).toHaveTextContent('account_balance_wallet');

    // Button 4: [ EXPORT BANK ACH FILE ] with icon 'file_upload'
    const exportBtn = screen.getByTestId('quick-action-export-ach');
    expect(exportBtn).toBeInTheDocument();
    expect(exportBtn).toHaveTextContent('EXPORT BANK ACH FILE');
    expect(exportBtn).toHaveTextContent('file_upload');
  });

  // ── Acceptance Criteria: Executing [ APPROVE SELECTED RUNS ] ──────────────
  describe('Acceptance Criteria: Executing [ APPROVE SELECTED RUNS ]', () => {
    it('updates status to APPROVED and records approved_at timestamp', async () => {
      const handleApprove = vi.fn();
      const handleRunsChange = vi.fn();

      render(
        <PayrollRunsQuickLaunch
          runs={SAMPLE_PAYROLL_RUNS}
          onApproveSelectedRuns={handleApprove}
          onRunsChange={handleRunsChange}
        />,
      );

      const approveBtn = screen.getByTestId('quick-action-approve-runs');
      fireEvent.click(approveBtn);

      // Verify onApproveSelectedRuns received the approved runs
      await waitFor(() => {
        expect(handleApprove).toHaveBeenCalledTimes(1);
      });

      const approvedRuns: PayrollRun[] = handleApprove.mock.calls[0][0];
      // Run 2 was in CALCULATED status, so it is approved
      expect(approvedRuns.length).toBe(1);
      expect(approvedRuns[0].id).toBe(2);
      expect(approvedRuns[0].status).toBe('APPROVED');
      expect(approvedRuns[0].approved_at).toBeDefined();
      expect(approvedRuns[0].approved_at).not.toBeNull();
      // Valid ISO timestamp
      expect(new Date(approvedRuns[0].approved_at!).getTime()).toBeGreaterThan(0);

      // Verify onRunsChange was called with updated list
      expect(handleRunsChange).toHaveBeenCalledTimes(1);
      const updatedList: PayrollRun[] = handleRunsChange.mock.calls[0][0];
      const updatedRun2 = updatedList.find((r) => r.id === 2);
      expect(updatedRun2?.status).toBe('APPROVED');
      expect(updatedRun2?.approved_at).toBe(approvedRuns[0].approved_at);

      // Feedback message displayed
      expect(
        screen.getByText(/Approved 1 payroll cycle with official timestamp/i),
      ).toBeInTheDocument();
    });

    it('approves specifically targeted selected runs when selectedRowIds is supplied', async () => {
      const handleApprove = vi.fn();
      const handleRunsChange = vi.fn();

      render(
        <PayrollRunsQuickLaunch
          runs={SAMPLE_PAYROLL_RUNS}
          selectedRowIds={[2]}
          onApproveSelectedRuns={handleApprove}
          onRunsChange={handleRunsChange}
        />,
      );

      const approveBtn = screen.getByTestId('quick-action-approve-runs');
      fireEvent.click(approveBtn);

      await waitFor(() => {
        expect(handleApprove).toHaveBeenCalledTimes(1);
      });

      const approvedRuns: PayrollRun[] = handleApprove.mock.calls[0][0];
      expect(approvedRuns.length).toBe(1);
      expect(approvedRuns[0].id).toBe(2);
      expect(approvedRuns[0].status).toBe('APPROVED');
      expect(approvedRuns[0].approved_at).toBeDefined();
    });
  });

  // ── [ PROCESS CALCULATIONS ] Action ───────────────────────────────────────
  it('triggers batch calculations and transitions DRAFT cycles to CALCULATED', async () => {
    const handleProcess = vi.fn();
    const handleRunsChange = vi.fn();

    render(
      <PayrollRunsQuickLaunch
        runs={SAMPLE_PAYROLL_RUNS}
        onProcessCalculations={handleProcess}
        onRunsChange={handleRunsChange}
      />,
    );

    const calcBtn = screen.getByTestId('quick-action-process-calculations');
    fireEvent.click(calcBtn);

    await waitFor(() => {
      expect(handleProcess).toHaveBeenCalledTimes(1);
    });

    const calculatedRuns: PayrollRun[] = handleProcess.mock.calls[0][0];
    expect(calculatedRuns.length).toBe(1);
    expect(calculatedRuns[0].id).toBe(1);
    expect(calculatedRuns[0].status).toBe('CALCULATED');

    expect(handleRunsChange).toHaveBeenCalledTimes(1);
    const updatedList: PayrollRun[] = handleRunsChange.mock.calls[0][0];
    expect(updatedList.find((r) => r.id === 1)?.status).toBe('CALCULATED');

    expect(screen.getByText(/Processed calculations for 1 cycle/i)).toBeInTheDocument();
  });

  // ── [ DISBURSE PAYMENTS ] Action ──────────────────────────────────────────
  it('triggers payout disbursements and transitions APPROVED cycles to PAID', async () => {
    const handleDisburse = vi.fn();
    const handleRunsChange = vi.fn();

    render(
      <PayrollRunsQuickLaunch
        runs={SAMPLE_PAYROLL_RUNS}
        onDisbursePayments={handleDisburse}
        onRunsChange={handleRunsChange}
      />,
    );

    const disburseBtn = screen.getByTestId('quick-action-disburse-payments');
    fireEvent.click(disburseBtn);

    await waitFor(() => {
      expect(handleDisburse).toHaveBeenCalledTimes(1);
    });

    const disbursedRuns: PayrollRun[] = handleDisburse.mock.calls[0][0];
    expect(disbursedRuns.length).toBe(1);
    expect(disbursedRuns[0].id).toBe(3);
    expect(disbursedRuns[0].status).toBe('PAID');

    expect(handleRunsChange).toHaveBeenCalledTimes(1);
    const updatedList: PayrollRun[] = handleRunsChange.mock.calls[0][0];
    expect(updatedList.find((r) => r.id === 3)?.status).toBe('PAID');

    expect(screen.getByText(/Disbursed payments for 1 cycle/i)).toBeInTheDocument();
  });

  // ── [ EXPORT BANK ACH FILE ] Action ───────────────────────────────────────
  it('generates and exports bank NACHA ACH transmission file', async () => {
    const handleExport = vi.fn();

    render(
      <PayrollRunsQuickLaunch
        runs={SAMPLE_PAYROLL_RUNS}
        onExportBankAchFile={handleExport}
      />,
    );

    const exportBtn = screen.getByTestId('quick-action-export-ach');
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(handleExport).toHaveBeenCalledTimes(1);
    });

    const achFileContent: string = handleExport.mock.calls[0][0];
    // Check NACHA ACH record markers: File Header (101), Batch Header (5200), Entry Detail (622), Batch Control (8200), File Control (9000)
    expect(achFileContent).toContain('101');
    expect(achFileContent).toContain('5200');
    expect(achFileContent).toContain('622');
    expect(achFileContent).toContain('8200');
    expect(achFileContent).toContain('9000');
    expect(achFileContent).toContain('BANK ACH CLEARINGHOUSE');

    expect(screen.getByText(/Generated NACHA ACH file for 3 cycles/i)).toBeInTheDocument();
  });

  // ── Scope Badge ───────────────────────────────────────────────────────────
  it('shows operational scope badge correctly for all cycles vs selection', () => {
    const { rerender } = render(
      <PayrollRunsQuickLaunch runs={SAMPLE_PAYROLL_RUNS} />,
    );

    const scopeBadge = screen.getByTestId('quick-launch-scope-badge');
    expect(scopeBadge).toHaveTextContent('3 Cycles');

    // When selection is provided
    rerender(
      <PayrollRunsQuickLaunch
        runs={SAMPLE_PAYROLL_RUNS}
        selectedRowIds={[1, 2]}
      />,
    );

    expect(scopeBadge).toHaveTextContent('2 Selected');
  });

  // ── Workflow Guard: Paid / Terminal Cycles Are Immutable ──────────────────
  it('never regresses or mutates PAID cycles even when explicitly selected', async () => {
    const handleProcess = vi.fn();
    const handleApprove = vi.fn();
    const handleDisburse = vi.fn();
    const handleRunsChange = vi.fn();

    const paidRun: PayrollRun = {
      id: 99,
      company_id: 'COMP-10',
      merchant_id: 'M-501',
      period_start: '2026-09-01',
      period_end: '2026-09-15',
      status: 'PAID',
      approved_at: '2026-09-16T10:00:00Z',
      total_net: 9000,
    };

    render(
      <PayrollRunsQuickLaunch
        runs={[paidRun]}
        selectedRowIds={[99]}
        onProcessCalculations={handleProcess}
        onApproveSelectedRuns={handleApprove}
        onDisbursePayments={handleDisburse}
        onRunsChange={handleRunsChange}
      />,
    );

    fireEvent.click(screen.getByTestId('quick-action-process-calculations'));
    fireEvent.click(screen.getByTestId('quick-action-approve-runs'));
    fireEvent.click(screen.getByTestId('quick-action-disburse-payments'));

    await waitFor(() => {
      expect(screen.getByText(/No approved cycles ready for disbursement/i)).toBeInTheDocument();
    });

    expect(handleProcess).not.toHaveBeenCalled();
    expect(handleApprove).not.toHaveBeenCalled();
    expect(handleDisburse).not.toHaveBeenCalled();
    expect(handleRunsChange).not.toHaveBeenCalled();
  });
});


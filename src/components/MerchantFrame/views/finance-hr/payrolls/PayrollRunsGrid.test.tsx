import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { PayrollRunsGrid } from './PayrollRunsGrid';
import type { PayrollRun } from './types';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: (res: unknown) =>
    Array.isArray(res) ? res : (res as { data?: unknown[] } | null)?.data ?? [],
}));

const SAMPLE_PAYROLL_RUNS: PayrollRun[] = [
  {
    id: 1,
    company_id: 'COMP-10',
    company_name: 'Acme Enterprises',
    merchant_id: 'M-501',
    merchant_name: 'Downtown Bistro',
    period_start: '2026-11-01',
    period_end: '2026-11-15',
    status: 'DRAFT',
    approved_at: null,
    created_at: '2026-11-01T08:00:00Z',
  },
  {
    id: 2,
    company_id: 'COMP-10',
    company_name: 'Acme Enterprises',
    merchant_id: 'M-501',
    merchant_name: 'Downtown Bistro',
    period_start: '2026-10-16',
    period_end: '2026-10-31',
    status: 'CALCULATED',
    approved_at: null,
    created_at: '2026-10-16T08:00:00Z',
  },
  {
    id: 3,
    company_id: 'COMP-20',
    company_name: 'Global Retail Corp',
    merchant_id: 'M-702',
    merchant_name: 'Westside Supermarket',
    period_start: '2026-10-01',
    period_end: '2026-10-15',
    status: 'APPROVED',
    approved_at: '2026-10-16T14:30:00Z',
    created_at: '2026-10-01T08:00:00Z',
  },
  {
    id: 4,
    company_id: 'COMP-20',
    company_name: 'Global Retail Corp',
    merchant_id: 'M-702',
    merchant_name: 'Westside Supermarket',
    period_start: '2026-09-16',
    period_end: '2026-09-30',
    status: 'PAID',
    approved_at: '2026-10-01T09:15:00Z',
    created_at: '2026-09-16T08:00:00Z',
  },
];

describe('PayrollRunsGrid', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // ── Column & Data Binding Tests ───────────────────────────────────────────
  it('renders all required table column headers and data binding fields', () => {
    render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

    // Columns
    expect(screen.getByText('CYCLE ID')).toBeInTheDocument();
    expect(screen.getByText('COMPANY CONTEXT')).toBeInTheDocument();
    expect(screen.getByText('MERCHANT CONTEXT')).toBeInTheDocument();
    expect(screen.getByText('PERIOD START')).toBeInTheDocument();
    expect(screen.getByText('PERIOD END')).toBeInTheDocument();
    expect(screen.getByText('STATUS')).toBeInTheDocument();
    expect(screen.getByText('APPROVED TIMESTAMP')).toBeInTheDocument();
    expect(screen.getByText('CREATED AT')).toBeInTheDocument();
    expect(screen.getByText('WORKFLOW & ACTIONS')).toBeInTheDocument();

    // Data binding
    expect(screen.getByTestId('run-id-1')).toHaveTextContent('#1');
    expect(screen.getByTestId('company-id-1')).toHaveTextContent('ID: #COMP-10');
    expect(screen.getByTestId('company-context-1')).toHaveTextContent('Acme Enterprises');
    expect(screen.getByTestId('merchant-id-1')).toHaveTextContent('ID: #M-501');
    expect(screen.getByTestId('merchant-context-1')).toHaveTextContent('Downtown Bistro');
    expect(screen.getByTestId('period-start-1')).toHaveTextContent('Nov 1, 2026');
    expect(screen.getByTestId('period-end-1')).toHaveTextContent('Nov 15, 2026');
  });

  // ── Acceptance Criteria 1: Status badges with distinct color treatments ───
  describe('Acceptance Criteria 1: Status Badges Color Treatments', () => {
    it('renders Draft status badge with distinct Amber color treatment', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const draftBadge = screen.getByTestId('badge-status-1');
      expect(draftBadge).toBeInTheDocument();
      expect(draftBadge).toHaveTextContent('Draft');
      expect(draftBadge.className).toContain('bg-amber-50');
      expect(draftBadge.className).toContain('text-amber-800');
    });

    it('renders Calculated status badge with distinct Blue color treatment', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const calcBadge = screen.getByTestId('badge-status-2');
      expect(calcBadge).toBeInTheDocument();
      expect(calcBadge).toHaveTextContent('Calculated');
      expect(calcBadge.className).toContain('bg-blue-50');
      expect(calcBadge.className).toContain('text-blue-800');
    });

    it('renders Approved status badge with distinct Purple color treatment', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const approvedBadge = screen.getByTestId('badge-status-3');
      expect(approvedBadge).toBeInTheDocument();
      expect(approvedBadge).toHaveTextContent('Approved');
      expect(approvedBadge.className).toContain('bg-purple-50');
      expect(approvedBadge.className).toContain('text-purple-800');
    });

    it('renders Paid status badge with distinct Green color treatment', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const paidBadge = screen.getByTestId('badge-status-4');
      expect(paidBadge).toBeInTheDocument();
      expect(paidBadge).toHaveTextContent('Paid');
      expect(paidBadge.className).toContain('bg-emerald-50');
      expect(paidBadge.className).toContain('text-emerald-800');
    });
  });

  // ── Acceptance Criteria 2: approved_at timestamp display ───────────────────
  describe('Acceptance Criteria 2: Displays approved_at timestamp when status is approved or paid', () => {
    it('displays approved_at date timestamp when status is APPROVED', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const approvedCell = screen.getByTestId('approved-at-3');
      expect(approvedCell).toBeInTheDocument();
      // Should show the formatted date/time, e.g. Oct 16, 2026
      expect(approvedCell.textContent).toContain('Oct 16, 2026');
      expect(approvedCell.textContent).not.toBe('—');
    });

    it('displays approved_at date timestamp when status is PAID', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const paidCell = screen.getByTestId('approved-at-4');
      expect(paidCell).toBeInTheDocument();
      expect(paidCell.textContent).toContain('Oct 1, 2026');
      expect(paidCell.textContent).not.toBe('—');
    });

    it('does NOT display timestamp (shows fallback dash) when status is DRAFT or CALCULATED', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      // Run 1 is DRAFT
      const draftApprovedCell = screen.getByTestId('approved-at-1');
      expect(draftApprovedCell).toHaveTextContent('—');

      // Run 2 is CALCULATED
      const calcApprovedCell = screen.getByTestId('approved-at-2');
      expect(calcApprovedCell).toHaveTextContent('—');
    });
  });

  // ── Business Logic: Approval action sets approved_at = NOW() ──────────────
  describe('Business Logic: Approval action sets approved_at = NOW()', () => {
    it('clicking Approve on a CALCULATED cycle opens backoffice confirmation modal, updates status to APPROVED, and sets approved_at = NOW()', async () => {
      const handleApprove = vi.fn();
      const handleRunsChange = vi.fn();

      render(
        <PayrollRunsGrid
          runs={SAMPLE_PAYROLL_RUNS}
          onApproveRun={handleApprove}
          onRunsChange={handleRunsChange}
        />,
      );

      // Run 2 is CALCULATED. It has the "Approve" button
      const approveBtn = screen.getByTestId('action-approve-2');
      expect(approveBtn).toBeInTheDocument();
      expect(approveBtn).toHaveTextContent('Approve');

      fireEvent.click(approveBtn);

      // Opens custom backoffice AppModal confirmation instead of native window.confirm
      expect(screen.getByTestId('confirm-approve-run-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('confirm-approve-run-btn'));

      await waitFor(() => {
        expect(handleApprove).toHaveBeenCalledTimes(1);
      });

      // Verify the updated run passed to onApproveRun has approved_at set to current ISO timestamp
      const approvedRun: PayrollRun = handleApprove.mock.calls[0][0];
      expect(approvedRun.id).toBe(2);
      expect(approvedRun.status).toBe('APPROVED');
      expect(approvedRun.approved_at).toBeDefined();
      expect(approvedRun.approved_at).not.toBeNull();
      // Should be valid ISO timestamp from NOW()
      expect(new Date(approvedRun.approved_at!).getTime()).toBeGreaterThan(0);

      // Verify dataset update was triggered
      await waitFor(() => {
        expect(handleRunsChange).toHaveBeenCalledTimes(1);
      });
      const updatedList: PayrollRun[] = handleRunsChange.mock.calls[0][0];
      const run2 = updatedList.find((r) => r.id === 2);
      expect(run2?.status).toBe('APPROVED');
      expect(run2?.approved_at).toBe(approvedRun.approved_at);

      // In the grid, the status badge for Run 2 should now be Approved (Purple)
      await waitFor(() => {
        const badge = screen.getByTestId('badge-status-2');
        expect(badge).toHaveTextContent('Approved');
        expect(badge.className).toContain('bg-purple-50');
      });

      // And approved_at cell should now display a timestamp instead of dash
      const approvedCell = screen.getByTestId('approved-at-2');
      expect(approvedCell.textContent).not.toBe('—');
    });
  });

  // ── Status Workflow: DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID ────────────────
  describe('Status Workflow: DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID', () => {
    it('DRAFT run displays Calculate button which transitions status to CALCULATED', async () => {
      const handleStatusTransition = vi.fn();
      const handleRunsChange = vi.fn();

      render(
        <PayrollRunsGrid
          runs={SAMPLE_PAYROLL_RUNS}
          onStatusTransition={handleStatusTransition}
          onRunsChange={handleRunsChange}
        />,
      );

      const calcBtn = screen.getByTestId('action-calculate-1');
      expect(calcBtn).toBeInTheDocument();
      expect(calcBtn).toHaveTextContent('Calculate');

      fireEvent.click(calcBtn);

      expect(handleStatusTransition).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, status: 'CALCULATED' }),
        'CALCULATED',
      );

      await waitFor(() => {
        const badge = screen.getByTestId('badge-status-1');
        expect(badge).toHaveTextContent('Calculated');
      });
    });

    it('APPROVED run displays Disburse button which transitions status to PAID', async () => {
      const handleStatusTransition = vi.fn();
      const handleRunsChange = vi.fn();

      render(
        <PayrollRunsGrid
          runs={SAMPLE_PAYROLL_RUNS}
          onStatusTransition={handleStatusTransition}
          onRunsChange={handleRunsChange}
        />,
      );

      const payBtn = screen.getByTestId('action-pay-3');
      expect(payBtn).toBeInTheDocument();
      expect(payBtn).toHaveTextContent('Disburse');

      fireEvent.click(payBtn);

      expect(handleStatusTransition).toHaveBeenCalledWith(
        expect.objectContaining({ id: 3, status: 'PAID' }),
        'PAID',
      );

      await waitFor(() => {
        const badge = screen.getByTestId('badge-status-3');
        expect(badge).toHaveTextContent('Paid');
      });
    });

    it('PAID run displays completed Disbursed indicator', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const completeIndicator = screen.getByTestId('action-paid-complete-4');
      expect(completeIndicator).toBeInTheDocument();
      expect(completeIndicator).toHaveTextContent('Disbursed');
    });
  });

  // ── Filtering & Search ────────────────────────────────────────────────────
  describe('Filtering & Search', () => {
    it('filters rows when status filter button is selected', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      // Filter by CALCULATED
      const calcFilterBtn = screen.getByTestId('filter-status-calculated');
      fireEvent.click(calcFilterBtn);

      expect(screen.getByTestId('payroll-run-row-2')).toBeInTheDocument();
      expect(screen.queryByTestId('payroll-run-row-1')).not.toBeInTheDocument();
      expect(screen.queryByTestId('payroll-run-row-3')).not.toBeInTheDocument();
      expect(screen.queryByTestId('payroll-run-row-4')).not.toBeInTheDocument();
    });

    it('filters rows by search term input', () => {
      render(<PayrollRunsGrid runs={SAMPLE_PAYROLL_RUNS} />);

      const searchInput = screen.getByTestId('search-payroll-runs-input');
      fireEvent.change(searchInput, { target: { value: 'Global Retail' } });

      // Runs 3 and 4 belong to Global Retail Corp
      expect(screen.getByTestId('payroll-run-row-3')).toBeInTheDocument();
      expect(screen.getByTestId('payroll-run-row-4')).toBeInTheDocument();
      expect(screen.queryByTestId('payroll-run-row-1')).not.toBeInTheDocument();
      expect(screen.queryByTestId('payroll-run-row-2')).not.toBeInTheDocument();
    });
  });

  // ── API Hydration ─────────────────────────────────────────────────────────
  describe('API Data Hydration', () => {
    it('fetches payroll runs from API when runs prop is omitted', async () => {
      vi.mocked(httpModule.apiRequest).mockResolvedValueOnce({
        data: SAMPLE_PAYROLL_RUNS,
      });

      render(<PayrollRunsGrid companyId="COMP-10" />);

      await waitFor(() => {
        expect(httpModule.apiRequest).toHaveBeenCalledWith(
          expect.stringContaining('/payroll-runs?company_id=COMP-10'),
          expect.objectContaining({ method: 'GET' }),
          expect.any(String),
        );
      });

      expect(await screen.findByTestId('payroll-run-row-1')).toBeInTheDocument();
    });
  });

  // ── Side-Out Detail Inspector ─────────────────────────────────────────────
  describe('Side-Out Detail Inspector', () => {
    it('clicking a row selects it without opening the inspector drawer', () => {
      const handleSelect = vi.fn();
      render(
        <PayrollRunsGrid
          runs={SAMPLE_PAYROLL_RUNS}
          selectedRowIds={[1]}
          onSelectRun={handleSelect}
        />,
      );

      const row1 = screen.getByTestId('payroll-run-row-1');
      expect(row1).toHaveAttribute('data-selected', 'true');

      fireEvent.click(row1);
      expect(handleSelect).toHaveBeenCalledWith(SAMPLE_PAYROLL_RUNS[0]);
      expect(screen.queryByTestId('payroll-run-inspector')).not.toBeInTheDocument();
    });

    it('opens detail inspector when clicking eye button and allows approval via backoffice modal', async () => {
      const handleApprove = vi.fn();

      render(
        <PayrollRunsGrid
          runs={SAMPLE_PAYROLL_RUNS}
          onApproveRun={handleApprove}
        />,
      );

      // Click inspect button for run 2 (CALCULATED)
      const inspectBtn = screen.getByTestId('inspect-run-btn-2');
      fireEvent.click(inspectBtn);

      const inspector = screen.getByTestId('payroll-run-inspector');
      expect(inspector).toBeInTheDocument();
      expect(screen.getByText('Payroll Cycle #2')).toBeInTheDocument();
      expect(screen.getByTestId('inspector-approved-at-box')).toHaveTextContent(
        'Pending Official Approval',
      );

      // Inspector has approval button for CALCULATED run
      const inspectorApproveBtn = screen.getByTestId('inspector-approve-btn');
      expect(inspectorApproveBtn).toBeInTheDocument();

      fireEvent.click(inspectorApproveBtn);
      expect(screen.getByTestId('confirm-approve-run-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('confirm-approve-run-btn'));

      await waitFor(() => {
        expect(handleApprove).toHaveBeenCalledTimes(1);
      });

      // Close inspector
      const closeBtn = screen.getByTestId('close-run-inspector-btn');
      fireEvent.click(closeBtn);

      expect(screen.queryByTestId('payroll-run-inspector')).not.toBeInTheDocument();
    });
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PayrollRunsHeader } from './PayrollRunsHeader';
import type { PayrollRun } from './types';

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
    total_net: 5000,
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
    total_net: 7500,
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
    total_net: 12000,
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
    total_net: 15400.5,
    created_at: '2026-09-16T08:00:00Z',
  },
];

describe('PayrollRunsHeader', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // ── Acceptance Criteria ───────────────────────────────────────────────────
  it('displays title PAYROLL RUNS COMMAND HUB (Acceptance Criteria)', () => {
    render(<PayrollRunsHeader runs={SAMPLE_PAYROLL_RUNS} />);

    const titleEl = screen.getByTestId('payroll-runs-header-title');
    expect(titleEl).toBeInTheDocument();
    expect(titleEl).toHaveTextContent('PAYROLL RUNS COMMAND HUB');
    expect(screen.getByText('PAYROLL RUNS COMMAND HUB')).toBeInTheDocument();
  });

  // ── Icons Check: play_circle, check_circle, pending, add ──────────────────
  it('contains required icons: play_circle, check_circle, pending, and add', () => {
    render(<PayrollRunsHeader runs={SAMPLE_PAYROLL_RUNS} />);

    // Action button icon: add
    const executeBtn = screen.getByTestId('execute-new-payroll-run-btn');
    expect(executeBtn).toHaveTextContent('add');

    // KPI Card 1 icon: play_circle (Active Runs)
    const activeRunsCard = screen.getByTestId('kpi-active-runs');
    expect(activeRunsCard).toHaveTextContent('play_circle');

    // KPI Card 2 icon: pending (Draft Runs)
    const draftRunsCard = screen.getByTestId('kpi-draft-runs');
    expect(draftRunsCard).toHaveTextContent('pending');

    // KPI Card 3 icon: check_circle (Approved Runs)
    const approvedRunsCard = screen.getByTestId('kpi-approved-runs');
    expect(approvedRunsCard).toHaveTextContent('check_circle');
  });

  // ── KPI Counters Display ──────────────────────────────────────────────────
  it('displays KPI Counters: Active Runs, Draft Runs, Approved Runs, Total Paid Volume', () => {
    render(<PayrollRunsHeader runs={SAMPLE_PAYROLL_RUNS} />);

    // Active runs = DRAFT (1) + CALCULATED (1) + APPROVED (1) = 3
    const activeVal = screen.getByTestId('metric-value-active-runs');
    expect(activeVal).toHaveTextContent('3');

    // Draft runs = 1
    const draftVal = screen.getByTestId('metric-value-draft-runs');
    expect(draftVal).toHaveTextContent('1');

    // Approved runs = 1
    const approvedVal = screen.getByTestId('metric-value-approved-runs');
    expect(approvedVal).toHaveTextContent('1');

    // Total Paid Volume = $15,400.50 (Run 4 has total_net: 15400.5)
    const paidVol = screen.getByTestId('metric-value-paid-volume');
    expect(paidVol).toHaveTextContent('$15,400.50');
  });

  // ── Action Button: + EXECUTE NEW PAYROLL RUN ──────────────────────────────
  it('triggers onExecuteNewRun callback when + EXECUTE NEW PAYROLL RUN is clicked', () => {
    const handleExecute = vi.fn();
    render(<PayrollRunsHeader runs={SAMPLE_PAYROLL_RUNS} onExecuteNewRun={handleExecute} />);

    const executeBtn = screen.getByTestId('execute-new-payroll-run-btn');
    expect(executeBtn).toBeInTheDocument();
    expect(executeBtn).toHaveTextContent('+ EXECUTE NEW PAYROLL RUN');

    fireEvent.click(executeBtn);
    expect(handleExecute).toHaveBeenCalledTimes(1);
  });

  // ── Filter Bar: Status Buttons (DRAFT, CALCULATED, APPROVED, PAID) ────────
  it('allows filtering by status and notifies callbacks with filtered subset', () => {
    const handleStatusFilterChange = vi.fn();
    const handleFilteredRunsChange = vi.fn();

    render(
      <PayrollRunsHeader
        runs={SAMPLE_PAYROLL_RUNS}
        onStatusFilterChange={handleStatusFilterChange}
        onFilteredRunsChange={handleFilteredRunsChange}
      />,
    );

    // Initial render emits all 4 runs
    expect(handleFilteredRunsChange).toHaveBeenCalledWith(SAMPLE_PAYROLL_RUNS);

    // Filter by DRAFT
    const draftBtn = screen.getByTestId('filter-status-draft');
    fireEvent.click(draftBtn);

    expect(handleStatusFilterChange).toHaveBeenCalledWith('DRAFT');
    expect(handleFilteredRunsChange).toHaveBeenLastCalledWith([SAMPLE_PAYROLL_RUNS[0]]);

    // Filter by APPROVED
    const approvedBtn = screen.getByTestId('filter-status-approved');
    fireEvent.click(approvedBtn);

    expect(handleStatusFilterChange).toHaveBeenCalledWith('APPROVED');
    expect(handleFilteredRunsChange).toHaveBeenLastCalledWith([SAMPLE_PAYROLL_RUNS[2]]);

    // Filter by PAID
    const paidBtn = screen.getByTestId('filter-status-paid');
    fireEvent.click(paidBtn);

    expect(handleStatusFilterChange).toHaveBeenCalledWith('PAID');
    expect(handleFilteredRunsChange).toHaveBeenLastCalledWith([SAMPLE_PAYROLL_RUNS[3]]);
  });

  // ── Date Period Pickers ───────────────────────────────────────────────────
  it('filters runs by date period boundaries using start and end date pickers', () => {
    const handleDateRangeChange = vi.fn();
    const handleFilteredRunsChange = vi.fn();

    render(
      <PayrollRunsHeader
        runs={SAMPLE_PAYROLL_RUNS}
        onDateRangeChange={handleDateRangeChange}
        onFilteredRunsChange={handleFilteredRunsChange}
      />,
    );

    const startPicker = screen.getByTestId('period-start-picker');
    const endPicker = screen.getByTestId('period-end-picker');

    // Pick start date: 2026-10-01
    fireEvent.change(startPicker, { target: { value: '2026-10-01' } });
    expect(handleDateRangeChange).toHaveBeenCalledWith('2026-10-01', '');

    // Pick end date: 2026-10-31
    fireEvent.change(endPicker, { target: { value: '2026-10-31' } });
    expect(handleDateRangeChange).toHaveBeenCalledWith('2026-10-01', '2026-10-31');

    // Filtered runs should only contain Run 2 (2026-10-16 to 2026-10-31) and Run 3 (2026-10-01 to 2026-10-15)
    const latestFiltered: PayrollRun[] = handleFilteredRunsChange.mock.calls.at(-1)?.[0];
    expect(latestFiltered.map((r) => r.id)).toEqual([2, 3]);

    // Clear date range button
    const clearBtn = screen.getByTestId('clear-date-range-btn');
    fireEvent.click(clearBtn);

    expect(handleDateRangeChange).toHaveBeenCalledWith('', '');
  });

  // ── Search Bar Input ──────────────────────────────────────────────────────
  it('allows searching across cycles, companies, and merchants', () => {
    const handleSearchChange = vi.fn();
    const handleFilteredRunsChange = vi.fn();

    render(
      <PayrollRunsHeader
        runs={SAMPLE_PAYROLL_RUNS}
        onSearchChange={handleSearchChange}
        onFilteredRunsChange={handleFilteredRunsChange}
      />,
    );

    const searchInput = screen.getByTestId('search-runs-input');
    fireEvent.change(searchInput, { target: { value: 'Downtown Bistro' } });

    expect(handleSearchChange).toHaveBeenCalledWith('Downtown Bistro');
    const filtered: PayrollRun[] = handleFilteredRunsChange.mock.calls.at(-1)?.[0];
    expect(filtered.map((r) => r.id)).toEqual([1, 2]);

    // Clear search button
    const clearSearchBtn = screen.getByTestId('clear-search-runs-btn');
    fireEvent.click(clearSearchBtn);

    expect(handleSearchChange).toHaveBeenCalledWith('');
  });

  // ── Breadcrumb Navigation ─────────────────────────────────────────────────
  it('navigates via breadcrumbs', () => {
    const handleNavigate = vi.fn();
    render(<PayrollRunsHeader runs={SAMPLE_PAYROLL_RUNS} onNavigate={handleNavigate} />);

    fireEvent.click(screen.getByText('Finance & HR'));
    expect(handleNavigate).toHaveBeenCalledWith('finance-hr');

    fireEvent.click(screen.getByText('Payroll'));
    expect(handleNavigate).toHaveBeenCalledWith('payrolls');
  });
});


import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { PayrollRunsView } from './PayrollRunsView';
import type { PayrollRun } from './types';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: (res: unknown) => {
    if (Array.isArray(res)) return res;
    const obj = res as { data?: unknown[] } | null | undefined;
    return obj?.data ?? [];
  },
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
];

describe('PayrollRunsView', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the complete payroll runs workspace (header, grid, quick launch, and anchored NavHub)', () => {
    render(<PayrollRunsView initialRuns={SAMPLE_PAYROLL_RUNS} />);

    // Renders the main workspace container
    expect(screen.getByTestId('payroll-runs-view')).toBeInTheDocument();

    // Renders the specialized header with title PAYROLL RUNS COMMAND HUB
    expect(screen.getByTestId('payroll-runs-header')).toBeInTheDocument();
    expect(screen.getByText('PAYROLL RUNS COMMAND HUB')).toBeInTheDocument();

    // Renders the central data grid
    expect(screen.getByTestId('payroll-runs-grid')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-run-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-run-row-2')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-run-row-3')).toBeInTheDocument();

    // Renders the quick launch toolbar
    expect(screen.getByTestId('payroll-runs-quick-launch')).toBeInTheDocument();

    // Renders the persistent NavHub navigation bar anchored at the bottom
    const navHub = screen.getByTestId('payroll-nav-hub');
    expect(navHub).toBeInTheDocument();
    expect(navHub.className).toContain('fixed');
    expect(navHub.className).toContain('bottom-0');
  });

  // ── Acceptance Criteria ───────────────────────────────────────────────────
  it('highlights PAYROLL RUNS tab as active route state in the NavHub bar (Acceptance Criteria)', () => {
    render(<PayrollRunsView initialRuns={SAMPLE_PAYROLL_RUNS} />);

    // The PAYROLL RUNS tab is highlighted as active
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    expect(runsTab).toBeInTheDocument();
    expect(runsTab).toHaveAttribute('aria-selected', 'true');
    expect(runsTab).toHaveAttribute('aria-current', 'page');
    expect(runsTab).toHaveAttribute('data-active', 'true');
    expect(runsTab.className).toContain('font-bold');

    // Corporate red underline indicator is rendered inside the active tab
    const underline = runsTab.querySelector('[data-testid="active-tab-underline"]');
    expect(underline).toBeInTheDocument();
    expect(underline?.className).toContain('bg-[#ae001a]');

    // Other tabs are inactive
    expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');

    // Route indicator displays runs route
    const routeIndicator = screen.getByTestId('payroll-nav-route-indicator');
    expect(routeIndicator).toHaveTextContent('/finance-hr/payrolls/runs');
  });

  it('allows seamless navigation across payroll sub-modules via NavHub tabs', () => {
    const handleNavigate = vi.fn();
    render(<PayrollRunsView initialRuns={SAMPLE_PAYROLL_RUNS} onNavigate={handleNavigate} />);

    // Click on PAYROLL ENTRIES tab
    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    fireEvent.click(entriesTab);

    expect(handleNavigate).toHaveBeenCalledWith('payroll-entries');
  });

  it('opens NewPayrollRunModal when clicking + EXECUTE NEW PAYROLL RUN', () => {
    vi.mocked(httpModule.apiRequest).mockResolvedValue({ data: [] });
    render(<PayrollRunsView initialRuns={SAMPLE_PAYROLL_RUNS} />);

    fireEvent.click(screen.getByTestId('execute-new-payroll-run-btn'));
    expect(screen.getByTestId('new-payroll-run-modal')).toBeInTheDocument();
  });

  it('aggregates Total Paid Volume from /payroll-entries for PAID cycles when runs omit totals', async () => {
    const apiMock = vi.mocked(httpModule.apiRequest);
    apiMock
      .mockResolvedValueOnce({
        data: [
          {
            id: 1,
            company_id: 1,
            merchant_id: 1,
            period_start: '2026-11-01',
            period_end: '2026-11-15',
            status: 'paid',
          },
        ],
      })
      .mockResolvedValueOnce({
        data: [
          { id: 1, payroll_run_id: 1, gross_total: 5450, net_total: 2950 },
          { id: 2, payroll_run_id: 1, gross_total: 11000, net_total: 10000 },
        ],
      });

    render(<PayrollRunsView />);

    await waitFor(() => {
      expect(screen.getByTestId('metric-value-paid-volume')).toHaveTextContent('$12,950.00');
    });
  });
});


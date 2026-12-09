import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollDisbursementsView } from './PayrollDisbursementsView';
import type { PayrollDisbursement, PayrollEntry, PayrollRun } from './types';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn().mockResolvedValue({ data: [] }),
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

const MOCK_RUN: PayrollRun = {
  id: 'PR-2026-12',
  company_id: 1,
  merchant_id: 10,
  period_start: '2026-12-01',
  period_end: '2026-12-15',
  status: 'APPROVED',
  total_net: 2450,
};

const MOCK_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-1',
    payroll_run_id: 'PR-2026-12',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    base_pay: 2800,
    overtime_pay: 200,
    gross_total: 3000,
    tax_total: 550,
    net_total: 2450,
  },
];

const MOCK_DISBURSEMENTS: PayrollDisbursement[] = [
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
    net_amount: 2450,
    status: 'PENDING',
  },
];

describe('PayrollDisbursementsView', () => {
  it('renders Header, Grid, QuickLaunch, and active NavHub highlighting BANK DISBURSEMENTS', () => {
    const handleNavigate = vi.fn();

    render(
      <PayrollDisbursementsView
        initialPayrollRun={MOCK_RUN}
        initialDisbursements={MOCK_DISBURSEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
        onNavigate={handleNavigate}
      />,
    );

    expect(screen.getByTestId('payroll-disbursements-view')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-disbursements-header')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-disbursements-grid')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-disbursements-quick-launch')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-nav-hub')).toBeInTheDocument();

    // Acceptance Criteria: NavHub highlights active navigation state properly on Disbursements dashboard
    const disbTab = screen.getByTestId('nav-tab-payroll-disbursements');
    expect(disbTab).toHaveAttribute('aria-selected', 'true');
    expect(disbTab).toHaveAttribute('aria-current', 'page');
    expect(disbTab).toHaveAttribute('data-active', 'true');
    expect(disbTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

    // Return instantly to Payroll Runs and Tax Details
    fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));
    expect(handleNavigate).toHaveBeenCalledWith('payroll-runs');

    fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));
    expect(handleNavigate).toHaveBeenCalledWith('payroll-tax-detail');
  });
});

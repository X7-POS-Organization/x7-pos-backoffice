import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollDisbursementsView } from './PayrollDisbursementsView';
import * as httpModule from '@/shared/api/http';
import type { PayrollDisbursement, PayrollEntry, PayrollRun } from './types';

vi.mock('@/shared/api/http', () => ({
  API_BASE: '/api',
  apiRequest: vi.fn().mockResolvedValue({ data: [] }),
  authHeaders: vi.fn(() => ({ Accept: 'application/json', 'Content-Type': 'application/json' })),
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

  it('hydrates strictly from existing backend modules (/payroll-runs, /payroll-entries, /collaborators) without calling /payroll-disbursements or fabricating bank digits', async () => {
    vi.mocked(httpModule.apiRequest).mockImplementation(async (path) => {
      const p = String(path);
      if (p.startsWith('/payroll-runs')) {
        return {
          data: [
            {
              id: 5,
              company_id: 1,
              merchant_id: 10,
              period_start: '2026-12-01',
              period_end: '2026-12-15',
              status: 'approved',
            },
            {
              id: 4,
              company_id: 1,
              merchant_id: 10,
              period_start: '2026-11-16',
              period_end: '2026-11-30',
              status: 'paid',
              updated_at: '2026-12-01T10:00:00Z',
            },
          ],
        };
      }
      if (p.startsWith('/payroll-entries')) {
        if (p.includes('payroll_run_id=4')) {
          return {
            data: [
              {
                id: 401,
                payroll_run_id: 4,
                collaborator_id: 11,
                base_pay: 1500,
                overtime_pay: 0,
                gross_total: 1500,
                tax_total: 200,
                net_total: 1300,
              },
            ],
          };
        }
        return {
          data: [
            {
              id: 501,
              payroll_run_id: 5,
              collaborator_id: 10,
              base_pay: 2200,
              overtime_pay: 100,
              gross_total: 2300,
              tax_total: 350,
              net_total: 1950,
            },
          ],
        };
      }
      if (p.startsWith('/collaborators')) {
        return {
          data: [
            { id: 10, name: 'Camila Soto', role: 'cook' },
            { id: 11, name: 'Mateo Diaz', role: 'waiter' },
          ],
        };
      }
      return { data: [] };
    });

    const user = userEvent.setup();
    render(<PayrollDisbursementsView />);

    expect(await screen.findByText('Camila Soto')).toBeInTheDocument();
    expect(screen.getByTestId('disbursement-net-amount-501')).toHaveTextContent('$1,950.00');
    expect(screen.getByTestId('disbursement-status-badge-501')).toHaveAttribute(
      'data-status',
      'PENDING',
    );
    // No fabricated routing number (021000021) or fake last4 digits
    const bankRefCell = screen.getByTestId('disbursement-bank-ref-501');
    expect(bankRefCell).toHaveTextContent('ABA: —');
    expect(bankRefCell).toHaveTextContent('Ref: RUN-5-ENT-501');
    expect(bankRefCell).not.toHaveTextContent('021000021');

    // Never calls non-existent /payroll-disbursements endpoint
    const calledPaths = vi.mocked(httpModule.apiRequest).mock.calls.map((c) => String(c[0]));
    expect(calledPaths.some((p) => p.includes('/payroll-disbursements'))).toBe(false);
    expect(calledPaths).toContain('/payroll-runs?limit=100');
    expect(calledPaths).toContain('/payroll-entries?payroll_run_id=5&limit=100');
    expect(calledPaths).toContain('/collaborators?limit=100');

    // Switching to PAID Run #4 loads Mateo Diaz as SUCCESSFUL
    await user.selectOptions(screen.getByTestId('disbursements-payroll-run-selector'), '4');
    expect(await screen.findByText('Mateo Diaz')).toBeInTheDocument();
    expect(screen.getByTestId('disbursement-status-badge-401')).toHaveAttribute(
      'data-status',
      'SUCCESSFUL',
    );
  });

  it('persists PayrollRun PAID transition via PUT /payroll-runs/:id and surfaces backend errors cleanly', async () => {
    const user = userEvent.setup();

    vi.mocked(httpModule.apiRequest).mockRejectedValueOnce(
      new Error('Payroll run must be approved before marking paid'),
    );
    vi.mocked(httpModule.apiRequest).mockRejectedValueOnce(
      new Error('Payroll run must be approved before marking paid'),
    );

    render(
      <PayrollDisbursementsView
        initialPayrollRun={MOCK_RUN}
        initialDisbursements={MOCK_DISBURSEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
      />,
    );

    await user.click(screen.getByTestId('confirm-batch-disbursements-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('payroll-disbursements-error-notice')).toHaveTextContent(
        /Payroll run must be approved before marking paid/i,
      );
    });
    // Does not falsely mark the run PAID when backend rejects
    expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
      'data-run-status',
      'APPROVED',
    );

    // Retry when backend succeeds -> persists PUT /payroll-runs/PR-2026-12 with { status: 'paid' }
    vi.mocked(httpModule.apiRequest).mockResolvedValueOnce({
      data: { ...MOCK_RUN, status: 'paid' },
    });

    await user.click(screen.getByTestId('confirm-batch-disbursements-btn'));

    await waitFor(() => {
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        '/payroll-runs/PR-2026-12',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ status: 'paid' }),
        }),
        expect.any(String),
      );
      expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
        'data-run-status',
        'PAID',
      );
    });
  });

  it('calls POST /api/v1/payroll/disbursements/ach-file with selected bank_routing_format, marks run PAID, and surfaces 403 errors cleanly', async () => {
    const user = userEvent.setup();
    const numericRun: PayrollRun = { ...MOCK_RUN, id: 10 };
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // First attempt: backend returns 403 Forbidden (e.g. run not APPROVED)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          statusCode: 403,
          message: ['PayrollRun must be in APPROVED status before generating ACH file'],
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <PayrollDisbursementsView
        initialPayrollRun={numericRun}
        initialDisbursements={MOCK_DISBURSEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
      />,
    );

    await user.selectOptions(screen.getByTestId('disbursements-ach-format-selector'), 'ISO20022');
    await user.click(screen.getByTestId('generate-ach-batch-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('payroll-disbursements-error-notice')).toHaveTextContent(
        /PayrollRun must be in APPROVED status/i,
      );
    });
    expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
      'data-run-status',
      'APPROVED',
    );

    // Second attempt: backend returns 201 XML stream -> downloads file & transitions run to PAID
    fetchSpy.mockResolvedValueOnce(
      new Response('<Document><CstmrCdtTrfInitn/></Document>', {
        status: 201,
        headers: {
          'Content-Type': 'application/xml',
          'Content-Disposition': 'attachment; filename="payroll_run_10_pain001.xml"',
          'X-Content-SHA256': 'abcdef1234567890',
        },
      }),
    );

    await user.click(screen.getByTestId('generate-ach-batch-btn'));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        '/api/v1/payroll/disbursements/ach-file',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            payroll_run_id: 10,
            bank_routing_format: 'ISO20022',
          }),
        }),
      );
      expect(screen.getByTestId('disbursements-payroll-run-status-badge')).toHaveAttribute(
        'data-run-status',
        'PAID',
      );
      expect(screen.getByTestId('disbursement-status-badge-DISB-1')).toHaveAttribute(
        'data-status',
        'SUCCESSFUL',
      );
    });

    expect(screen.getByTestId('payroll-disbursements-status-notice')).toHaveTextContent(
      /Generated ISO20022 ACH file \(payroll_run_10_pain001\.xml\).*Payroll Run #10 marked PAID/i,
    );

    fetchSpy.mockRestore();
  });

  it('prioritizes APPROVED runs over PAID runs on load and disables ACH actions for PAID runs', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    vi.mocked(httpModule.apiRequest).mockImplementation(async (path) => {
      const p = String(path);
      if (p.startsWith('/payroll-runs')) {
        return {
          data: [
            {
              id: 5,
              company_id: 1,
              merchant_id: 10,
              period_start: '2026-12-01',
              period_end: '2026-12-15',
              status: 'paid',
            },
            {
              id: 6,
              company_id: 1,
              merchant_id: 10,
              period_start: '2026-12-16',
              period_end: '2026-12-31',
              status: 'approved',
            },
          ],
        };
      }
      if (p.startsWith('/payroll-entries')) {
        return {
          data: [
            {
              id: 601,
              payroll_run_id: p.includes('payroll_run_id=5') ? 5 : 6,
              collaborator_id: 10,
              base_pay: 2000,
              overtime_pay: 0,
              gross_total: 2000,
              tax_total: 300,
              net_total: 1700,
            },
          ],
        };
      }
      if (p.startsWith('/collaborators')) {
        return { data: [{ id: 10, name: 'Camila Soto', role: 'cook' }] };
      }
      return { data: [] };
    });

    render(<PayrollDisbursementsView />);

    // Auto-selects APPROVED Run #6 even though PAID Run #5 came first
    await waitFor(() => {
      expect(screen.getByTestId('disbursements-payroll-run-selector')).toHaveValue('6');
    });
    expect(screen.getByTestId('generate-ach-batch-btn')).not.toBeDisabled();
    expect(screen.getByTestId('quick-action-transmit-ach-batch')).not.toBeDisabled();

    // Switching to PAID Run #5 disables ACH generation & transmission and displays notice
    await user.selectOptions(screen.getByTestId('disbursements-payroll-run-selector'), '5');

    await waitFor(() => {
      expect(screen.getByTestId('header-payroll-run-status-badge')).toHaveTextContent(
        /Run #5 • PAID/i,
      );
    });
    expect(screen.getByTestId('generate-ach-batch-btn')).toBeDisabled();
    expect(screen.getByTestId('quick-action-transmit-ach-batch')).toBeDisabled();
    expect(screen.getByTestId('ach-run-ineligible-banner')).toHaveTextContent(
      /Payroll Run #5 is already PAID/i,
    );
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockRestore();
  });
});

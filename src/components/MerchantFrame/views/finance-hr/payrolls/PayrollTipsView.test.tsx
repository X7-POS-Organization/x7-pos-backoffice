import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTipsView } from './PayrollTipsView';
import * as httpModule from '@/shared/api/http';
import type { PayrollEntry, PayrollTipSettlement } from './types';

vi.mock('@/shared/api/http', () => ({
  API_BASE: '/api',
  apiRequest: vi.fn(),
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

const MOCK_SETTLEMENTS: PayrollTipSettlement[] = [
  {
    id: 'TS-1',
    collaborator_id: 1,
    collaborator_name: 'Elena Vargas',
    tip_source: 'POOLED',
    tip_pool_name: 'Main Dining Pool',
    settlement_method: 'PAYROLL',
    total_amount: 250.5,
    status: 'PENDING',
  },
];

const MOCK_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-1',
    collaborator_id: 1,
    collaborator_name: 'Elena Vargas',
    base_pay: 1000,
    overtime_pay: 0,
    tips_amount: 0,
    gross_total: 1000,
    tax_total: 100,
    net_total: 900,
  },
];

describe('PayrollTipsView', () => {
  it('renders the complete Tip Integration workspace with active NavHub highlighting', () => {
    const handleNavigate = vi.fn();

    render(
      <PayrollTipsView
        initialTipSettlements={MOCK_SETTLEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
        onNavigate={handleNavigate}
      />,
    );

    expect(screen.getByTestId('payroll-tips-view')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tips-header')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tips-grid')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tips-quick-launch')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-nav-hub')).toBeInTheDocument();

    // Verifies NavHub highlights TIPS INTEGRATION with active state and underline
    const tipsTab = screen.getByTestId('nav-tab-payroll-tips');
    expect(tipsTab).toHaveAttribute('aria-selected', 'true');
    expect(tipsTab).toHaveAttribute('aria-current', 'page');
    expect(tipsTab).toHaveAttribute('data-active', 'true');
    expect(tipsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

    // Switch back to Payroll Runs and Tax Detail smoothly
    fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));
    expect(handleNavigate).toHaveBeenCalledWith('payroll-runs');

    fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));
    expect(handleNavigate).toHaveBeenCalledWith('payroll-tax-detail');
  });

  it('persists tip confirmation to backend via PUT /payroll-entries/:id and PATCH /tip-settlements/liquidated', async () => {
    vi.mocked(httpModule.apiRequest).mockResolvedValue({ data: { id: 'PE-1', tips_amount: 250.5 } });

    render(
      <PayrollTipsView
        payrollRunId={1}
        initialTipSettlements={MOCK_SETTLEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
      />,
    );

    fireEvent.click(screen.getByTestId('confirm-tip-allocation-btn-collab-1'));

    await waitFor(() => {
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        '/payroll-entries/PE-1',
        expect.objectContaining({ method: 'PUT' }),
        expect.any(String),
      );
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        '/tip-settlements/liquidated',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ settlementIds: ['TS-1'] }),
        }),
        expect.any(String),
      );
    });
  });

  it('hydrates camelCase TipSettlementResponseDto records from GET /tip-settlements?settlementMethod=payroll', async () => {
    vi.mocked(httpModule.apiRequest).mockImplementation(async (path) => {
      const p = String(path);
      if (p.startsWith('/tip-settlements')) {
        return {
          data: [
            {
              id: 77,
              collaboratorId: 4,
              collaborator: { id: 4, name: 'Camila Soto' },
              shiftId: 12,
              totalAmount: 180.25,
              settlementMethod: 'payroll',
              settledAt: null,
              createdAt: '2026-12-06T12:00:00Z',
            },
          ],
        };
      }
      return { data: [] };
    });

    render(<PayrollTipsView payrollRunId={1} />);

    await waitFor(() => {
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        '/tip-settlements?settlementMethod=payroll&limit=100',
        { method: 'GET' },
        expect.any(String),
      );
    });

    expect(await screen.findByText('Camila Soto')).toBeInTheDocument();
    expect(screen.getByTestId('tip-total-amount-collab-4')).toHaveTextContent('$180.25');
  });

  it('syncs tips via official POST /v1/payroll/tips/sync respecting override_existing toggle', async () => {
    vi.mocked(httpModule.apiRequest).mockResolvedValueOnce({
      statusCode: 201,
      data: {
        payroll_run_id: 3,
        merchant_id: 1,
        shift_id: null,
        override_existing: true,
        updated_entries: [
          {
            id: 'PE-1',
            collaborator_id: 1,
            base_pay: 1000,
            overtime_pay: 0,
            tips_amount: 250.5,
            gross_total: 1250.5,
            tax_total: 100,
            net_total: 1150.5,
          },
        ],
        skipped_entries: [],
        summary: {
          allocations_processed: 2,
          settlements_processed: 1,
          entries_updated: 1,
          entries_skipped: 0,
          unmatched_collaborator_ids: [],
          total_tips_synced: 250.5,
        },
        audit: {
          audit_log_id: 42,
          executed_by_user_id: 7,
          executed_at: '2026-12-10T12:00:00.000Z',
        },
      },
    });

    render(
      <PayrollTipsView
        payrollRunId={3}
        initialTipSettlements={MOCK_SETTLEMENTS}
        initialPayrollEntries={MOCK_ENTRIES}
      />,
    );

    fireEvent.click(screen.getByTestId('tips-override-existing-checkbox'));
    fireEvent.click(screen.getByTestId('quick-action-sync-tips'));

    await waitFor(() => {
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        '/v1/payroll/tips/sync',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            payroll_run_id: 3,
            override_existing: true,
          }),
        }),
        expect.any(String),
      );
    });

    expect(screen.getByTestId('payroll-tips-status-notice')).toHaveTextContent(
      /Synced \$250\.50 across 1 entry .* Audit #42/i,
    );
  });
});

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { PayrollTaxDetailView } from './PayrollTaxDetailView';
import { apiRequest } from '@/shared/api/http';
import type { PayrollTaxDetail } from './types';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: vi.fn((res) => (Array.isArray(res) ? res : res?.data || [])),
}));

const mockTaxDetails: PayrollTaxDetail[] = [
  {
    id: 'TAX-001',
    payroll_entry_id: 'PE-101',
    collaborator_name: 'Alejandro Cordero',
    tax_type: 'INCOME_TAX',
    tax_name: 'Federal Income Tax',
    percentage: 15.0,
    amount: 300.0,
    taxable_amount: 2000.0,
    created_at: '2026-11-20T10:00:00Z',
    deleted_at: null,
  },
  {
    id: 'TAX-002',
    payroll_entry_id: 'PE-102',
    collaborator_name: 'Maria Gomez',
    tax_type: 'SOCIAL_SECURITY',
    tax_name: 'FICA Social Security',
    percentage: 6.2,
    amount: 124.0,
    taxable_amount: 2000.0,
    created_at: '2026-11-20T10:00:00Z',
    deleted_at: null,
  },
];

describe('PayrollTaxDetailView', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockResolvedValue(mockTaxDetails);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the complete tax details workspace containing Header, Grid, QuickLaunch, and NavHub', async () => {
    render(<PayrollTaxDetailView />);

    expect(screen.getByTestId('payroll-tax-detail-view')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tax-detail-header')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tax-detail-grid')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-tax-detail-quick-launch')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-nav-hub')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Alejandro Cordero')).toBeInTheDocument();
      expect(screen.getByText('Maria Gomez')).toBeInTheDocument();
    });
  });

  it('configures PayrollNavHub highlighting PAYROLL TAX DETAIL as active view (Acceptance Criteria)', async () => {
    render(<PayrollTaxDetailView />);

    const taxTab = screen.getByTestId('nav-tab-payroll-tax-detail');
    expect(taxTab).toBeInTheDocument();
    expect(taxTab).toHaveAttribute('aria-selected', 'true');
    expect(taxTab).toHaveAttribute('data-active', 'true');
    expect(taxTab.className).toContain('font-bold');

    const underline = taxTab.querySelector('[data-testid="active-tab-underline"]');
    expect(underline).toBeInTheDocument();
    expect(underline?.className).toContain('bg-[#ae001a]');

    // Sibling tabs should not have active underline
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    expect(runsTab).toHaveAttribute('aria-selected', 'false');
    expect(runsTab.querySelector('[data-testid="active-tab-underline"]')).toBeNull();

    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab).toHaveAttribute('aria-selected', 'false');
    expect(entriesTab.querySelector('[data-testid="active-tab-underline"]')).toBeNull();
  });

  it('allows user to return to Payroll Runs or Entries immediately via NavHub navigation', async () => {
    const handleNavigate = vi.fn();
    render(<PayrollTaxDetailView onNavigate={handleNavigate} />);

    // Click PAYROLL RUNS to return immediately
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    fireEvent.click(runsTab);
    expect(handleNavigate).toHaveBeenCalledWith('payroll-runs');

    // Click PAYROLL ENTRIES to return immediately
    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    fireEvent.click(entriesTab);
    expect(handleNavigate).toHaveBeenCalledWith('payroll-entries');
  });

  it('hydrates tax details from backend API and payroll entries for payrollRunId prop', async () => {
    render(<PayrollTaxDetailView payrollRunId={10} />);

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        '/payroll-tax-details?limit=100',
        expect.objectContaining({ method: 'GET' }),
        expect.any(String),
      );
      expect(apiRequest).toHaveBeenCalledWith(
        expect.stringContaining('/payroll-entries?payroll_run_id=10'),
        expect.objectContaining({ method: 'GET' }),
        expect.any(String),
      );
    });

    expect(await screen.findByText('Alejandro Cordero')).toBeInTheDocument();
    expect(await screen.findByText('#TAX-001')).toBeInTheDocument();
  });

  it('persists soft-delete to backend via DELETE /payroll-tax-details/:id and hides row on success', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path, init) => {
      if (init?.method === 'DELETE') {
        return undefined;
      }
      if (typeof path === 'string' && path.startsWith('/payroll-tax-details')) {
        return mockTaxDetails;
      }
      return [];
    });

    render(<PayrollTaxDetailView payrollRunId={10} />);

    expect(await screen.findByTestId('tax-row-TAX-001')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('delete-tax-btn-TAX-001'));

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        '/payroll-tax-details/TAX-001',
        expect.objectContaining({ method: 'DELETE' }),
        expect.any(String),
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('tax-row-TAX-001')).not.toBeInTheDocument();
    });
  });

  it('keeps tax record visible and shows error banner if backend DELETE fails', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path, init) => {
      if (init?.method === 'DELETE') {
        throw new Error('Server rejected delete');
      }
      if (typeof path === 'string' && path.startsWith('/payroll-tax-details')) {
        return mockTaxDetails;
      }
      return [];
    });

    render(<PayrollTaxDetailView payrollRunId={10} />);

    expect(await screen.findByTestId('tax-row-TAX-001')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('delete-tax-btn-TAX-001'));

    await waitFor(() => {
      expect(screen.getByTestId('payroll-tax-detail-error-notice')).toHaveTextContent(
        'Server rejected delete',
      );
    });
    expect(screen.getByTestId('tax-row-TAX-001')).toBeInTheDocument();
  });

  it('generates payroll tax details from active Merchant Tax Rules when clicking RE-CALCULATE TAXES on empty table and updates PayrollEntry tax_total', async () => {
    const createdTaxRows: PayrollTaxDetail[] = [];

    vi.mocked(apiRequest).mockImplementation(async (path, init) => {
      const p = String(path);
      const method = init?.method ?? 'GET';

      if (p.startsWith('/payroll-tax-details') && method === 'GET') {
        return { data: createdTaxRows };
      }
      if (p.startsWith('/payroll-entries') && method === 'GET') {
        return {
          data: [
            {
              id: 501,
              payroll_run_id: 10,
              collaborator_id: 7,
              collaborator_name: 'Alejandro Cordero',
              base_pay: 1000,
              overtime_pay: 200,
              double_overtime_pay: 0,
              tips_amount: 100,
              bonuses: 0,
              deductions: 0,
              gross_total: 1300,
              tax_total: 0,
              net_total: 1300,
            },
          ],
        };
      }
      if (p.startsWith('/collaborators') && method === 'GET') {
        return { data: [{ id: 7, first_name: 'Alejandro', last_name: 'Cordero' }] };
      }
      if (p.startsWith('/merchant-tax-rule') && method === 'GET') {
        return {
          data: [
            {
              id: 1,
              name: 'Income Tax',
              taxType: 'percentage',
              rate: 0.19,
              appliesToOvertime: true,
              appliesToTips: false,
              status: 'active',
            },
          ],
        };
      }
      if (p === '/payroll-tax-details' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const created: PayrollTaxDetail = {
          id: 9001,
          ...body,
          created_at: '2026-12-06T18:00:00Z',
          deleted_at: null,
        };
        createdTaxRows.push(created);
        return { data: created };
      }
      if (p === '/payroll-entries/501' && method === 'PUT') {
        return { data: { id: 501, ...JSON.parse(String(init?.body ?? '{}')) } };
      }
      return { data: [] };
    });

    const handleNavigate = vi.fn();
    render(<PayrollTaxDetailView payrollRunId={10} onNavigate={handleNavigate} />);

    // Wait for entries hydration so RE-CALCULATE TAXES becomes enabled even with 0 tax rows
    const recalcBtn = screen.getByTestId('quick-action-recalculate-taxes');
    await waitFor(() => {
      expect(recalcBtn).not.toBeDisabled();
    });

    fireEvent.click(recalcBtn);

    // Base = base_pay (1000) + overtime_pay (200) = 1200 (tips excluded since appliesToTips=false)
    // Tax = 1200 * 0.19 = 228.00, percentage = 19, entry net_total = 1300 - 228 = 1072
    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        '/payroll-tax-details',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            payroll_entry_id: 501,
            tax_type: 'Income Tax',
            percentage: 19,
            amount: 228,
          }),
        }),
        expect.any(String),
      );
      expect(apiRequest).toHaveBeenCalledWith(
        '/payroll-entries/501',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"tax_total":228'),
        }),
        expect.any(String),
      );
    });

    // Also verify TAX RULES CONFIG navigates directly to merchant-tax-rules
    fireEvent.click(screen.getByTestId('quick-action-tax-rules-config'));
    expect(handleNavigate).toHaveBeenCalledWith('merchant-tax-rules');
  });
});


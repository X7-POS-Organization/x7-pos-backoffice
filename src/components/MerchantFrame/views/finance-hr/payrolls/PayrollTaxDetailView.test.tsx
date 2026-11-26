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

  it('hydrates tax details from backend API using payrollRunId prop', async () => {
    render(<PayrollTaxDetailView payrollRunId={10} />);

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        expect.stringContaining('/payroll-taxes?payroll_run_id=10'),
        expect.objectContaining({ method: 'GET' }),
        expect.any(String),
      );
    });

    expect(await screen.findByText('Alejandro Cordero')).toBeInTheDocument();
    expect(await screen.findByText('#TAX-001')).toBeInTheDocument();
  });
});


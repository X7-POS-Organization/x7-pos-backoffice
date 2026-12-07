import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { PayrollTaxDetailGrid } from './PayrollTaxDetailGrid';
import type { PayrollTaxDetail } from './types';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: vi.fn((res) => (Array.isArray(res) ? res : res?.data || [])),
}));

const SAMPLE_TAX_DETAILS: PayrollTaxDetail[] = [
  {
    id: 'TAX-101',
    payroll_entry_id: 'PE-1001',
    collaborator_id: 101,
    collaborator_name: 'Carlos Mendoza',
    tax_type: 'INCOME_TAX',
    tax_name: 'Federal Income Tax',
    percentage: 19,
    amount: 15000.5,
    taxable_amount: 78950,
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:00:00Z',
  },
  {
    id: 'TAX-102',
    payroll_entry_id: 'PE-1002',
    collaborator_id: 102,
    collaborator_name: 'Elena Rostova',
    tax_type: 'SOCIAL_SECURITY',
    tax_name: 'Social Security / OASDI',
    percentage: 0.062, // decimal fraction 6.2%
    amount: 310.0,
    taxable_amount: 5000,
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:15:00Z',
  },
  {
    id: 'TAX-103',
    payroll_entry_id: 'PE-1003',
    collaborator_id: 103,
    collaborator_name: 'Mateo Morales',
    tax_type: 'HEALTHCARE',
    tax_name: 'Medicare Tax',
    percentage: '1.45%',
    amount: 72.5,
    taxable_amount: 5000,
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:30:00Z',
  },
  {
    id: 'TAX-104',
    payroll_entry_id: 'PE-1004',
    collaborator_id: 104,
    collaborator_name: 'Sofia Valenzuela',
    tax_type: 'INCOME_TAX',
    tax_name: 'State Income Tax',
    percentage: 5.0,
    amount: 250.0,
    taxable_amount: 5000,
    jurisdiction: 'State',
    created_at: '2026-11-20T11:00:00Z',
    deleted_at: '2026-11-21T09:00:00Z', // Soft-deleted record
  },
];

describe('PayrollTaxDetailGrid', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders all required grid column headers and data fields', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} />);

    // Columns: id, payroll_entry_id, collaborator_name, tax_type, percentage, amount, created_at
    expect(screen.getByText('TAX ID')).toBeInTheDocument();
    expect(screen.getByText('ENTRY ID')).toBeInTheDocument();
    expect(screen.getByText('COLLABORATOR')).toBeInTheDocument();
    expect(screen.getByText('TAX TYPE')).toBeInTheDocument();
    expect(screen.getByText('PERCENTAGE')).toBeInTheDocument();
    expect(screen.getByText('AMOUNT')).toBeInTheDocument();
    expect(screen.getByText('CREATED AT')).toBeInTheDocument();
    expect(screen.getByText('ACTIONS')).toBeInTheDocument();

    // Data values bound to entity
    expect(screen.getByText('#TAX-101')).toBeInTheDocument();
    expect(screen.getByText('#PE-1001')).toBeInTheDocument();
    expect(screen.getByText('Carlos Mendoza')).toBeInTheDocument();
    expect(screen.getAllByText('2026-11-20').length).toBeGreaterThan(0);
  });

  it('conforms to layout viewport without breaking application shell frame (Acceptance Criteria 2)', () => {
    const { container } = render(
      <PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} className="custom-test-grid" />,
    );

    const gridRoot = screen.getByTestId('payroll-tax-detail-grid');
    expect(gridRoot).toBeInTheDocument();

    // Check responsive containment classes preventing application shell blowout
    expect(gridRoot.className).toContain('w-full');
    expect(gridRoot.className).toContain('max-w-full');
    expect(gridRoot.className).toContain('overflow-hidden');

    // Inner scroll wrapper
    const tableContainer = container.querySelector('.overflow-x-auto');
    expect(tableContainer).toBeInTheDocument();
    expect(tableContainer?.className).toContain('w-full');
    expect(tableContainer?.className).toContain('max-w-full');
  });

  it('displays rate formatted as percentage in percentage column (Acceptance Criteria 1)', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} />);

    // TAX-101: percentage = 19 -> 19.00%
    const rateElem1 = screen.getByTestId('tax-percentage-TAX-101');
    expect(rateElem1).toBeInTheDocument();
    expect(rateElem1).toHaveTextContent('19.00%');

    // TAX-102: percentage = 0.062 (decimal fraction) -> 6.20%
    const rateElem2 = screen.getByTestId('tax-percentage-TAX-102');
    expect(rateElem2).toBeInTheDocument();
    expect(rateElem2).toHaveTextContent('6.20%');

    // TAX-103: percentage = '1.45%' -> 1.45%
    const rateElem3 = screen.getByTestId('tax-percentage-TAX-103');
    expect(rateElem3).toBeInTheDocument();
    expect(rateElem3).toHaveTextContent('1.45%');
  });

  it('formats calculated amount with currency precision (e.g. $15,000.50)', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} />);

    // TAX-101: 15000.5 -> $15,000.50
    const amtElem1 = screen.getByTestId('tax-amount-TAX-101');
    expect(amtElem1).toHaveTextContent('$15,000.50');

    // TAX-102: 310.0 -> $310.00
    const amtElem2 = screen.getByTestId('tax-amount-TAX-102');
    expect(amtElem2).toHaveTextContent('$310.00');

    // TAX-103: 72.5 -> $72.50
    const amtElem3 = screen.getByTestId('tax-amount-TAX-103');
    expect(amtElem3).toHaveTextContent('$72.50');
  });

  it('excludes soft-deleted records (deleted_at !== null) from compliance calculations (Business Logic)', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} />);

    // TAX-104 is soft-deleted ($250.00, rate 5.00%).
    // Active records: TAX-101 ($15,000.50, 19%), TAX-102 ($310.00, 6.2%), TAX-103 ($72.50, 1.45%)
    // Total Volume = 15,000.50 + 310.00 + 72.50 = 15,383.00 (NOT including 250.00)
    const totalVolumeElem = screen.getByTestId('summary-total-tax-volume');
    expect(totalVolumeElem).toHaveTextContent('$15,383.00');

    // Average Rate = (19 + 6.2 + 1.45) / 3 = 26.65 / 3 = 8.88% (NOT including 5.00%)
    const avgRateElem = screen.getByTestId('summary-effective-average-rate');
    expect(avgRateElem).toHaveTextContent('8.88%');

    // Summary footer shows 3 active rules and 1 soft-deleted excluded
    expect(screen.getByText('3 Active Rules')).toBeInTheDocument();
    expect(screen.getByTestId('summary-excluded-deleted-count')).toHaveTextContent(
      '1 soft-deleted excluded',
    );

    // By default, soft-deleted row TAX-104 is not shown
    expect(screen.queryByTestId('tax-row-TAX-104')).not.toBeInTheDocument();
  });

  it('toggles visibility of soft-deleted records while maintaining calculation exclusion', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} />);

    const toggle = screen.getByTestId('toggle-include-deleted-taxes');
    expect(toggle).not.toBeChecked();

    // Turn on Show Soft-Deleted
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();

    // Now TAX-104 row is rendered with line-through styling
    const deletedRow = screen.getByTestId('tax-row-TAX-104');
    expect(deletedRow).toBeInTheDocument();
    expect(deletedRow.className).toContain('line-through');

    // Calculations still strictly exclude the soft-deleted record ($15,383.00 and 8.88%)
    expect(screen.getByTestId('summary-total-tax-volume')).toHaveTextContent('$15,383.00');
    expect(screen.getByTestId('summary-effective-average-rate')).toHaveTextContent('8.88%');
  });

  it('filters tax lines by selectedTaxType', () => {
    render(
      <PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} selectedTaxType="SOCIAL_SECURITY" />,
    );

    // Only Social Security (TAX-102) should be displayed
    expect(screen.getByTestId('tax-row-TAX-102')).toBeInTheDocument();
    expect(screen.queryByTestId('tax-row-TAX-101')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tax-row-TAX-103')).not.toBeInTheDocument();
  });

  it('filters tax lines by searchQuery across collaborator and tax authority', () => {
    render(<PayrollTaxDetailGrid taxDetails={SAMPLE_TAX_DETAILS} searchQuery="Mendoza" />);

    expect(screen.getByTestId('tax-row-TAX-101')).toBeInTheDocument();
    expect(screen.queryByTestId('tax-row-TAX-102')).not.toBeInTheDocument();
  });

  it('clicking a row selects it without opening the inspector, while the eye button opens and closes it', () => {
    const handleSelect = vi.fn();
    render(
      <PayrollTaxDetailGrid
        taxDetails={SAMPLE_TAX_DETAILS}
        selectedRowIds={['TAX-101']}
        onSelectTaxDetail={handleSelect}
      />,
    );

    // Click row TAX-101: selects without opening inspector
    const row = screen.getByTestId('tax-row-TAX-101');
    expect(row).toHaveAttribute('data-selected', 'true');
    fireEvent.click(row);
    expect(handleSelect).toHaveBeenCalledWith(SAMPLE_TAX_DETAILS[0]);
    expect(screen.queryByTestId('tax-inspector-drawer')).not.toBeInTheDocument();

    // Click eye button to open inspector drawer
    fireEvent.click(screen.getByTestId('inspect-tax-btn-TAX-101'));
    const drawer = screen.getByTestId('tax-inspector-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveTextContent('Record #TAX-101');
    expect(drawer).toHaveTextContent('Carlos Mendoza');
    expect(drawer).toHaveTextContent('19.00%');
    expect(drawer).toHaveTextContent('$15,000.50');

    // Close drawer
    const closeBtn = screen.getByTestId('close-tax-inspector-btn');
    fireEvent.click(closeBtn);
    expect(screen.queryByTestId('tax-inspector-drawer')).not.toBeInTheDocument();
  });

  it('hydrates tax details from API when payrollRunId is provided without dataset', async () => {
    const mockApiResponse = [SAMPLE_TAX_DETAILS[0]];
    vi.mocked(httpModule.apiRequest).mockResolvedValueOnce(mockApiResponse);

    render(<PayrollTaxDetailGrid payrollRunId="RUN-999" />);

    await waitFor(() => {
      expect(httpModule.apiRequest).toHaveBeenCalledWith(
        expect.stringContaining('/payroll-tax-details?payroll_run_id=RUN-999'),
        expect.anything(),
        expect.any(String),
      );
    });

    await waitFor(() => {
      expect(screen.getByText('#TAX-101')).toBeInTheDocument();
    });
  });

  it('handles soft-delete action and notifies onTaxDetailsChange', async () => {
    const handleChange = vi.fn();
    render(
      <PayrollTaxDetailGrid
        taxDetails={SAMPLE_TAX_DETAILS}
        onTaxDetailsChange={handleChange}
      />,
    );

    const deleteBtn = screen.getByTestId('delete-tax-btn-TAX-101');
    fireEvent.click(deleteBtn);

    expect(handleChange).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'TAX-101',
          deleted_at: expect.any(String),
        }),
      ]),
    );
  });
});

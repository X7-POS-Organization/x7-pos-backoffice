import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PayrollTaxDetailHeader } from './PayrollTaxDetailHeader';
import type { PayrollTaxLine } from './types';

const SAMPLE_TAX_LINES: PayrollTaxLine[] = [
  {
    id: 'TAX-001',
    collaborator_name: 'Carlos Mendoza',
    tax_type: 'INCOME_TAX',
    tax_name: 'Federal Income Tax',
    description: 'Federal statutory withholding',
    tax_amount: 450,
    withheld_amount: 450,
    taxable_amount: 3000,
    rate: 15,
    jurisdiction: 'Federal',
  },
  {
    id: 'TAX-002',
    collaborator_name: 'Elena Rostova',
    tax_type: 'INCOME_TAX',
    tax_name: 'State Income Tax',
    description: 'State statutory withholding',
    tax_amount: '180.00',
    withheld_amount: '180.00',
    taxable_amount: 3000,
    rate: '6%',
    jurisdiction: 'State',
  },
  {
    id: 'TAX-003',
    collaborator_name: 'Mateo Morales',
    tax_type: 'SOCIAL_SECURITY',
    tax_name: 'OASDI / Social Security',
    description: 'FICA employee contribution',
    tax_amount: 186,
    withheld_amount: 186,
    taxable_amount: 3000,
    rate: 6.2,
    jurisdiction: 'Federal',
  },
  {
    id: 'TAX-004',
    collaborator_name: 'Sofia Valenzuela',
    tax_type: 'HEALTHCARE',
    tax_name: 'Medicare / Healthcare',
    description: 'Statutory medical contribution',
    tax_amount: 43.5,
    withheld_amount: 43.5,
    taxable_amount: 3000,
    rate: 1.45,
    jurisdiction: 'Federal',
  },
];

describe('PayrollTaxDetailHeader', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the title PAYROLL TAX DETAILS & COMPLIANCE CONTROL cleanly (Acceptance Criteria)', () => {
    render(<PayrollTaxDetailHeader />);

    const header = screen.getByTestId('payroll-tax-detail-header');
    expect(header).toBeInTheDocument();

    const titleElement = screen.getByRole('heading', { level: 1 });
    expect(titleElement).toHaveTextContent('PAYROLL TAX DETAILS & COMPLIANCE CONTROL');
  });

  it('renders breadcrumb navigation properly and triggers onNavigate', () => {
    const handleNavigate = vi.fn();
    render(<PayrollTaxDetailHeader onNavigate={handleNavigate} />);

    expect(screen.getByText('Finance & HR')).toBeInTheDocument();
    expect(screen.getByText('Payroll')).toBeInTheDocument();
    expect(screen.getByText('Payroll Tax Details')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Finance & HR'));
    expect(handleNavigate).toHaveBeenCalledWith('finance-hr');

    fireEvent.click(screen.getByText('Payroll'));
    expect(handleNavigate).toHaveBeenCalledWith('payrolls');
  });

  it('renders all 3 required icons: receipt_long, percent, account_balance', () => {
    render(<PayrollTaxDetailHeader taxLines={SAMPLE_TAX_LINES} />);

    const header = screen.getByTestId('payroll-tax-detail-header');
    const headerText = header.textContent ?? '';

    // Verify icons exist
    expect(headerText).toContain('receipt_long');
    expect(headerText).toContain('percent');
    expect(headerText).toContain('account_balance');

    // Total Tax Volume card icon
    const volumeCard = screen.getByTestId('kpi-total-tax-volume');
    expect(volumeCard.textContent).toContain('account_balance');

    // Average Tax Rate card icon
    const rateCard = screen.getByTestId('kpi-average-tax-rate');
    expect(rateCard.textContent).toContain('percent');

    // Total Tax Lines card icon
    const linesCard = screen.getByTestId('kpi-total-tax-lines');
    expect(linesCard.textContent).toContain('receipt_long');
  });

  it('summarizes metrics accurately: Total Tax Volume ($), Average Tax Rate (%), Total Tax Lines Count', () => {
    render(<PayrollTaxDetailHeader taxLines={SAMPLE_TAX_LINES} />);

    // Total Tax Volume: 450 + 180 + 186 + 43.50 = 859.50
    const volumeValue = screen.getByTestId('metric-value-total-tax-volume');
    expect(volumeValue).toHaveTextContent('$859.50');

    // Average Tax Rate: (15 + 6 + 6.2 + 1.45) / 4 = 28.65 / 4 = 7.16%
    const rateValue = screen.getByTestId('metric-value-average-tax-rate');
    expect(rateValue).toHaveTextContent('7.16%');

    // Total Tax Lines Count: 4
    const linesValue = screen.getByTestId('metric-value-total-tax-lines');
    expect(linesValue).toHaveTextContent('4');
  });

  it('renders tax breakdown statistics (Income Tax, Withholding, Total Taxes Withheld)', () => {
    render(<PayrollTaxDetailHeader taxLines={SAMPLE_TAX_LINES} />);

    const breakdownStrip = screen.getByTestId('kpi-tax-breakdown-strip');
    expect(breakdownStrip).toBeInTheDocument();

    // Income tax: 450 + 180 = 630.00
    const incomeElem = screen.getByTestId('breakdown-income-tax');
    expect(incomeElem).toHaveTextContent('Income Tax:');
    expect(incomeElem).toHaveTextContent('$630.00');

    // Social Security: 186.00
    const ssElem = screen.getByTestId('breakdown-social-security');
    expect(ssElem).toHaveTextContent('Social Security:');
    expect(ssElem).toHaveTextContent('$186.00');

    // Healthcare: 43.50
    const healthElem = screen.getByTestId('breakdown-healthcare');
    expect(healthElem).toHaveTextContent('Healthcare:');
    expect(healthElem).toHaveTextContent('$43.50');

    // Total Taxes Withheld: 859.50
    const withheldElem = screen.getByTestId('breakdown-total-withheld');
    expect(withheldElem).toHaveTextContent('Total Taxes Withheld:');
    expect(withheldElem).toHaveTextContent('$859.50');
  });

  it('renders the filter bar by tax_type and handles filter selection', () => {
    const handleFilterChange = vi.fn();
    const handleFilteredLines = vi.fn();

    render(
      <PayrollTaxDetailHeader
        taxLines={SAMPLE_TAX_LINES}
        onTaxTypeFilterChange={handleFilterChange}
        onFilteredTaxLinesChange={handleFilteredLines}
      />,
    );

    const filterBar = screen.getByTestId('payroll-tax-filter-bar');
    expect(filterBar).toBeInTheDocument();

    // Check filter options
    const allBtn = screen.getByTestId('filter-tax-type-all');
    const incomeBtn = screen.getByTestId('filter-tax-type-income-tax');
    const socialBtn = screen.getByTestId('filter-tax-type-social-security');
    const healthBtn = screen.getByTestId('filter-tax-type-healthcare');

    expect(allBtn).toHaveTextContent('ALL');
    expect(allBtn).toHaveTextContent('4');

    expect(incomeBtn).toHaveTextContent('INCOME TAX');
    expect(incomeBtn).toHaveTextContent('2');

    expect(socialBtn).toHaveTextContent('SOCIAL SECURITY');
    expect(socialBtn).toHaveTextContent('1');

    expect(healthBtn).toHaveTextContent('HEALTHCARE');
    expect(healthBtn).toHaveTextContent('1');

    // Click INCOME TAX filter
    fireEvent.click(incomeBtn);
    expect(handleFilterChange).toHaveBeenCalledWith('INCOME_TAX');

    // Filtered callback should receive only the 2 income tax lines
    expect(handleFilteredLines).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'TAX-001' }),
        expect.objectContaining({ id: 'TAX-002' }),
      ]),
    );
  });

  it('filters tax lines by search query across collaborator name and jurisdiction', () => {
    const handleFilteredLines = vi.fn();
    const handleSearchChange = vi.fn();

    render(
      <PayrollTaxDetailHeader
        taxLines={SAMPLE_TAX_LINES}
        onSearchChange={handleSearchChange}
        onFilteredTaxLinesChange={handleFilteredLines}
      />,
    );

    const searchInput = screen.getByTestId('tax-search-input');
    fireEvent.change(searchInput, { target: { value: 'Mendoza' } });

    expect(handleSearchChange).toHaveBeenCalledWith('Mendoza');
    expect(handleFilteredLines).toHaveBeenCalledWith([
      expect.objectContaining({ collaborator_name: 'Carlos Mendoza' }),
    ]);

    // Clear search button
    const clearBtn = screen.getByTestId('clear-tax-search-btn');
    fireEvent.click(clearBtn);
    expect(handleSearchChange).toHaveBeenCalledWith('');
  });

  it('supports controlled tax type and search props', () => {
    render(
      <PayrollTaxDetailHeader
        taxLines={SAMPLE_TAX_LINES}
        selectedTaxType="SOCIAL_SECURITY"
        searchQuery="Mateo"
      />,
    );

    const socialBtn = screen.getByTestId('filter-tax-type-social-security');
    expect(socialBtn).toHaveAttribute('aria-pressed', 'true');

    const searchInput = screen.getByTestId('tax-search-input');
    expect(searchInput).toHaveValue('Mateo');
  });

  it('supports metrics override via metrics prop', () => {
    render(
      <PayrollTaxDetailHeader
        metrics={{
          totalTaxVolume: 15000,
          averageTaxRate: 18.5,
          totalTaxLinesCount: 50,
          totalWithheld: 15000,
        }}
      />,
    );

    expect(screen.getByTestId('metric-value-total-tax-volume')).toHaveTextContent('$15,000.00');
    expect(screen.getByTestId('metric-value-average-tax-rate')).toHaveTextContent('18.50%');
    expect(screen.getByTestId('metric-value-total-tax-lines')).toHaveTextContent('50');
  });

  it('renders loading indicators when isLoading is true', () => {
    render(<PayrollTaxDetailHeader isLoading={true} taxLines={SAMPLE_TAX_LINES} />);

    expect(screen.getByTestId('metric-value-total-tax-volume')).toHaveTextContent('Loading…');
    expect(screen.getByTestId('metric-value-average-tax-rate')).toHaveTextContent('Loading…');
    expect(screen.getByTestId('metric-value-total-tax-lines')).toHaveTextContent('Loading…');
  });

  it('scopes metric cards to filter when scopeMetricsToFilter is true', () => {
    render(
      <PayrollTaxDetailHeader
        taxLines={SAMPLE_TAX_LINES}
        selectedTaxType="SOCIAL_SECURITY"
        scopeMetricsToFilter={true}
      />,
    );

    // Only Social Security line: 186.00, rate 6.2%, 1 line
    expect(screen.getByTestId('metric-value-total-tax-volume')).toHaveTextContent('$186.00');
    expect(screen.getByTestId('metric-value-average-tax-rate')).toHaveTextContent('6.20%');
    expect(screen.getByTestId('metric-value-total-tax-lines')).toHaveTextContent('1');
  });
});


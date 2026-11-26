import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PayrollTaxDetailQuickLaunch } from './PayrollTaxDetailQuickLaunch';
import type { PayrollTaxDetail } from './types';

const SAMPLE_TAX_DETAILS: PayrollTaxDetail[] = [
  {
    id: 'TAX-001',
    payroll_entry_id: 'PE-1001',
    collaborator_id: 101,
    collaborator_name: 'Carlos Mendoza',
    tax_type: 'INCOME_TAX',
    tax_name: 'Federal Income Tax',
    percentage: 15,
    taxable_amount: 2000,
    amount: 300, // 2000 * 0.15 = 300
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:00:00Z',
  },
  {
    id: 'TAX-002',
    payroll_entry_id: 'PE-1001',
    collaborator_id: 101,
    collaborator_name: 'Carlos Mendoza',
    tax_type: 'SOCIAL_SECURITY',
    tax_name: 'FICA OASDI',
    percentage: 6.2,
    taxable_amount: 2000,
    amount: 124, // 2000 * 0.062 = 124
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:00:00Z',
  },
  {
    id: 'TAX-003',
    payroll_entry_id: 'PE-1002',
    collaborator_id: 102,
    collaborator_name: 'Elena Rostova',
    tax_type: 'HEALTHCARE',
    tax_name: 'Medicare',
    percentage: 1.45,
    taxable_amount: 3000,
    amount: 43.5, // 3000 * 0.0145 = 43.5
    jurisdiction: 'Federal',
    created_at: '2026-11-20T10:00:00Z',
  },
];

describe('PayrollTaxDetailQuickLaunch', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders cleanly mounted above NavHub (Acceptance Criteria)', () => {
    render(<PayrollTaxDetailQuickLaunch isPersistent={true} />);

    const bar = screen.getByTestId('payroll-tax-detail-quick-launch');
    expect(bar).toBeInTheDocument();

    // Check sticky positioning classes that mount toolbar cleanly above bottom NavHub (height ~46-50px)
    expect(bar.className).toContain('sticky');
    expect(bar.className).toContain('bottom-12');
    expect(bar.className).toContain('sm:bottom-[46px]');
    expect(bar.className).toContain('z-30');
  });

  it('renders all 4 primary action buttons with required icons and text', () => {
    render(<PayrollTaxDetailQuickLaunch taxDetails={SAMPLE_TAX_DETAILS} />);

    // 1. [ RE-CALCULATE TAXES ] with icon 'rule'
    const recalcBtn = screen.getByTestId('quick-action-recalculate-taxes');
    expect(recalcBtn).toBeInTheDocument();
    expect(recalcBtn).toHaveTextContent('RE-CALCULATE TAXES');
    expect(recalcBtn.textContent).toContain('rule');

    // 2. [ EXPORT TAX FILING REPORT ] with icon 'file_download'
    const exportBtn = screen.getByTestId('quick-action-export-tax-filing');
    expect(exportBtn).toBeInTheDocument();
    expect(exportBtn).toHaveTextContent('EXPORT TAX FILING REPORT');
    expect(exportBtn.textContent).toContain('file_download');

    // 3. [ VERIFY COMPLIANCE ] with icon 'verified'
    const verifyBtn = screen.getByTestId('quick-action-verify-compliance');
    expect(verifyBtn).toBeInTheDocument();
    expect(verifyBtn).toHaveTextContent('VERIFY COMPLIANCE');
    expect(verifyBtn.textContent).toContain('verified');

    // 4. [ TAX RULES CONFIG ] with icon 'settings'
    const configBtn = screen.getByTestId('quick-action-tax-rules-config');
    expect(configBtn).toBeInTheDocument();
    expect(configBtn).toHaveTextContent('TAX RULES CONFIG');
    expect(configBtn.textContent).toContain('settings');
  });

  it('[ RE-CALCULATE TAXES ] recalculates tax withholdings and fires callbacks', () => {
    const handleRecalculate = vi.fn();
    const handleTaxDetailsChange = vi.fn();

    // Modify sample data to have slightly out-of-sync amount
    const outdatedTaxes: PayrollTaxDetail[] = [
      {
        ...SAMPLE_TAX_DETAILS[0],
        amount: 250, // outdated (should be 2000 * 0.15 = 300)
      },
    ];

    render(
      <PayrollTaxDetailQuickLaunch
        taxDetails={outdatedTaxes}
        onRecalculateTaxes={handleRecalculate}
        onTaxDetailsChange={handleTaxDetailsChange}
      />,
    );

    const recalcBtn = screen.getByTestId('quick-action-recalculate-taxes');
    fireEvent.click(recalcBtn);

    expect(handleRecalculate).toHaveBeenCalledTimes(1);
    expect(handleTaxDetailsChange).toHaveBeenCalledTimes(1);

    const updated = handleRecalculate.mock.calls[0][0];
    expect(updated[0].amount).toBe(300);

    const feedback = screen.getByTestId('tax-feedback-msg');
    expect(feedback).toHaveTextContent('Recalculated statutory tax withholdings');
  });

  it('[ EXPORT TAX FILING REPORT ] generates CSV report and triggers callback', () => {
    const handleExport = vi.fn();

    render(
      <PayrollTaxDetailQuickLaunch
        taxDetails={SAMPLE_TAX_DETAILS}
        onExportTaxFilingReport={handleExport}
      />,
    );

    const exportBtn = screen.getByTestId('quick-action-export-tax-filing');
    fireEvent.click(exportBtn);

    expect(handleExport).toHaveBeenCalledTimes(1);
    const csvContent = handleExport.mock.calls[0][0];

    // CSV header inspection
    expect(csvContent).toContain('TAX_ID');
    expect(csvContent).toContain('PAYROLL_ENTRY_ID');
    expect(csvContent).toContain('COLLABORATOR');
    expect(csvContent).toContain('TAX_TYPE');
    expect(csvContent).toContain('RATE_PERCENT');
    expect(csvContent).toContain('AMOUNT');

    // Data row inspection
    expect(csvContent).toContain('TAX-001');
    expect(csvContent).toContain('Carlos Mendoza');
    expect(csvContent).toContain('INCOME_TAX');

    const feedback = screen.getByTestId('tax-feedback-msg');
    expect(feedback).toHaveTextContent('Exported tax filing report with 3 tax records');
  });

  it('[ VERIFY COMPLIANCE ] performs fiscal verification audit across tax rules', () => {
    const handleVerify = vi.fn();

    render(
      <PayrollTaxDetailQuickLaunch
        taxDetails={SAMPLE_TAX_DETAILS}
        onVerifyCompliance={handleVerify}
      />,
    );

    const verifyBtn = screen.getByTestId('quick-action-verify-compliance');
    fireEvent.click(verifyBtn);

    expect(handleVerify).toHaveBeenCalledTimes(1);
    const result = handleVerify.mock.calls[0][0];

    expect(result.compliant).toBe(true);
    expect(result.compliantCount).toBe(3);
    expect(result.totalCount).toBe(3);

    const feedback = screen.getByTestId('tax-feedback-msg');
    expect(feedback).toHaveTextContent('Fiscal compliance verified: all 3 tax rules are compliant.');
  });

  it('[ TAX RULES CONFIG ] triggers configuration callback', () => {
    const handleConfig = vi.fn();

    render(
      <PayrollTaxDetailQuickLaunch
        taxDetails={SAMPLE_TAX_DETAILS}
        onTaxRulesConfig={handleConfig}
      />,
    );

    const configBtn = screen.getByTestId('quick-action-tax-rules-config');
    fireEvent.click(configBtn);

    expect(handleConfig).toHaveBeenCalledTimes(1);
    const feedback = screen.getByTestId('tax-feedback-msg');
    expect(feedback).toHaveTextContent('Opened statutory tax rules configuration.');
  });

  it('updates scope badge when row selection is active', () => {
    const { rerender } = render(
      <PayrollTaxDetailQuickLaunch taxDetails={SAMPLE_TAX_DETAILS} selectedRowIds={[]} />,
    );

    const badge = screen.getByTestId('tax-quick-launch-scope-badge');
    expect(badge).toHaveTextContent('3 Tax Records');

    // Select 2 items
    rerender(
      <PayrollTaxDetailQuickLaunch
        taxDetails={SAMPLE_TAX_DETAILS}
        selectedRowIds={['TAX-001', 'TAX-002']}
      />,
    );
    expect(badge).toHaveTextContent('2 Selected');
  });

  it('disables buttons appropriately when loading or when dataset is empty', () => {
    render(<PayrollTaxDetailQuickLaunch taxDetails={[]} isLoading={false} />);

    expect(screen.getByTestId('quick-action-recalculate-taxes')).toBeDisabled();
    expect(screen.getByTestId('quick-action-export-tax-filing')).toBeDisabled();
    expect(screen.getByTestId('quick-action-verify-compliance')).toBeDisabled();

    // Tax rules config remains clickable
    expect(screen.getByTestId('quick-action-tax-rules-config')).not.toBeDisabled();
  });
});


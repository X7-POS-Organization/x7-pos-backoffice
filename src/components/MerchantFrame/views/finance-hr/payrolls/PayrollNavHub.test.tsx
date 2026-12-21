import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PayrollNavHub } from './PayrollNavHub';
import { DEFAULT_PAYROLL_NAV_ITEMS } from './payroll-entries-helpers';

describe('PayrollNavHub', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the persistent navigation hub with proper accessibility attributes', () => {
    render(<PayrollNavHub />);

    const nav = screen.getByRole('navigation', { name: /payroll navigation hub/i });
    expect(nav).toBeInTheDocument();
    expect(nav).toHaveAttribute('data-testid', 'payroll-nav-hub');
    expect(nav.className).toContain('fixed');
    expect(nav.className).toContain('bottom-0');
    expect(nav.className).toContain('border-[#ae001a]');
  });

  it('renders all 4 required navigation tabs with exact labels', () => {
    render(<PayrollNavHub />);

    expect(screen.getByRole('tab', { name: /payroll runs/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /payroll entries/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /payroll adjustments/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /payroll tax detail/i })).toBeInTheDocument();
  });

  it('renders the required Material Symbols icons for each tab', () => {
    render(<PayrollNavHub />);

    // view_list for PAYROLL RUNS
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    expect(runsTab.textContent).toContain('view_list');

    // payments for PAYROLL ENTRIES
    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab.textContent).toContain('payments');

    // tune for PAYROLL ADJUSTMENTS
    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    expect(adjustmentsTab.textContent).toContain('tune');

    // receipt_long for PAYROLL TAX DETAIL
    const taxTab = screen.getByTestId('nav-tab-payroll-tax-detail');
    expect(taxTab.textContent).toContain('receipt_long');
  });

  it('highlights PAYROLL ENTRIES as active by default with bold styling and underline indicator', () => {
    render(<PayrollNavHub />);

    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab).toHaveAttribute('aria-selected', 'true');
    expect(entriesTab).toHaveAttribute('aria-current', 'page');
    expect(entriesTab).toHaveAttribute('data-active', 'true');
    expect(entriesTab.className).toContain('font-bold');

    // Check underline indicator is rendered inside the active tab
    const underline = entriesTab.querySelector('[data-testid="active-tab-underline"]');
    expect(underline).toBeInTheDocument();
    expect(underline?.className).toContain('bg-[#ae001a]');

    // Other tabs should not have the underline indicator
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    expect(runsTab).toHaveAttribute('aria-selected', 'false');
    expect(runsTab.querySelector('[data-testid="active-tab-underline"]')).toBeNull();
  });

  it('correctly reflects current route /finance-hr/payrolls/entries', () => {
    render(<PayrollNavHub currentRoute="/finance-hr/payrolls/entries" />);

    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab).toHaveAttribute('aria-selected', 'true');
    expect(entriesTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

    const indicator = screen.getByTestId('payroll-nav-route-indicator');
    expect(indicator).toHaveTextContent('/finance-hr/payrolls/entries');
  });

  it('correctly reflects route /finance-hr/payrolls/runs', () => {
    render(<PayrollNavHub currentRoute="/finance-hr/payrolls/runs" />);

    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    expect(runsTab).toHaveAttribute('aria-selected', 'true');
    expect(runsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab).toHaveAttribute('aria-selected', 'false');
  });

  it('correctly reflects route /finance-hr/payrolls/adjustments and applies active styling', () => {
    render(<PayrollNavHub currentRoute="/finance-hr/payrolls/adjustments" />);

    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    expect(adjustmentsTab).toHaveAttribute('aria-selected', 'true');
    expect(adjustmentsTab).toHaveAttribute('aria-current', 'page');
    expect(adjustmentsTab).toHaveAttribute('data-active', 'true');
    expect(adjustmentsTab.className).toContain('font-bold');
    expect(adjustmentsTab.className).toContain('text-white');

    // Corporate red underline indicator
    const underline = adjustmentsTab.querySelector('[data-testid="active-tab-underline"]');
    expect(underline).toBeInTheDocument();
    expect(underline?.className).toContain('bg-[#ae001a]');

    // Corporate red icon accent
    const icon = adjustmentsTab.querySelector('.material-symbols-outlined');
    expect(icon?.className).toContain('text-[#ae001a]');

    // Other tabs should be inactive
    expect(screen.getByTestId('nav-tab-payroll-runs')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');
  });

  it('highlights PAYROLL ADJUSTMENTS with active styling when activeTab is payroll-adjustments', () => {
    render(<PayrollNavHub activeTab="payroll-adjustments" />);

    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    expect(adjustmentsTab).toHaveAttribute('aria-selected', 'true');
    expect(adjustmentsTab).toHaveAttribute('data-active', 'true');
    expect(adjustmentsTab.className).toContain('font-bold');
    expect(adjustmentsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();
  });

  it('normalizes shorthand activeTab or route containing adjustments', () => {
    render(<PayrollNavHub activeTab="adjustments" currentRoute="/dashboard/payroll-adjustments" />);

    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    expect(adjustmentsTab).toHaveAttribute('aria-selected', 'true');
    expect(adjustmentsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();
  });

  it('correctly reflects route /finance-hr/payrolls/tax-detail', () => {
    render(<PayrollNavHub currentRoute="/finance-hr/payrolls/tax-detail" />);

    const taxTab = screen.getByTestId('nav-tab-payroll-tax-detail');
    expect(taxTab).toHaveAttribute('aria-selected', 'true');
    expect(taxTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();
  });

  it('highlights PAYROLL TAX DETAIL as active view with corporate red styling (Acceptance Criteria)', () => {
    render(<PayrollNavHub activeTab="payroll-tax-detail" />);

    const taxTab = screen.getByTestId('nav-tab-payroll-tax-detail');
    expect(taxTab).toHaveAttribute('aria-selected', 'true');
    expect(taxTab).toHaveAttribute('aria-current', 'page');
    expect(taxTab).toHaveAttribute('data-active', 'true');
    expect(taxTab.className).toContain('font-bold');
    expect(taxTab.className).toContain('text-white');

    // Corporate red underline indicator
    const underline = taxTab.querySelector('[data-testid="active-tab-underline"]');
    expect(underline).toBeInTheDocument();
    expect(underline?.className).toContain('bg-[#ae001a]');

    // Corporate red icon accent
    const icon = taxTab.querySelector('.material-symbols-outlined');
    expect(icon?.className).toContain('text-[#ae001a]');

    // Sibling tabs are not active
    expect(screen.getByTestId('nav-tab-payroll-runs')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
  });

  it('normalizes shorthand activeTab "tax-detail" or "tax"', () => {
    const { rerender } = render(<PayrollNavHub activeTab="tax-detail" />);
    const taxTab = screen.getByTestId('nav-tab-payroll-tax-detail');
    expect(taxTab).toHaveAttribute('aria-selected', 'true');

    rerender(<PayrollNavHub activeTab="tax" />);
    expect(taxTab).toHaveAttribute('aria-selected', 'true');
  });

  it('allows user to return to Payroll Runs or Entries immediately from Tax Detail view', () => {
    const handleNavigate = vi.fn();
    render(<PayrollNavHub activeTab="payroll-tax-detail" onNavigate={handleNavigate} />);

    // Return to Payroll Runs immediately
    const runsTab = screen.getByTestId('nav-tab-payroll-runs');
    fireEvent.click(runsTab);
    expect(handleNavigate).toHaveBeenCalledWith('payroll-runs', '/finance-hr/payrolls/runs');

    // Return to Payroll Entries immediately
    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    fireEvent.click(entriesTab);
    expect(handleNavigate).toHaveBeenCalledWith('payroll-entries', '/finance-hr/payrolls/entries');
  });

  it('allows explicit activeTab to override currentRoute', () => {
    render(
      <PayrollNavHub
        currentRoute="/finance-hr/payrolls/entries"
        activeTab="payroll-adjustments"
      />,
    );

    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    expect(adjustmentsTab).toHaveAttribute('aria-selected', 'true');

    const entriesTab = screen.getByTestId('nav-tab-payroll-entries');
    expect(entriesTab).toHaveAttribute('aria-selected', 'false');
  });

  it('triggers onNavigate and onTabChange when clicking sister tabs without page reload', () => {
    const handleNavigate = vi.fn();
    const handleTabChange = vi.fn();

    render(
      <PayrollNavHub
        onNavigate={handleNavigate}
        onTabChange={handleTabChange}
      />,
    );

    const adjustmentsTab = screen.getByTestId('nav-tab-payroll-adjustments');
    fireEvent.click(adjustmentsTab);

    expect(handleNavigate).toHaveBeenCalledTimes(1);
    expect(handleNavigate).toHaveBeenCalledWith(
      'payroll-adjustments',
      '/finance-hr/payrolls/adjustments',
    );

    expect(handleTabChange).toHaveBeenCalledTimes(1);
    expect(handleTabChange).toHaveBeenCalledWith('payroll-adjustments');
  });

  it('triggers onNavigate with correct path when clicking PAYROLL RUNS', () => {
    const handleNavigate = vi.fn();

    render(<PayrollNavHub onNavigate={handleNavigate} />);

    fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));

    expect(handleNavigate).toHaveBeenCalledWith(
      'payroll-runs',
      '/finance-hr/payrolls/runs',
    );
  });

  it('triggers onNavigate with correct path when clicking PAYROLL TAX DETAIL', () => {
    const handleNavigate = vi.fn();

    render(<PayrollNavHub onNavigate={handleNavigate} />);

    fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));

    expect(handleNavigate).toHaveBeenCalledWith(
      'payroll-tax-detail',
      '/finance-hr/payrolls/tax-detail',
    );
  });

  it('renders and invokes back button when onBack is supplied', () => {
    const handleBack = vi.fn();

    render(
      <PayrollNavHub
        onBack={handleBack}
        backLabel="Back to Main Hub"
      />,
    );

    const backBtn = screen.getByTestId('payroll-nav-back-btn');
    expect(backBtn).toBeInTheDocument();
    expect(backBtn).toHaveAttribute('aria-label', 'Back to Main Hub');

    fireEvent.click(backBtn);
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('supports relative positioning when isPersistent is false', () => {
    render(<PayrollNavHub isPersistent={false} />);

    const nav = screen.getByTestId('payroll-nav-hub');
    expect(nav.className).toContain('relative');
    expect(nav.className).not.toContain('fixed');
  });

  it('supports custom className and custom title', () => {
    render(
      <PayrollNavHub
        title="EXECUTIVE PAYROLL"
        className="custom-nav-hub-class"
      />,
    );

    const nav = screen.getByTestId('payroll-nav-hub');
    expect(nav.className).toContain('custom-nav-hub-class');
    expect(screen.getByText('EXECUTIVE PAYROLL')).toBeInTheDocument();
  });

  it('supports custom items array', () => {
    const customItems = [
      ...DEFAULT_PAYROLL_NAV_ITEMS.slice(0, 2),
    ];

    render(<PayrollNavHub items={customItems} />);

    expect(screen.getByTestId('nav-tab-payroll-runs')).toBeInTheDocument();
    expect(screen.getByTestId('nav-tab-payroll-entries')).toBeInTheDocument();
    expect(screen.queryByTestId('nav-tab-payroll-adjustments')).toBeNull();
  });

  // ── Acceptance Criteria: Highlights PAYROLL RUNS tab as active route state ─
  describe('Acceptance Criteria: Highlights PAYROLL RUNS tab as active route state', () => {
    it('highlights PAYROLL RUNS tab as active when activeTab is payroll-runs', () => {
      render(<PayrollNavHub activeTab="payroll-runs" />);

      const runsTab = screen.getByTestId('nav-tab-payroll-runs');
      expect(runsTab).toHaveAttribute('aria-selected', 'true');
      expect(runsTab).toHaveAttribute('aria-current', 'page');
      expect(runsTab).toHaveAttribute('data-active', 'true');
      expect(runsTab.className).toContain('font-bold');
      expect(runsTab.className).toContain('text-white');

      // Corporate red underline indicator
      const underline = runsTab.querySelector('[data-testid="active-tab-underline"]');
      expect(underline).toBeInTheDocument();
      expect(underline?.className).toContain('bg-[#ae001a]');

      // Material Symbol view_list icon colored in corporate red
      const icon = runsTab.querySelector('.material-symbols-outlined');
      expect(icon?.textContent).toContain('view_list');
      expect(icon?.className).toContain('text-[#ae001a]');

      // Sibling tabs are inactive
      expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');
    });

    it('highlights PAYROLL RUNS tab as active when currentRoute is /finance-hr/payrolls/runs', () => {
      render(<PayrollNavHub currentRoute="/finance-hr/payrolls/runs" />);

      const runsTab = screen.getByTestId('nav-tab-payroll-runs');
      expect(runsTab).toHaveAttribute('aria-selected', 'true');
      expect(runsTab).toHaveAttribute('aria-current', 'page');
      expect(runsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

      const routeIndicator = screen.getByTestId('payroll-nav-route-indicator');
      expect(routeIndicator).toHaveTextContent('/finance-hr/payrolls/runs');
    });

    it('normalizes shorthand activeTab "runs" or route with query params', () => {
      const { rerender } = render(<PayrollNavHub activeTab="runs" />);
      const runsTab = screen.getByTestId('nav-tab-payroll-runs');
      expect(runsTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub currentRoute="/finance-hr/payrolls/runs?companyId=10" />);
      expect(runsTab).toHaveAttribute('aria-selected', 'true');
    });

    it('navigates seamlessly across all payroll sub-modules from Payroll Runs tab', () => {
      const handleNavigate = vi.fn();
      const handleTabChange = vi.fn();

      render(
        <PayrollNavHub
          activeTab="payroll-runs"
          currentRoute="/finance-hr/payrolls/runs"
          onNavigate={handleNavigate}
          onTabChange={handleTabChange}
        />,
      );

      // Click Entries
      fireEvent.click(screen.getByTestId('nav-tab-payroll-entries'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-entries', '/finance-hr/payrolls/entries');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-entries');

      // Click Adjustments
      fireEvent.click(screen.getByTestId('nav-tab-payroll-adjustments'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-adjustments', '/finance-hr/payrolls/adjustments');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-adjustments');

      // Click Tax Detail
      fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-tax-detail', '/finance-hr/payrolls/tax-detail');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-tax-detail');
    });
  });

  // ── Acceptance Criteria: Highlights TIME ENTRIES SYNC correctly ───────────
  describe('Acceptance Criteria: Highlights TIME ENTRIES SYNC correctly', () => {
    it('highlights TIME ENTRIES SYNC tab as active when activeTab is payroll-time-sync', () => {
      render(<PayrollNavHub activeTab="payroll-time-sync" />);

      const timeSyncTab = screen.getByTestId('nav-tab-payroll-time-sync');
      expect(timeSyncTab).toBeInTheDocument();
      expect(timeSyncTab).toHaveTextContent('TIME ENTRIES SYNC');
      expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');
      expect(timeSyncTab).toHaveAttribute('aria-current', 'page');
      expect(timeSyncTab).toHaveAttribute('data-active', 'true');
      expect(timeSyncTab.className).toContain('font-bold');
      expect(timeSyncTab.className).toContain('text-white');

      // Corporate red underline indicator
      const underline = timeSyncTab.querySelector('[data-testid="active-tab-underline"]');
      expect(underline).toBeInTheDocument();
      expect(underline?.className).toContain('bg-[#ae001a]');

      // Material Symbol schedule icon colored in corporate red
      const icon = timeSyncTab.querySelector('.material-symbols-outlined');
      expect(icon?.textContent).toContain('schedule');
      expect(icon?.className).toContain('text-[#ae001a]');

      // Sibling tabs are inactive
      expect(screen.getByTestId('nav-tab-payroll-runs')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');
    });

    it('highlights TIME ENTRIES SYNC tab as active when currentRoute is /finance-hr/payrolls/time-sync', () => {
      render(<PayrollNavHub currentRoute="/finance-hr/payrolls/time-sync" />);

      const timeSyncTab = screen.getByTestId('nav-tab-payroll-time-sync');
      expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');
      expect(timeSyncTab).toHaveAttribute('aria-current', 'page');
      expect(timeSyncTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

      const routeIndicator = screen.getByTestId('payroll-nav-route-indicator');
      expect(routeIndicator).toHaveTextContent('/finance-hr/payrolls/time-sync');
    });

    it('normalizes shorthand activeTab "time-sync" or "time" or "time-entries"', () => {
      const { rerender } = render(<PayrollNavHub activeTab="time-sync" />);
      const timeSyncTab = screen.getByTestId('nav-tab-payroll-time-sync');
      expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="time" />);
      expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="time-entries" />);
      expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');
    });

    it('allows seamless jumping between Time Sync, Payroll Entries, and Payroll Runs', () => {
      const handleNavigate = vi.fn();
      const handleTabChange = vi.fn();

      render(
        <PayrollNavHub
          activeTab="payroll-time-sync"
          currentRoute="/finance-hr/payrolls/time-sync"
          onNavigate={handleNavigate}
          onTabChange={handleTabChange}
        />,
      );

      // Jump to Payroll Entries
      fireEvent.click(screen.getByTestId('nav-tab-payroll-entries'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-entries', '/finance-hr/payrolls/entries');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-entries');

      // Jump to Payroll Runs
      fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-runs', '/finance-hr/payrolls/runs');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-runs');

      // Jump to Time Sync
      fireEvent.click(screen.getByTestId('nav-tab-payroll-time-sync'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-time-sync', '/finance-hr/payrolls/time-sync');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-time-sync');
    });
  });

  // ── Acceptance Criteria: Highlights TIPS INTEGRATION correctly ─────────────
  describe('Acceptance Criteria: NavHub Active State Highlighting on Tips Integration Screen', () => {
    it('highlights TIPS INTEGRATION tab as active when activeTab is payroll-tips', () => {
      render(<PayrollNavHub activeTab="payroll-tips" />);

      const tipsTab = screen.getByTestId('nav-tab-payroll-tips');
      expect(tipsTab).toBeInTheDocument();
      expect(tipsTab).toHaveTextContent('TIPS INTEGRATION');
      expect(tipsTab).toHaveAttribute('aria-selected', 'true');
      expect(tipsTab).toHaveAttribute('aria-current', 'page');
      expect(tipsTab).toHaveAttribute('data-active', 'true');
      expect(tipsTab.className).toContain('font-bold');
      expect(tipsTab.className).toContain('text-white');

      // Corporate red underline indicator
      const underline = tipsTab.querySelector('[data-testid="active-tab-underline"]');
      expect(underline).toBeInTheDocument();
      expect(underline?.className).toContain('bg-[#ae001a]');

      // Material Symbol card_giftcard icon colored in corporate red
      const icon = tipsTab.querySelector('.material-symbols-outlined');
      expect(icon?.textContent).toContain('card_giftcard');
      expect(icon?.className).toContain('text-[#ae001a]');

      // Sibling tabs are inactive
      expect(screen.getByTestId('nav-tab-payroll-runs')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-time-sync')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');
    });

    it('highlights TIPS INTEGRATION tab as active when currentRoute is /finance-hr/payrolls/tips', () => {
      render(<PayrollNavHub currentRoute="/finance-hr/payrolls/tips" />);

      const tipsTab = screen.getByTestId('nav-tab-payroll-tips');
      expect(tipsTab).toHaveAttribute('aria-selected', 'true');
      expect(tipsTab).toHaveAttribute('aria-current', 'page');
      expect(tipsTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

      const routeIndicator = screen.getByTestId('payroll-nav-route-indicator');
      expect(routeIndicator).toHaveTextContent('/finance-hr/payrolls/tips');
    });

    it('normalizes shorthand activeTab "tips", "tip-pool", and "tips-integration"', () => {
      const { rerender } = render(<PayrollNavHub activeTab="tips" />);
      const tipsTab = screen.getByTestId('nav-tab-payroll-tips');
      expect(tipsTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="tip-pool" />);
      expect(tipsTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="tips-integration" />);
      expect(tipsTab).toHaveAttribute('aria-selected', 'true');
    });

    it('switches smoothly from Tips Integration back to Payroll Runs and Tax Detail without friction', () => {
      const handleNavigate = vi.fn();
      const handleTabChange = vi.fn();

      render(
        <PayrollNavHub
          activeTab="payroll-tips"
          currentRoute="/finance-hr/payrolls/tips"
          onNavigate={handleNavigate}
          onTabChange={handleTabChange}
        />,
      );

      // Switch back to Payroll Runs
      fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-runs', '/finance-hr/payrolls/runs');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-runs');

      // Switch to Payroll Tax Detail
      fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));
      expect(handleNavigate).toHaveBeenCalledWith(
        'payroll-tax-detail',
        '/finance-hr/payrolls/tax-detail',
      );
      expect(handleTabChange).toHaveBeenCalledWith('payroll-tax-detail');
    });
  });

  // ── Acceptance Criteria: Highlights BANK DISBURSEMENTS active state ────────
  describe('Acceptance Criteria: NavHub Active State Highlighting on Disbursements Dashboard', () => {
    it('highlights BANK DISBURSEMENTS tab as active when activeTab is payroll-disbursements', () => {
      render(<PayrollNavHub activeTab="payroll-disbursements" />);

      const disbTab = screen.getByTestId('nav-tab-payroll-disbursements');
      expect(disbTab).toBeInTheDocument();
      expect(disbTab).toHaveTextContent('BANK DISBURSEMENTS');
      expect(disbTab).toHaveAttribute('aria-selected', 'true');
      expect(disbTab).toHaveAttribute('aria-current', 'page');
      expect(disbTab).toHaveAttribute('data-active', 'true');
      expect(disbTab.className).toContain('font-bold');
      expect(disbTab.className).toContain('text-white');

      // Corporate red underline indicator
      const underline = disbTab.querySelector('[data-testid="active-tab-underline"]');
      expect(underline).toBeInTheDocument();
      expect(underline?.className).toContain('bg-[#ae001a]');

      // Material Symbol account_balance icon colored in corporate red
      const icon = disbTab.querySelector('.material-symbols-outlined');
      expect(icon?.textContent).toContain('account_balance');
      expect(icon?.className).toContain('text-[#ae001a]');

      // Sibling tabs are inactive
      expect(screen.getByTestId('nav-tab-payroll-runs')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-entries')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-time-sync')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-tips')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-adjustments')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('nav-tab-payroll-tax-detail')).toHaveAttribute('aria-selected', 'false');
    });

    it('highlights BANK DISBURSEMENTS tab as active when currentRoute is /finance-hr/payrolls/disbursements', () => {
      render(<PayrollNavHub currentRoute="/finance-hr/payrolls/disbursements" />);

      const disbTab = screen.getByTestId('nav-tab-payroll-disbursements');
      expect(disbTab).toHaveAttribute('aria-selected', 'true');
      expect(disbTab).toHaveAttribute('aria-current', 'page');
      expect(disbTab.querySelector('[data-testid="active-tab-underline"]')).toBeInTheDocument();

      const routeIndicator = screen.getByTestId('payroll-nav-route-indicator');
      expect(routeIndicator).toHaveTextContent('/finance-hr/payrolls/disbursements');
    });

    it('normalizes shorthand activeTab "disbursements", "bank-disbursements", and "ach"', () => {
      const { rerender } = render(<PayrollNavHub activeTab="disbursements" />);
      const disbTab = screen.getByTestId('nav-tab-payroll-disbursements');
      expect(disbTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="bank-disbursements" />);
      expect(disbTab).toHaveAttribute('aria-selected', 'true');

      rerender(<PayrollNavHub activeTab="ach" />);
      expect(disbTab).toHaveAttribute('aria-selected', 'true');
    });

    it('lets user return instantly to Payroll Runs or Tax Details from Disbursements view', () => {
      const handleNavigate = vi.fn();
      const handleTabChange = vi.fn();

      render(
        <PayrollNavHub
          activeTab="payroll-disbursements"
          currentRoute="/finance-hr/payrolls/disbursements"
          onNavigate={handleNavigate}
          onTabChange={handleTabChange}
        />,
      );

      // Return instantly to Payroll Runs
      fireEvent.click(screen.getByTestId('nav-tab-payroll-runs'));
      expect(handleNavigate).toHaveBeenCalledWith('payroll-runs', '/finance-hr/payrolls/runs');
      expect(handleTabChange).toHaveBeenCalledWith('payroll-runs');

      // Return instantly to Payroll Tax Details
      fireEvent.click(screen.getByTestId('nav-tab-payroll-tax-detail'));
      expect(handleNavigate).toHaveBeenCalledWith(
        'payroll-tax-detail',
        '/finance-hr/payrolls/tax-detail',
      );
      expect(handleTabChange).toHaveBeenCalledWith('payroll-tax-detail');
    });
  });
});


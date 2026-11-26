import React, { useId, useMemo, useState, useEffect } from 'react';
import type {
  PayrollTaxDetailHeaderProps,
  PayrollTaxLine,
  PayrollTaxType,
} from './types';
import {
  calculatePayrollTaxMetrics,
  filterPayrollTaxLines,
  formatCurrency,
  normalizeTaxType,
} from './payroll-entries-helpers';

export type * from './types';

interface StandardTaxTypeFilterOption {
  id: string;
  label: string;
  countKey?: 'totalTaxLinesCount' | 'income' | 'socialSecurity' | 'healthcare' | 'withholding';
}

const DEFAULT_TAX_TYPE_OPTIONS: StandardTaxTypeFilterOption[] = [
  { id: 'ALL', label: 'ALL' },
  { id: 'INCOME_TAX', label: 'INCOME TAX', countKey: 'income' },
  { id: 'SOCIAL_SECURITY', label: 'SOCIAL SECURITY', countKey: 'socialSecurity' },
  { id: 'HEALTHCARE', label: 'HEALTHCARE', countKey: 'healthcare' },
];

export const PayrollTaxDetailHeader: React.FC<PayrollTaxDetailHeaderProps> = ({
  taxLines,
  dataset,
  metrics: manualMetrics,
  selectedTaxType: controlledTaxType,
  selectedFilter,
  onTaxTypeFilterChange,
  onFilterChange,
  searchQuery: controlledSearchQuery,
  onSearchChange,
  onFilteredTaxLinesChange,
  onNavigate,
  title = 'PAYROLL TAX DETAILS & COMPLIANCE CONTROL',
  description = 'Audit statutory tax withholdings, monitor compliance obligations, and inspect tax rates across active payroll runs.',
  isLoading = false,
  currency = 'USD',
  scopeMetricsToFilter = false,
  children,
}) => {
  const searchInputId = useId();

  // Support both `taxLines` and `dataset` props interchangeably
  const activeTaxLines: PayrollTaxLine[] = useMemo(
    () => taxLines ?? dataset ?? [],
    [taxLines, dataset],
  );

  // Search state (controlled or internal)
  const [internalSearch, setInternalSearch] = useState('');
  const currentSearch = controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearch;

  // Tax type filter state (controlled or internal)
  const effectiveControlledType = controlledTaxType !== undefined ? controlledTaxType : selectedFilter;
  const effectiveOnTaxTypeFilterChange = onTaxTypeFilterChange ?? onFilterChange;
  const [internalType, setInternalType] = useState<string>('ALL');
  const currentType = effectiveControlledType !== undefined ? effectiveControlledType : internalType;

  // Filtered tax lines based on type and search query
  const filteredTaxLines = useMemo(() => {
    return filterPayrollTaxLines(activeTaxLines, currentSearch, currentType);
  }, [activeTaxLines, currentSearch, currentType]);

  // Notify parent component whenever the filtered results change
  useEffect(() => {
    onFilteredTaxLinesChange?.(filteredTaxLines);
  }, [filteredTaxLines, onFilteredTaxLinesChange]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (controlledSearchQuery === undefined) {
      setInternalSearch(val);
    }
    onSearchChange?.(val);
  };

  const handleClearSearch = () => {
    if (controlledSearchQuery === undefined) {
      setInternalSearch('');
    }
    onSearchChange?.('');
  };

  const handleTypeSelect = (taxType: string) => {
    if (effectiveControlledType === undefined) {
      setInternalType(taxType);
    }
    effectiveOnTaxTypeFilterChange?.(taxType);
  };

  // Compute metrics: Total Tax Volume ($), Average Tax Rate (%), Total Tax Lines Count, plus breakdown
  const computedMetrics = useMemo(() => {
    const targetSet = scopeMetricsToFilter ? filteredTaxLines : activeTaxLines;
    const calculated = calculatePayrollTaxMetrics(targetSet);

    return {
      totalTaxVolume: manualMetrics?.totalTaxVolume ?? calculated.totalTaxVolume,
      averageTaxRate: manualMetrics?.averageTaxRate ?? calculated.averageTaxRate,
      totalTaxLinesCount: manualMetrics?.totalTaxLinesCount ?? calculated.totalTaxLinesCount,
      totalIncomeTax: manualMetrics?.totalIncomeTax ?? calculated.totalIncomeTax,
      totalSocialSecurity: manualMetrics?.totalSocialSecurity ?? calculated.totalSocialSecurity,
      totalHealthcare: manualMetrics?.totalHealthcare ?? calculated.totalHealthcare,
      totalWithheld: manualMetrics?.totalWithheld ?? calculated.totalWithheld,
      totalTaxableVolume: manualMetrics?.totalTaxableVolume ?? calculated.totalTaxableVolume,
    };
  }, [activeTaxLines, filteredTaxLines, manualMetrics, scopeMetricsToFilter]);

  // Dynamic counts for each filter option
  const filterCounts = useMemo(() => {
    let incomeCount = 0;
    let socialSecurityCount = 0;
    let healthcareCount = 0;
    let withholdingCount = 0;

    for (const line of activeTaxLines) {
      if (line.deleted_at) continue;
      const rawType = normalizeTaxType(String(line.tax_type ?? ''));
      if (rawType.includes('INCOME')) incomeCount++;
      else if (rawType.includes('SOCIAL') || rawType.includes('FICA') || rawType.includes('SEC')) socialSecurityCount++;
      else if (rawType.includes('HEALTH') || rawType.includes('MEDICARE') || rawType.includes('CARE')) healthcareCount++;
      else if (rawType.includes('WITHHOLD')) withholdingCount++;
    }

    return {
      ALL: activeTaxLines.filter((l) => !l.deleted_at).length,
      INCOME_TAX: incomeCount,
      SOCIAL_SECURITY: socialSecurityCount,
      HEALTHCARE: healthcareCount,
      WITHHOLDING: withholdingCount,
    };
  }, [activeTaxLines]);

  const hasSearchFilter = currentSearch.trim().length > 0;
  const normalizedCurrentType = normalizeTaxType(currentType);

  return (
    <header
      className="w-full flex flex-col gap-6 font-['Poppins',sans-serif] text-[#1d1c17] select-none"
      data-testid="payroll-tax-detail-header"
    >
      {/* ── Main Command Bar & Breadcrumbs ───────────────────────────────── */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl p-6 shadow-xs transition-all duration-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-1.5">
            {/* Breadcrumb Navigation */}
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs font-bold text-[#5f5e5e] uppercase tracking-wider flex-wrap"
            >
              <button
                type="button"
                onClick={() => onNavigate?.('finance-hr')}
                className="hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                title="Navigate to Finance & HR"
              >
                Finance & HR
              </button>
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => onNavigate?.('payrolls')}
                className="hover:text-[#ae001a] transition-colors duration-200 cursor-pointer"
                title="Navigate to Payroll"
              >
                Payroll
              </button>
              <span className="text-[#8a8880]" aria-hidden="true">
                /
              </span>
              <span
                className="text-[#ae001a] font-black tracking-widest"
                aria-current="page"
              >
                Payroll Tax Details
              </span>
            </nav>

            {/* Header Title & Subtitle */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-[#ae001a] border border-red-100 flex items-center justify-center shrink-0 shadow-xs">
                <span className="material-symbols-outlined text-2xl font-bold" aria-hidden="true">
                  receipt_long
                </span>
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-[#1d1c17] tracking-tight uppercase leading-tight">
                  {title}
                </h1>
                <p className="text-xs sm:text-sm text-[#5f5e5e] font-normal mt-0.5 max-w-3xl">
                  {description}
                </p>
              </div>
            </div>
          </div>

          {/* Compliance Status Badge or Indicator */}
          <div className="flex items-center gap-3 shrink-0 self-start lg:self-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-bold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span>COMPLIANCE STATUS: VERIFIED</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Monetary & Rate Metric Cards Strip ───────────────────────────── */}
      <section
        aria-label="Payroll Tax Metrics"
        className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full"
        data-testid="payroll-tax-metric-cards-strip"
      >
        {/* Card 1: Total Tax Volume ($) */}
        <div
          data-testid="kpi-total-tax-volume"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#ae001a]/70 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Total Tax Volume ($)
            </span>
            <div className="w-8 h-8 rounded-lg bg-red-50 text-[#ae001a] group-hover:bg-red-100 flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                account_balance
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-total-tax-volume"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                formatCurrency(computedMetrics.totalTaxVolume, currency)
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-[#ae001a] font-bold">
                {formatCurrency(computedMetrics.totalWithheld, currency)}
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">Total Taxes Withheld</span>
            </p>
          </div>
        </div>

        {/* Card 2: Average Tax Rate (%) */}
        <div
          data-testid="kpi-average-tax-rate"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500/50 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Average Tax Rate (%)
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 group-hover:bg-red-50 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                percent
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-amber-700 tracking-tight leading-none"
              data-testid="metric-value-average-tax-rate"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                `${computedMetrics.averageTaxRate.toFixed(2)}%`
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-amber-800 font-bold">Effective Run Rate</span>
              <span>•</span>
              <span className="text-[#5f5e5e]">AVG(TAX_RATE)</span>
            </p>
          </div>
        </div>

        {/* Card 3: Total Tax Lines Count */}
        <div
          data-testid="kpi-total-tax-lines"
          className="group relative bg-white border border-[#e8e2d8] hover:border-[#ae001a] p-5 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between overflow-hidden"
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500/40 group-hover:bg-[#ae001a] transition-colors duration-200" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
              Total Tax Lines Count
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 group-hover:bg-red-50 group-hover:text-[#ae001a] flex items-center justify-center transition-colors duration-200 shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                receipt_long
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div
              className="text-2xl sm:text-3xl font-black text-[#1d1c17] tracking-tight leading-none"
              data-testid="metric-value-total-tax-lines"
            >
              {isLoading ? (
                <span className="text-zinc-400 animate-pulse text-xl">Loading…</span>
              ) : (
                computedMetrics.totalTaxLinesCount
              )}
            </div>
            <p className="text-[11px] text-[#8a8880] font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-blue-700 font-bold">
                {computedMetrics.totalTaxLinesCount} Line Items
              </span>
              <span>•</span>
              <span className="text-[#5f5e5e]">COUNT(TAX_LINES)</span>
            </p>
          </div>
        </div>
      </section>

      {/* ── Tax Breakdown Strip (Income Tax, Withholding, Total Taxes Withheld) ── */}
      <section
        aria-label="Tax Breakdown Summary"
        className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs"
        data-testid="kpi-tax-breakdown-strip"
      >
        <div className="flex items-center gap-2 text-[#5f5e5e] font-bold uppercase tracking-wider text-[11px]">
          <span className="material-symbols-outlined text-base text-[#ae001a]" aria-hidden="true">
            pie_chart
          </span>
          <span>TAX BREAKDOWN:</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          {/* Income Tax Breakdown */}
          <div className="flex items-center gap-1.5" data-testid="breakdown-income-tax">
            <span className="text-[#8a8880] font-medium">Income Tax:</span>
            <span className="font-bold text-[#1d1c17]">
              {formatCurrency(computedMetrics.totalIncomeTax, currency)}
            </span>
          </div>

          <span className="text-[#e8e2d8] hidden sm:inline" aria-hidden="true">
            |
          </span>

          {/* Social Security Breakdown */}
          <div className="flex items-center gap-1.5" data-testid="breakdown-social-security">
            <span className="text-[#8a8880] font-medium">Social Security:</span>
            <span className="font-bold text-[#1d1c17]">
              {formatCurrency(computedMetrics.totalSocialSecurity, currency)}
            </span>
          </div>

          <span className="text-[#e8e2d8] hidden sm:inline" aria-hidden="true">
            |
          </span>

          {/* Healthcare Breakdown */}
          <div className="flex items-center gap-1.5" data-testid="breakdown-healthcare">
            <span className="text-[#8a8880] font-medium">Healthcare:</span>
            <span className="font-bold text-[#1d1c17]">
              {formatCurrency(computedMetrics.totalHealthcare, currency)}
            </span>
          </div>

          <span className="text-[#e8e2d8] hidden sm:inline" aria-hidden="true">
            |
          </span>

          {/* Total Taxes Withheld Breakdown */}
          <div className="flex items-center gap-1.5" data-testid="breakdown-total-withheld">
            <span className="text-[#8a8880] font-medium">Total Taxes Withheld:</span>
            <span className="font-bold text-[#ae001a]">
              {formatCurrency(computedMetrics.totalWithheld, currency)}
            </span>
          </div>
        </div>
      </section>

      {/* ── Filter Bar (Tax Type Segmented Controls & Search) ─────────────── */}
      <div
        className="bg-white border border-[#e8e2d8] rounded-xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3.5 transition-all duration-200"
        data-testid="payroll-tax-filter-bar"
      >
        {/* Left: Filter bar by tax_type (e.g. Income Tax, Social Security, Healthcare) */}
        <div
          role="group"
          aria-label="Filter tax lines by tax type"
          className="inline-flex items-center p-1 bg-zinc-100 rounded-lg border border-zinc-200 shrink-0 self-start sm:self-auto overflow-x-auto no-scrollbar"
        >
          {DEFAULT_TAX_TYPE_OPTIONS.map((opt) => {
            const isSelected =
              opt.id === 'ALL'
                ? normalizedCurrentType === 'ALL'
                : normalizedCurrentType === opt.id || normalizedCurrentType.includes(opt.id);

            const count =
              opt.id === 'ALL'
                ? filterCounts.ALL
                : opt.id === 'INCOME_TAX'
                ? filterCounts.INCOME_TAX
                : opt.id === 'SOCIAL_SECURITY'
                ? filterCounts.SOCIAL_SECURITY
                : opt.id === 'HEALTHCARE'
                ? filterCounts.HEALTHCARE
                : 0;

            const testId = `filter-tax-type-${opt.id.toLowerCase().replace(/_/g, '-')}`;

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTypeSelect(opt.id)}
                data-testid={testId}
                aria-pressed={isSelected}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all duration-150 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  isSelected
                    ? 'bg-white text-[#ae001a] shadow-xs'
                    : 'text-zinc-600 hover:text-[#ae001a] hover:bg-white/50'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected
                      ? 'bg-red-50 text-[#ae001a]'
                      : 'bg-zinc-200 text-zinc-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Search Box & Children Slot */}
        <div className="flex items-center gap-2.5 flex-1 max-w-md justify-end">
          <div className="relative flex-1 min-w-[220px]">
            <label htmlFor={searchInputId} className="sr-only">
              Search tax lines by collaborator, description, or jurisdiction
            </label>
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8880] text-lg pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id={searchInputId}
              type="text"
              value={currentSearch}
              onChange={handleSearchChange}
              placeholder="Search tax lines..."
              data-testid="tax-search-input"
              className="w-full pl-9 pr-9 py-2 text-xs bg-zinc-50 border border-[#e8e2d8] rounded-lg text-[#1d1c17] placeholder-[#8a8880] focus:outline-none focus:border-[#ae001a] focus:bg-white transition-all duration-200 font-['Poppins',sans-serif]"
            />
            {hasSearchFilter && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search input"
                data-testid="clear-tax-search-btn"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8a8880] hover:text-[#ae001a] transition-colors p-0.5 rounded cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            )}
          </div>

          {children}
        </div>
      </div>
    </header>
  );
};


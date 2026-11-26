import type {
  PayrollAdjustment,
  PayrollAdjustmentType,
  PayrollAdjustmentsMetrics,
  PayrollCalculationVerification,
  PayrollEntry,
  PayrollMetrics,
  PayrollNavHubItem,
  PayrollRun,
  PayrollRunStatus,
  PayrollRunsMetrics,
  PayrollSubModuleId,
  PayrollTaxDetail,
  PayrollTaxLine,
  PayrollTaxMetrics,
  PayrollTaxType,
  TaxComplianceVerificationResult,
} from './types';

/**
 * Parses numeric or string values safely into numbers.
 */
export const parseMonetaryValue = (val: unknown): number => {
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.-]+/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

/**
 * Computes top-level summary metrics derived from the active PayrollEntry dataset:
 * - Total Base Pay: SUM(base_pay)
 * - Overtime Pay: SUM(overtime_pay + double_overtime_pay)
 * - Net Total: SUM(net_total)
 */
export const calculatePayrollMetrics = (entries: PayrollEntry[]): PayrollMetrics => {
  let totalBasePay = 0;
  let totalOvertimePay = 0;
  let totalNetPay = 0;

  for (const entry of entries) {
    const base = parseMonetaryValue(entry.base_pay);
    const ot = parseMonetaryValue(entry.overtime_pay);
    const dot = parseMonetaryValue(entry.double_overtime_pay);
    const net = parseMonetaryValue(entry.net_total);

    totalBasePay += base;
    totalOvertimePay += (ot + dot);
    totalNetPay += net;
  }

  return {
    totalBasePay,
    totalOvertimePay,
    totalNetPay,
    entryCount: entries.length,
  };
};

/**
 * Formats a numeric value into a localized currency string with 2-decimal precision.
 */
export const formatCurrency = (amount: number | string | undefined | null, currency = 'USD'): string => {
  const num = parseMonetaryValue(amount);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

/**
 * Extracts the collaborator name from a payroll entry across supported schemas.
 */
export const getPayrollCollaboratorName = (entry: PayrollEntry): string => {
  if (entry.collaborator_name && String(entry.collaborator_name).trim()) {
    return String(entry.collaborator_name).trim();
  }
  if (entry.collaborator?.name && String(entry.collaborator.name).trim()) {
    return String(entry.collaborator.name).trim();
  }
  if (entry.collaborator?.first_name || entry.collaborator?.last_name) {
    return `${entry.collaborator.first_name ?? ''} ${entry.collaborator.last_name ?? ''}`.trim();
  }
  return '';
};

/**
 * Extracts the entry ID from a payroll entry across supported schemas.
 */
export const getPayrollEntryIdentifier = (entry: PayrollEntry): string => {
  if (entry.entry_id !== undefined && entry.entry_id !== null) {
    return String(entry.entry_id).trim();
  }
  if (entry.id !== undefined && entry.id !== null) {
    return String(entry.id).trim();
  }
  return '';
};

/**
 * Filters payroll entries live across collaborator names and entry IDs.
 */
export const filterPayrollEntries = (
  entries: PayrollEntry[],
  searchQuery: string,
): PayrollEntry[] => {
  const normalizedTerm = searchQuery.trim().toLowerCase();
  if (!normalizedTerm) {
    return entries;
  }

  return entries.filter((entry) => {
    const collaboratorName = getPayrollCollaboratorName(entry).toLowerCase();
    const entryId = getPayrollEntryIdentifier(entry).toLowerCase();

    return collaboratorName.includes(normalizedTerm) || entryId.includes(normalizedTerm);
  });
};

/**
 * Validates the mathematical consistency of payroll entry calculations:
 * 1. gross_total === (base_pay + overtime_pay + double_overtime_pay + tips_amount + bonuses - deductions)
 * 2. net_total === (gross_total - tax_total)
 */
export const verifyPayrollEntryCalculations = (
  entry: PayrollEntry,
): PayrollCalculationVerification => {
  const base = parseMonetaryValue(entry.base_pay);
  const ot = parseMonetaryValue(entry.overtime_pay);
  const dot = parseMonetaryValue(entry.double_overtime_pay);
  const tips = parseMonetaryValue(entry.tips_amount ?? entry.tips);
  const bonuses = parseMonetaryValue(entry.bonuses);
  const deductions = parseMonetaryValue(entry.deductions);
  const tax = parseMonetaryValue(entry.tax_total);
  const actualGross = parseMonetaryValue(entry.gross_total);
  const actualNet = parseMonetaryValue(entry.net_total);

  const expectedGross = base + ot + dot + tips + bonuses - deductions;
  const expectedNet = actualGross - tax;

  const isClose = (a: number, b: number) => Math.abs(a - b) < 0.005;
  const isGrossValid = isClose(expectedGross, actualGross);
  const isNetValid = isClose(expectedNet, actualNet);
  const isValid = isGrossValid && isNetValid;

  let discrepancyReason: string | undefined;
  if (!isValid) {
    const reasons: string[] = [];
    if (!isGrossValid) {
      reasons.push(
        `Gross total mismatch (Expected ${formatCurrency(expectedGross)} vs Actual ${formatCurrency(
          actualGross,
        )})`,
      );
    }
    if (!isNetValid) {
      reasons.push(
        `Net total mismatch (Expected ${formatCurrency(expectedNet)} vs Actual ${formatCurrency(
          actualNet,
        )})`,
      );
    }
    discrepancyReason = reasons.join('; ');
  }

  return {
    isValid,
    isGrossValid,
    isNetValid,
    expectedGross,
    actualGross,
    expectedNet,
    actualNet,
    discrepancyReason,
  };
};

/**
 * Checks whether a record has been logically soft-deleted (deleted_at !== null).
 */
export const isPayrollEntrySoftDeleted = (entry: PayrollEntry): boolean => {
  return entry.deleted_at !== null && entry.deleted_at !== undefined && entry.deleted_at !== '';
};

/**
 * Re-computes gross_total and net_total formulas for a single payroll entry:
 * - gross_total = (base_pay + overtime_pay + double_overtime_pay + tips_amount + bonuses) - deductions
 * - net_total = gross_total - tax_total
 */
export const recalculatePayrollEntryCalculations = (entry: PayrollEntry): PayrollEntry => {
  const base = parseMonetaryValue(entry.base_pay);
  const ot = parseMonetaryValue(entry.overtime_pay);
  const dot = parseMonetaryValue(entry.double_overtime_pay);
  const tips = parseMonetaryValue(entry.tips_amount ?? entry.tips);
  const bonuses = parseMonetaryValue(entry.bonuses);
  const deductions = parseMonetaryValue(entry.deductions);
  const tax = parseMonetaryValue(entry.tax_total);

  const grossTotal = Number((base + ot + dot + tips + bonuses - deductions).toFixed(2));
  const netTotal = Number((grossTotal - tax).toFixed(2));

  return {
    ...entry,
    gross_total: grossTotal,
    net_total: netTotal,
  };
};

/**
 * Re-computes gross/net formulas across a list of entries, optionally targeting selected entry IDs.
 * If no specific selection is provided, recalculates all entries.
 */
export const recalculatePayrollEntries = (
  entries: PayrollEntry[],
  selectedIds?: (string | number)[],
): PayrollEntry[] => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const idSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  return entries.map((entry) => {
    const isSelected =
      !idSet ||
      idSet.has(String(entry.id)) ||
      (entry.entry_id !== undefined && idSet.has(String(entry.entry_id)));

    if (isSelected) {
      return recalculatePayrollEntryCalculations(entry);
    }
    return entry;
  });
};

/**
 * Generates an escape-safe CSV string containing the collaborator breakdown from a dataset.
 */
export const generatePayrollSummaryCsv = (entries: PayrollEntry[]): string => {
  const headers = [
    'Collaborator Name',
    'Collaborator ID',
    'Entry ID',
    'Payroll Run ID',
    'Base Pay',
    'Overtime Pay',
    'Double Overtime Pay',
    'Tips Amount',
    'Bonuses',
    'Deductions',
    'Gross Total',
    'Tax Total',
    'Net Total',
    'Status',
    'Created At',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = entries.map((entry) => {
    const name = getPayrollCollaboratorName(entry);
    const colId = entry.collaborator_id ?? entry.collaborator?.id ?? '';
    const entryId = getPayrollEntryIdentifier(entry);
    const runId = entry.payroll_run_id ?? '';
    const base = formatCurrency(entry.base_pay);
    const ot = formatCurrency(entry.overtime_pay);
    const dot = formatCurrency(entry.double_overtime_pay ?? 0);
    const tips = formatCurrency(entry.tips_amount ?? entry.tips ?? 0);
    const bonuses = formatCurrency(entry.bonuses ?? 0);
    const deductions = formatCurrency(entry.deductions ?? 0);
    const gross = formatCurrency(entry.gross_total ?? 0);
    const tax = formatCurrency(entry.tax_total ?? 0);
    const net = formatCurrency(entry.net_total);
    const status = entry.status ?? (entry.deleted_at ? 'DELETED' : 'ACTIVE');
    const created = entry.created_at ?? '';

    return [
      escapeCsv(name),
      escapeCsv(colId),
      escapeCsv(entryId),
      escapeCsv(runId),
      escapeCsv(base),
      escapeCsv(ot),
      escapeCsv(dot),
      escapeCsv(tips),
      escapeCsv(bonuses),
      escapeCsv(deductions),
      escapeCsv(gross),
      escapeCsv(tax),
      escapeCsv(net),
      escapeCsv(status),
      escapeCsv(created),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

/**
 * Triggers a browser download of the payroll summary CSV/Excel export.
 */
export const downloadPayrollSummaryCsv = (
  entries: PayrollEntry[],
  filename = `payroll_summary_${new Date().toISOString().slice(0, 10)}.csv`,
): string => {
  const csvContent = generatePayrollSummaryCsv(entries);
  if (typeof document !== 'undefined') {
    const encodedUri = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return csvContent;
};

/**
 * Default persistent navigation hub items for the Payroll module.
 */
export const DEFAULT_PAYROLL_NAV_ITEMS: PayrollNavHubItem[] = [
  {
    id: 'payroll-runs',
    label: 'PAYROLL RUNS',
    path: '/finance-hr/payrolls/runs',
    featureId: 'payroll-runs',
    icon: 'view_list',
  },
  {
    id: 'payroll-entries',
    label: 'PAYROLL ENTRIES',
    path: '/finance-hr/payrolls/entries',
    featureId: 'payroll-entries',
    icon: 'payments',
  },
  {
    id: 'payroll-adjustments',
    label: 'PAYROLL ADJUSTMENTS',
    path: '/finance-hr/payrolls/adjustments',
    featureId: 'payroll-adjustments',
    icon: 'tune',
  },
  {
    id: 'payroll-tax-detail',
    label: 'PAYROLL TAX DETAIL',
    path: '/finance-hr/payrolls/tax-detail',
    featureId: 'payroll-tax-detail',
    icon: 'receipt_long',
  },
];

/**
 * Determines which tab is active based on explicit activeTab or route string.
 */
export const resolveActivePayrollTab = (
  activeTab?: PayrollSubModuleId | string,
  currentRoute?: string,
): PayrollSubModuleId => {
  if (activeTab) {
    const tabLower = activeTab.toLowerCase().trim();
    if (tabLower.includes('adjustment')) return 'payroll-adjustments';
    if (tabLower.includes('tax')) return 'payroll-tax-detail';
    if (tabLower.includes('run')) return 'payroll-runs';
    if (tabLower.includes('entri')) return 'payroll-entries';
    return activeTab as PayrollSubModuleId;
  }

  if (currentRoute) {
    const routeLower = currentRoute.toLowerCase().split('?')[0].split('#')[0].replace(/\/+$/, '');
    if (
      routeLower.includes('adjustment') ||
      routeLower.includes('/payrolls/adjustments') ||
      routeLower.endsWith('/adjustments')
    ) {
      return 'payroll-adjustments';
    }
    if (
      routeLower.includes('tax-detail') ||
      routeLower.includes('/payrolls/tax') ||
      routeLower.endsWith('/tax-detail') ||
      routeLower.endsWith('/taxes')
    ) {
      return 'payroll-tax-detail';
    }
    if (
      routeLower.includes('payroll-run') ||
      routeLower.includes('/payrolls/runs') ||
      routeLower.includes('/payroll/runs') ||
      routeLower.endsWith('/runs') ||
      routeLower.endsWith('/payroll-runs')
    ) {
      return 'payroll-runs';
    }
    if (
      routeLower.includes('payroll-entri') ||
      routeLower.includes('/payrolls/entries') ||
      routeLower.endsWith('/entries')
    ) {
      return 'payroll-entries';
    }
  }

  return 'payroll-entries';
};

/**
 * Calculates summary metrics for Payroll Adjustments:
 * - Total Bonuses: SUM(amount) where adjustment_type === 'BONUS'
 * - Total Deductions: SUM(amount) where adjustment_type === 'DEDUCTION'
 * - Net Adjustment Impact: Total Bonuses - Total Deductions
 */
export const calculatePayrollAdjustmentsMetrics = (
  adjustments: PayrollAdjustment[],
): PayrollAdjustmentsMetrics => {
  let totalBonuses = 0;
  let totalDeductions = 0;
  let bonusCount = 0;
  let deductionCount = 0;

  for (const adj of adjustments) {
    if (adj.deleted_at) continue;

    const amt = parseMonetaryValue(adj.amount);
    const typeUpper = String(adj.adjustment_type || '').toUpperCase().trim();

    if (typeUpper === 'BONUS') {
      totalBonuses += amt;
      bonusCount++;
    } else if (typeUpper === 'DEDUCTION') {
      totalDeductions += amt;
      deductionCount++;
    }
  }

  const netAdjustmentTotal = totalBonuses - totalDeductions;

  return {
    totalBonuses,
    totalDeductions,
    netAdjustmentTotal,
    bonusCount,
    deductionCount,
    totalCount: adjustments.length,
  };
};

/**
 * Filters adjustments by search term and adjustment type ('ALL' | 'BONUS' | 'DEDUCTION').
 */
export const filterPayrollAdjustments = (
  adjustments: PayrollAdjustment[],
  searchQuery = '',
  selectedType: 'ALL' | PayrollAdjustmentType | string = 'ALL',
): PayrollAdjustment[] => {
  const term = searchQuery.trim().toLowerCase();
  const typeFilter = String(selectedType).toUpperCase().trim();

  return adjustments.filter((adj) => {
    // 1. Adjustment Type Filter
    if (typeFilter !== 'ALL') {
      const adjType = String(adj.adjustment_type || '').toUpperCase().trim();
      if (adjType !== typeFilter) return false;
    }

    // 2. Search Query Filter
    if (!term) return true;

    const id = String(adj.id || '').toLowerCase();
    const name = String(adj.name || '').toLowerCase();
    const reason = String(adj.reason || '').toLowerCase();
    const desc = String(adj.description || '').toLowerCase();
    const category = String(adj.category || '').toLowerCase();
    const colName = String(
      adj.collaborator_name ||
        adj.collaborator?.name ||
        `${adj.collaborator?.first_name || ''} ${adj.collaborator?.last_name || ''}`,
    ).toLowerCase();

    return (
      id.includes(term) ||
      name.includes(term) ||
      reason.includes(term) ||
      desc.includes(term) ||
      category.includes(term) ||
      colName.includes(term)
    );
  });
};

/**
 * Checks if a PayrollAdjustment is soft-deleted.
 */
export const isPayrollAdjustmentSoftDeleted = (adjustment: PayrollAdjustment): boolean => {
  return (
    adjustment.deleted_at !== null &&
    adjustment.deleted_at !== undefined &&
    adjustment.deleted_at !== ''
  );
};

/**
 * Formats an adjustment amount:
 * - BONUS: +$amount
 * - DEDUCTION: -$amount
 */
export const formatAdjustmentAmount = (
  amount: unknown,
  type: PayrollAdjustmentType | string,
  currency = 'USD',
): { formatted: string; isBonus: boolean; isDeduction: boolean } => {
  const num = parseMonetaryValue(amount);
  const typeUpper = String(type || '').toUpperCase().trim();
  const isBonus = typeUpper === 'BONUS';
  const isDeduction = typeUpper === 'DEDUCTION';

  const baseFormatted = formatCurrency(Math.abs(num), currency);
  const formatted = isBonus ? `+${baseFormatted}` : isDeduction ? `-${baseFormatted}` : baseFormatted;

  return { formatted, isBonus, isDeduction };
};

/**
 * Recalculates associated PayrollEntry totals when an adjustment is soft-deleted or restored.
 * - BONUS soft-deleted: decreases bonuses, which decreases gross_total and net_total.
 * - DEDUCTION soft-deleted: decreases deductions, which increases gross_total and net_total.
 */
export const recalculatePayrollEntryFromAdjustmentDeletion = (
  entry: PayrollEntry,
  adjustment: PayrollAdjustment,
  isSoftDeleting = true,
): PayrollEntry => {
  const amount = parseMonetaryValue(adjustment.amount);
  const type = String(adjustment.adjustment_type || '').toUpperCase().trim();

  let currentBonuses = parseMonetaryValue(entry.bonuses);
  let currentDeductions = parseMonetaryValue(entry.deductions);
  const basePay = parseMonetaryValue(entry.base_pay);
  const ot = parseMonetaryValue(entry.overtime_pay);
  const dot = parseMonetaryValue(entry.double_overtime_pay);
  const tips = parseMonetaryValue(entry.tips_amount ?? entry.tips);
  const tax = parseMonetaryValue(entry.tax_total);

  if (type === 'BONUS') {
    if (isSoftDeleting) {
      currentBonuses = Math.max(0, currentBonuses - amount);
    } else {
      currentBonuses += amount;
    }
  } else if (type === 'DEDUCTION') {
    if (isSoftDeleting) {
      currentDeductions = Math.max(0, currentDeductions - amount);
    } else {
      currentDeductions += amount;
    }
  }

  const grossTotal = basePay + ot + dot + tips + currentBonuses - currentDeductions;
  const netTotal = grossTotal - tax;

  return {
    ...entry,
    bonuses: currentBonuses,
    deductions: currentDeductions,
    gross_total: grossTotal,
    net_total: netTotal,
  };
};

/**
 * Re-syncs an array of PayrollEntry records with active (non-soft-deleted) PayrollAdjustment records.
 * Forces recalculation of entry.bonuses and entry.deductions fields along with gross_total and net_total.
 */
export const resyncPayrollEntriesWithAdjustments = (
  entries: PayrollEntry[],
  adjustments: PayrollAdjustment[],
): PayrollEntry[] => {
  return entries.map((entry) => {
    // Find all active adjustments associated with this entry
    const entryAdjustments = adjustments.filter(
      (adj) =>
        !isPayrollAdjustmentSoftDeleted(adj) &&
        String(adj.payroll_entry_id) === String(entry.id),
    );

    let totalBonuses = 0;
    let totalDeductions = 0;

    for (const adj of entryAdjustments) {
      const amt = parseMonetaryValue(adj.amount);
      const type = String(adj.adjustment_type || '').toUpperCase().trim();
      if (type === 'BONUS') {
        totalBonuses += amt;
      } else if (type === 'DEDUCTION') {
        totalDeductions += amt;
      }
    }

    const basePay = parseMonetaryValue(entry.base_pay);
    const ot = parseMonetaryValue(entry.overtime_pay);
    const dot = parseMonetaryValue(entry.double_overtime_pay);
    const tips = parseMonetaryValue(entry.tips_amount ?? entry.tips);
    const tax = parseMonetaryValue(entry.tax_total);

    const grossTotal = basePay + ot + dot + tips + totalBonuses - totalDeductions;
    const netTotal = grossTotal - tax;

    return {
      ...entry,
      bonuses: totalBonuses,
      deductions: totalDeductions,
      gross_total: grossTotal,
      net_total: netTotal,
    };
  });
};

/**
 * Generates CSV content for a Payroll Adjustment report.
 */
export const generateAdjustmentsReportCsv = (
  adjustments: PayrollAdjustment[],
): string => {
  const headers = [
    'Adjustment ID',
    'Payroll Entry ID',
    'Collaborator Name',
    'Type',
    'Reason / Description',
    'Amount',
    'Status',
    'Created At',
  ];

  const escapeCsv = (str: unknown): string => {
    const val = str === null || str === undefined ? '' : String(str);
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const rows = adjustments.map((adj) => {
    const colName =
      adj.collaborator_name ||
      adj.collaborator?.name ||
      (adj.collaborator_id ? `Collaborator #${adj.collaborator_id}` : '');

    return [
      escapeCsv(adj.id),
      escapeCsv(adj.payroll_entry_id || ''),
      escapeCsv(colName),
      escapeCsv(adj.adjustment_type),
      escapeCsv(adj.description || adj.reason || adj.name || ''),
      escapeCsv(parseMonetaryValue(adj.amount).toFixed(2)),
      escapeCsv(isPayrollAdjustmentSoftDeleted(adj) ? 'DELETED' : adj.status || 'ACTIVE'),
      escapeCsv(adj.created_at || ''),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

/**
 * Triggers a browser download of the adjustments report CSV.
 */
export const downloadAdjustmentsReportCsv = (
  adjustments: PayrollAdjustment[],
  filename = `payroll_adjustments_report_${new Date().toISOString().slice(0, 10)}.csv`,
): string => {
  const csvContent = generateAdjustmentsReportCsv(adjustments);
  if (typeof document !== 'undefined') {
    const encodedUri = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return csvContent;
};

/**
 * Parses numeric or string percentage rates safely into whole percentage numbers (e.g. 15 for 15%).
 */
export const parseTaxRateValue = (val: unknown): number => {
  if (typeof val === 'number') {
    if (isNaN(val)) return 0;
    return val > 0 && val < 1 ? val * 100 : val;
  }
  if (typeof val === 'string') {
    const hasPercent = val.includes('%');
    const cleaned = val.replace(/[^0-9.-]+/g, '');
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed)) return 0;
    if (parsed > 0 && parsed < 1 && !hasPercent) return parsed * 100;
    return parsed;
  }
  return 0;
};

/**
 * Extracts the collaborator name from a payroll tax line across supported schemas.
 */
export const getPayrollTaxCollaboratorName = (taxLine: PayrollTaxLine): string => {
  if (taxLine.collaborator_name && String(taxLine.collaborator_name).trim()) {
    return String(taxLine.collaborator_name).trim();
  }
  if (taxLine.collaborator?.name && String(taxLine.collaborator.name).trim()) {
    return String(taxLine.collaborator.name).trim();
  }
  if (taxLine.collaborator?.first_name || taxLine.collaborator?.last_name) {
    return `${taxLine.collaborator.first_name ?? ''} ${taxLine.collaborator.last_name ?? ''}`.trim();
  }
  return '';
};

/**
 * Computes top-level summary metrics derived from the active PayrollTaxLine dataset:
 * - Total Tax Volume ($): SUM(tax_amount)
 * - Average Tax Rate (%): Average rate across tax lines with rate, or totalTaxVolume / totalTaxableAmount * 100
 * - Total Tax Lines Count: count of tax lines
 * - Breakdown: Income Tax, Social Security, Healthcare, Total Taxes Withheld
 */
export const calculatePayrollTaxMetrics = (taxLines: PayrollTaxLine[]): PayrollTaxMetrics => {
  let totalTaxVolume = 0;
  let totalTaxableVolume = 0;
  let totalIncomeTax = 0;
  let totalSocialSecurity = 0;
  let totalHealthcare = 0;
  let totalWithheld = 0;

  let sumRates = 0;
  let rateCount = 0;

  for (const line of taxLines) {
    if (line.deleted_at) continue;

    const taxAmount = parseMonetaryValue(line.tax_amount ?? line.amount);
    const taxableAmount = parseMonetaryValue(line.taxable_amount);
    const withheld = line.withheld_amount !== undefined
      ? parseMonetaryValue(line.withheld_amount)
      : taxAmount;

    totalTaxVolume += taxAmount;
    totalTaxableVolume += taxableAmount;
    totalWithheld += withheld;

    // Parse rate if available
    const rawRate = line.rate ?? line.tax_rate;
    if (rawRate !== undefined && rawRate !== null && rawRate !== '') {
      sumRates += parseTaxRateValue(rawRate);
      rateCount++;
    }

    // Segment by tax_type
    const rawType = String(line.tax_type ?? '').toUpperCase();
    if (rawType.includes('INCOME')) {
      totalIncomeTax += taxAmount;
    } else if (rawType.includes('SOCIAL') || rawType.includes('FICA') || rawType.includes('SEC')) {
      totalSocialSecurity += taxAmount;
    } else if (rawType.includes('HEALTH') || rawType.includes('MEDICARE') || rawType.includes('CARE')) {
      totalHealthcare += taxAmount;
    }
  }

  // Calculate Average Tax Rate (%)
  let averageTaxRate = 0;
  if (rateCount > 0) {
    averageTaxRate = sumRates / rateCount;
  } else if (totalTaxableVolume > 0) {
    averageTaxRate = (totalTaxVolume / totalTaxableVolume) * 100;
  }

  return {
    totalTaxVolume,
    averageTaxRate,
    totalTaxLinesCount: taxLines.filter((l) => !l.deleted_at).length,
    totalIncomeTax,
    totalSocialSecurity,
    totalHealthcare,
    totalWithheld,
    totalTaxableVolume,
  };
};

/**
 * Normalizes tax type string for comparison.
 */
export const normalizeTaxType = (taxType: string): string => {
  return taxType
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
};

/**
 * Filters payroll tax lines across search queries and tax_type.
 */
export const filterPayrollTaxLines = (
  taxLines: PayrollTaxLine[],
  search = '',
  taxType = 'ALL',
): PayrollTaxLine[] => {
  const normalizedSearch = search.trim().toLowerCase();
  const normalizedType = normalizeTaxType(taxType);

  return taxLines.filter((line) => {
    if (line.deleted_at) return false;

    // Filter by tax_type
    if (normalizedType !== 'ALL') {
      const lineType = normalizeTaxType(String(line.tax_type ?? ''));
      const lineName = String(line.tax_name ?? '').toUpperCase();
      
      const typeMatches =
        lineType === normalizedType ||
        lineType.includes(normalizedType) ||
        normalizedType.includes(lineType) ||
        lineName.includes(normalizedType);

      if (!typeMatches) {
        return false;
      }
    }

    // Filter by search query
    if (normalizedSearch) {
      const collaboratorName = getPayrollTaxCollaboratorName(line).toLowerCase();
      const taxName = String(line.tax_name ?? '').toLowerCase();
      const desc = String(line.description ?? '').toLowerCase();
      const jurisdiction = String(line.jurisdiction ?? '').toLowerCase();
      const lineId = String(line.id ?? '').toLowerCase();
      const authority = String(line.tax_authority ?? '').toLowerCase();

      const searchMatches =
        collaboratorName.includes(normalizedSearch) ||
        taxName.includes(normalizedSearch) ||
        desc.includes(normalizedSearch) ||
        jurisdiction.includes(normalizedSearch) ||
        lineId.includes(normalizedSearch) ||
        authority.includes(normalizedSearch);

      if (!searchMatches) {
        return false;
      }
    }

    return true;
  });
};

/**
 * Checks if a payroll tax detail / line is soft-deleted.
 */
export const isPayrollTaxDetailSoftDeleted = (tax: PayrollTaxDetail | PayrollTaxLine): boolean => {
  return tax.deleted_at !== undefined && tax.deleted_at !== null && tax.deleted_at !== '';
};

/**
 * Formats a tax rate or percentage into a standardized percentage string, e.g. 19.00%.
 */
export const formatTaxRate = (rate: number | string | undefined | null): string => {
  if (rate === undefined || rate === null || rate === '') return '0.00%';
  const num = parseTaxRateValue(rate);
  return `${num.toFixed(2)}%`;
};

/**
 * Returns a human-friendly label for a tax type.
 */
export const formatTaxTypeLabel = (taxType: string): string => {
  const norm = normalizeTaxType(taxType);
  if (norm.includes('INCOME')) return 'Income Tax';
  if (norm.includes('SOCIAL') || norm.includes('FICA') || norm.includes('SEC')) return 'Social Security';
  if (norm.includes('HEALTH') || norm.includes('MEDICARE') || norm.includes('CARE')) return 'Healthcare';
  if (norm.includes('WITHHOLD')) return 'Withholding';
  return taxType
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * Generates CSV content for a tax filing audit report.
 */
export const generateTaxFilingReportCsv = (
  taxes: (PayrollTaxDetail | PayrollTaxLine)[],
): string => {
  const headers = [
    'TAX_ID',
    'PAYROLL_ENTRY_ID',
    'COLLABORATOR',
    'TAX_TYPE',
    'TAX_RULE_NAME',
    'RATE_PERCENT',
    'AMOUNT',
    'TAXABLE_AMOUNT',
    'JURISDICTION',
    'STATUS',
    'ACCRUAL_DATE',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === undefined || val === null) return '';
    const str = String(val).trim();
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = taxes.map((tax) => {
    const colName =
      tax.collaborator_name ||
      tax.collaborator?.name ||
      (tax.collaborator_id ? `Collaborator #${tax.collaborator_id}` : '');

    const rateVal = formatTaxRate(tax.percentage ?? tax.rate ?? tax.tax_rate);
    const amtVal = parseMonetaryValue(tax.amount ?? tax.tax_amount).toFixed(2);
    const taxableVal =
      tax.taxable_amount !== undefined ? parseMonetaryValue(tax.taxable_amount).toFixed(2) : '';

    return [
      escapeCsv(tax.id),
      escapeCsv(tax.payroll_entry_id || ''),
      escapeCsv(colName),
      escapeCsv(tax.tax_type),
      escapeCsv(tax.tax_name || tax.description || ''),
      escapeCsv(rateVal),
      escapeCsv(amtVal),
      escapeCsv(taxableVal),
      escapeCsv(tax.jurisdiction || 'Federal'),
      escapeCsv(isPayrollTaxDetailSoftDeleted(tax) ? 'SOFT-DELETED' : tax.status || 'ACTIVE'),
      escapeCsv(tax.created_at || ''),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

/**
 * Triggers a browser download of the tax filing report CSV.
 */
export const downloadTaxFilingReportCsv = (
  taxes: (PayrollTaxDetail | PayrollTaxLine)[],
  filename = `payroll_tax_filing_report_${new Date().toISOString().slice(0, 10)}.csv`,
): string => {
  const csvContent = generateTaxFilingReportCsv(taxes);
  if (typeof document !== 'undefined') {
    const encodedUri = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return csvContent;
};

/**
 * Recalculates tax withholdings for all or selected tax details.
 */
export const recalculateTaxDetails = (
  taxes: (PayrollTaxDetail | PayrollTaxLine)[],
  selectedIds?: (string | number)[],
): PayrollTaxDetail[] => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const idSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  return taxes.map((tax) => {
    const isTarget = !idSet || idSet.has(String(tax.id));
    if (!isTarget || isPayrollTaxDetailSoftDeleted(tax)) {
      return { ...(tax as PayrollTaxDetail) };
    }

    const rateVal = parseTaxRateValue(tax.percentage ?? tax.rate ?? tax.tax_rate);
    const taxableAmt = parseMonetaryValue(tax.taxable_amount);
    let calculatedAmount = parseMonetaryValue(tax.amount ?? tax.tax_amount);

    if (taxableAmt > 0 && rateVal > 0) {
      calculatedAmount = Math.round(taxableAmt * (rateVal / 100) * 100) / 100;
    }

    return {
      ...(tax as PayrollTaxDetail),
      amount: calculatedAmount,
      tax_amount: calculatedAmount,
      withheld_amount: calculatedAmount,
      rate: rateVal,
      percentage: rateVal,
      updated_at: new Date().toISOString(),
    };
  });
};

/**
 * Verifies fiscal compliance across tax details.
 */
export const verifyTaxCompliance = (
  taxes: (PayrollTaxDetail | PayrollTaxLine)[],
): TaxComplianceVerificationResult => {
  const activeTaxes = taxes.filter((t) => !isPayrollTaxDetailSoftDeleted(t));
  const discrepancies: string[] = [];
  let compliantCount = 0;

  for (const tax of activeTaxes) {
    const rateVal = parseTaxRateValue(tax.percentage ?? tax.rate ?? tax.tax_rate);
    const taxableAmt = parseMonetaryValue(tax.taxable_amount);
    const amountVal = parseMonetaryValue(tax.amount ?? tax.tax_amount);

    let isLineCompliant = true;

    if (!tax.tax_type) {
      isLineCompliant = false;
      discrepancies.push(`Tax record #${tax.id} is missing statutory tax_type definition.`);
    }

    if (taxableAmt > 0 && rateVal > 0) {
      const expectedAmount = Math.round(taxableAmt * (rateVal / 100) * 100) / 100;
      if (Math.abs(amountVal - expectedAmount) > 0.05) {
        isLineCompliant = false;
        discrepancies.push(
          `Tax record #${tax.id} amount mismatch: expected $${expectedAmount.toFixed(2)}, got $${amountVal.toFixed(2)}.`,
        );
      }
    }

    if (isLineCompliant) {
      compliantCount++;
    }
  }

  const totalCount = activeTaxes.length;
  const nonCompliantCount = totalCount - compliantCount;

  return {
    compliant: discrepancies.length === 0,
    compliantCount,
    nonCompliantCount,
    totalCount,
    discrepancies,
  };
};

/**
 * Valid payroll run status sequence for workflow transitions:
 * DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID
 */
export const PAYROLL_RUN_STATUS_WORKFLOW = ['DRAFT', 'CALCULATED', 'APPROVED', 'PAID'] as const;

/**
 * Determines the next valid workflow status for a PayrollRun.
 * Transition rules: DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID.
 */
export const getNextPayrollRunStatus = (currentStatus: string): PayrollRunStatus | null => {
  const normalized = (currentStatus || '').toUpperCase().trim();
  switch (normalized) {
    case 'DRAFT':
      return 'CALCULATED';
    case 'CALCULATED':
      return 'APPROVED';
    case 'APPROVED':
      return 'PAID';
    case 'PAID':
    default:
      return null;
  }
};

/**
 * Validates whether a transition from currentStatus to targetStatus follows the transition rules:
 * DRAFT ➔ CALCULATED ➔ APPROVED ➔ PAID.
 */
export const isValidPayrollRunStatusTransition = (
  currentStatus: string,
  targetStatus: string,
): boolean => {
  const current = (currentStatus || '').toUpperCase().trim();
  const target = (targetStatus || '').toUpperCase().trim();

  if (current === target) return true;
  return getNextPayrollRunStatus(current) === target;
};

/**
 * Color treatments for payroll run statuses:
 * - Draft: Amber
 * - Calculated: Blue
 * - Approved: Purple
 * - Paid: Green
 */
export const getPayrollRunStatusBadgeTreatment = (
  status: string,
): {
  label: string;
  colorName: 'amber' | 'blue' | 'purple' | 'green' | 'zinc';
  badgeClass: string;
  dotClass: string;
} => {
  const normalized = (status || '').toUpperCase().trim();

  switch (normalized) {
    case 'DRAFT':
      return {
        label: 'Draft',
        colorName: 'amber',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-200/60',
        dotClass: 'bg-amber-500',
      };
    case 'CALCULATED':
      return {
        label: 'Calculated',
        colorName: 'blue',
        badgeClass: 'bg-blue-50 text-blue-800 border-blue-300 ring-1 ring-blue-200/60',
        dotClass: 'bg-blue-500',
      };
    case 'APPROVED':
      return {
        label: 'Approved',
        colorName: 'purple',
        badgeClass: 'bg-purple-50 text-purple-800 border-purple-300 ring-1 ring-purple-200/60',
        dotClass: 'bg-purple-500',
      };
    case 'PAID':
      return {
        label: 'Paid',
        colorName: 'green',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-1 ring-emerald-200/60',
        dotClass: 'bg-emerald-500',
      };
    default:
      return {
        label: status || 'Unknown',
        colorName: 'zinc',
        badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-300',
        dotClass: 'bg-zinc-400',
      };
  }
};

/**
 * Formats a date string into readable format (e.g., Nov 15, 2026 or YYYY-MM-DD).
 */
export const formatPayrollDate = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return dateStr;
  }
};

/**
 * Formats an approved_at or created_at timestamp string with date and time.
 */
export const formatPayrollTimestamp = (timestamp?: string | null): string => {
  if (!timestamp) return '—';
  try {
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return timestamp;
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return timestamp;
  }
};

/**
 * Checks whether approved_at should be displayed based on run status.
 * Acceptance criteria: Displays approved_at date timestamp when status is approved or paid.
 */
export const shouldDisplayApprovedAt = (status: string, approvedAt?: string | null): boolean => {
  const normalized = (status || '').toUpperCase().trim();
  return (normalized === 'APPROVED' || normalized === 'PAID') && !!approvedAt;
};

/**
 * Filters PayrollRun records by search query (id, company_id, merchant_id, names) and status.
 */
export const filterPayrollRuns = (
  runs: PayrollRun[],
  searchQuery = '',
  statusFilter: 'ALL' | PayrollRunStatus | string = 'ALL',
): PayrollRun[] => {
  const term = searchQuery.trim().toLowerCase();
  const filterStatus = (statusFilter || 'ALL').toUpperCase().trim();

  return runs.filter((run) => {
    // Status filter
    if (filterStatus !== 'ALL') {
      const runStatus = (run.status || '').toUpperCase().trim();
      if (runStatus !== filterStatus) return false;
    }

    // Search query
    if (!term) return true;

    const id = String(run.id || '').toLowerCase();
    const companyId = String(run.company_id || '').toLowerCase();
    const merchantId = String(run.merchant_id || '').toLowerCase();
    const companyName = String(run.company_name || '').toLowerCase();
    const merchantName = String(run.merchant_name || '').toLowerCase();
    const status = String(run.status || '').toLowerCase();
    const pStart = String(run.period_start || '').toLowerCase();
    const pEnd = String(run.period_end || '').toLowerCase();

    return (
      id.includes(term) ||
      companyId.includes(term) ||
      merchantId.includes(term) ||
      companyName.includes(term) ||
      merchantName.includes(term) ||
      status.includes(term) ||
      pStart.includes(term) ||
      pEnd.includes(term)
    );
  });
};

/**
 * Computes summary KPI metrics across active payroll runs:
 * - Active Runs: Count of cycles in non-terminal execution states (DRAFT, CALCULATED, APPROVED)
 * - Draft Runs: Count of cycles in DRAFT status
 * - Approved Runs: Count of cycles in APPROVED status
 * - Total Paid Volume: Sum of total_net / total_gross for PAID runs
 */
export const calculatePayrollRunsMetrics = (runs: PayrollRun[]): PayrollRunsMetrics => {
  let draftCount = 0;
  let calculatedCount = 0;
  let approvedCount = 0;
  let paidCount = 0;
  let totalPaidVolume = 0;

  for (const run of runs) {
    if (run.deleted_at) continue;

    const status = (run.status || '').toUpperCase().trim();

    if (status === 'DRAFT') {
      draftCount++;
    } else if (status === 'CALCULATED') {
      calculatedCount++;
    } else if (status === 'APPROVED') {
      approvedCount++;
    } else if (status === 'PAID') {
      paidCount++;
      const paidAmt = parseMonetaryValue(run.total_net ?? run.total_gross ?? 0);
      totalPaidVolume += paidAmt;
    }
  }

  const activeRunsCount = draftCount + calculatedCount + approvedCount;

  return {
    totalRuns: runs.length,
    activeRunsCount,
    draftRunsCount: draftCount,
    calculatedRunsCount: calculatedCount,
    approvedRunsCount: approvedCount,
    paidRunsCount: paidCount,
    totalPaidVolume,
  };
};

/**
 * Filters PayrollRun records by search query, status, and period date boundaries.
 */
export const filterPayrollRunsWithDateRange = (
  runs: PayrollRun[],
  searchQuery = '',
  statusFilter: 'ALL' | PayrollRunStatus | string = 'ALL',
  startDate?: string,
  endDate?: string,
): PayrollRun[] => {
  let result = filterPayrollRuns(runs, searchQuery, statusFilter);

  if (startDate) {
    result = result.filter((r) => !r.period_start || r.period_start >= startDate);
  }

  if (endDate) {
    result = result.filter((r) => !r.period_end || r.period_end <= endDate);
  }

  return result;
};

/**
 * Generates NACHA / ACH banking transmission content for direct deposit disbursement.
 */
export const generateBankAchContent = (runs: PayrollRun[]): string => {
  const dateFormatted = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const timeFormatted = new Date().toTimeString().slice(0, 5).replace(/:/g, '');

  // File Header Record (Type 1)
  const header = `101 123456789 987654321${dateFormatted}${timeFormatted}A094101BANK ACH CLEARINGHOUSE   PAYROLL DISBURSEMENT  `;

  // Batch Header Record (Type 5)
  const batchHeader = `5200PAYROLL EXECUTION       1234567890PPDDIRECT DEP${dateFormatted}${dateFormatted}   112345670000001`;

  let totalCreditCents = 0;
  let entryCount = 0;

  // Entry Detail Records (Type 6)
  const entries = runs.map((run, idx) => {
    entryCount++;
    const netPay = parseMonetaryValue(run.total_net ?? run.total_gross ?? 0);
    const cents = Math.round(netPay * 100);
    totalCreditCents += cents;

    const traceNum = String(idx + 1).padStart(7, '0');
    const compId = String(run.company_id || 'COMP').padEnd(10, ' ').slice(0, 10);
    const merchId = String(run.merchant_id || 'MERCH').padEnd(10, ' ').slice(0, 10);
    const runIdStr = String(run.id).padStart(6, '0');
    const centsStr = String(cents).padStart(10, '0');

    return `622123456789${runIdStr.padEnd(17, ' ')}${centsStr}${compId}${merchId}S01234567${traceNum}`;
  });

  // Batch Control Record (Type 8)
  const entryCountStr = String(entryCount).padStart(6, '0');
  const totalCreditStr = String(totalCreditCents).padStart(12, '0');
  const batchControl = `8200${entryCountStr}000000000000000000000000${totalCreditStr}1234567890                         12345670000001`;

  // File Control Record (Type 9)
  const fileControl = `9000001000001${entryCountStr}000000000000000000000000${totalCreditStr}                                       `;

  return [header, batchHeader, ...entries, batchControl, fileControl].join('\n');
};

/**
 * Triggers a browser download of the bank ACH NACHA file.
 */
export const downloadBankAchFile = (
  runs: PayrollRun[],
  filename = `payroll_ach_${new Date().toISOString().slice(0, 10)}.ach`,
): string => {
  const achContent = generateBankAchContent(runs);
  if (typeof document !== 'undefined') {
    const encodedUri = 'data:text/plain;charset=utf-8,\uFEFF' + encodeURIComponent(achContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return achContent;
};

/**
 * Batch approves payroll runs:
 * Sets status = 'APPROVED' and records timestamp approved_at = NOW()
 * Acceptance Criteria: Executing [ APPROVE SELECTED RUNS ] updates status to APPROVED and records timestamp.
 */
export const batchApprovePayrollRuns = (
  runs: PayrollRun[],
  selectedIds?: (string | number)[],
): { updatedRuns: PayrollRun[]; approvedRuns: PayrollRun[] } => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const idSet = hasSelection ? new Set(selectedIds.map(String)) : null;
  const now = new Date().toISOString();

  const approvedRuns: PayrollRun[] = [];

  const updatedRuns = runs.map((run) => {
    const isTarget = idSet
      ? idSet.has(String(run.id))
      : String(run.status).toUpperCase() === 'CALCULATED';

    if (isTarget) {
      const approved: PayrollRun = {
        ...run,
        status: 'APPROVED',
        approved_at: now,
      };
      approvedRuns.push(approved);
      return approved;
    }
    return run;
  });

  return { updatedRuns, approvedRuns };
};

/**
 * Batch calculates payroll runs:
 * Transitions DRAFT runs to CALCULATED status
 */
export const batchCalculatePayrollRuns = (
  runs: PayrollRun[],
  selectedIds?: (string | number)[],
): { updatedRuns: PayrollRun[]; calculatedRuns: PayrollRun[] } => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const idSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  const calculatedRuns: PayrollRun[] = [];

  const updatedRuns = runs.map((run) => {
    const isTarget = idSet
      ? idSet.has(String(run.id))
      : String(run.status).toUpperCase() === 'DRAFT';

    if (isTarget && (String(run.status).toUpperCase() === 'DRAFT' || hasSelection)) {
      const calcRun: PayrollRun = {
        ...run,
        status: 'CALCULATED',
      };
      calculatedRuns.push(calcRun);
      return calcRun;
    }
    return run;
  });

  return { updatedRuns, calculatedRuns };
};

/**
 * Batch disburses payments for payroll runs:
 * Transitions APPROVED runs to PAID status
 */
export const batchDisbursePayrollRuns = (
  runs: PayrollRun[],
  selectedIds?: (string | number)[],
): { updatedRuns: PayrollRun[]; disbursedRuns: PayrollRun[] } => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const idSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  const disbursedRuns: PayrollRun[] = [];

  const updatedRuns = runs.map((run) => {
    const isTarget = idSet
      ? idSet.has(String(run.id))
      : String(run.status).toUpperCase() === 'APPROVED';

    if (isTarget && (String(run.status).toUpperCase() === 'APPROVED' || hasSelection)) {
      const disbursed: PayrollRun = {
        ...run,
        status: 'PAID',
      };
      disbursedRuns.push(disbursed);
      return disbursed;
    }
    return run;
  });

  return { updatedRuns, disbursedRuns };
};




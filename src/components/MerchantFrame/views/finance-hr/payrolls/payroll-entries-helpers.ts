import { API_BASE, apiRequest, authHeaders } from '@/shared/api/http';
import { ApiError, getApiErrorDetails } from '@/shared/lib/api-error';
import { redirectToLogin } from '@/platform/auth/lib/auth-storage';
import type {
  AchBankRoutingFormat,
  AchBatchTransmissionResult,
  BatchDisbursementConfirmationResult,
  CanonicalTransferStatus,
  ConvertTimeSyncDataDto,
  ConvertTimeSyncDto,
  GenerateAchFileDto,
  GeneratedAchFileResponse,
  MappedPayrollDisbursementRow,
  PayrollAdjustment,
  PayrollAdjustmentType,
  PayrollAdjustmentsMetrics,
  PayrollCalculationVerification,
  PayrollDisbursement,
  PayrollDisbursementMetrics,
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
  PayrollTimeLogEntry,
  PayrollTimeSyncMetrics,
  PayrollTipSettlement,
  PayrollTipsCashMovement,
  PayrollTipsMetrics,
  RetryFailedDisbursementsResult,
  SyncPayrollTipsDataDto,
  SyncPayrollTipsDto,
  CollaboratorTipAllocation,
  TipAllocationMappingStatus,
  TipCashDrawerReconciliationResult,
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
    id: 'payroll-time-sync',
    label: 'TIME ENTRIES SYNC',
    path: '/finance-hr/payrolls/time-sync',
    featureId: 'payroll-time-sync',
    icon: 'schedule',
  },
  {
    id: 'payroll-tips',
    label: 'TIPS INTEGRATION',
    path: '/finance-hr/payrolls/tips',
    featureId: 'payroll-tips',
    icon: 'card_giftcard',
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
  {
    id: 'payroll-disbursements',
    label: 'BANK DISBURSEMENTS',
    path: '/finance-hr/payrolls/disbursements',
    featureId: 'payroll-disbursements',
    icon: 'account_balance',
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
    if (tabLower.includes('disburs') || tabLower === 'ach' || tabLower.includes('ach-control')) {
      return 'payroll-disbursements';
    }
    if (tabLower.includes('tip')) return 'payroll-tips';
    if (tabLower.includes('sync') || tabLower.includes('time')) return 'payroll-time-sync';
    if (tabLower.includes('adjustment')) return 'payroll-adjustments';
    if (tabLower.includes('tax')) return 'payroll-tax-detail';
    if (tabLower.includes('run')) return 'payroll-runs';
    if (tabLower.includes('entri')) return 'payroll-entries';
    return activeTab as PayrollSubModuleId;
  }

  if (currentRoute) {
    const routeLower = currentRoute.toLowerCase().split('?')[0].split('#')[0].replace(/\/+$/, '');
    if (
      routeLower.includes('payroll-disbursement') ||
      routeLower.includes('/payrolls/disbursements') ||
      routeLower.includes('/payrolls/bank-disbursements') ||
      routeLower.includes('/payrolls/ach') ||
      routeLower.endsWith('/disbursements') ||
      routeLower.endsWith('/ach')
    ) {
      return 'payroll-disbursements';
    }
    if (
      routeLower.includes('payroll-tips') ||
      routeLower.includes('/payrolls/tips') ||
      routeLower.includes('/payrolls/tip-pool') ||
      routeLower.includes('/payrolls/tips-integration') ||
      routeLower.endsWith('/tips') ||
      routeLower.endsWith('/tip-pool')
    ) {
      return 'payroll-tips';
    }
    if (
      routeLower.includes('time-sync') ||
      routeLower.includes('/payrolls/time') ||
      routeLower.includes('/payrolls/time-entries') ||
      routeLower.endsWith('/time-sync') ||
      routeLower.endsWith('/time')
    ) {
      return 'payroll-time-sync';
    }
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
    const status = String(run.status).toUpperCase().trim();
    const matchesScope = !idSet || idSet.has(String(run.id));

    // Only CALCULATED cycles can transition to APPROVED; terminal PAID cycles are immutable
    if (matchesScope && status === 'CALCULATED') {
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
    const status = String(run.status).toUpperCase().trim();
    const matchesScope = !idSet || idSet.has(String(run.id));

    // Only DRAFT cycles can transition to CALCULATED; terminal PAID cycles are immutable
    if (matchesScope && status === 'DRAFT') {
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
    const status = String(run.status).toUpperCase().trim();
    const matchesScope = !idSet || idSet.has(String(run.id));

    // Only APPROVED cycles can transition to PAID; terminal PAID cycles are immutable
    if (matchesScope && status === 'APPROVED') {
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

/**
 * Formats a numeric value representing hours into a clean string (e.g. "160.00 hrs" or "160 hrs").
 */
export const formatHours = (
  hours: number | string | undefined | null,
  suffix = ' hrs',
  minDecimals?: number,
): string => {
  const num = parseMonetaryValue(hours);
  const min = minDecimals !== undefined ? minDecimals : (Number.isInteger(num) ? 0 : 1);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: min,
    maximumFractionDigits: 2,
  });
  return suffix ? `${formatted}${suffix}` : formatted;
};

/**
 * Computes synchronization metrics between HR attendance records and active payroll runs:
 * - Total Hours Logged: SUM(regular_hours + overtime_hours + double_overtime_hours) or explicit total_hours
 * - Regular Hours: SUM(regular_hours)
 * - Overtime Hours: SUM(overtime_hours + double_overtime_hours)
 */
export const calculateTimeSyncMetrics = (
  entries: Array<{
    regular_hours?: number | string;
    overtime_hours?: number | string;
    double_overtime_hours?: number | string;
    total_hours?: number | string;
    [key: string]: unknown;
  }> = [],
): PayrollTimeSyncMetrics => {
  let regularHours = 0;
  let overtimeHours = 0;
  let doubleOvertimeHours = 0;
  let totalHoursLogged = 0;

  for (const entry of entries) {
    const reg = parseMonetaryValue(entry.regular_hours);
    const ot = parseMonetaryValue(entry.overtime_hours);
    const dot = parseMonetaryValue(entry.double_overtime_hours);
    const explicitTotal = parseMonetaryValue(entry.total_hours);

    regularHours += reg;
    overtimeHours += ot;
    doubleOvertimeHours += dot;

    if (explicitTotal > 0) {
      totalHoursLogged += explicitTotal;
    } else {
      totalHoursLogged += (reg + ot + dot);
    }
  }

  return {
    totalHoursLogged,
    regularHours,
    overtimeHours: overtimeHours + doubleOvertimeHours,
    doubleOvertimeHours,
    syncedEntriesCount: entries.length,
  };
};

/**
 * Normalizes sync status for a time log entry into 'SYNCED' | 'PENDING'.
 */
export const normalizeSyncStatus = (
  entry: PayrollTimeLogEntry,
): 'SYNCED' | 'PENDING' => {
  const statusStr = String(entry.sync_status || entry.status || '').toUpperCase();
  if (statusStr === 'SYNCED') return 'SYNCED';
  if (statusStr === 'PENDING') return 'PENDING';
  if (entry.payroll_entry_id !== undefined && entry.payroll_entry_id !== null && entry.payroll_entry_id !== '') {
    return 'SYNCED';
  }
  if (entry.synced === true || entry.approved === true) {
    return 'SYNCED';
  }
  return 'PENDING';
};

/**
 * Filters a list of PayrollTimeLogEntry records by search query and sync status filter.
 */
export const filterTimeLogs = (
  logs: PayrollTimeLogEntry[],
  searchQuery = '',
  syncStatusFilter: 'ALL' | 'SYNCED' | 'PENDING' | string = 'ALL',
): PayrollTimeLogEntry[] => {
  const term = searchQuery.trim().toLowerCase();
  const filterUpper = (syncStatusFilter || 'ALL').toUpperCase();

  return logs.filter((log) => {
    // Status check
    const status = normalizeSyncStatus(log);
    if (filterUpper !== 'ALL' && status !== filterUpper) {
      return false;
    }

    // Search query check
    if (!term) return true;

    const collabName = String(log.collaborator_name || '').toLowerCase();
    const collabId = String(log.collaborator_id || '').toLowerCase();
    const id = String(log.id || '').toLowerCase();
    const period = String(log.pay_period || log.payroll_period_start || '').toLowerCase();
    const reason = String(log.adjustment_reason || log.override_reason || '').toLowerCase();

    return (
      collabName.includes(term) ||
      collabId.includes(term) ||
      id.includes(term) ||
      period.includes(term) ||
      reason.includes(term)
    );
  });
};

/**
 * Formats calculation period from a time log entry.
 */
export const formatTimeLogPeriod = (entry: PayrollTimeLogEntry): string => {
  if (entry.pay_period) return String(entry.pay_period);
  if (entry.payroll_period_start && entry.payroll_period_end) {
    return `${entry.payroll_period_start} – ${entry.payroll_period_end}`;
  }
  if (entry.payroll_period_start) {
    return `Period starting ${entry.payroll_period_start}`;
  }
  return 'Current Cycle';
};

/**
 * Formats clock-in/out timestamps into human readable time.
 */
export const formatClockTime = (val: string | null | undefined): string => {
  if (!val) return '—';
  if (typeof val === 'string' && val.includes('T')) {
    const parsed = new Date(val);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }
  return String(val);
};

/**
 * Batch-converts time logs into payroll entries, calculating base pay and overtime pay.
 * Updates matching PayrollEntry records or generates new entries if none exist.
 */
/**
 * Returns true when a time log is an open punch (has clock_in, no clock_out, and 0 hours logged).
 * Open unfinished shifts should remain PENDING until clocked out or manually overridden.
 */
export const isOpenUnfinishedTimeLog = (log: PayrollTimeLogEntry): boolean => {
  const hasClockInWithoutClockOut = Boolean(log.clock_in) && !log.clock_out;
  if (!hasClockInWithoutClockOut) return false;
  const totalHours =
    parseMonetaryValue(log.regular_hours) +
    parseMonetaryValue(log.overtime_hours) +
    parseMonetaryValue(log.double_overtime_hours);
  return totalHours === 0;
};

/**
 * Batch converts HR attendance time logs into monetary compensation on PayrollEntry records
 * (`base_pay` and `overtime_pay`), summing all closed logs per collaborator and skipping
 * open unfinished punches without a clock-out.
 */
export const convertTimeLogsToPayrollEntries = (
  entries: PayrollEntry[],
  timeLogs: PayrollTimeLogEntry[],
  options: {
    defaultHourlyRate?: number;
    overtimeMultiplier?: number;
    doubleOvertimeMultiplier?: number;
    selectedLogIds?: (string | number)[];
  } = {},
): {
  updatedEntries: PayrollEntry[];
  updatedLogs: PayrollTimeLogEntry[];
  convertedCount: number;
} => {
  const defaultRate = options.defaultHourlyRate ?? 25;
  const otMult = options.overtimeMultiplier ?? 1.5;
  const dotMult = options.doubleOvertimeMultiplier ?? 2.0;

  const hasSelection = options.selectedLogIds !== undefined && options.selectedLogIds.length > 0;
  const selectedSet = hasSelection ? new Set(options.selectedLogIds!.map(String)) : null;

  const logsToProcess = timeLogs.filter((log) => {
    if (isOpenUnfinishedTimeLog(log)) return false;
    if (selectedSet) return selectedSet.has(String(log.id));
    return true;
  });

  const processedLogIds = new Set(logsToProcess.map((l) => String(l.id)));

  const logMatchesEntry = (log: PayrollTimeLogEntry, entry: PayrollEntry): boolean => {
    if (log.payroll_entry_id && String(log.payroll_entry_id) === String(entry.id)) {
      return true;
    }
    if (
      entry.collaborator_id &&
      log.collaborator_id &&
      String(entry.collaborator_id) === String(log.collaborator_id)
    ) {
      return true;
    }
    if (
      entry.collaborator_name &&
      log.collaborator_name &&
      entry.collaborator_name.toLowerCase() === log.collaborator_name.toLowerCase()
    ) {
      return true;
    }
    return String(entry.id) === String(log.id);
  };

  // Map each entry by summing ALL matching logs for that collaborator/entry
  const updatedEntries: PayrollEntry[] = entries.map((entry) => {
    const matchingLogs = logsToProcess.filter((log) => logMatchesEntry(log, entry));

    if (matchingLogs.length === 0) {
      return entry;
    }

    const regHours =
      Math.round(
        matchingLogs.reduce((sum, l) => sum + parseMonetaryValue(l.regular_hours), 0) * 100,
      ) / 100;
    const otHours =
      Math.round(
        matchingLogs.reduce((sum, l) => sum + parseMonetaryValue(l.overtime_hours), 0) * 100,
      ) / 100;
    const dotHours =
      Math.round(
        matchingLogs.reduce((sum, l) => sum + parseMonetaryValue(l.double_overtime_hours), 0) *
          100,
      ) / 100;

    // Rate resolution
    let rate = defaultRate;
    const existingBase = parseMonetaryValue(entry.base_pay);
    const existingRegHours = Number(entry.regular_hours || 0);
    const ratedLog = matchingLogs.find((l) => parseMonetaryValue(l.hourly_rate) > 0);

    if (ratedLog && ratedLog.hourly_rate) {
      rate = parseMonetaryValue(ratedLog.hourly_rate);
    } else if (entry.hourly_rate) {
      rate = parseMonetaryValue(entry.hourly_rate);
    } else if (existingBase > 0 && existingRegHours > 0) {
      rate = existingBase / existingRegHours;
    }

    const calculatedBasePay = Math.round(regHours * rate * 100) / 100;
    const calculatedOvertimePay =
      Math.round((otHours * rate * otMult + dotHours * rate * dotMult) * 100) / 100;

    const tips = parseMonetaryValue(entry.tips_amount ?? entry.tips);
    const bonuses = parseMonetaryValue(entry.bonuses);
    const deductions = parseMonetaryValue(entry.deductions);
    const taxes = parseMonetaryValue(entry.tax_total);

    const grossTotal =
      Math.round((calculatedBasePay + calculatedOvertimePay + tips + bonuses - deductions) * 100) /
      100;
    const netTotal = Math.round(Math.max(0, grossTotal - taxes) * 100) / 100;

    return {
      ...entry,
      regular_hours: regHours,
      overtime_hours: otHours,
      double_overtime_hours: dotHours,
      base_pay: calculatedBasePay,
      overtime_pay: calculatedOvertimePay,
      gross_total: grossTotal,
      net_total: netTotal,
      status: 'CALCULATED',
      updated_at: new Date().toISOString(),
    };
  });

  // Group unmapped logs by collaborator so multiple shifts for the same employee sum into 1 entry
  const unmappedLogs = logsToProcess.filter(
    (log) => !updatedEntries.some((entry) => logMatchesEntry(log, entry)),
  );

  const groupedUnmapped = new Map<string, PayrollTimeLogEntry[]>();
  for (const log of unmappedLogs) {
    const groupKey =
      log.collaborator_id !== undefined && log.collaborator_id !== null
        ? `collab-${log.collaborator_id}`
        : log.collaborator_name
        ? `name-${log.collaborator_name.trim().toLowerCase()}`
        : `log-${log.id}`;
    const existingGroup = groupedUnmapped.get(groupKey) ?? [];
    existingGroup.push(log);
    groupedUnmapped.set(groupKey, existingGroup);
  }

  for (const groupLogs of groupedUnmapped.values()) {
    const primary = groupLogs[0];
    const regHours =
      Math.round(
        groupLogs.reduce((sum, l) => sum + parseMonetaryValue(l.regular_hours), 0) * 100,
      ) / 100;
    const otHours =
      Math.round(
        groupLogs.reduce((sum, l) => sum + parseMonetaryValue(l.overtime_hours), 0) * 100,
      ) / 100;
    const dotHours =
      Math.round(
        groupLogs.reduce((sum, l) => sum + parseMonetaryValue(l.double_overtime_hours), 0) * 100,
      ) / 100;
    const ratedLog = groupLogs.find((l) => parseMonetaryValue(l.hourly_rate) > 0);
    const rate = parseMonetaryValue(ratedLog?.hourly_rate) || defaultRate;

    const basePay = Math.round(regHours * rate * 100) / 100;
    const otPay =
      Math.round((otHours * rate * otMult + dotHours * rate * dotMult) * 100) / 100;
    const gross = Math.round((basePay + otPay) * 100) / 100;

    const newEntry: PayrollEntry = {
      id: primary.payroll_entry_id || `PE-${primary.id}`,
      entry_id: primary.payroll_entry_id || `PE-${primary.id}`,
      payroll_run_id: primary.payroll_run_id || 1,
      collaborator_id: primary.collaborator_id,
      collaborator_name:
        primary.collaborator_name || `Collaborator #${primary.collaborator_id || primary.id}`,
      regular_hours: regHours,
      overtime_hours: otHours,
      double_overtime_hours: dotHours,
      base_pay: basePay,
      overtime_pay: otPay,
      gross_total: gross,
      tax_total: 0,
      net_total: gross,
      status: 'CALCULATED',
      created_at: new Date().toISOString(),
    };
    updatedEntries.push(newEntry);
  }

  // Update processed (closed) time logs to SYNCED status; open logs stay PENDING
  const updatedLogs: PayrollTimeLogEntry[] = timeLogs.map((log) => {
    if (processedLogIds.has(String(log.id))) {
      const matchedEntry = updatedEntries.find((e) => logMatchesEntry(log, e));

      return {
        ...log,
        sync_status: 'SYNCED',
        payroll_entry_id: matchedEntry ? matchedEntry.id : log.payroll_entry_id || `PE-${log.id}`,
      };
    }
    return log;
  });

  return {
    updatedEntries,
    updatedLogs,
    convertedCount: logsToProcess.length,
  };
};

/**
 * Generates CSV content for a Time Entries Audit Report.
 */
export const generateTimeAuditCsv = (timeLogs: PayrollTimeLogEntry[]): string => {
  const headers = [
    'Log ID',
    'Collaborator ID',
    'Collaborator Name',
    'Calculation Period',
    'Clock In',
    'Clock Out',
    'Regular Hours',
    'Overtime Hours',
    'Total Hours',
    'Sync Status',
    'Linked Entry ID',
    'Overridden',
    'Adjustment Reason',
    'Edited By',
    'Edited At',
  ];

  const escapeCsv = (str: unknown): string => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = timeLogs.map((log) => {
    return [
      escapeCsv(log.id),
      escapeCsv(log.collaborator_id ?? ''),
      escapeCsv(log.collaborator_name ?? ''),
      escapeCsv(formatTimeLogPeriod(log)),
      escapeCsv(log.clock_in ?? ''),
      escapeCsv(log.clock_out ?? ''),
      escapeCsv(log.regular_hours ?? 0),
      escapeCsv(log.overtime_hours ?? 0),
      escapeCsv(
        log.total_hours ??
          Number(log.regular_hours || 0) + Number(log.overtime_hours || 0),
      ),
      escapeCsv(normalizeSyncStatus(log)),
      escapeCsv(log.payroll_entry_id ?? ''),
      escapeCsv(log.is_overridden ? 'YES' : 'NO'),
      escapeCsv(log.adjustment_reason ?? ''),
      escapeCsv(log.edited_by ?? ''),
      escapeCsv(log.edited_at ?? ''),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
};

/**
 * Triggers browser download for time audit CSV and returns generated string.
 */
export const downloadTimeAuditCsv = (
  timeLogs: PayrollTimeLogEntry[],
  filename = 'time_audit_export.csv',
): string => {
  const csvContent = generateTimeAuditCsv(timeLogs);
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return csvContent;
};

/**
 * Clears unpaid / pending time logs from dataset.
 */
export const clearUnpaidTimeLogs = (
  timeLogs: PayrollTimeLogEntry[],
  selectedIds?: (string | number)[],
): { remainingLogs: PayrollTimeLogEntry[]; clearedLogs: PayrollTimeLogEntry[] } => {
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const selectedSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  const remainingLogs: PayrollTimeLogEntry[] = [];
  const clearedLogs: PayrollTimeLogEntry[] = [];

  for (const log of timeLogs) {
    const isTarget = selectedSet
      ? selectedSet.has(String(log.id))
      : normalizeSyncStatus(log) === 'PENDING';

    if (isTarget && (normalizeSyncStatus(log) === 'PENDING' || hasSelection)) {
      clearedLogs.push(log);
    } else {
      remainingLogs.push(log);
    }
  }

  return { remainingLogs, clearedLogs };
};

/**
 * Computes POS Tip Pool & Direct Tip Distribution KPI metrics for a payroll cycle:
 * - Total Tips Pooled: SUM of pooled tips (explicit pooled_amount or records originating from tip pools)
 * - Total Tips Distributed: SUM of settled/distributed/imported tips (direct + pooled distributions)
 * - Pending Settlements: Count and total monetary amount of settlements awaiting settlement/payroll import
 */
export const calculatePayrollTipsMetrics = (
  settlements: PayrollTipSettlement[] = [],
): PayrollTipsMetrics => {
  let totalTipsPooled = 0;
  let totalTipsDistributed = 0;
  let pendingSettlementsAmount = 0;
  let pendingSettlementsCount = 0;
  let directTipsTotal = 0;
  let pooledRecordsCount = 0;
  let distributedRecordsCount = 0;
  let activeRecordsCount = 0;

  for (const item of settlements) {
    if (item.deleted_at) continue;

    const status = String(item.status ?? '').toUpperCase().trim();
    if (status === 'CANCELLED') continue;

    activeRecordsCount++;

    const explicitPooled =
      item.pooled_amount !== undefined && item.pooled_amount !== null && item.pooled_amount !== ''
        ? parseMonetaryValue(item.pooled_amount)
        : null;
    const explicitDirect =
      item.direct_amount !== undefined && item.direct_amount !== null && item.direct_amount !== ''
        ? parseMonetaryValue(item.direct_amount)
        : null;
    const explicitDistributed =
      item.distributed_amount !== undefined &&
      item.distributed_amount !== null &&
      item.distributed_amount !== ''
        ? parseMonetaryValue(item.distributed_amount)
        : null;

    const baseAmount = parseMonetaryValue(item.total_amount ?? item.amount ?? 0);
    const source = String(item.tip_source ?? '').toUpperCase().trim();
    const distType = String(item.distribution_type ?? '').toUpperCase().trim();
    const isPooledRecord =
      source === 'POOLED' ||
      source === 'POOL' ||
      source === 'TIP_POOL' ||
      Boolean(item.tip_pool_id) ||
      Boolean(item.tip_pool_name) ||
      (distType !== '' && distType !== 'DIRECT');
    const isDirectRecord = source === 'DIRECT' || distType === 'DIRECT';

    // 1. Pooled tips accumulation
    if (explicitPooled !== null) {
      totalTipsPooled += explicitPooled;
      if (explicitPooled > 0) pooledRecordsCount++;
    } else if (isPooledRecord) {
      totalTipsPooled += baseAmount;
      pooledRecordsCount++;
    }

    // Direct tips tracking
    if (explicitDirect !== null) {
      directTipsTotal += explicitDirect;
    } else if (isDirectRecord) {
      directTipsTotal += baseAmount;
    }

    // 2. Distributed vs. Pending settlement classification
    const isSettledOrDistributed =
      status === 'SETTLED' ||
      status === 'DISTRIBUTED' ||
      status === 'IMPORTED' ||
      status === 'PAID' ||
      Boolean(item.settled_at);

    const isPending = status === 'PENDING' || (!isSettledOrDistributed && status !== 'CANCELLED');

    if (explicitDistributed !== null) {
      totalTipsDistributed += explicitDistributed;
      if (explicitDistributed > 0) distributedRecordsCount++;
      if (isPending) {
        pendingSettlementsCount++;
        const remainingPending =
          baseAmount > explicitDistributed ? baseAmount - explicitDistributed : baseAmount;
        pendingSettlementsAmount += remainingPending;
      }
    } else if (isSettledOrDistributed) {
      const distAmt =
        baseAmount > 0 ? baseAmount : (explicitPooled ?? 0) + (explicitDirect ?? 0);
      totalTipsDistributed += distAmt;
      distributedRecordsCount++;
    } else if (isPending) {
      const pendingAmt =
        baseAmount > 0 ? baseAmount : (explicitPooled ?? 0) + (explicitDirect ?? 0);
      pendingSettlementsAmount += pendingAmt;
      pendingSettlementsCount++;
    }
  }

  return {
    totalTipsPooled: Math.round(totalTipsPooled * 100) / 100,
    totalTipsDistributed: Math.round(totalTipsDistributed * 100) / 100,
    pendingSettlementsAmount: Math.round(pendingSettlementsAmount * 100) / 100,
    pendingSettlementsCount,
    directTipsTotal: Math.round(directTipsTotal * 100) / 100,
    pooledRecordsCount,
    distributedRecordsCount,
    totalRecordsCount: activeRecordsCount,
  };
};

const roundToTwoDecimals = (val: number): number => Math.round((val + Number.EPSILON) * 100) / 100;

/**
 * Extracts a YYYY-MM-DD date string from an ISO datetime or date string for safe period comparison.
 */
const extractIsoDateOnly = (dateStr?: string | null): string | null => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
};

/**
 * Resolves a human-friendly collaborator name from a tip settlement record.
 */
export const getTipSettlementCollaboratorName = (settlement: PayrollTipSettlement): string => {
  if (settlement.collaborator_name && String(settlement.collaborator_name).trim()) {
    return String(settlement.collaborator_name).trim();
  }
  const nested = settlement.collaborator as
    | { name?: string; first_name?: string; last_name?: string }
    | undefined;
  if (nested?.name && nested.name.trim()) {
    return nested.name.trim();
  }
  if (nested?.first_name || nested?.last_name) {
    return `${nested.first_name ?? ''} ${nested.last_name ?? ''}`.trim();
  }
  if (settlement.collaborator_id !== undefined && settlement.collaborator_id !== '') {
    return `Collaborator #${settlement.collaborator_id}`;
  }
  return `Staff #${settlement.id}`;
};

/**
 * Aggregates POS tip settlement records by collaborator for the active payroll period,
 * computing pooled tips, direct tips, total distributions (2-decimal precision), and
 * reconciliation status against PayrollEntry.tips_amount.
 */
export const aggregateTipSettlementsByCollaborator = (
  settlements: PayrollTipSettlement[] = [],
  payrollEntries: PayrollEntry[] = [],
  options: {
    periodStart?: string;
    periodEnd?: string;
    confirmedCollaboratorKeys?: Set<string>;
  } = {},
): CollaboratorTipAllocation[] => {
  const startOnly = extractIsoDateOnly(options.periodStart);
  const endOnly = extractIsoDateOnly(options.periodEnd);

  // Filter active settlements for the requested payroll period
  const eligibleSettlements = settlements.filter((item) => {
    if (item.deleted_at) return false;
    const status = String(item.status ?? '').toUpperCase().trim();
    if (status === 'CANCELLED') return false;

    if (startOnly || endOnly) {
      // Use earning/creation date first so confirming a prior payroll period after period_end
      // does not shift the settlement outside its payroll cycle window.
      const recordDate = extractIsoDateOnly(item.created_at ?? item.settled_at);
      if (recordDate) {
        if (startOnly && recordDate < startOnly) return false;
        if (endOnly && recordDate > endOnly) return false;
      }
    }

    return true;
  });

  // Group settlements by collaborator key
  const groupMap = new Map<
    string,
    {
      collaboratorKey: string;
      collaborator_id?: string | number;
      collaborator_name: string;
      collaborator_role?: string;
      pooledTipsAmount: number;
      directTipsAmount: number;
      settledAmount: number;
      pendingAmount: number;
      tipPoolNames: Set<string>;
      payrollEntryId?: string | number | null;
      settlements: PayrollTipSettlement[];
      allConfirmed: boolean;
      latestConfirmedAt?: string | null;
    }
  >();

  for (const item of eligibleSettlements) {
    const collabName = getTipSettlementCollaboratorName(item);
    const key =
      item.collaborator_id !== undefined &&
      item.collaborator_id !== null &&
      String(item.collaborator_id).trim() !== ''
        ? `collab-${String(item.collaborator_id).trim()}`
        : `name-${collabName.toLowerCase()}`;

    const nestedCollab = item.collaborator as { role?: string } | undefined;
    const role = item.collaborator_role || nestedCollab?.role;

    let bucket = groupMap.get(key);
    if (!bucket) {
      bucket = {
        collaboratorKey: key,
        collaborator_id: item.collaborator_id,
        collaborator_name: collabName,
        collaborator_role: role,
        pooledTipsAmount: 0,
        directTipsAmount: 0,
        settledAmount: 0,
        pendingAmount: 0,
        tipPoolNames: new Set<string>(),
        payrollEntryId: item.payroll_entry_id ?? null,
        settlements: [],
        allConfirmed: true,
        latestConfirmedAt: null,
      };
      groupMap.set(key, bucket);
    }

    if (!bucket.collaborator_role && role) {
      bucket.collaborator_role = role;
    }
    if (!bucket.payrollEntryId && item.payroll_entry_id) {
      bucket.payrollEntryId = item.payroll_entry_id;
    }
    if (item.tip_pool_name && String(item.tip_pool_name).trim()) {
      bucket.tipPoolNames.add(String(item.tip_pool_name).trim());
    }

    const explicitPooled =
      item.pooled_amount !== undefined && item.pooled_amount !== null && item.pooled_amount !== ''
        ? parseMonetaryValue(item.pooled_amount)
        : null;
    const explicitDirect =
      item.direct_amount !== undefined && item.direct_amount !== null && item.direct_amount !== ''
        ? parseMonetaryValue(item.direct_amount)
        : null;

    const baseAmount = parseMonetaryValue(item.total_amount ?? item.amount ?? 0);
    const source = String(item.tip_source ?? '').toUpperCase().trim();
    const distType = String(item.distribution_type ?? '').toUpperCase().trim();
    const isPooledRecord =
      source === 'POOLED' ||
      source === 'POOL' ||
      source === 'TIP_POOL' ||
      Boolean(item.tip_pool_id) ||
      Boolean(item.tip_pool_name) ||
      (distType !== '' && distType !== 'DIRECT');

    let recordTotal = baseAmount;
    if (explicitPooled !== null || explicitDirect !== null) {
      const p = explicitPooled ?? 0;
      const d = explicitDirect ?? 0;
      bucket.pooledTipsAmount += p;
      bucket.directTipsAmount += d;
      if (recordTotal <= 0) {
        recordTotal = p + d;
      }
    } else if (isPooledRecord) {
      bucket.pooledTipsAmount += baseAmount;
    } else {
      bucket.directTipsAmount += baseAmount;
    }

    const status = String(item.status ?? '').toUpperCase().trim();
    const isSettled =
      status === 'SETTLED' ||
      status === 'DISTRIBUTED' ||
      status === 'IMPORTED' ||
      status === 'PAID' ||
      Boolean(item.settled_at);

    if (isSettled) {
      bucket.settledAmount += recordTotal;
    } else {
      bucket.pendingAmount += recordTotal;
    }

    const isItemConfirmed =
      Boolean(item.is_confirmed) ||
      status === 'IMPORTED' ||
      (Boolean(item.payroll_entry_id) && isSettled);

    if (!isItemConfirmed) {
      bucket.allConfirmed = false;
    }
    if (typeof item.confirmed_at === 'string' && item.confirmed_at) {
      bucket.latestConfirmedAt = item.confirmed_at;
    }

    bucket.settlements.push(item);
  }

  // Convert buckets into sorted CollaboratorTipAllocation rows and match PayrollEntry
  const allocations: CollaboratorTipAllocation[] = [];

  for (const bucket of groupMap.values()) {
    const pooledTipsAmount = roundToTwoDecimals(bucket.pooledTipsAmount);
    const directTipsAmount = roundToTwoDecimals(bucket.directTipsAmount);
    const totalTipsAmount = roundToTwoDecimals(pooledTipsAmount + directTipsAmount);
    const settledAmount = roundToTwoDecimals(bucket.settledAmount);
    const pendingAmount = roundToTwoDecimals(bucket.pendingAmount);

    // Match against existing PayrollEntry
    const matchedEntry = payrollEntries.find((entry) => {
      if (
        bucket.payrollEntryId &&
        String(entry.id ?? entry.entry_id) === String(bucket.payrollEntryId)
      ) {
        return true;
      }
      if (
        bucket.collaborator_id !== undefined &&
        entry.collaborator_id !== undefined &&
        String(entry.collaborator_id) === String(bucket.collaborator_id)
      ) {
        return true;
      }
      const entryCollabName = getPayrollCollaboratorName(entry);
      if (
        entryCollabName &&
        entryCollabName.toLowerCase() === bucket.collaborator_name.toLowerCase()
      ) {
        return true;
      }
      return false;
    });

    const currentPayrollEntryTips = matchedEntry
      ? roundToTwoDecimals(parseMonetaryValue(matchedEntry.tips_amount ?? matchedEntry.tips ?? 0))
      : 0;
    const variance = roundToTwoDecimals(totalTipsAmount - currentPayrollEntryTips);

    const explicitlyConfirmed = Boolean(
      options.confirmedCollaboratorKeys?.has(bucket.collaboratorKey),
    );
    const matchedAndAligned =
      Boolean(matchedEntry) &&
      Math.abs(variance) < 0.005 &&
      pendingAmount === 0 &&
      totalTipsAmount > 0;

    const mappingStatus: TipAllocationMappingStatus =
      explicitlyConfirmed || (bucket.allConfirmed && Math.abs(variance) < 0.005) || matchedAndAligned
        ? 'CONFIRMED'
        : 'PENDING';

    allocations.push({
      collaboratorKey: bucket.collaboratorKey,
      collaborator_id: bucket.collaborator_id,
      collaborator_name: bucket.collaborator_name,
      collaborator_role: bucket.collaborator_role,
      pooledTipsAmount,
      directTipsAmount,
      totalTipsAmount,
      settledAmount,
      pendingAmount,
      settlementsCount: bucket.settlements.length,
      tipPoolNames: Array.from(bucket.tipPoolNames),
      payrollEntryId: matchedEntry?.id ?? matchedEntry?.entry_id ?? bucket.payrollEntryId ?? null,
      currentPayrollEntryTips,
      variance,
      mappingStatus,
      settlements: bucket.settlements,
      confirmedAt: bucket.latestConfirmedAt ?? null,
    });
  }

  return allocations.sort((a, b) => a.collaborator_name.localeCompare(b.collaborator_name));
};

/**
 * Filters aggregated collaborator tip allocations by search query and confirmation status.
 */
export const filterCollaboratorTipAllocations = (
  allocations: CollaboratorTipAllocation[],
  searchQuery = '',
  statusFilter: 'ALL' | TipAllocationMappingStatus | string = 'ALL',
): CollaboratorTipAllocation[] => {
  const term = searchQuery.trim().toLowerCase();
  const normalizedStatus = (statusFilter || 'ALL').toUpperCase().trim();

  return allocations.filter((row) => {
    if (normalizedStatus !== 'ALL' && row.mappingStatus !== normalizedStatus) {
      return false;
    }

    if (!term) return true;

    const name = row.collaborator_name.toLowerCase();
    const collabId = String(row.collaborator_id ?? '').toLowerCase();
    const role = String(row.collaborator_role ?? '').toLowerCase();
    const entryId = String(row.payrollEntryId ?? '').toLowerCase();
    const pools = row.tipPoolNames.join(' ').toLowerCase();

    return (
      name.includes(term) ||
      collabId.includes(term) ||
      role.includes(term) ||
      entryId.includes(term) ||
      pools.includes(term)
    );
  });
};

/**
 * Auto-updates PayrollEntry.tips_amount (and recalculates gross_total and net_total)
 * for a confirmed collaborator tip allocation. If no matching PayrollEntry exists yet,
 * creates a mapped PayrollEntry record for the collaborator.
 */
export const applyTipAllocationToPayrollEntries = (
  payrollEntries: PayrollEntry[],
  allocation: CollaboratorTipAllocation,
  payrollRunId?: string | number,
): { updatedEntry: PayrollEntry; updatedEntries: PayrollEntry[] } => {
  const tipsAmount = roundToTwoDecimals(allocation.totalTipsAmount);
  const nowIso = new Date().toISOString();

  let matchedIndex = -1;
  for (let i = 0; i < payrollEntries.length; i++) {
    const entry = payrollEntries[i];
    if (
      allocation.payrollEntryId &&
      String(entry.id ?? entry.entry_id) === String(allocation.payrollEntryId)
    ) {
      matchedIndex = i;
      break;
    }
    if (
      allocation.collaborator_id !== undefined &&
      entry.collaborator_id !== undefined &&
      String(entry.collaborator_id) === String(allocation.collaborator_id)
    ) {
      matchedIndex = i;
      break;
    }
    const entryName = getPayrollCollaboratorName(entry);
    if (entryName && entryName.toLowerCase() === allocation.collaborator_name.toLowerCase()) {
      matchedIndex = i;
      break;
    }
  }

  if (matchedIndex >= 0) {
    const existing = payrollEntries[matchedIndex];
    const basePay = parseMonetaryValue(existing.base_pay);
    const overtimePay = parseMonetaryValue(existing.overtime_pay);
    const doubleOvertimePay = parseMonetaryValue(existing.double_overtime_pay);
    const bonuses = parseMonetaryValue(existing.bonuses);
    const deductions = parseMonetaryValue(existing.deductions);
    const taxTotal = parseMonetaryValue(existing.tax_total);

    const grossTotal = roundToTwoDecimals(
      basePay + overtimePay + doubleOvertimePay + tipsAmount + bonuses - deductions,
    );
    const netTotal = roundToTwoDecimals(grossTotal - taxTotal);

    const updatedEntry: PayrollEntry = {
      ...existing,
      tips_amount: tipsAmount,
      tips: tipsAmount,
      gross_total: grossTotal,
      net_total: netTotal,
      updated_at: nowIso,
    };

    const updatedEntries = payrollEntries.map((entry, idx) =>
      idx === matchedIndex ? updatedEntry : entry,
    );

    return { updatedEntry, updatedEntries };
  }

  // No existing PayrollEntry found: synthesize a mapped entry so downstream views can consume it
  const syntheticId =
    allocation.payrollEntryId ||
    `PE-TIP-${allocation.collaborator_id ?? allocation.collaboratorKey}`;

  const createdEntry: PayrollEntry = {
    id: syntheticId,
    entry_id: syntheticId,
    payroll_run_id: payrollRunId ?? allocation.settlements[0]?.payroll_run_id ?? 1,
    collaborator_id: allocation.collaborator_id,
    collaborator_name: allocation.collaborator_name,
    base_pay: 0,
    overtime_pay: 0,
    double_overtime_pay: 0,
    tips_amount: tipsAmount,
    tips: tipsAmount,
    bonuses: 0,
    deductions: 0,
    gross_total: tipsAmount,
    tax_total: 0,
    net_total: tipsAmount,
    status: 'CALCULATED',
    created_at: nowIso,
    updated_at: nowIso,
  };

  return {
    updatedEntry: createdEntry,
    updatedEntries: [...payrollEntries, createdEntry],
  };
};

/**
 * Batch-synchronizes POS tip settlement totals directly into corresponding PayrollEntry.tips_amount
 * records, recalculating gross_total and net_total with 2-decimal precision.
 */
export const syncTipsToPayrollEntries = (
  payrollEntries: PayrollEntry[],
  tipSettlements: PayrollTipSettlement[],
  options: {
    payrollRunId?: string | number;
    periodStart?: string;
    periodEnd?: string;
    selectedSettlementIds?: (string | number)[];
    selectedCollaboratorKeys?: string[];
  } = {},
): {
  updatedEntries: PayrollEntry[];
  updatedSettlements: PayrollTipSettlement[];
  syncedCollaboratorsCount: number;
  totalTipsSynced: number;
} => {
  const hasSelectedSettlementIds =
    options.selectedSettlementIds !== undefined && options.selectedSettlementIds.length > 0;
  const selectedIdSet = hasSelectedSettlementIds
    ? new Set(options.selectedSettlementIds!.map(String))
    : null;

  const hasSelectedCollabKeys =
    options.selectedCollaboratorKeys !== undefined && options.selectedCollaboratorKeys.length > 0;
  const selectedCollabSet = hasSelectedCollabKeys
    ? new Set(options.selectedCollaboratorKeys!)
    : null;

  const targetSettlements = selectedIdSet
    ? tipSettlements.filter((s) => selectedIdSet.has(String(s.id)))
    : tipSettlements;

  let allocations = aggregateTipSettlementsByCollaborator(targetSettlements, payrollEntries, {
    periodStart: options.periodStart,
    periodEnd: options.periodEnd,
  });

  if (selectedCollabSet) {
    allocations = allocations.filter((a) => selectedCollabSet.has(a.collaboratorKey));
  }

  let runningEntries = [...payrollEntries];
  const nowIso = new Date().toISOString();
  const syncedSettlementEntryMap = new Map<string, string | number>();
  let totalTipsSynced = 0;

  for (const allocation of allocations) {
    const { updatedEntry, updatedEntries } = applyTipAllocationToPayrollEntries(
      runningEntries,
      allocation,
      options.payrollRunId,
    );
    runningEntries = updatedEntries;
    totalTipsSynced = roundToTwoDecimals(totalTipsSynced + allocation.totalTipsAmount);

    const entryId = updatedEntry.id ?? updatedEntry.entry_id ?? '';
    for (const s of allocation.settlements) {
      syncedSettlementEntryMap.set(String(s.id), entryId);
    }
  }

  const updatedSettlements = tipSettlements.map((item) => {
    const idKey = String(item.id);
    if (!syncedSettlementEntryMap.has(idKey)) return item;
    const mappedEntryId = syncedSettlementEntryMap.get(idKey);
    return {
      ...item,
      status: 'SETTLED',
      payroll_entry_id: mappedEntryId || item.payroll_entry_id,
      settled_at: item.settled_at ?? nowIso,
      is_confirmed: true,
      confirmed_at: nowIso,
    };
  });

  return {
    updatedEntries: runningEntries,
    updatedSettlements,
    syncedCollaboratorsCount: allocations.length,
    totalTipsSynced,
  };
};

/**
 * Reconciles POS tip settlements against Cash Drawer tip movements to surface
 * discrepancies before finalizing employee gross payroll totals.
 */
export const reconcileTipsWithCashDrawers = (
  tipSettlements: PayrollTipSettlement[] = [],
  cashTipMovements: PayrollTipsCashMovement[] = [],
): TipCashDrawerReconciliationResult => {
  const activeSettlements = tipSettlements.filter(
    (s) => !s.deleted_at && String(s.status ?? '').toUpperCase().trim() !== 'CANCELLED',
  );

  let totalCashTipsSettled = 0;
  let totalPayrollTips = 0;
  let pendingCashCount = 0;
  let pendingCashAmount = 0;
  const discrepancies: string[] = [];

  for (const s of activeSettlements) {
    const method = String(s.settlement_method ?? 'PAYROLL').toUpperCase().trim();
    const status = String(s.status ?? '').toUpperCase().trim();
    const amount = roundToTwoDecimals(parseMonetaryValue(s.total_amount ?? s.amount ?? 0));

    if (amount < 0) {
      discrepancies.push(`Settlement #${s.id} has a negative tip amount ($${amount.toFixed(2)}).`);
    }

    if (method === 'CASH') {
      if (status === 'PENDING') {
        pendingCashCount++;
        pendingCashAmount = roundToTwoDecimals(pendingCashAmount + amount);
      } else {
        totalCashTipsSettled = roundToTwoDecimals(totalCashTipsSettled + amount);
      }
    } else if (method === 'PAYROLL' || method === 'BANK_TRANSFER') {
      totalPayrollTips = roundToTwoDecimals(totalPayrollTips + amount);
    }
  }

  let totalCashDrawerTipOut = 0;
  for (const mov of cashTipMovements) {
    const movType = String(mov.movement_type ?? 'OUT').toUpperCase().trim();
    const amt = roundToTwoDecimals(parseMonetaryValue(mov.amount));
    if (movType === 'OUT') {
      totalCashDrawerTipOut = roundToTwoDecimals(totalCashDrawerTipOut + amt);
    } else if (movType === 'IN') {
      totalCashDrawerTipOut = roundToTwoDecimals(totalCashDrawerTipOut - amt);
    }
  }

  if (pendingCashCount > 0) {
    discrepancies.push(
      `${pendingCashCount} cash tip ${pendingCashCount === 1 ? 'settlement' : 'settlements'} ($${pendingCashAmount.toFixed(2)}) still pending drawer payout.`,
    );
  }

  let discrepancyAmount = 0;
  if (cashTipMovements.length > 0 || totalCashTipsSettled > 0) {
    const drawerDelta = roundToTwoDecimals(totalCashTipsSettled - totalCashDrawerTipOut);
    if (cashTipMovements.length > 0 && Math.abs(drawerDelta) >= 0.01) {
      discrepancyAmount = roundToTwoDecimals(discrepancyAmount + Math.abs(drawerDelta));
      discrepancies.push(
        `Cash drawer tip payout variance of $${Math.abs(drawerDelta).toFixed(2)} (POS Cash Settled: $${totalCashTipsSettled.toFixed(2)} vs. Drawer Tip Out: $${totalCashDrawerTipOut.toFixed(2)}).`,
      );
    }
  }

  if (pendingCashAmount > 0) {
    discrepancyAmount = roundToTwoDecimals(discrepancyAmount + pendingCashAmount);
  }

  return {
    reconciled: discrepancies.length === 0,
    totalCashTipsSettled,
    totalCashDrawerTipOut: Math.max(0, totalCashDrawerTipOut),
    totalPayrollTips,
    discrepancyAmount,
    discrepancies,
    checkedSettlementsCount: activeSettlements.length,
    checkedMovementsCount: cashTipMovements.length,
  };
};

/**
 * Generates a 2-decimal CSV Tip Distribution Report for payroll audit and accounting review.
 */
export const generateTipReportCsv = (
  tipSettlements: PayrollTipSettlement[] = [],
  payrollEntries: PayrollEntry[] = [],
  options: { periodStart?: string; periodEnd?: string } = {},
): string => {
  const allocations = aggregateTipSettlementsByCollaborator(tipSettlements, payrollEntries, {
    periodStart: options.periodStart,
    periodEnd: options.periodEnd,
  });

  const headers = [
    'Collaborator ID',
    'Collaborator Name',
    'Role',
    'Settlements Count',
    'Pooled Tips',
    'Direct Tips',
    'Total Distribution',
    'Mapped PayrollEntry Tips',
    'Variance',
    'Mapping Status',
    'Linked Entry ID',
    'Tip Pools',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = allocations.map((row) => {
    return [
      escapeCsv(row.collaborator_id ?? ''),
      escapeCsv(row.collaborator_name),
      escapeCsv(row.collaborator_role ?? ''),
      escapeCsv(row.settlementsCount),
      escapeCsv(row.pooledTipsAmount.toFixed(2)),
      escapeCsv(row.directTipsAmount.toFixed(2)),
      escapeCsv(row.totalTipsAmount.toFixed(2)),
      escapeCsv(row.currentPayrollEntryTips.toFixed(2)),
      escapeCsv(row.variance.toFixed(2)),
      escapeCsv(row.mappingStatus),
      escapeCsv(row.payrollEntryId ?? ''),
      escapeCsv(row.tipPoolNames.join('; ')),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
};

/**
 * Triggers a browser download for the Tip Distribution Report CSV and returns the CSV content.
 */
export const downloadTipReportCsv = (
  tipSettlements: PayrollTipSettlement[] = [],
  payrollEntries: PayrollEntry[] = [],
  filename = `payroll_tips_report_${new Date().toISOString().slice(0, 10)}.csv`,
  options: { periodStart?: string; periodEnd?: string } = {},
): string => {
  const csvContent = generateTipReportCsv(tipSettlements, payrollEntries, options);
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
 * Normalizes a PayrollRun record returned from the NestJS backend so UI filters,
 * badges, and transition rules consistently receive uppercase statuses.
 */
export const normalizePayrollRunRecord = (run: PayrollRun): PayrollRun => {
  const rawStatus = String(run.status ?? 'DRAFT').toUpperCase().trim();
  return {
    ...run,
    status: rawStatus as PayrollRunStatus,
  };
};

/**
 * Persists a PayrollRun status update to the NestJS backend.
 * Uses lowercase enum values (draft | calculated | approved | paid) via PUT /payroll-runs/:id.
 * If approved_at is rejected by NestJS ValidationPipe (forbidNonWhitelisted), retries PUT
 * with { status } alone so the backend persists the transition cleanly.
 */
export const persistPayrollRunStatus = async (
  run: PayrollRun,
  targetStatus: PayrollRunStatus,
  approvedAt?: string | null,
): Promise<PayrollRun> => {
  const backendStatus = targetStatus.toLowerCase();
  const statusOnlyPayload = { status: backendStatus };
  const fullPayload: Record<string, unknown> = approvedAt
    ? { status: backendStatus, approved_at: approvedAt }
    : statusOnlyPayload;

  let response: unknown;
  let primaryError: unknown;

  try {
    response = await apiRequest(
      `/payroll-runs/${encodeURIComponent(run.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(fullPayload),
      },
      'Failed to update payroll run status.',
    );
  } catch (putErr) {
    primaryError = putErr;

    // If approved_at was included and rejected by DTO validation (forbidNonWhitelisted),
    // retry PUT with only { status }.
    if (approvedAt) {
      try {
        response = await apiRequest(
          `/payroll-runs/${encodeURIComponent(run.id)}`,
          {
            method: 'PUT',
            body: JSON.stringify(statusOnlyPayload),
          },
          'Failed to update payroll run status.',
        );
        primaryError = null;
      } catch (retryPutErr) {
        primaryError = retryPutErr;
      }
    }

    // Fallback to PATCH only if PUT did not succeed (e.g. controllers using @Patch)
    if (primaryError) {
      try {
        response = await apiRequest(
          `/payroll-runs/${encodeURIComponent(run.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(statusOnlyPayload),
          },
          'Failed to update payroll run status.',
        );
        primaryError = null;
      } catch {
        // Surface the primary PUT error rather than masking it with Cannot PATCH/POST
        throw primaryError;
      }
    }
  }

  const rawUpdated =
    response &&
    typeof response === 'object' &&
    'data' in (response as Record<string, unknown>) &&
    (response as Record<string, unknown>).data
      ? ((response as Record<string, unknown>).data as Partial<PayrollRun>)
      : (response as Partial<PayrollRun> | undefined);

  return normalizePayrollRunRecord({
    ...run,
    ...(rawUpdated ?? {}),
    status: targetStatus,
    approved_at: rawUpdated?.approved_at ?? approvedAt ?? run.approved_at,
  });
};

/**
 * Unwraps a single-item backend response (`{ data: T } | T`).
 */
const unwrapSinglePayload = <T,>(response: unknown): Partial<T> | undefined => {
  if (
    response &&
    typeof response === 'object' &&
    'data' in (response as Record<string, unknown>) &&
    (response as Record<string, unknown>).data
  ) {
    return (response as Record<string, unknown>).data as Partial<T>;
  }
  return response && typeof response === 'object' ? (response as Partial<T>) : undefined;
};

/**
 * Persists a PayrollTaxDetail soft-delete (DELETE /payroll-tax-details/:id)
 * or restore (PUT/PATCH /payroll-tax-details/:id) to the NestJS backend.
 */
export const persistPayrollTaxDetailDelete = async (
  taxId: string | number,
  restore = false,
): Promise<void> => {
  const path = `/payroll-tax-details/${encodeURIComponent(taxId)}`;

  if (!restore) {
    await apiRequest(
      path,
      { method: 'DELETE' },
      `Failed to delete payroll tax detail #${taxId}.`,
    );
    return;
  }

  let primaryError: unknown;
  try {
    await apiRequest(
      path,
      {
        method: 'PUT',
        body: JSON.stringify({ deleted_at: null }),
      },
      `Failed to restore payroll tax detail #${taxId}.`,
    );
  } catch (putErr) {
    primaryError = putErr;
    try {
      await apiRequest(
        path,
        {
          method: 'PATCH',
          body: JSON.stringify({ deleted_at: null }),
        },
        `Failed to restore payroll tax detail #${taxId}.`,
      );
    } catch {
      throw primaryError;
    }
  }
};

/**
 * Persists recalculated amount/percentage on an existing PayrollTaxDetail
 * via PUT /payroll-tax-details/:id (with minimal-field retry and PATCH fallback).
 */
export const persistPayrollTaxDetailUpdate = async (
  tax: PayrollTaxDetail,
): Promise<PayrollTaxDetail> => {
  const path = `/payroll-tax-details/${encodeURIComponent(tax.id)}`;
  const amount = Math.round(parseMonetaryValue(tax.amount ?? tax.tax_amount) * 100) / 100;
  const rawRate = tax.percentage ?? tax.rate ?? tax.tax_rate;
  const percentage =
    rawRate !== undefined && rawRate !== null && rawRate !== ''
      ? Math.round(parseTaxRateValue(rawRate) * 10000) / 10000
      : undefined;

  const fullPayload: Record<string, unknown> =
    percentage !== undefined ? { amount, percentage } : { amount };
  const amountOnlyPayload = { amount };

  let response: unknown;
  let primaryError: unknown;

  try {
    response = await apiRequest(
      path,
      {
        method: 'PUT',
        body: JSON.stringify(fullPayload),
      },
      `Failed to update payroll tax detail #${tax.id}.`,
    );
  } catch (putErr) {
    primaryError = putErr;

    if (percentage !== undefined) {
      try {
        response = await apiRequest(
          path,
          {
            method: 'PUT',
            body: JSON.stringify(amountOnlyPayload),
          },
          `Failed to update payroll tax detail #${tax.id}.`,
        );
        primaryError = null;
      } catch (retryErr) {
        primaryError = retryErr;
      }
    }

    if (primaryError) {
      try {
        response = await apiRequest(
          path,
          {
            method: 'PATCH',
            body: JSON.stringify(amountOnlyPayload),
          },
          `Failed to update payroll tax detail #${tax.id}.`,
        );
        primaryError = null;
      } catch {
        throw primaryError;
      }
    }
  }

  const saved = unwrapSinglePayload<PayrollTaxDetail>(response);
  return {
    ...tax,
    ...(saved ?? {}),
    amount,
    tax_amount: amount,
    ...(percentage !== undefined ? { percentage, rate: percentage } : {}),
  };
};

/**
 * Persists a PayrollEntry update (PUT /payroll-entries/:id with PATCH fallback)
 * or creates a new entry (POST /payroll-entries) when the entry has a temporary client ID.
 */
export const persistPayrollEntryUpdate = async (
  entry: PayrollEntry,
  payrollRunId?: string | number,
): Promise<PayrollEntry> => {
  const idStr = String(entry.id ?? '').trim();
  const isSyntheticId =
    !idStr || idStr.startsWith('PE-TIP-') || idStr.startsWith('PE-SYNC-');

  const payload = {
    base_pay: Math.round(parseMonetaryValue(entry.base_pay) * 100) / 100,
    overtime_pay: Math.round(parseMonetaryValue(entry.overtime_pay) * 100) / 100,
    double_overtime_pay: Math.round(parseMonetaryValue(entry.double_overtime_pay ?? 0) * 100) / 100,
    tips_amount: Math.round(parseMonetaryValue(entry.tips_amount ?? entry.tips ?? 0) * 100) / 100,
    bonuses: Math.round(parseMonetaryValue(entry.bonuses ?? 0) * 100) / 100,
    deductions: Math.round(parseMonetaryValue(entry.deductions ?? 0) * 100) / 100,
    tax_total: Math.round(parseMonetaryValue(entry.tax_total ?? 0) * 100) / 100,
    gross_total: Math.round(parseMonetaryValue(entry.gross_total) * 100) / 100,
    net_total: Math.round(parseMonetaryValue(entry.net_total) * 100) / 100,
  };

  if (isSyntheticId) {
    const collabId = Number(entry.collaborator_id);
    if (!Number.isFinite(collabId) || collabId <= 0) {
      return entry;
    }

    const res = await apiRequest(
      '/payroll-entries',
      {
        method: 'POST',
        body: JSON.stringify({
          payroll_run_id: Number(payrollRunId ?? entry.payroll_run_id ?? 1),
          collaborator_id: collabId,
          ...payload,
        }),
      },
      `Failed to create payroll entry for collaborator #${collabId}.`,
    );
    const saved = unwrapSinglePayload<PayrollEntry>(res);
    return {
      ...entry,
      ...(saved ?? {}),
      id: saved?.id ?? entry.id,
      ...payload,
    };
  }

  const path = `/payroll-entries/${encodeURIComponent(idStr)}`;
  let response: unknown;
  let primaryError: unknown;

  try {
    response = await apiRequest(
      path,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      `Failed to update payroll entry #${idStr}.`,
    );
  } catch (putErr) {
    primaryError = putErr;
    try {
      response = await apiRequest(
        path,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
        `Failed to update payroll entry #${idStr}.`,
      );
      primaryError = null;
    } catch {
      throw primaryError;
    }
  }

  const saved = unwrapSinglePayload<PayrollEntry>(response);
  return {
    ...entry,
    ...(saved ?? {}),
    ...payload,
  };
};

/**
 * Normalizes a backend TipSettlementResponseDto (camelCase) or snake_case PayrollTipSettlement
 * into the canonical PayrollTipSettlement shape consumed by Payroll Tips components.
 */
export const normalizeTipSettlementRecord = (
  raw: PayrollTipSettlement | Record<string, unknown>,
): PayrollTipSettlement => {
  const item = raw as Record<string, unknown>;
  const nestedCollab = item.collaborator as { id?: number | string; name?: string; role?: string } | undefined;
  const nestedShift = item.shift as { id?: number | string; startTime?: string } | undefined;

  const collaboratorId =
    (item.collaborator_id as number | string | undefined) ??
    (item.collaboratorId as number | string | undefined) ??
    nestedCollab?.id;

  const collaboratorName =
    (item.collaborator_name as string | undefined) ??
    (item.collaboratorName as string | undefined) ??
    nestedCollab?.name;

  const totalAmount = parseMonetaryValue(
    (item.total_amount as number | string | undefined) ??
      (item.totalAmount as number | string | undefined) ??
      (item.amount as number | string | undefined),
  );

  const rawMethod = String(
    item.settlement_method ?? item.settlementMethod ?? 'PAYROLL',
  )
    .toUpperCase()
    .trim();

  const settledAt =
    (item.settled_at as string | null | undefined) ??
    (item.settledAt as string | null | undefined) ??
    null;

  const createdAt =
    (item.created_at as string | undefined) ??
    (item.createdAt as string | undefined) ??
    nestedShift?.startTime;

  const rawStatus = item.status ? String(item.status).toUpperCase().trim() : '';
  const resolvedStatus =
    rawStatus === 'LIQUIDATED'
      ? 'SETTLED'
      : rawStatus || (settledAt ? 'SETTLED' : 'PENDING');

  return {
    ...(raw as PayrollTipSettlement),
    id: (item.id as string | number) ?? '',
    company_id: (item.company_id ?? item.companyId) as number | string | undefined,
    merchant_id: (item.merchant_id ?? item.merchantId) as number | string | undefined,
    collaborator_id: collaboratorId,
    collaborator_name: collaboratorName,
    collaborator_role:
      (item.collaborator_role as string | undefined) ?? nestedCollab?.role,
    shift_id: (item.shift_id ?? item.shiftId ?? nestedShift?.id) as number | string | undefined,
    total_amount: totalAmount,
    settlement_method: rawMethod,
    status: resolvedStatus,
    settled_at: settledAt,
    created_at: createdAt,
  };
};

/**
 * Normalizes a backend CashTipMovementResponseDto (camelCase) or snake_case record
 * into PayrollTipsCashMovement for cash drawer reconciliation.
 */
export const normalizeCashTipMovementRecord = (
  raw: PayrollTipsCashMovement | Record<string, unknown>,
): PayrollTipsCashMovement => {
  const item = raw as Record<string, unknown>;
  const nestedDrawer = item.cashDrawer as { id?: number | string } | undefined;
  const nestedTip = item.tip as { id?: number | string } | undefined;
  const rawType = String(item.movement_type ?? item.movementType ?? 'IN')
    .toUpperCase()
    .trim();

  return {
    ...(raw as PayrollTipsCashMovement),
    id: (item.id as string | number) ?? '',
    cash_drawer_id: (item.cash_drawer_id ?? item.cashDrawerId ?? nestedDrawer?.id) as
      | number
      | string
      | undefined,
    tip_id: (item.tip_id ?? item.tipId ?? nestedTip?.id) as number | string | undefined,
    movement_type: rawType === 'OUT' ? 'OUT' : 'IN',
    amount: parseMonetaryValue(item.amount as number | string | undefined),
    created_at: (item.created_at ?? item.createdAt) as string | undefined,
  };
};

/**
 * Persists batch liquidation of POS TipSettlements via PATCH /tip-settlements/liquidated
 * using the NestJS LiquidatedTipSettlementsDto `{ settlementIds: number[] }`.
 */
export const persistLiquidateTipSettlements = async (
  settlementIds: (string | number)[],
): Promise<void> => {
  if (settlementIds.length === 0) return;

  const numericIds = settlementIds
    .map((id) => Number(id))
    .filter((n) => Number.isInteger(n) && n > 0);

  const payloadIds = numericIds.length > 0 ? numericIds : settlementIds;

  await apiRequest(
    '/tip-settlements/liquidated',
    {
      method: 'PATCH',
      body: JSON.stringify({ settlementIds: payloadIds }),
    },
    'Failed to liquidate tip settlements on server.',
  );
};

/**
 * Persists a single POS TipSettlement status update via PATCH /tip-settlements/liquidated.
 */
export const persistTipSettlementStatus = async (
  settlementId: string | number,
  _status: 'SETTLED' | 'PENDING' | 'CANCELLED' = 'SETTLED',
): Promise<void> => {
  void _status;
  await persistLiquidateTipSettlements([settlementId]);
};

export interface MerchantTaxRuleLike {
  id: number | string;
  name: string;
  description?: string;
  taxType?: 'percentage' | 'fixed' | 'compound' | string;
  rate: number | string;
  appliesToTips?: boolean;
  appliesToOvertime?: boolean;
  isCompound?: boolean;
  status?: string;
}

export interface ComputedTaxDetailPlanItem {
  existingId?: number | string;
  payroll_entry_id: number;
  collaborator_id?: number | string;
  collaborator_name?: string;
  tax_type: string;
  percentage: number;
  amount: number;
  taxable_amount: number;
  ruleName: string;
}

export interface ComputeTaxDetailsResult {
  plannedItems: ComputedTaxDetailPlanItem[];
  updatedEntries: PayrollEntry[];
  activeRulesCount: number;
  entriesProcessedCount: number;
}

/**
 * Pure calculation engine that crosses active PayrollEntry records with active MerchantTaxRule records.
 *
 * - Honors `appliesToOvertime` and `appliesToTips` when computing the taxable base.
 * - Converts decimal rates from `merchant_tax_rule` (e.g. `0.19`) into 0-100 `percentage` values
 *   required by `CreatePayrollTaxDetailDto` (`@Min(0) @Max(100)`).
 * - Processes `percentage` and `fixed` rules first, then applies `compound` rules over
 *   `(taxableBase + nonCompoundTaxes)`.
 * - Reuses existing active `PayrollTaxDetail` IDs for matching `(payroll_entry_id, tax_type)`
 *   to avoid creating duplicate rows on recalculation.
 * - Recomputes `tax_total` and `net_total = Math.max(0, gross_total - tax_total)` per entry.
 */
export const computeTaxDetailsFromRules = (
  entries: PayrollEntry[],
  rules: MerchantTaxRuleLike[],
  existingTaxDetails: PayrollTaxDetail[] = [],
): ComputeTaxDetailsResult => {
  const activeRules = rules.filter(
    (r) => r && String(r.status ?? 'active').toLowerCase() === 'active',
  );
  const activeEntries = entries.filter((e) => {
    if (!e || isPayrollEntrySoftDeleted(e)) return false;
    const numericId = Number(e.id);
    return Number.isFinite(numericId) && numericId > 0;
  });

  if (activeRules.length === 0 || activeEntries.length === 0) {
    return {
      plannedItems: [],
      updatedEntries: entries,
      activeRulesCount: activeRules.length,
      entriesProcessedCount: activeEntries.length,
    };
  }

  const nonCompoundRules = activeRules.filter(
    (r) => String(r.taxType ?? '').toLowerCase() !== 'compound' && !r.isCompound,
  );
  const compoundRules = activeRules.filter(
    (r) => String(r.taxType ?? '').toLowerCase() === 'compound' || Boolean(r.isCompound),
  );

  const activeExistingTaxes = existingTaxDetails.filter(
    (t) => t && !isPayrollTaxDetailSoftDeleted(t),
  );

  const plannedItems: ComputedTaxDetailPlanItem[] = [];
  const updatedEntryMap = new Map<string, PayrollEntry>();

  for (const entry of activeEntries) {
    const entryId = Number(entry.id);
    const basePay = parseMonetaryValue(entry.base_pay);
    const bonuses = parseMonetaryValue(entry.bonuses);
    const overtimePay =
      parseMonetaryValue(entry.overtime_pay) + parseMonetaryValue(entry.double_overtime_pay);
    const tipsPay = parseMonetaryValue(entry.tips_amount ?? entry.tips);
    const deductions = parseMonetaryValue(entry.deductions);

    const computedGross =
      parseMonetaryValue(entry.gross_total) ||
      Math.max(0, Math.round((basePay + bonuses + overtimePay + tipsPay - deductions) * 100) / 100);

    const getTaxableBase = (rule: MerchantTaxRuleLike): number => {
      let base = basePay + bonuses;
      if (rule.appliesToOvertime) base += overtimePay;
      if (rule.appliesToTips) base += tipsPay;
      return Math.max(0, Math.round(base * 100) / 100);
    };

    const findExistingId = (ruleName: string): number | string | undefined => {
      const ruleNameLower = ruleName.trim().toLowerCase();
      const ruleNameNorm = normalizeTaxType(ruleName);
      const match = activeExistingTaxes.find((t) => {
        if (String(t.payroll_entry_id) !== String(entryId)) return false;
        const existingLower = String(t.tax_type ?? '').trim().toLowerCase();
        const existingNorm = normalizeTaxType(String(t.tax_type ?? ''));
        return existingLower === ruleNameLower || existingNorm === ruleNameNorm;
      });
      return match?.id;
    };

    let nonCompoundTaxSum = 0;
    let totalEntryTax = 0;

    for (const rule of nonCompoundRules) {
      const ruleName = String(rule.name ?? 'Tax').trim().slice(0, 100) || 'Tax';
      const taxableBase = getTaxableBase(rule);
      const rawRate = parseMonetaryValue(rule.rate);
      const taxTypeMode = String(rule.taxType ?? 'percentage').toLowerCase();

      let amount: number;
      let percentage: number;

      if (taxTypeMode === 'fixed') {
        amount = Math.round(Math.max(0, rawRate) * 100) / 100;
        percentage =
          taxableBase > 0
            ? Math.min(100, Math.round((amount / taxableBase) * 10000) / 100)
            : 0;
      } else {
        const rateDecimal = rawRate > 1 ? rawRate / 100 : Math.max(0, rawRate);
        percentage = Math.min(100, Math.max(0, Math.round(rateDecimal * 10000) / 100));
        amount = Math.round(taxableBase * rateDecimal * 100) / 100;
      }

      nonCompoundTaxSum += amount;
      totalEntryTax += amount;

      plannedItems.push({
        existingId: findExistingId(ruleName),
        payroll_entry_id: entryId,
        collaborator_id: entry.collaborator_id,
        collaborator_name: getPayrollCollaboratorName(entry) || undefined,
        tax_type: ruleName,
        percentage,
        amount,
        taxable_amount: taxableBase,
        ruleName,
      });
    }

    for (const rule of compoundRules) {
      const ruleName = String(rule.name ?? 'Compound Tax').trim().slice(0, 100) || 'Compound Tax';
      const baseForRule = getTaxableBase(rule);
      const compoundBase = Math.round((baseForRule + nonCompoundTaxSum) * 100) / 100;
      const rawRate = parseMonetaryValue(rule.rate);
      const rateDecimal = rawRate > 1 ? rawRate / 100 : Math.max(0, rawRate);
      const percentage = Math.min(100, Math.max(0, Math.round(rateDecimal * 10000) / 100));
      const amount = Math.round(compoundBase * rateDecimal * 100) / 100;

      totalEntryTax += amount;

      plannedItems.push({
        existingId: findExistingId(ruleName),
        payroll_entry_id: entryId,
        collaborator_id: entry.collaborator_id,
        collaborator_name: getPayrollCollaboratorName(entry) || undefined,
        tax_type: ruleName,
        percentage,
        amount,
        taxable_amount: compoundBase,
        ruleName,
      });
    }

    const roundedTaxTotal = Math.round(totalEntryTax * 100) / 100;
    const roundedNetTotal = Math.round(Math.max(0, computedGross - roundedTaxTotal) * 100) / 100;

    updatedEntryMap.set(String(entry.id), {
      ...entry,
      gross_total: computedGross,
      tax_total: roundedTaxTotal,
      net_total: roundedNetTotal,
    });
  }

  const updatedEntries = entries.map((e) => updatedEntryMap.get(String(e.id)) ?? e);

  return {
    plannedItems,
    updatedEntries,
    activeRulesCount: activeRules.length,
    entriesProcessedCount: activeEntries.length,
  };
};

export interface GenerateAndPersistPayrollTaxesOptions {
  payrollRunId?: string | number;
  entries?: PayrollEntry[];
  existingTaxDetails?: PayrollTaxDetail[];
  rules?: MerchantTaxRuleLike[];
}

export interface GenerateAndPersistPayrollTaxesResult {
  createdCount: number;
  updatedCount: number;
  activeRulesCount: number;
  entriesProcessedCount: number;
  taxDetails: PayrollTaxDetail[];
  updatedEntries: PayrollEntry[];
}

/**
 * Generates or updates PayrollTaxDetail records in the backend by applying active
 * `GET /merchant-tax-rule?status=active` rules across active `PayrollEntry` records,
 * then persists each entry's updated `tax_total` and `net_total` via `PUT /payroll-entries/:id`.
 */
export const generateAndPersistPayrollTaxes = async (
  options: GenerateAndPersistPayrollTaxesOptions = {},
): Promise<GenerateAndPersistPayrollTaxesResult> => {
  const { payrollRunId } = options;

  const unwrapArray = <T,>(res: unknown): T[] => {
    if (Array.isArray(res)) return res as T[];
    if (res && typeof res === 'object') {
      const obj = res as { data?: T[]; items?: T[] };
      if (Array.isArray(obj.data)) return obj.data;
      if (Array.isArray(obj.items)) return obj.items;
    }
    return [];
  };

  // 1. Fetch active MerchantTaxRules if not pre-supplied
  let rules: MerchantTaxRuleLike[] = options.rules ?? [];
  if (options.rules === undefined) {
    const rulesRes = await apiRequest<{ data?: MerchantTaxRuleLike[] } | MerchantTaxRuleLike[]>(
      '/merchant-tax-rule?status=active&limit=100',
      { method: 'GET' },
      'Failed to load active merchant tax rules.',
    );
    rules = unwrapArray<MerchantTaxRuleLike>(rulesRes);
  }

  // 2. Fetch PayrollEntries if not pre-supplied
  let entries: PayrollEntry[] = options.entries ?? [];
  if (options.entries === undefined) {
    const entriesPath =
      payrollRunId !== undefined
        ? `/payroll-entries?payroll_run_id=${encodeURIComponent(payrollRunId)}&limit=100`
        : '/payroll-entries?limit=100';

    const entriesRes = await apiRequest<{ data?: PayrollEntry[] } | PayrollEntry[]>(
      entriesPath,
      { method: 'GET' },
      'Failed to load payroll entries for tax calculation.',
    ).catch(() =>
      apiRequest<{ data?: PayrollEntry[] } | PayrollEntry[]>(
        '/payroll-entries?limit=100',
        { method: 'GET' },
        'Failed to load payroll entries for tax calculation.',
      ),
    );
    entries = unwrapArray<PayrollEntry>(entriesRes).filter(
      (item) => item && ('base_pay' in item || 'gross_total' in item || 'net_total' in item),
    );
  }

  // 3. Fetch existing PayrollTaxDetails if not pre-supplied
  let existingTaxDetails: PayrollTaxDetail[] = options.existingTaxDetails ?? [];
  if (options.existingTaxDetails === undefined) {
    const taxesRes = await apiRequest<{ data?: PayrollTaxDetail[] } | PayrollTaxDetail[]>(
      '/payroll-tax-details?limit=100',
      { method: 'GET' },
      'Failed to load existing payroll tax details.',
    );
    existingTaxDetails = unwrapArray<PayrollTaxDetail>(taxesRes);
  }

  // 4. Compute planned tax lines and updated entry totals
  const plan = computeTaxDetailsFromRules(entries, rules, existingTaxDetails);
  if (plan.plannedItems.length === 0) {
    return {
      createdCount: 0,
      updatedCount: 0,
      activeRulesCount: plan.activeRulesCount,
      entriesProcessedCount: plan.entriesProcessedCount,
      taxDetails: existingTaxDetails,
      updatedEntries: entries,
    };
  }

  // 5. Persist each tax detail (POST new or PUT existing)
  let createdCount = 0;
  let updatedCount = 0;
  const persistedTaxMap = new Map<string, PayrollTaxDetail>();
  for (const existing of existingTaxDetails) {
    persistedTaxMap.set(String(existing.id), existing);
  }

  for (const item of plan.plannedItems) {
    if (item.existingId !== undefined) {
      const putRes = await apiRequest(
        `/payroll-tax-details/${encodeURIComponent(item.existingId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            tax_type: item.tax_type,
            percentage: item.percentage,
            amount: item.amount,
          }),
        },
        `Failed to update payroll tax detail #${item.existingId}.`,
      );
      const saved = unwrapSinglePayload<PayrollTaxDetail>(putRes);
      const prev = persistedTaxMap.get(String(item.existingId));
      const merged: PayrollTaxDetail = {
        ...(prev ?? ({} as PayrollTaxDetail)),
        ...(saved ?? {}),
        id: saved?.id ?? item.existingId,
        payroll_entry_id: saved?.payroll_entry_id ?? item.payroll_entry_id,
        collaborator_id: prev?.collaborator_id ?? item.collaborator_id,
        collaborator_name: prev?.collaborator_name ?? item.collaborator_name,
        tax_type: saved?.tax_type ?? item.tax_type,
        tax_name: item.ruleName,
        percentage: item.percentage,
        rate: item.percentage,
        amount: item.amount,
        tax_amount: item.amount,
        taxable_amount: item.taxable_amount,
      };
      persistedTaxMap.set(String(merged.id), merged);
      updatedCount += 1;
    } else {
      const postRes = await apiRequest(
        '/payroll-tax-details',
        {
          method: 'POST',
          body: JSON.stringify({
            payroll_entry_id: item.payroll_entry_id,
            tax_type: item.tax_type,
            percentage: item.percentage,
            amount: item.amount,
          }),
        },
        `Failed to create payroll tax detail (${item.tax_type}) for entry #${item.payroll_entry_id}.`,
      );
      const saved = unwrapSinglePayload<PayrollTaxDetail>(postRes);
      const created: PayrollTaxDetail = {
        ...(saved ?? {}),
        id: saved?.id ?? `TAX-${item.payroll_entry_id}-${Date.now()}-${createdCount}`,
        payroll_entry_id: saved?.payroll_entry_id ?? item.payroll_entry_id,
        collaborator_id: item.collaborator_id,
        collaborator_name: item.collaborator_name,
        tax_type: saved?.tax_type ?? item.tax_type,
        tax_name: item.ruleName,
        percentage: item.percentage,
        rate: item.percentage,
        amount: item.amount,
        tax_amount: item.amount,
        taxable_amount: item.taxable_amount,
        created_at: saved?.created_at ?? new Date().toISOString(),
        deleted_at: null,
      };
      persistedTaxMap.set(String(created.id), created);
      createdCount += 1;
    }
  }

  // 6. Persist updated tax_total and net_total back to each affected PayrollEntry
  const prevEntriesById = new Map(entries.map((e) => [String(e.id), e]));
  const finalEntries: PayrollEntry[] = [];

  for (const nextEntry of plan.updatedEntries) {
    const prevEntry = prevEntriesById.get(String(nextEntry.id));
    const taxChanged =
      !prevEntry ||
      parseMonetaryValue(prevEntry.tax_total) !== parseMonetaryValue(nextEntry.tax_total) ||
      parseMonetaryValue(prevEntry.net_total) !== parseMonetaryValue(nextEntry.net_total);

    if (taxChanged && !isPayrollEntrySoftDeleted(nextEntry)) {
      const persistedEntry = await persistPayrollEntryUpdate(nextEntry, payrollRunId);
      finalEntries.push(persistedEntry);
    } else {
      finalEntries.push(nextEntry);
    }
  }

  return {
    createdCount,
    updatedCount,
    activeRulesCount: plan.activeRulesCount,
    entriesProcessedCount: plan.entriesProcessedCount,
    taxDetails: Array.from(persistedTaxMap.values()),
    updatedEntries: finalEntries,
  };
};

// ── Bank Disbursements & ACH Batch Helpers ─────────────────────────────────

export type NormalizedDisbursementCategory =
  | 'SUCCESSFUL'
  | 'PENDING_BANK_APPROVAL'
  | 'FAILED_REJECTED'
  | 'CANCELLED';

/**
 * Normalizes a raw backend camelCase or snake_case disbursement / transfer record
 * into the canonical PayrollDisbursement shape.
 */
export const normalizePayrollDisbursementRecord = (
  raw: PayrollDisbursement | Record<string, unknown>,
): PayrollDisbursement => {
  const item = raw as Record<string, unknown>;
  const nestedCollab = item.collaborator as
    | { id?: number | string; name?: string; first_name?: string; last_name?: string }
    | undefined;

  const collaboratorId =
    (item.collaborator_id as number | string | undefined) ??
    (item.collaboratorId as number | string | undefined) ??
    nestedCollab?.id;

  const collaboratorName =
    (item.collaborator_name as string | undefined) ??
    (item.collaboratorName as string | undefined) ??
    nestedCollab?.name ??
    (nestedCollab?.first_name || nestedCollab?.last_name
      ? `${nestedCollab.first_name ?? ''} ${nestedCollab.last_name ?? ''}`.trim()
      : undefined);

  const netAmount = parseMonetaryValue(
    item.net_amount ??
      item.netAmount ??
      item.disbursed_amount ??
      item.disbursedAmount ??
      item.net_total ??
      item.netTotal ??
      item.amount,
  );

  const rawStatus = String(item.status ?? item.transfer_status ?? item.transferStatus ?? 'PENDING_BANK_APPROVAL')
    .toUpperCase()
    .trim();

  return {
    ...(raw as PayrollDisbursement),
    id: (item.id as string | number) ?? '',
    payroll_run_id: (item.payroll_run_id ?? item.payrollRunId) as string | number | undefined,
    payroll_entry_id: (item.payroll_entry_id ?? item.payrollEntryId) as string | number | undefined,
    collaborator_id: collaboratorId,
    collaborator_name: collaboratorName,
    bank_name: (item.bank_name ?? item.bankName) as string | undefined,
    account_number_last4: (item.account_number_last4 ?? item.accountNumberLast4) as string | undefined,
    routing_number: (item.routing_number ?? item.routingNumber) as string | undefined,
    ach_batch_id: (item.ach_batch_id ?? item.achBatchId ?? item.batch_id ?? item.batchId ?? null) as
      | string
      | number
      | null,
    ach_trace_number: (item.ach_trace_number ?? item.achTraceNumber ?? item.trace_number ?? null) as
      | string
      | null,
    payment_method: String(item.payment_method ?? item.paymentMethod ?? 'ACH')
      .toUpperCase()
      .trim(),
    net_amount: Math.round(netAmount * 100) / 100,
    status: rawStatus || 'PENDING_BANK_APPROVAL',
    rejection_reason: (item.rejection_reason ?? item.rejectionReason ?? item.failure_reason ?? item.failureReason ?? null) as
      | string
      | null,
    disbursed_at: (item.disbursed_at ?? item.disbursedAt ?? null) as string | null,
    created_at: (item.created_at ?? item.createdAt) as string | undefined,
    updated_at: (item.updated_at ?? item.updatedAt) as string | undefined,
    deleted_at: (item.deleted_at ?? item.deletedAt ?? null) as string | null,
  };
};

/**
 * Classifies a disbursement record's execution status into a canonical banking bucket.
 */
export const classifyPayrollDisbursementStatus = (
  status?: string | null,
): NormalizedDisbursementCategory => {
  const normalized = String(status ?? '')
    .toUpperCase()
    .trim()
    .replace(/[\s-]+/g, '_');

  if (
    normalized === 'CANCELLED' ||
    normalized === 'CANCELED' ||
    normalized === 'VOID' ||
    normalized === 'VOIDED'
  ) {
    return 'CANCELLED';
  }

  if (
    normalized === 'FAILED' ||
    normalized === 'REJECTED' ||
    normalized === 'RETURNED' ||
    normalized === 'BOUNCED' ||
    normalized === 'DECLINED' ||
    normalized === 'ERROR' ||
    normalized === 'ACH_REJECTED' ||
    normalized === 'ACH_FAILED'
  ) {
    return 'FAILED_REJECTED';
  }

  if (
    normalized === 'SUCCESSFUL' ||
    normalized === 'SUCCESS' ||
    normalized === 'COMPLETED' ||
    normalized === 'COMPLETE' ||
    normalized === 'PAID' ||
    normalized === 'SETTLED' ||
    normalized === 'DISBURSED' ||
    normalized === 'CLEARED' ||
    normalized === 'VERIFIED'
  ) {
    return 'SUCCESSFUL';
  }

  return 'PENDING_BANK_APPROVAL';
};

/**
 * Computes banking disbursement KPIs from a list of PayrollDisbursement records:
 * - Disbursed Volume ($): SUM(net_amount) across successful/settled transfers
 * - Successful Transfers Count: COUNT of successful/settled transfers
 * - Pending Bank Approval: COUNT & SUM(net_amount) awaiting bank approval/clearance
 * - Failed / Rejected ACH Payments: COUNT & SUM(net_amount) failed/rejected transfers
 * Soft-deleted (deleted_at != null) and CANCELLED/VOID records are excluded.
 */
export const calculatePayrollDisbursementMetrics = (
  disbursements: PayrollDisbursement[],
): PayrollDisbursementMetrics => {
  let disbursedVolume = 0;
  let successfulTransfersCount = 0;
  let pendingBankApprovalCount = 0;
  let pendingBankApprovalAmount = 0;
  let failedRejectedCount = 0;
  let failedRejectedAmount = 0;
  let totalTransfersCount = 0;
  let totalScheduledVolume = 0;

  for (const record of disbursements) {
    if (!record || record.deleted_at) continue;

    const category = classifyPayrollDisbursementStatus(record.status);
    if (category === 'CANCELLED') continue;

    const amount = parseMonetaryValue(
      record.net_amount ??
        record.disbursed_amount ??
        record.net_total ??
        record.amount,
    );

    totalTransfersCount += 1;
    totalScheduledVolume += amount;

    if (category === 'SUCCESSFUL') {
      successfulTransfersCount += 1;
      disbursedVolume += amount;
    } else if (category === 'FAILED_REJECTED') {
      failedRejectedCount += 1;
      failedRejectedAmount += amount;
    } else {
      pendingBankApprovalCount += 1;
      pendingBankApprovalAmount += amount;
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  return {
    disbursedVolume: round2(disbursedVolume),
    successfulTransfersCount,
    pendingBankApprovalCount,
    pendingBankApprovalAmount: round2(pendingBankApprovalAmount),
    failedRejectedCount,
    failedRejectedAmount: round2(failedRejectedAmount),
    totalTransfersCount,
    totalScheduledVolume: round2(totalScheduledVolume),
  };
};

/**
 * Generates NACHA / ACH batch transmission file content for payroll bank disbursements.
 * Excludes soft-deleted and cancelled records.
 */
export const generateDisbursementsAchBatchContent = (
  disbursements: PayrollDisbursement[],
  options: { payrollRunId?: string | number; batchId?: string } = {},
): string => {
  const now = new Date();
  const dateFormatted = now.toISOString().slice(2, 10).replace(/-/g, '');
  const timeFormatted = now.toTimeString().slice(0, 5).replace(/:/g, '');
  const batchNumber = String(options.batchId ?? '0000001')
    .replace(/[^0-9]/g, '')
    .slice(-7)
    .padStart(7, '0');

  const eligible = disbursements.filter((record) => {
    if (!record || record.deleted_at) return false;
    return classifyPayrollDisbursementStatus(record.status) !== 'CANCELLED';
  });

  // File Header Record (Type 1)
  const fileHeader = `101 123456789 987654321${dateFormatted}${timeFormatted}A094101BANK ACH CLEARINGHOUSE   PAYROLL DISBURSEMENTS `;

  // Batch Header Record (Type 5)
  const runLabel = options.payrollRunId !== undefined ? `RUN${options.payrollRunId}` : 'PAYROLL';
  const entryDesc = runLabel.toUpperCase().padEnd(10, ' ').slice(0, 10);
  const batchHeader = `5200X7 POS PAYROLL          1234567890PPD${entryDesc}${dateFormatted}${dateFormatted}   11234567${batchNumber}`;

  let totalCreditCents = 0;

  // Entry Detail Records (Type 6)
  const entryLines = eligible.map((record, idx) => {
    const amount = parseMonetaryValue(
      record.net_amount ??
        record.disbursed_amount ??
        record.net_total ??
        record.amount,
    );
    const cents = Math.max(0, Math.round(amount * 100));
    totalCreditCents += cents;

    const routing = String(record.routing_number ?? '123456789')
      .replace(/[^0-9]/g, '')
      .padStart(9, '0')
      .slice(0, 9);
    const account = String(
      record.account_number ??
        (record.account_number_last4 ? `XXXX${record.account_number_last4}` : `ACCT${record.id}`),
    )
      .padEnd(17, ' ')
      .slice(0, 17);
    const centsStr = String(cents).padStart(10, '0');
    const recipientId = String(record.collaborator_id ?? record.id)
      .padEnd(15, ' ')
      .slice(0, 15);
    const recipientName = String(
      record.collaborator_name ??
        record.collaborator?.name ??
        `COLLABORATOR ${record.collaborator_id ?? record.id}`,
    )
      .toUpperCase()
      .padEnd(22, ' ')
      .slice(0, 22);
    const traceNum = String(idx + 1).padStart(7, '0');

    return `622${routing}${account}${centsStr}${recipientId}${recipientName}  01234567${traceNum}`;
  });

  const entryCountStr = String(entryLines.length).padStart(6, '0');
  const totalCreditStr = String(totalCreditCents).padStart(12, '0');

  // Batch Control Record (Type 8)
  const batchControl = `8200${entryCountStr}000000000000000000000000${totalCreditStr}1234567890                         1234567${batchNumber}`;

  // File Control Record (Type 9)
  const fileControl = `9000001000001${entryCountStr}000000000000000000000000${totalCreditStr}                                       `;

  return [fileHeader, batchHeader, ...entryLines, batchControl, fileControl].join('\n');
};

/**
 * Triggers a browser download of the NACHA / ACH payroll disbursement batch file.
 */
export const downloadDisbursementsAchBatchFile = (
  disbursements: PayrollDisbursement[],
  filename = `payroll_ach_batch_${new Date().toISOString().slice(0, 10)}.ach`,
  options: { payrollRunId?: string | number; batchId?: string } = {},
): string => {
  const achContent = generateDisbursementsAchBatchContent(disbursements, options);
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
 * Converts a raw disbursement status into one of the three canonical UI transfer states:
 * PENDING | SUCCESSFUL | FAILED
 */
export const toCanonicalTransferStatus = (status?: string | null): CanonicalTransferStatus => {
  const category = classifyPayrollDisbursementStatus(status);
  if (category === 'SUCCESSFUL') return 'SUCCESSFUL';
  if (category === 'FAILED_REJECTED') return 'FAILED';
  return 'PENDING';
};

/**
 * Returns color-coded badge treatment metadata for transfer states:
 * - SUCCESSFUL -> emerald/green
 * - PENDING    -> amber/yellow
 * - FAILED     -> rose/red
 */
export const getDisbursementStatusBadgeTreatment = (
  status?: string | null,
): {
  canonicalStatus: CanonicalTransferStatus;
  label: string;
  colorName: 'emerald' | 'amber' | 'rose';
  badgeClass: string;
  dotClass: string;
  icon: string;
  iconClass: string;
} => {
  const canonical = toCanonicalTransferStatus(status);

  switch (canonical) {
    case 'SUCCESSFUL':
      return {
        canonicalStatus: 'SUCCESSFUL',
        label: 'SUCCESSFUL',
        colorName: 'emerald',
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-300 ring-1 ring-emerald-200/60',
        dotClass: 'bg-emerald-500',
        icon: 'verified',
        iconClass: 'text-emerald-700',
      };
    case 'FAILED':
      return {
        canonicalStatus: 'FAILED',
        label: 'FAILED',
        colorName: 'rose',
        badgeClass: 'bg-rose-50 text-rose-800 border border-rose-300 ring-1 ring-rose-200/60',
        dotClass: 'bg-rose-500',
        icon: 'error_outline',
        iconClass: 'text-rose-700',
      };
    case 'PENDING':
    default:
      return {
        canonicalStatus: 'PENDING',
        label: 'PENDING',
        colorName: 'amber',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-300 ring-1 ring-amber-200/60',
        dotClass: 'bg-amber-500',
        icon: 'schedule',
        iconClass: 'text-amber-700',
      };
  }
};

/**
 * Formats a collaborator's masked bank account reference (e.g. ••••4821),
 * or returns '—' when no bank account digits are present on the record.
 */
export const formatMaskedBankAccount = (disbursement: PayrollDisbursement): string => {
  const last4 = String(disbursement.account_number_last4 ?? '').trim();
  if (last4) return `••••${last4.slice(-4)}`;

  const fullAcc = String(disbursement.account_number ?? '').trim();
  if (fullAcc) {
    const digits = fullAcc.replace(/\s+/g, '');
    return digits.length >= 4 ? `••••${digits.slice(-4)}` : `••••${digits}`;
  }

  return '—';
};

export interface CollaboratorDirectoryRecord {
  id: string | number;
  name?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  department?: string;
  bank_name?: string;
  account_number_last4?: string;
  account_number?: string;
  routing_number?: string;
}

/**
 * Builds PayrollDisbursement records directly from real backend PayrollEntry,
 * PayrollRun, and Collaborator records without fabricating bank account or
 * ABA routing numbers.
 */
export const buildDisbursementsFromPayrollData = (
  entries: PayrollEntry[],
  payrollRun?: PayrollRun,
  collaborators: CollaboratorDirectoryRecord[] = [],
): PayrollDisbursement[] => {
  const collabById = new Map<string, CollaboratorDirectoryRecord>();
  for (const c of collaborators) {
    if (c && c.id !== undefined && c.id !== null) {
      collabById.set(String(c.id), c);
    }
  }

  const runStatus = String(payrollRun?.status ?? '').toUpperCase().trim();
  const isRunPaid = runStatus === 'PAID';
  const isRunApproved = runStatus === 'APPROVED';

  return entries
    .filter((entry) => entry && !isPayrollEntrySoftDeleted(entry))
    .map((entry) => {
      const collabId = entry.collaborator_id ?? entry.collaborator?.id;
      const matchedCollab =
        collabId !== undefined && collabId !== null ? collabById.get(String(collabId)) : undefined;

      const collabFullName = matchedCollab
        ? (
            matchedCollab.name ||
            `${matchedCollab.first_name ?? ''} ${matchedCollab.last_name ?? ''}`.trim()
          )
        : '';

      const resolvedName =
        getPayrollCollaboratorName(entry) ||
        collabFullName ||
        (collabId !== undefined ? `Collaborator #${collabId}` : `Entry #${entry.id}`);

      const resolvedRole =
        entry.collaborator?.role ?? matchedCollab?.role ?? undefined;

      const resolvedRunId = entry.payroll_run_id ?? payrollRun?.id;
      const entryIdStr = String(entry.id ?? entry.entry_id ?? '');
      const runIdStr = resolvedRunId !== undefined ? String(resolvedRunId) : '0';

      const entryRecord = entry as Record<string, unknown>;
      const bankName =
        (entryRecord.bank_name as string | undefined) ??
        matchedCollab?.bank_name ??
        'Direct Deposit ACH';
      const accountLast4 =
        (entryRecord.account_number_last4 as string | undefined) ??
        matchedCollab?.account_number_last4;
      const accountNumber =
        (entryRecord.account_number as string | undefined) ?? matchedCollab?.account_number;
      const routingNumber =
        (entryRecord.routing_number as string | undefined) ?? matchedCollab?.routing_number;

      const derivedStatus = isRunPaid
        ? 'SUCCESSFUL'
        : isRunApproved
          ? 'PENDING_BANK_APPROVAL'
          : 'PENDING';

      return normalizePayrollDisbursementRecord({
        id: entry.id ?? entry.entry_id ?? `ENT-${runIdStr}`,
        payroll_run_id: resolvedRunId,
        payroll_entry_id: entry.id ?? entry.entry_id,
        collaborator_id: collabId,
        collaborator_name: resolvedName,
        collaborator: {
          id: collabId,
          name: resolvedName,
          role: resolvedRole,
          department: entry.collaborator?.department ?? matchedCollab?.department,
        },
        bank_name: bankName,
        account_number_last4: accountLast4,
        account_number: accountNumber,
        routing_number: routingNumber,
        ach_trace_number: `RUN-${runIdStr}-ENT-${entryIdStr}`,
        payment_method: 'ACH',
        net_amount: parseMonetaryValue(entry.net_total),
        status: derivedStatus,
        disbursed_at: isRunPaid
          ? (payrollRun?.updated_at ?? payrollRun?.approved_at ?? entry.updated_at ?? null)
          : null,
        created_at: entry.created_at,
        updated_at: entry.updated_at,
      });
    });
};

/**
 * Maps individual disbursement logs to their corresponding PayrollEntry records
 * to display collaborator details, bank account routing references, net_total
 * reconciliation, and canonical transfer states.
 */
export const mapDisbursementsToPayrollEntries = (
  disbursements: PayrollDisbursement[],
  payrollEntries: PayrollEntry[] = [],
): MappedPayrollDisbursementRow[] => {
  const activeEntries = payrollEntries.filter((e) => e && !isPayrollEntrySoftDeleted(e));
  const round2 = (n: number) => Math.round(n * 100) / 100;

  return disbursements
    .filter((raw) => {
      if (!raw || raw.deleted_at) return false;
      return classifyPayrollDisbursementStatus(raw.status) !== 'CANCELLED';
    })
    .map((raw, idx) => {
      const normalized = normalizePayrollDisbursementRecord(raw);
      const rowId = String(normalized.id || `DISB-ROW-${idx + 1}`);

      // Match corresponding PayrollEntry by entry ID, collaborator ID, or collaborator name
      const matchedEntry = activeEntries.find((entry) => {
        if (
          normalized.payroll_entry_id !== undefined &&
          normalized.payroll_entry_id !== null &&
          normalized.payroll_entry_id !== ''
        ) {
          if (
            String(entry.id) === String(normalized.payroll_entry_id) ||
            (entry.entry_id !== undefined &&
              String(entry.entry_id) === String(normalized.payroll_entry_id))
          ) {
            return true;
          }
        }
        if (
          normalized.collaborator_id !== undefined &&
          normalized.collaborator_id !== null &&
          entry.collaborator_id !== undefined &&
          String(entry.collaborator_id) === String(normalized.collaborator_id)
        ) {
          return true;
        }
        const entryName = getPayrollCollaboratorName(entry).toLowerCase();
        const disbName = String(normalized.collaborator_name ?? '').trim().toLowerCase();
        return Boolean(entryName && disbName && entryName === disbName);
      });

      const resolvedName =
        String(normalized.collaborator_name ?? '').trim() ||
        (matchedEntry ? getPayrollCollaboratorName(matchedEntry) : '') ||
        (normalized.collaborator_id !== undefined
          ? `Collaborator #${normalized.collaborator_id}`
          : `Recipient #${rowId}`);

      const resolvedRole =
        normalized.collaborator?.role ??
        matchedEntry?.collaborator?.role ??
        undefined;

      const netAmount = round2(
        parseMonetaryValue(
          normalized.net_amount ??
            normalized.disbursed_amount ??
            normalized.net_total ??
            normalized.amount ??
            matchedEntry?.net_total,
        ),
      );

      const payrollEntryNetTotal = matchedEntry
        ? round2(parseMonetaryValue(matchedEntry.net_total))
        : netAmount;

      const variance = round2(netAmount - payrollEntryNetTotal);
      const bankName = String(normalized.bank_name ?? '').trim() || 'Direct Deposit ACH';
      const maskedAccount = formatMaskedBankAccount(normalized);
      const routingNumber = String(normalized.routing_number ?? '').trim() || '—';
      const bankReferenceCode =
        String(normalized.ach_trace_number ?? normalized.trace_number ?? '').trim() ||
        String(normalized.ach_batch_id ?? normalized.batch_id ?? '').trim() ||
        `ACH-${rowId}`;

      return {
        disbursement: normalized,
        rowId,
        collaboratorName: resolvedName,
        collaboratorId: normalized.collaborator_id ?? matchedEntry?.collaborator_id,
        collaboratorRole: resolvedRole,
        bankName,
        maskedAccount,
        routingNumber,
        bankReferenceCode,
        netAmount,
        payrollEntryId: normalized.payroll_entry_id ?? matchedEntry?.id ?? matchedEntry?.entry_id ?? null,
        payrollEntryNetTotal,
        hasLinkedPayrollEntry: Boolean(matchedEntry),
        variance,
        transferStatus: toCanonicalTransferStatus(normalized.status),
        rejectionReason: normalized.rejection_reason ?? normalized.failure_reason ?? null,
        disbursedAt: normalized.disbursed_at ?? null,
      };
    });
};

/**
 * Filters mapped disbursement rows by search query (collaborator, bank, routing, reference, entry ID)
 * and canonical transfer status (ALL | PENDING | SUCCESSFUL | FAILED).
 */
export const filterMappedDisbursementRows = (
  rows: MappedPayrollDisbursementRow[],
  searchQuery = '',
  statusFilter: 'ALL' | CanonicalTransferStatus | string = 'ALL',
): MappedPayrollDisbursementRow[] => {
  const term = searchQuery.trim().toLowerCase();
  const normalizedFilter = String(statusFilter ?? 'ALL').toUpperCase().trim();

  return rows.filter((row) => {
    if (normalizedFilter !== 'ALL' && row.transferStatus !== normalizedFilter) {
      return false;
    }

    if (!term) return true;

    const searchable = [
      row.rowId,
      row.collaboratorName,
      row.collaboratorId !== undefined ? String(row.collaboratorId) : '',
      row.collaboratorRole ?? '',
      row.bankName,
      row.maskedAccount,
      row.routingNumber,
      row.bankReferenceCode,
      row.payrollEntryId !== null && row.payrollEntryId !== undefined
        ? String(row.payrollEntryId)
        : '',
      row.transferStatus,
      row.rejectionReason ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(term);
  });
};

/**
 * Confirms a batch of pending disbursements (transitioning them to SUCCESSFUL with timestamp).
 * When all active (non-cancelled, non-deleted) disbursements are SUCCESSFUL, updates the
 * linked PayrollRun status to PAID.
 */
export const confirmDisbursementBatch = (
  disbursements: PayrollDisbursement[],
  payrollRun?: PayrollRun,
  targetIds?: (string | number)[],
): BatchDisbursementConfirmationResult => {
  const nowIso = new Date().toISOString();
  const hasTargets = targetIds !== undefined && targetIds.length > 0;
  const targetSet = hasTargets ? new Set(targetIds.map(String)) : null;

  const confirmedDisbursements: PayrollDisbursement[] = [];

  const allDisbursements = disbursements.map((raw) => {
    const record = normalizePayrollDisbursementRecord(raw);
    if (record.deleted_at || classifyPayrollDisbursementStatus(record.status) === 'CANCELLED') {
      return record;
    }

    const inScope = !targetSet || targetSet.has(String(record.id));
    const currentStatus = toCanonicalTransferStatus(record.status);

    if (inScope && currentStatus === 'PENDING') {
      const confirmed: PayrollDisbursement = {
        ...record,
        status: 'SUCCESSFUL',
        disbursed_at: record.disbursed_at ?? nowIso,
        updated_at: nowIso,
      };
      confirmedDisbursements.push(confirmed);
      return confirmed;
    }

    return record;
  });

  const activeAfter = allDisbursements.filter(
    (r) => !r.deleted_at && classifyPayrollDisbursementStatus(r.status) !== 'CANCELLED',
  );
  const allSuccessful =
    activeAfter.length > 0 &&
    activeAfter.every((r) => toCanonicalTransferStatus(r.status) === 'SUCCESSFUL');

  let updatedPayrollRun: PayrollRun | undefined = payrollRun;
  let payrollRunMarkedPaid = false;

  if (allSuccessful && payrollRun) {
    updatedPayrollRun = {
      ...payrollRun,
      status: 'PAID',
      updated_at: nowIso,
    };
    payrollRunMarkedPaid = true;
  }

  return {
    confirmedDisbursements,
    allDisbursements,
    updatedPayrollRun,
    payrollRunMarkedPaid,
    confirmedAt: nowIso,
  };
};

/**
 * Prepares and stamps a NACHA / ACH transmission batch for eligible payroll disbursements.
 * Respects optional selectedIds scope and excludes soft-deleted / cancelled records.
 */
export const transmitDisbursementsAchBatch = (
  disbursements: PayrollDisbursement[],
  options: {
    payrollRunId?: string | number;
    selectedIds?: (string | number)[];
    filename?: string;
    batchId?: string;
  } = {},
): AchBatchTransmissionResult => {
  const now = new Date();
  const nowIso = now.toISOString();
  const dateStamp = nowIso.slice(0, 10);
  const batchId =
    options.batchId ||
    `ACH-${dateStamp.replace(/-/g, '')}-${String(now.getTime()).slice(-4)}`;
  const filename =
    options.filename ||
    (options.payrollRunId !== undefined && options.payrollRunId !== ''
      ? `payroll_ach_batch_run_${String(options.payrollRunId)}_${dateStamp}.ach`
      : `payroll_ach_batch_${dateStamp}.ach`);

  const hasSelection = options.selectedIds !== undefined && options.selectedIds.length > 0;
  const selectedSet = hasSelection ? new Set(options.selectedIds!.map(String)) : null;

  const transmittedDisbursements: PayrollDisbursement[] = [];
  let totalAmount = 0;

  const updatedDisbursements = disbursements.map((raw) => {
    const record = normalizePayrollDisbursementRecord(raw);
    if (record.deleted_at || classifyPayrollDisbursementStatus(record.status) === 'CANCELLED') {
      return record;
    }

    const inScope = !selectedSet || selectedSet.has(String(record.id));
    if (!inScope) return record;

    const currentCanonical = toCanonicalTransferStatus(record.status);
    // Include pending/submitted/successful transfers in the transmission record; stamp batch ID
    if (currentCanonical !== 'FAILED') {
      const amt = parseMonetaryValue(
        record.net_amount ?? record.disbursed_amount ?? record.net_total ?? record.amount,
      );
      totalAmount += amt;

      const updated: PayrollDisbursement = {
        ...record,
        ach_batch_id: record.ach_batch_id || batchId,
        status: currentCanonical === 'PENDING' ? 'SUBMITTED' : record.status,
        updated_at: nowIso,
      };
      transmittedDisbursements.push(updated);
      return updated;
    }

    return record;
  });

  const achContent = generateDisbursementsAchBatchContent(transmittedDisbursements, {
    payrollRunId: options.payrollRunId,
    batchId,
  });

  return {
    batchId,
    filename,
    achContent,
    transmittedDisbursements,
    updatedDisbursements,
    transmittedCount: transmittedDisbursements.length,
    totalAmount: Math.round(totalAmount * 100) / 100,
    transmittedAt: nowIso,
  };
};

/**
 * Re-queues FAILED / REJECTED disbursement transfers back to PENDING status for banking retry.
 */
export const retryFailedDisbursements = (
  disbursements: PayrollDisbursement[],
  selectedIds?: (string | number)[],
): RetryFailedDisbursementsResult => {
  const nowIso = new Date().toISOString();
  const hasSelection = selectedIds !== undefined && selectedIds.length > 0;
  const selectedSet = hasSelection ? new Set(selectedIds.map(String)) : null;

  const retriedDisbursements: PayrollDisbursement[] = [];
  let retriedAmount = 0;

  const updatedDisbursements = disbursements.map((raw) => {
    const record = normalizePayrollDisbursementRecord(raw);
    if (record.deleted_at || classifyPayrollDisbursementStatus(record.status) === 'CANCELLED') {
      return record;
    }

    const inScope = !selectedSet || selectedSet.has(String(record.id));
    if (inScope && toCanonicalTransferStatus(record.status) === 'FAILED') {
      const amt = parseMonetaryValue(
        record.net_amount ?? record.disbursed_amount ?? record.net_total ?? record.amount,
      );
      retriedAmount += amt;

      const retried: PayrollDisbursement = {
        ...record,
        status: 'PENDING',
        rejection_reason: null,
        failure_reason: null,
        disbursed_at: null,
        updated_at: nowIso,
      };
      retriedDisbursements.push(retried);
      return retried;
    }

    return record;
  });

  return {
    updatedDisbursements,
    retriedDisbursements,
    retriedCount: retriedDisbursements.length,
    retriedAmount: Math.round(retriedAmount * 100) / 100,
  };
};

/**
 * Generates an escape-safe CSV bank disbursement & payment receipts audit report.
 */
export const generateDisbursementsBankReportCsv = (
  disbursements: PayrollDisbursement[],
  payrollEntries: PayrollEntry[] = [],
): string => {
  const mappedRows = mapDisbursementsToPayrollEntries(disbursements, payrollEntries);

  const headers = [
    'Disbursement ID',
    'Payroll Run ID',
    'Payroll Entry ID',
    'Collaborator ID',
    'Collaborator Name',
    'Bank Name',
    'Masked Account',
    'ABA Routing Number',
    'ACH Reference',
    'Net Amount',
    'PayrollEntry net_total',
    'Variance',
    'Transfer Status',
    'Rejection Reason',
    'Disbursed At',
  ];

  const escapeCsv = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = mappedRows.map((row) =>
    [
      escapeCsv(row.rowId),
      escapeCsv(row.disbursement.payroll_run_id ?? ''),
      escapeCsv(row.payrollEntryId ?? ''),
      escapeCsv(row.collaboratorId ?? ''),
      escapeCsv(row.collaboratorName),
      escapeCsv(row.bankName),
      escapeCsv(row.maskedAccount),
      escapeCsv(row.routingNumber),
      escapeCsv(row.bankReferenceCode),
      escapeCsv(row.netAmount.toFixed(2)),
      escapeCsv(row.payrollEntryNetTotal.toFixed(2)),
      escapeCsv(row.variance.toFixed(2)),
      escapeCsv(row.transferStatus),
      escapeCsv(row.rejectionReason ?? ''),
      escapeCsv(row.disbursedAt ?? ''),
    ].join(','),
  );

  return [headers.join(','), ...rows].join('\n');
};

/**
 * Triggers a browser download of the bank disbursement report CSV.
 */
export const downloadDisbursementsBankReportCsv = (
  disbursements: PayrollDisbursement[],
  payrollEntries: PayrollEntry[] = [],
  filename = `payroll_bank_disbursements_report_${new Date().toISOString().slice(0, 10)}.csv`,
): string => {
  const csvContent = generateDisbursementsBankReportCsv(disbursements, payrollEntries);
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

// ── Backend v1 Payroll Module API Clients ──────────────────────────────────

/**
 * Converts verified collaborator time entries into active PayrollEntry records
 * via POST /api/v1/payroll/time-sync/convert.
 */
export const convertPayrollTimeSyncApi = async (
  payload: ConvertTimeSyncDto,
): Promise<ConvertTimeSyncDataDto> => {
  const response = await apiRequest<{ data?: ConvertTimeSyncDataDto } | ConvertTimeSyncDataDto>(
    '/v1/payroll/time-sync/convert',
    {
      method: 'POST',
      body: JSON.stringify({
        payroll_run_id: Number(payload.payroll_run_id),
        merchant_id: Number(payload.merchant_id),
        time_entry_ids: payload.time_entry_ids.map(Number),
      }),
    },
    'Failed to convert verified time entries into payroll entries.',
  );

  if (response && typeof response === 'object' && 'data' in response && response.data) {
    return response.data;
  }
  return response as ConvertTimeSyncDataDto;
};

/**
 * Synchronizes POS TipAllocation and payroll TipSettlement records into
 * PayrollEntry.tips_amount inside a backend transaction via POST /api/v1/payroll/tips/sync.
 */
export const syncPayrollTipsApi = async (
  payload: SyncPayrollTipsDto,
): Promise<SyncPayrollTipsDataDto> => {
  const body: Record<string, unknown> = {
    payroll_run_id: Number(payload.payroll_run_id),
    override_existing: Boolean(payload.override_existing ?? false),
  };
  if (payload.shift_id !== undefined && Number.isFinite(Number(payload.shift_id))) {
    body.shift_id = Number(payload.shift_id);
  }

  const response = await apiRequest<{ data?: SyncPayrollTipsDataDto } | SyncPayrollTipsDataDto>(
    '/v1/payroll/tips/sync',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    'Failed to synchronize POS tips into payroll entries.',
  );

  if (response && typeof response === 'object' && 'data' in response && response.data) {
    return response.data;
  }
  return response as SyncPayrollTipsDataDto;
};

const getAchFormatExtension = (format: AchBankRoutingFormat): string => {
  if (format === 'CSV') return 'csv';
  if (format === 'ISO20022') return 'xml';
  return 'ach';
};

const extractFilenameFromContentDisposition = (header: string | null): string | null => {
  if (!header) return null;
  const utf8Match = header.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = header.match(/filename="?([^";\n]+)"?/i);
  return plainMatch?.[1]?.trim() || null;
};

/**
 * Generates an official ACH banking disbursement file stream (NACHA, CSV, or ISO20022)
 * via POST /api/v1/payroll/disbursements/ach-file.
 * The backend validates that PayrollRun is strictly APPROVED (403 otherwise),
 * logs an immutable SHA-256 disbursement tracking record, and atomically marks PayrollRun PAID.
 */
export const generatePayrollAchFileApi = async (
  payload: GenerateAchFileDto,
  triggerBrowserDownload = true,
): Promise<GeneratedAchFileResponse> => {
  const format: AchBankRoutingFormat = payload.bank_routing_format;
  const acceptHeader =
    format === 'CSV'
      ? 'text/csv, application/json'
      : format === 'ISO20022'
        ? 'application/xml, application/json'
        : 'text/plain, application/json';

  const response = await fetch(`${API_BASE}/v1/payroll/disbursements/ach-file`, {
    method: 'POST',
    headers: {
      ...authHeaders(true),
      Accept: acceptHeader,
    },
    body: JSON.stringify({
      payroll_run_id: Number(payload.payroll_run_id),
      bank_routing_format: format,
    }),
  });

  if (response.status === 401) {
    redirectToLogin();
    throw new ApiError('Unauthorized', 401);
  }

  if (!response.ok) {
    const { message, code, details } = await getApiErrorDetails(
      response,
      'Failed to generate ACH banking disbursement file.',
    );
    throw new ApiError(message, response.status, code, details);
  }

  const content = await response.text();
  const contentType =
    response.headers.get('content-type') ||
    (format === 'CSV'
      ? 'text/csv'
      : format === 'ISO20022'
        ? 'application/xml'
        : 'text/plain');

  const ext = getAchFormatExtension(format);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename =
    extractFilenameFromContentDisposition(response.headers.get('content-disposition')) ||
    `payroll_run_${payload.payroll_run_id}_${format.toLowerCase()}_${dateStamp}.${ext}`;

  const checksum =
    response.headers.get('x-content-sha256') ??
    response.headers.get('x-checksum-sha256') ??
    response.headers.get('x-disbursement-checksum') ??
    null;

  if (triggerBrowserDownload && typeof document !== 'undefined') {
    const mime = contentType.split(';')[0].trim() || 'text/plain';
    const encodedUri = `data:${mime};charset=utf-8,${encodeURIComponent(content)}`;
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return {
    content,
    filename,
    format,
    contentType,
    checksum,
  };
};







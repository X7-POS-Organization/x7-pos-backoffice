export interface PayrollEntryCollaborator {
  id?: string | number;
  name?: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
  department?: string;
  role?: string;
}

export interface PayrollEntry {
  id: string | number;
  payroll_run_id?: string | number;
  collaborator_id?: string | number;
  entry_id?: string | number;
  collaborator_name?: string;
  collaborator?: PayrollEntryCollaborator;
  base_pay: number | string;
  overtime_pay: number | string;
  double_overtime_pay?: number | string;
  tips_amount?: number | string;
  tips?: number | string; // alias for tips_amount
  bonuses?: number | string;
  deductions?: number | string;
  gross_total?: number | string;
  tax_total?: number | string;
  net_total: number | string;
  regular_hours?: number;
  overtime_hours?: number;
  double_overtime_hours?: number;
  status?: string;
  pay_period_start?: string;
  pay_period_end?: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface PayrollCalculationVerification {
  isValid: boolean;
  isGrossValid: boolean;
  isNetValid: boolean;
  expectedGross: number;
  actualGross: number;
  expectedNet: number;
  actualNet: number;
  discrepancyReason?: string;
}

export interface PayrollEntriesGridProps {
  /** The payroll run ID used to hydrate entries via GET /api/v1/payroll-entries?payrollRunId={id} */
  payrollRunId?: string | number;
  /** Optional pre-loaded entries (overrides or provides initial dataset) */
  entries?: PayrollEntry[];
  /** Controlled search query to filter rows */
  searchQuery?: string;
  /** Currently selected entry IDs for visual highlight and batch actions */
  selectedRowIds?: (string | number)[];
  /** Callback when an entry row is clicked/selected */
  onSelectEntry?: (entry: PayrollEntry) => void;
  /** Callback when edit action is clicked */
  onEditEntry?: (entry: PayrollEntry) => void;
  /** Callback when delete action is clicked (soft delete) */
  onDeleteEntry?: (entry: PayrollEntry) => Promise<void> | void;
  /** Callback when dataset changes or an entry is soft-deleted */
  onEntriesChange?: (entries: PayrollEntry[]) => void;
  /** Callback for refresh */
  onRefresh?: () => void;
  /** Optional manual loading state */
  isLoading?: boolean;
  /** Show soft-deleted records (default: false) */
  includeDeleted?: boolean;
  /** Currency code for formatting (default USD) */
  currency?: string;
  /** Optional custom class name */
  className?: string;
}

export interface PayrollMetrics {
  totalBasePay: number;
  totalOvertimePay: number;
  totalNetPay: number;
  entryCount?: number;
}

export interface PayrollEntriesHeaderProps {
  /** The active dataset of payroll entries to calculate metrics and filter */
  entries?: PayrollEntry[];
  /** Alias for entries */
  dataset?: PayrollEntry[];
  /** Optional pre-computed metrics override */
  metrics?: Partial<PayrollMetrics>;
  /** Controlled search query */
  searchQuery?: string;
  /** Callback when search input query changes */
  onSearchChange?: (query: string) => void;
  /** Live filtering callback receiving the filtered entries */
  onFilteredEntriesChange?: (filtered: PayrollEntry[]) => void;
  /** Primary action handler for + MANUAL PAYROLL ENTRY */
  onManualEntryClick?: () => void;
  /** Alias for onManualEntryClick */
  onOpenCreateModal?: () => void;
  /** Alias for onManualEntryClick */
  onAddEntry?: () => void;
  /** Navigation handler for breadcrumbs */
  onNavigate?: (route: string) => void;
  /** Optional title override (defaults to PAYROLL ENTRIES COMMAND CONTROL) */
  title?: string;
  /** Optional subtitle/description */
  description?: string;
  /** Loading state */
  isLoading?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** If true, calculates KPI metric cards only from search-filtered entries instead of active dataset */
  scopeMetricsToSearch?: boolean;
  /** Additional custom controls or filter elements */
  children?: React.ReactNode;
}

export interface PayrollEntriesQuickLaunchProps {
  /** The current grid dataset of payroll entries */
  entries?: PayrollEntry[];
  /** Optional set or list of selected entry IDs */
  selectedRowIds?: (string | number)[];
  /** Optional list of selected entries */
  selectedEntries?: PayrollEntry[];
  /** Callback when net pay recalculation is triggered */
  onRecalculateNetPay?: (recalculatedEntries: PayrollEntry[]) => Promise<void> | void;
  /** Callback when bulk adjustments action is clicked */
  onBulkAdjustments?: () => void;
  /** Callback when export payroll summary is triggered (receives CSV content) */
  onExportPayrollSummary?: (csvContent: string) => void;
  /** Callback when audit taxes action is clicked */
  onAuditTaxes?: () => void;
  /** Callback when entries change as a result of recalculation */
  onEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Whether recalculation or export is currently processing */
  isLoading?: boolean;
  /** Allow triggering [ RE-CALCULATE TAXES ] even when tax table is empty (to generate from Tax Rules) */
  canRecalculateWhenEmpty?: boolean;
  /** Custom export filename */
  exportFilename?: string;
  /** Custom class name */
  className?: string;
  /** Whether the quick launch bar is persistent above footer (default true) */
  isPersistent?: boolean;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

export type PayrollSubModuleId =
  | 'payroll-runs'
  | 'payroll-time-sync'
  | 'payroll-tips'
  | 'payroll-entries'
  | 'payroll-adjustments'
  | 'payroll-tax-detail'
  | 'payroll-disbursements';

export interface PayrollNavHubItem {
  id: PayrollSubModuleId;
  label: string;
  path: string;
  featureId?: string;
  icon: string;
}

export interface PayrollNavHubProps {
  /** The currently active tab ID */
  activeTab?:
    | PayrollSubModuleId
    | 'adjustments'
    | 'entries'
    | 'runs'
    | 'tax-detail'
    | 'time-sync'
    | 'time'
    | 'time-entries'
    | 'tips'
    | 'tip-pool'
    | 'tips-integration'
    | 'disbursements'
    | 'bank-disbursements'
    | 'ach'
    | (string & {});
  /** Current URL route path, e.g. '/finance-hr/payrolls/entries' */
  currentRoute?: string;
  /** Callback when a navigation tab is clicked */
  onNavigate?: (tabId: PayrollSubModuleId, path: string) => void;
  /** Optional shorthand callback when active tab changes */
  onTabChange?: (tabId: PayrollSubModuleId) => void;
  /** Optional back button handler */
  onBack?: () => void;
  /** Label for back button */
  backLabel?: string;
  /** Title on the left badge */
  title?: string;
  /** Whether to show the module identity badge (default: true) */
  showBadge?: boolean;
  /** Whether the bar is persistently fixed to the bottom (default: true) */
  isPersistent?: boolean;
  /** Custom class name */
  className?: string;
  /** Custom items override */
  items?: PayrollNavHubItem[];
}

export type PayrollAdjustmentType = 'BONUS' | 'DEDUCTION';

export type PayrollAdjustmentFilterType = 'ALL' | PayrollAdjustmentType;

export interface PayrollAdjustment {
  id: string | number;
  payroll_run_id?: string | number;
  payroll_entry_id?: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator?: PayrollEntryCollaborator;
  adjustment_type: PayrollAdjustmentType | string;
  name?: string;
  reason?: string;
  description?: string;
  amount: number | string;
  category?: string;
  status?: 'applied' | 'pending' | 'cancelled' | string;
  effective_date?: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface PayrollAdjustmentsMetrics {
  totalBonuses: number;
  totalDeductions: number;
  netAdjustmentTotal: number;
  bonusCount: number;
  deductionCount: number;
  totalCount: number;
}

export interface PayrollAdjustmentsHeaderProps {
  /** The dataset of payroll adjustments */
  adjustments?: PayrollAdjustment[];
  /** Alias for adjustments */
  dataset?: PayrollAdjustment[];
  /** Optional pre-computed metrics override */
  metrics?: Partial<PayrollAdjustmentsMetrics>;
  /** Selected adjustment type filter ('ALL' | 'BONUS' | 'DEDUCTION') */
  selectedType?: 'ALL' | PayrollAdjustmentType | string;
  /** Alias for selectedType */
  selectedFilter?: 'ALL' | PayrollAdjustmentType | string;
  /** Callback when adjustment type filter changes */
  onTypeFilterChange?: (type: 'ALL' | PayrollAdjustmentType) => void;
  /** Alias for onTypeFilterChange */
  onFilterChange?: (type: 'ALL' | PayrollAdjustmentType) => void;
  /** Controlled search query */
  searchQuery?: string;
  /** Callback when search input query changes */
  onSearchChange?: (query: string) => void;
  /** Callback with the filtered adjustments (type + search filtered) */
  onFilteredAdjustmentsChange?: (filtered: PayrollAdjustment[]) => void;
  /** Primary action handler for + NEW ADJUSTMENT */
  onNewAdjustmentClick?: () => void;
  /** Alias for onNewAdjustmentClick */
  onAddAdjustment?: () => void;
  /** Alias for onNewAdjustmentClick */
  onOpenCreateModal?: () => void;
  /** Navigation handler for breadcrumbs */
  onNavigate?: (route: string) => void;
  /** Optional title override (defaults to PAYROLL ADJUSTMENTS CONTROL) */
  title?: string;
  /** Optional subtitle/description */
  description?: string;
  /** Loading state */
  isLoading?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Scope metric cards calculation to current filters instead of total dataset */
  scopeMetricsToFilter?: boolean;
  /** Additional custom controls slot */
  children?: React.ReactNode;
}

export interface PayrollAdjustmentsGridProps {
  /** The payroll run ID used to hydrate adjustments via GET /api/v1/payroll-adjustments?payrollRunId={id} */
  payrollRunId?: string | number;
  /** Optional payroll entry ID to filter adjustments specifically for that entry */
  payrollEntryId?: string | number;
  /** Pre-loaded adjustments dataset (overrides or provides initial data) */
  adjustments?: PayrollAdjustment[];
  /** Associated payroll entries to recalculate when an adjustment is deleted */
  payrollEntries?: PayrollEntry[];
  /** Controlled search query to filter rows */
  searchQuery?: string;
  /** Controlled adjustment type filter ('ALL' | 'BONUS' | 'DEDUCTION') */
  selectedType?: 'ALL' | PayrollAdjustmentType | string;
  /** Alias for selectedType */
  selectedTypeFilter?: 'ALL' | PayrollAdjustmentType | string;
  /** Callback when an adjustment row is clicked/inspected */
  /** Currently selected adjustment IDs for visual highlight and batch actions */
  selectedRowIds?: (string | number)[];
  /** Callback when an adjustment row is clicked/selected */
  onSelectAdjustment?: (adjustment: PayrollAdjustment) => void;
  /** Callback when edit action is clicked */
  onEditAdjustment?: (adjustment: PayrollAdjustment) => void;
  /** Callback when soft delete is triggered */
  onDeleteAdjustment?: (adjustment: PayrollAdjustment) => Promise<void> | void;
  /** Callback when adjustments dataset changes (e.g. after soft-delete) */
  onAdjustmentsChange?: (adjustments: PayrollAdjustment[]) => void;
  /** Callback when an associated payroll entry is recalculated following an adjustment deletion */
  onPayrollEntryRecalculated?: (
    updatedEntry: PayrollEntry,
    adjustment: PayrollAdjustment,
  ) => Promise<void> | void;
  /** Callback for refresh */
  onRefresh?: () => void;
  /** Loading state override */
  isLoading?: boolean;
  /** Whether to show soft-deleted records (default false) */
  includeDeleted?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Custom class name */
  className?: string;
}

export interface PayrollAdjustmentsQuickLaunchProps {
  /** The current dataset of adjustments */
  adjustments?: PayrollAdjustment[];
  /** Associated payroll entries to re-sync against */
  payrollEntries?: PayrollEntry[];
  /** Optional set or list of selected adjustment IDs */
  selectedRowIds?: (string | number)[];
  /** Optional list of selected adjustments */
  selectedAdjustments?: PayrollAdjustment[];
  /** Callback when [ APPLY BULK BONUS ] is clicked */
  onApplyBulkBonus?: () => void;
  /** Callback when [ IMPORT DEDUCTIONS CSV ] is clicked */
  onImportDeductionsCsv?: (file?: File) => void;
  /** Callback when [ RE-SYNC WITH ENTRIES ] is clicked (receives recalculated PayrollEntry[]) */
  onReSyncWithEntries?: (recalculatedEntries: PayrollEntry[]) => Promise<void> | void;
  /** Callback when [ ADJUSTMENT REPORT ] is clicked (receives CSV content) */
  onAdjustmentReport?: (csvContent: string) => void;
  /** Callback when payroll entries change following re-sync */
  onEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Loading/busy state */
  isLoading?: boolean;
  /** Custom report filename */
  reportFilename?: string;
  /** Custom class name */
  className?: string;
  /** Whether the quick launch bar is persistent above footer (default true) */
  isPersistent?: boolean;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

export type PayrollTaxType =
  | 'ALL'
  | 'INCOME_TAX'
  | 'SOCIAL_SECURITY'
  | 'HEALTHCARE'
  | 'WITHHOLDING'
  | (string & {});

export interface PayrollTaxLine {
  id: string | number;
  payroll_run_id?: string | number;
  payroll_entry_id?: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator?: PayrollEntryCollaborator;
  tax_type: PayrollTaxType;
  tax_name?: string;
  tax_authority?: string;
  description?: string;
  taxable_amount?: number | string;
  tax_amount?: number | string;
  amount?: number | string;
  percentage?: number | string;
  rate?: number | string;
  tax_rate?: number | string;
  jurisdiction?: string;
  status?: string;
  withheld_amount?: number | string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface PayrollTaxMetrics {
  totalTaxVolume: number;
  averageTaxRate: number;
  totalTaxLinesCount: number;
  totalIncomeTax: number;
  totalSocialSecurity: number;
  totalHealthcare: number;
  totalWithheld: number;
  totalTaxableVolume?: number;
}

export interface PayrollTaxDetailHeaderProps {
  /** The dataset of payroll tax lines */
  taxLines?: PayrollTaxLine[];
  /** Alias for taxLines */
  dataset?: PayrollTaxLine[];
  /** Pre-calculated metrics override */
  metrics?: Partial<PayrollTaxMetrics>;
  /** Controlled tax type filter ('ALL' | 'INCOME_TAX' | 'SOCIAL_SECURITY' | 'HEALTHCARE' | string) */
  selectedTaxType?: string;
  /** Alias for selectedTaxType */
  selectedFilter?: string;
  /** Callback when tax type filter changes */
  onTaxTypeFilterChange?: (taxType: string) => void;
  /** Alias for onTaxTypeFilterChange */
  onFilterChange?: (taxType: string) => void;
  /** Controlled search query */
  searchQuery?: string;
  /** Callback when search input query changes */
  onSearchChange?: (query: string) => void;
  /** Callback with the filtered tax lines (type + search filtered) */
  onFilteredTaxLinesChange?: (filtered: PayrollTaxLine[]) => void;
  /** Navigation handler for breadcrumbs */
  onNavigate?: (route: string) => void;
  /** Optional title override (defaults to PAYROLL TAX DETAILS & COMPLIANCE CONTROL) */
  title?: string;
  /** Optional subtitle/description */
  description?: string;
  /** Loading state */
  isLoading?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Scope metric cards calculation to current filters instead of total dataset */
  scopeMetricsToFilter?: boolean;
  /** Additional custom controls slot */
  children?: React.ReactNode;
}

export interface PayrollTaxDetail {
  id: string | number;
  payroll_entry_id?: string | number;
  payroll_run_id?: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator?: PayrollEntryCollaborator;
  tax_type: PayrollTaxType | string;
  tax_name?: string;
  tax_authority?: string;
  description?: string;
  taxable_amount?: number | string;
  tax_amount?: number | string;
  amount: number | string;
  percentage?: number | string;
  rate?: number | string;
  tax_rate?: number | string;
  jurisdiction?: string;
  status?: string;
  withheld_amount?: number | string;
  effective_date?: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface PayrollTaxDetailGridProps {
  /** The payroll run ID used to hydrate tax details via GET /payroll-tax-details?payroll_run_id={id} */
  payrollRunId?: string | number;
  /** Optional payroll entry ID to filter tax details for a specific entry */
  payrollEntryId?: string | number;
  /** Pre-loaded tax details dataset (overrides or provides initial data) */
  taxDetails?: PayrollTaxDetail[];
  /** Alias for taxDetails */
  dataset?: PayrollTaxDetail[];
  /** Alias for taxDetails */
  taxes?: PayrollTaxDetail[];
  /** Controlled search query to filter rows */
  searchQuery?: string;
  /** Controlled tax type filter ('ALL' | 'INCOME_TAX' | 'SOCIAL_SECURITY' | 'HEALTHCARE' | string) */
  selectedTaxType?: string;
  /** Alias for selectedTaxType */
  selectedTypeFilter?: string;
  /** Currently selected tax detail IDs for visual highlight and batch actions */
  selectedRowIds?: (string | number)[];
  /** Callback when a tax detail row is clicked/selected */
  onSelectTaxDetail?: (detail: PayrollTaxDetail) => void;
  /** Callback when edit action is clicked */
  onEditTaxDetail?: (detail: PayrollTaxDetail) => void;
  /** Callback when soft delete is triggered */
  onDeleteTaxDetail?: (detail: PayrollTaxDetail) => Promise<void> | void;
  /** Callback when tax details dataset changes (e.g. after soft-delete) */
  onTaxDetailsChange?: (details: PayrollTaxDetail[]) => void;
  /** Callback for refresh */
  onRefresh?: () => void;
  /** Loading state override */
  isLoading?: boolean;
  /** Whether to show soft-deleted records (default false) */
  includeDeleted?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Custom class name */
  className?: string;
}

export interface TaxComplianceVerificationResult {
  compliant: boolean;
  compliantCount: number;
  nonCompliantCount: number;
  totalCount: number;
  discrepancies: string[];
}

export interface PayrollTaxDetailQuickLaunchProps {
  /** The current dataset of tax details */
  taxDetails?: PayrollTaxDetail[];
  /** Alias for taxDetails */
  dataset?: PayrollTaxDetail[];
  /** Alias for taxDetails */
  taxes?: PayrollTaxDetail[];
  /** Optional set or list of selected tax detail IDs */
  selectedRowIds?: (string | number)[];
  /** Optional list of selected tax details */
  selectedTaxDetails?: PayrollTaxDetail[];
  /** Callback when [ RE-CALCULATE TAXES ] is clicked */
  onRecalculateTaxes?: (recalculated: PayrollTaxDetail[]) => Promise<void> | void;
  /** Callback when [ EXPORT TAX FILING REPORT ] is clicked (receives CSV content) */
  onExportTaxFilingReport?: (csvContent: string) => void;
  /** Callback when [ VERIFY COMPLIANCE ] is clicked */
  onVerifyCompliance?: (result: TaxComplianceVerificationResult) => void;
  /** Callback when [ TAX RULES CONFIG ] is clicked */
  onTaxRulesConfig?: () => void;
  /** Callback when tax details change as a result of recalculation */
  onTaxDetailsChange?: (updatedTaxDetails: PayrollTaxDetail[]) => void;
  /** Whether recalculation or export is currently processing */
  isLoading?: boolean;
  /** Allow triggering [ RE-CALCULATE TAXES ] even when tax table is empty (to generate from Tax Rules) */
  canRecalculateWhenEmpty?: boolean;
  /** Custom export filename */
  exportFilename?: string;
  /** Custom class name */
  className?: string;
  /** Whether the quick launch bar is persistent above footer (default true) */
  isPersistent?: boolean;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

export type PayrollRunStatus = 'DRAFT' | 'CALCULATED' | 'APPROVED' | 'PAID';

export interface PayrollRun {
  id: string | number;
  company_id: string | number;
  merchant_id: string | number;
  period_start: string;
  period_end: string;
  status: PayrollRunStatus | string;
  approved_at?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  company_name?: string;
  merchant_name?: string;
  total_gross?: number | string;
  total_net?: number | string;
  employee_count?: number;
  notes?: string;
  [key: string]: unknown;
}

export interface PayrollRunsMetrics {
  totalRuns: number;
  activeRunsCount: number;
  draftRunsCount: number;
  calculatedRunsCount: number;
  approvedRunsCount: number;
  paidRunsCount: number;
  totalPaidVolume: number;
}

export interface PayrollRunsHeaderProps {
  /** The active dataset of payroll runs */
  runs?: PayrollRun[];
  /** Alias for runs */
  dataset?: PayrollRun[];
  /** Optional pre-computed metrics override */
  metrics?: Partial<PayrollRunsMetrics>;
  /** Selected status filter ('ALL' | PayrollRunStatus) */
  selectedStatus?: 'ALL' | PayrollRunStatus | string;
  /** Alias for selectedStatus */
  selectedFilter?: 'ALL' | PayrollRunStatus | string;
  /** Callback when status filter changes */
  onStatusFilterChange?: (status: 'ALL' | PayrollRunStatus) => void;
  /** Alias for onStatusFilterChange */
  onFilterChange?: (status: 'ALL' | PayrollRunStatus) => void;
  /** Start period date filter */
  startDate?: string;
  /** End period date filter */
  endDate?: string;
  /** Callback when date range changes */
  onDateRangeChange?: (startDate: string, endDate: string) => void;
  /** Controlled search query */
  searchQuery?: string;
  /** Callback when search query changes */
  onSearchChange?: (query: string) => void;
  /** Callback with live filtered runs */
  onFilteredRunsChange?: (filtered: PayrollRun[]) => void;
  /** Primary action handler for + EXECUTE NEW PAYROLL RUN */
  onExecuteNewRun?: () => void;
  /** Alias for onExecuteNewRun */
  onNewRunClick?: () => void;
  /** Alias for onExecuteNewRun */
  onOpenCreateModal?: () => void;
  /** Navigation handler for breadcrumbs */
  onNavigate?: (route: string) => void;
  /** Title override (defaults to PAYROLL RUNS COMMAND HUB) */
  title?: string;
  /** Subtitle description */
  description?: string;
  /** Loading state */
  isLoading?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Whether to scope KPI metrics to the current filters instead of total dataset */
  scopeMetricsToFilter?: boolean;
  /** Additional custom controls slot */
  children?: React.ReactNode;
}

export interface PayrollRunsGridProps {
  /** The payroll runs dataset */
  runs?: PayrollRun[];
  /** Alias for runs */
  dataset?: PayrollRun[];
  /** Optional company ID filter */
  companyId?: string | number;
  /** Optional merchant ID filter */
  merchantId?: string | number;
  /** Start period date filter */
  startDate?: string;
  /** End period date filter */
  endDate?: string;
  /** Controlled search query to filter rows */
  searchQuery?: string;
  /** Controlled status filter ('ALL' | PayrollRunStatus) */
  selectedStatus?: 'ALL' | PayrollRunStatus | string;
  /** Whether to hide the internal toolbar when parent provides header controls */
  hideToolbar?: boolean;
  /** Currently selected run IDs (for visual highlighting and batch actions) */
  selectedRowIds?: (string | number)[];
  /** Callback when a run row is clicked/selected */
  onSelectRun?: (run: PayrollRun) => void;
  /** Callback when approval action is triggered, sets approved_at = NOW() */
  onApproveRun?: (run: PayrollRun) => Promise<void> | void;
  /** Callback when a status workflow transition occurs */
  onStatusTransition?: (run: PayrollRun, nextStatus: PayrollRunStatus) => Promise<void> | void;
  /** Callback when dataset changes */
  onRunsChange?: (runs: PayrollRun[]) => void;
  /** Callback for refresh */
  onRefresh?: () => void;
  /** Loading state override */
  isLoading?: boolean;
  /** Currency code (default USD) */
  currency?: string;
  /** Custom class name */
  className?: string;
}

export interface PayrollRunsQuickLaunchProps {
  /** The current dataset of payroll runs */
  runs?: PayrollRun[];
  /** Alias for runs */
  dataset?: PayrollRun[];
  /** Optional set or list of selected run IDs */
  selectedRowIds?: (string | number)[];
  /** Optional list of selected runs */
  selectedRuns?: PayrollRun[];
  /** Callback when [ PROCESS CALCULATIONS ] is clicked */
  onProcessCalculations?: (calculatedRuns: PayrollRun[]) => Promise<void> | void;
  /** Callback when [ APPROVE SELECTED RUNS ] is clicked (updates status to APPROVED and records timestamp) */
  onApproveSelectedRuns?: (approvedRuns: PayrollRun[]) => Promise<void> | void;
  /** Callback when [ DISBURSE PAYMENTS ] is clicked */
  onDisbursePayments?: (disbursedRuns: PayrollRun[]) => Promise<void> | void;
  /** Callback when [ EXPORT BANK ACH FILE ] is clicked (receives ACH file content) */
  onExportBankAchFile?: (achContent: string) => void;
  /** Callback when runs dataset changes as a result of quick actions */
  onRunsChange?: (updatedRuns: PayrollRun[]) => void;
  /** Whether a batch operation or export is currently processing */
  isLoading?: boolean;
  /** Custom export filename */
  exportFilename?: string;
  /** Custom class name */
  className?: string;
  /** Whether the quick launch bar is persistent above footer (default true) */
  isPersistent?: boolean;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

export interface PayrollRunsViewProps {
  onNavigate?: (view: string) => void;
  companyId?: string | number;
  merchantId?: string | number;
  initialRuns?: PayrollRun[];
}

// ── Time Entries Synchronization Types ─────────────────────────────────────

export interface PayrollTimeSyncMetrics {
  totalHoursLogged: number;
  regularHours: number;
  overtimeHours: number;
  doubleOvertimeHours?: number;
  syncedEntriesCount?: number;
  pendingSyncCount?: number;
  lastSyncedAt?: string | null;
}

export interface TimeLogAuditRecord {
  id?: string | number;
  time_entry_id?: string | number;
  edited_by?: string;
  edited_by_user_id?: string | number;
  previous_regular_hours: number;
  new_regular_hours: number;
  previous_overtime_hours: number;
  new_overtime_hours: number;
  reason: string;
  notes?: string;
  timestamp: string;
}

export type TimeSyncStatus = 'SYNCED' | 'PENDING' | 'synced' | 'pending';

export interface PayrollTimeLogEntry {
  id: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator_role?: string;
  collaborator_avatar?: string;
  payroll_run_id?: string | number;
  payroll_period_id?: string | number;
  payroll_period_start?: string;
  payroll_period_end?: string;
  pay_period?: string;
  clock_in?: string;
  clock_out?: string | null;
  break_minutes?: number;
  regular_hours?: number | string;
  overtime_hours?: number | string;
  double_overtime_hours?: number | string;
  total_hours?: number | string;
  sync_status?: TimeSyncStatus | string;
  status?: string;
  approved?: boolean;
  payroll_entry_id?: string | number | null;
  is_overridden?: boolean;
  is_edited?: boolean;
  adjustment_reason?: string | null;
  override_reason?: string | null;
  edited_by?: string | null;
  edited_at?: string | null;
  audit_logs?: TimeLogAuditRecord[];
  [key: string]: unknown;
}

export interface PayrollTimeSyncGridProps {
  /** Optional active payroll run ID for API hydration */
  payrollRunId?: string | number;
  /** Optional calculation period start */
  periodStart?: string;
  /** Optional calculation period end */
  periodEnd?: string;
  /** Time entries dataset */
  timeLogs?: PayrollTimeLogEntry[];
  /** Alias for timeLogs */
  timeEntries?: PayrollTimeLogEntry[];
  /** Alias for timeLogs */
  entries?: PayrollTimeLogEntry[];
  /** Alias for timeLogs */
  dataset?: PayrollTimeLogEntry[];
  /** Controlled search query */
  searchQuery?: string;
  /** Controlled sync status filter ('ALL' | 'SYNCED' | 'PENDING') */
  syncStatusFilter?: 'ALL' | 'SYNCED' | 'PENDING' | string;
  /** Callback when sync status filter changes */
  onSyncStatusFilterChange?: (filter: 'ALL' | 'SYNCED' | 'PENDING' | string) => void;
  /** Callback when search query changes */
  onSearchChange?: (query: string) => void;
  /** Selected row IDs for visual highlight */
  selectedRowIds?: (string | number)[];
  /** Callback when a time log is selected */
  onSelectTimeLog?: (entry: PayrollTimeLogEntry) => void;
  /** Callback when hours are manually overridden */
  onOverrideHours?: (
    updatedEntry: PayrollTimeLogEntry,
    auditRecord: TimeLogAuditRecord,
  ) => Promise<PayrollTimeLogEntry | void> | PayrollTimeLogEntry | void;
  /** Callback when time logs dataset changes */
  onTimeLogsChange?: (updatedLogs: PayrollTimeLogEntry[]) => void;
  /** Alias for onTimeLogsChange */
  onEntriesChange?: (updatedLogs: PayrollTimeLogEntry[]) => void;
  /** Callback to trigger re-sync or refresh */
  onRefresh?: () => void;
  /** Loading indicator */
  isLoading?: boolean;
  /** Hours suffix (default ' hrs') */
  hoursSuffix?: string;
  /** Custom class name */
  className?: string;
}

export interface PayrollTimeSyncHeaderProps {
  /** Optional time entries / logs to derive metrics from */
  timeEntries?: (PayrollTimeLogEntry | PayrollEntry)[];
  /** Alias for timeEntries */
  timeLogs?: (PayrollTimeLogEntry | PayrollEntry)[];
  /** Alias for timeEntries */
  entries?: (PayrollTimeLogEntry | PayrollEntry)[];
  /** Alias for timeEntries */
  dataset?: (PayrollTimeLogEntry | PayrollEntry)[];
  /** Optional pre-computed sync metrics override */
  metrics?: Partial<PayrollTimeSyncMetrics>;
  /** Optional active payroll run ID */
  payrollRunId?: string | number;
  /** Primary title (defaults to 'HR TIME ENTRIES SYNC CONTROL') */
  title?: string;
  /** Subtitle description */
  description?: string;
  /** Action handler for [ FETCH & SYNC TIME LOGS ] */
  onFetchAndSync?: () => Promise<unknown> | unknown;
  /** Alias for onFetchAndSync */
  onSync?: () => Promise<unknown> | unknown;
  /** Callback fired after synchronization completes */
  onSyncComplete?: (metrics: PayrollTimeSyncMetrics, syncedRecords?: unknown[]) => void;
  /** Optional navigation handler */
  onNavigate?: (destination: string) => void;
  /** Loading state */
  isLoading?: boolean;
  /** External sync in progress state */
  isSyncing?: boolean;
  /** Timestamp or label indicating when last sync occurred */
  lastSyncedAt?: string | Date | null;
  /** Custom suffix for hours (default ' hrs') */
  hoursSuffix?: string;
  /** Custom class name */
  className?: string;
  /** Children or custom slot */
  children?: React.ReactNode;
}

export interface PayrollTimeSyncQuickLaunchProps {
  /** The time logs to process / convert */
  timeLogs?: PayrollTimeLogEntry[];
  /** Alias for timeLogs */
  timeEntries?: PayrollTimeLogEntry[];
  /** Alias for timeLogs */
  dataset?: PayrollTimeLogEntry[];
  /** Selected log IDs (if partial batch processing) */
  selectedRowIds?: (string | number)[];
  /** Selected time log objects */
  selectedLogs?: PayrollTimeLogEntry[];
  /** Target payroll entries to update with converted pay */
  payrollEntries?: PayrollEntry[];
  /** Alias for payrollEntries */
  entries?: PayrollEntry[];
  /** Default hourly rate used if collaborator has no explicit rate (default 25.00) */
  defaultHourlyRate?: number;
  /** Overtime multiplier (default 1.5) */
  overtimeMultiplier?: number;
  /** Double overtime multiplier (default 2.0) */
  doubleOvertimeMultiplier?: number;
  /** Callback when [ CONVERT HOURS TO PAY ] is executed */
  onConvertHoursToPay?: (
    updatedEntries: PayrollEntry[],
    updatedLogs: PayrollTimeLogEntry[],
  ) => Promise<void> | void;
  /** Callback when payroll entries change */
  onEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Callback when time logs change */
  onTimeLogsChange?: (updatedLogs: PayrollTimeLogEntry[]) => void;
  /** Callback when [ EXPORT TIME AUDIT ] is clicked (receives CSV content) */
  onExportTimeAudit?: (csvContent: string) => void;
  /** Callback when [ CLEAR UNPAID LOGS ] is clicked (receives remaining & cleared logs) */
  onClearUnpaidLogs?: (
    remainingLogs: PayrollTimeLogEntry[],
    clearedLogs: PayrollTimeLogEntry[],
  ) => Promise<void> | void;
  /** Loading / processing state */
  isLoading?: boolean;
  /** Custom export filename */
  exportFilename?: string;
  /** Whether the bar is persistent / sticky above footer (default true) */
  isPersistent?: boolean;
  /** Custom class name */
  className?: string;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

// ── POS Tips & Pool Integration Types ──────────────────────────────────────

export type PayrollTipSourceType = 'POOLED' | 'DIRECT' | 'POOL' | 'TIP_POOL' | string;

export type PayrollTipSettlementStatus =
  | 'PENDING'
  | 'SETTLED'
  | 'DISTRIBUTED'
  | 'IMPORTED'
  | 'CANCELLED'
  | string;

export interface PayrollTipSettlement {
  id: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator_role?: string;
  payroll_run_id?: string | number;
  payroll_entry_id?: string | number | null;
  shift_id?: string | number;
  tip_pool_id?: string | number | null;
  tip_pool_name?: string;
  /** Categorizes whether tip originates from a tip pool or direct server tip */
  tip_source?: PayrollTipSourceType;
  distribution_type?: 'EQUAL' | 'PERCENTAGE' | 'POINTS' | 'ROLE_BASED' | 'DIRECT' | string;
  settlement_method?: 'CASH' | 'PAYROLL' | 'BANK_TRANSFER' | string;
  /** Monetary amount of the settlement or pooled allocation */
  total_amount?: number | string;
  pooled_amount?: number | string;
  direct_amount?: number | string;
  distributed_amount?: number | string;
  amount?: number | string;
  status?: PayrollTipSettlementStatus;
  settled_at?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  notes?: string | null;
  [key: string]: unknown;
}

export interface PayrollTipsMetrics {
  totalTipsPooled: number;
  totalTipsDistributed: number;
  pendingSettlementsAmount: number;
  pendingSettlementsCount: number;
  directTipsTotal?: number;
  pooledRecordsCount?: number;
  distributedRecordsCount?: number;
  totalRecordsCount?: number;
  lastImportedAt?: string | null;
}

export interface PayrollTipsHeaderProps {
  /** Tip settlement / distribution records to derive KPI counters from */
  tipSettlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  settlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  tips?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  dataset?: PayrollTipSettlement[];
  /** Optional pre-computed metrics override */
  metrics?: Partial<PayrollTipsMetrics>;
  /** Optional active payroll run ID */
  payrollRunId?: string | number;
  /** Optional active payroll cycle display label (e.g. "Nov 16 – Nov 30, 2026") */
  payrollCycleLabel?: string;
  /** Optional period start date for display */
  periodStart?: string;
  /** Optional period end date for display */
  periodEnd?: string;
  /** Primary title (defaults to 'POS TIPS & POOL INTEGRATION HUB') */
  title?: string;
  /** Subtitle description */
  description?: string;
  /** Primary action handler for [ IMPORT TIP SETTLEMENTS ] */
  onImportTipSettlements?: () => Promise<unknown> | unknown;
  /** Alias for onImportTipSettlements */
  onImport?: () => Promise<unknown> | unknown;
  /** Callback fired after tip settlements import completes */
  onImportComplete?: (metrics: PayrollTipsMetrics, importedRecords?: PayrollTipSettlement[]) => void;
  /** Optional navigation handler for breadcrumbs */
  onNavigate?: (destination: string) => void;
  /** Loading state */
  isLoading?: boolean;
  /** External import in progress state */
  isImporting?: boolean;
  /** Timestamp or label indicating when last import occurred */
  lastImportedAt?: string | Date | null;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Custom class name */
  className?: string;
  /** Optional custom children or toolbar controls */
  children?: React.ReactNode;
}

export type TipAllocationMappingStatus = 'CONFIRMED' | 'PENDING';

export interface CollaboratorTipAllocation {
  /** Stable key identifying this collaborator aggregate (collaborator_id or fallback name/id) */
  collaboratorKey: string;
  collaborator_id?: string | number;
  collaborator_name: string;
  collaborator_role?: string;
  /** Sum of pooled tips allocated to this collaborator in the active period (2-decimal precision) */
  pooledTipsAmount: number;
  /** Sum of direct tips allocated to this collaborator in the active period (2-decimal precision) */
  directTipsAmount: number;
  /** Total tip distribution amount (pooled + direct, 2-decimal precision) */
  totalTipsAmount: number;
  /** Portion already settled in POS */
  settledAmount: number;
  /** Portion still pending settlement */
  pendingAmount: number;
  /** Number of underlying POS tip settlement records aggregated */
  settlementsCount: number;
  /** Distinct tip pool names contributing to this collaborator's distribution */
  tipPoolNames: string[];
  /** Linked PayrollEntry ID if mapped */
  payrollEntryId?: string | number | null;
  /** Current PayrollEntry.tips_amount prior to or after confirmation */
  currentPayrollEntryTips: number;
  /** Difference between totalTipsAmount and currentPayrollEntryTips */
  variance: number;
  /** Confirmation / mapping state into PayrollEntry.tips_amount */
  mappingStatus: TipAllocationMappingStatus;
  /** Underlying POS tip settlement records aggregated into this row */
  settlements: PayrollTipSettlement[];
  /** Timestamp when confirmed into PayrollEntry */
  confirmedAt?: string | null;
}

export interface PayrollTipsGridProps {
  /** Optional active payroll run ID for API hydration */
  payrollRunId?: string | number;
  /** Optional active payroll period start (YYYY-MM-DD) for filtering settlements */
  periodStart?: string;
  /** Optional active payroll period end (YYYY-MM-DD) for filtering settlements */
  periodEnd?: string;
  /** POS tip settlement records to aggregate by collaborator */
  tipSettlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  settlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  tips?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  dataset?: PayrollTipSettlement[];
  /** Payroll entries for the active cycle used to map & auto-update PayrollEntry.tips_amount */
  payrollEntries?: PayrollEntry[];
  /** Alias for payrollEntries */
  entries?: PayrollEntry[];
  /** Controlled search query */
  searchQuery?: string;
  /** Controlled status filter ('ALL' | 'CONFIRMED' | 'PENDING') */
  statusFilter?: 'ALL' | TipAllocationMappingStatus | string;
  /** Callback when search query changes */
  onSearchChange?: (query: string) => void;
  /** Callback when status filter changes */
  onStatusFilterChange?: (status: 'ALL' | TipAllocationMappingStatus | string) => void;
  /** Callback when a collaborator allocation row is selected */
  onSelectAllocation?: (allocation: CollaboratorTipAllocation) => void;
  /** Callback fired when a collaborator's tip allocation is confirmed and mapped to PayrollEntry.tips_amount */
  onConfirmTipAllocation?: (
    updatedEntry: PayrollEntry,
    allocation: CollaboratorTipAllocation,
  ) => Promise<void> | void;
  /** Callback fired when PayrollEntry list is updated with new tips_amount values */
  onPayrollEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Alias for onPayrollEntriesChange */
  onEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Callback fired when underlying tip settlements change */
  onTipSettlementsChange?: (updatedSettlements: PayrollTipSettlement[]) => void;
  /** Callback to trigger refresh */
  onRefresh?: () => void;
  /** Loading state override */
  isLoading?: boolean;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Custom class name */
  className?: string;
}

export interface PayrollTipsCashMovement {
  id: string | number;
  cash_drawer_id?: string | number;
  tip_id?: string | number;
  movement_type?: 'IN' | 'OUT' | string;
  amount: number | string;
  notes?: string | null;
  created_at?: string;
  [key: string]: unknown;
}

export interface TipCashDrawerReconciliationResult {
  reconciled: boolean;
  totalCashTipsSettled: number;
  totalCashDrawerTipOut: number;
  totalPayrollTips: number;
  discrepancyAmount: number;
  discrepancies: string[];
  checkedSettlementsCount: number;
  checkedMovementsCount: number;
}

export interface PayrollTipsQuickLaunchProps {
  /** POS tip settlements to synchronize, reconcile, and report */
  tipSettlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  settlements?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  tips?: PayrollTipSettlement[];
  /** Alias for tipSettlements */
  dataset?: PayrollTipSettlement[];
  /** Active payroll entries whose tips_amount will be updated upon sync */
  payrollEntries?: PayrollEntry[];
  /** Alias for payrollEntries */
  entries?: PayrollEntry[];
  /** Optional cash drawer tip movements used for cash drawer reconciliation */
  cashTipMovements?: PayrollTipsCashMovement[];
  /** Optional selected tip settlement IDs */
  selectedRowIds?: (string | number)[];
  /** Optional selected collaborator keys */
  selectedCollaboratorKeys?: string[];
  /** Optional active payroll run ID */
  payrollRunId?: string | number;
  /** Optional active payroll period start (YYYY-MM-DD) */
  periodStart?: string;
  /** Optional active payroll period end (YYYY-MM-DD) */
  periodEnd?: string;
  /** Callback when [ SYNC TIPS TO PAYROLL ENTRIES ] completes */
  onSyncTipsToPayrollEntries?: (
    updatedEntries: PayrollEntry[],
    updatedSettlements: PayrollTipSettlement[],
    syncedCollaboratorsCount: number,
  ) => Promise<void> | void;
  /** Callback when PayrollEntry records change */
  onPayrollEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Alias for onPayrollEntriesChange */
  onEntriesChange?: (updatedEntries: PayrollEntry[]) => void;
  /** Callback when tip settlements change */
  onTipSettlementsChange?: (updatedSettlements: PayrollTipSettlement[]) => void;
  /** Callback when [ RECONCILE WITH CASH DRAWERS ] completes */
  onReconcileWithCashDrawers?: (
    result: TipCashDrawerReconciliationResult,
  ) => Promise<void> | void;
  /** Callback when [ TIP REPORT ] exports CSV content */
  onTipReport?: (csvContent: string) => void;
  /** Loading / busy state override */
  isLoading?: boolean;
  /** Custom export filename */
  exportFilename?: string;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Whether the quick launch bar remains persistent above footer (default true) */
  isPersistent?: boolean;
  /** Custom class name */
  className?: string;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

// ── Bank Disbursements & ACH Control Types ─────────────────────────────────

export type PayrollDisbursementStatus =
  | 'SUCCESSFUL'
  | 'SUCCESS'
  | 'COMPLETED'
  | 'PAID'
  | 'SETTLED'
  | 'DISBURSED'
  | 'CLEARED'
  | 'VERIFIED'
  | 'PENDING_BANK_APPROVAL'
  | 'PENDING_APPROVAL'
  | 'PENDING'
  | 'SUBMITTED'
  | 'PROCESSING'
  | 'QUEUED'
  | 'APPROVED'
  | 'FAILED'
  | 'REJECTED'
  | 'RETURNED'
  | 'BOUNCED'
  | 'DECLINED'
  | 'CANCELLED'
  | string;

export interface PayrollDisbursement {
  id: string | number;
  payroll_run_id?: string | number;
  payroll_entry_id?: string | number;
  collaborator_id?: string | number;
  collaborator_name?: string;
  collaborator?: PayrollEntryCollaborator;
  bank_name?: string;
  account_number_last4?: string;
  account_number?: string;
  routing_number?: string;
  ach_batch_id?: string | number | null;
  batch_id?: string | number | null;
  ach_trace_number?: string | null;
  trace_number?: string | null;
  payment_method?: 'ACH' | 'WIRE' | 'DIRECT_DEPOSIT' | 'CHECK' | string;
  net_amount?: number | string;
  net_total?: number | string;
  disbursed_amount?: number | string;
  amount?: number | string;
  status?: PayrollDisbursementStatus;
  rejection_reason?: string | null;
  failure_reason?: string | null;
  disbursed_at?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface PayrollDisbursementMetrics {
  /** Total Net Disbursed volume ($) across successful/settled transfers */
  disbursedVolume: number;
  /** Number of successful/completed bank transfers */
  successfulTransfersCount: number;
  /** Number of transfers awaiting bank approval / ACH clearance */
  pendingBankApprovalCount: number;
  /** Monetary volume ($) currently awaiting bank approval */
  pendingBankApprovalAmount: number;
  /** Number of failed or rejected ACH payments */
  failedRejectedCount: number;
  /** Monetary volume ($) of failed or rejected ACH payments */
  failedRejectedAmount: number;
  /** Total active (non-cancelled, non-deleted) disbursement transfers */
  totalTransfersCount?: number;
  /** Total scheduled disbursement volume ($) across all active transfers */
  totalScheduledVolume?: number;
  /** Timestamp label of last generated ACH batch file */
  lastBatchGeneratedAt?: string | null;
}

export interface AchBatchGenerationResult {
  batchId: string;
  filename: string;
  achContent: string;
  recordCount: number;
  totalAmount: number;
  generatedAt: string;
  disbursements?: PayrollDisbursement[];
  metrics?: Partial<PayrollDisbursementMetrics>;
}

export interface PayrollDisbursementsHeaderProps {
  /** Disbursement / ACH transfer records used to compute live KPIs */
  disbursements?: PayrollDisbursement[];
  /** Alias for disbursements */
  transfers?: PayrollDisbursement[];
  /** Alias for disbursements */
  payments?: PayrollDisbursement[];
  /** Alias for disbursements */
  dataset?: PayrollDisbursement[];
  /** Optional pre-computed metrics override */
  metrics?: Partial<PayrollDisbursementMetrics>;
  /** Optional active payroll run ID */
  payrollRunId?: string | number;
  /** Optional active payroll run status (e.g. DRAFT, CALCULATED, APPROVED, PAID) */
  payrollRunStatus?: PayrollRunStatus | string;
  /** Optional active payroll cycle display label */
  payrollCycleLabel?: string;
  /** Optional period start date for display */
  periodStart?: string;
  /** Optional period end date for display */
  periodEnd?: string;
  /** Optional custom ACH batch export filename */
  achBatchFilename?: string;
  /** Primary title (defaults to 'PAYROLL BANK DISBURSEMENTS & ACH CONTROL') */
  title?: string;
  /** Subtitle description */
  description?: string;
  /** Primary action handler for [ GENERATE ACH BATCH FILE ] */
  onGenerateAchBatch?: (
    disbursements: PayrollDisbursement[],
    generatedAchContent: string,
  ) => Promise<unknown> | unknown;
  /** Alias for onGenerateAchBatch */
  onGenerateAch?: (
    disbursements: PayrollDisbursement[],
    generatedAchContent: string,
  ) => Promise<unknown> | unknown;
  /** Alias for onGenerateAchBatch receiving generated ACH file content */
  onExportAch?: (achContent: string) => Promise<unknown> | unknown;
  /** Callback fired after an ACH batch file is successfully generated */
  onBatchGenerated?: (
    result: AchBatchGenerationResult,
    metrics: PayrollDisbursementMetrics,
  ) => void;
  /** Optional navigation handler for breadcrumbs */
  onNavigate?: (destination: string) => void;
  /** Loading state */
  isLoading?: boolean;
  /** Controlled ACH batch generation state */
  isGeneratingBatch?: boolean;
  /** Controlled timestamp label of last generated ACH batch */
  lastBatchGeneratedAt?: string | Date | null;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Custom class name */
  className?: string;
  /** Optional custom children or toolbar controls */
  children?: React.ReactNode;
}

export type CanonicalTransferStatus = 'PENDING' | 'SUCCESSFUL' | 'FAILED';

export interface MappedPayrollDisbursementRow {
  /** Normalized disbursement record */
  disbursement: PayrollDisbursement;
  /** Stable unique row identifier */
  rowId: string;
  /** Resolved collaborator display name */
  collaboratorName: string;
  /** Collaborator ID if available */
  collaboratorId?: string | number;
  /** Collaborator role if available */
  collaboratorRole?: string;
  /** Bank institution name */
  bankName: string;
  /** Masked or last-4 account reference (e.g. ••••4821) */
  maskedAccount: string;
  /** Bank routing / ABA reference */
  routingNumber: string;
  /** ACH batch or trace reference */
  bankReferenceCode: string;
  /** Disbursement transfer net amount (2-decimal precision) */
  netAmount: number;
  /** Linked PayrollEntry ID if mapped */
  payrollEntryId?: string | number | null;
  /** Mapped PayrollEntry.net_total (2-decimal precision) */
  payrollEntryNetTotal: number;
  /** Whether a matching PayrollEntry record was found */
  hasLinkedPayrollEntry: boolean;
  /** Variance between disbursement netAmount and PayrollEntry.net_total */
  variance: number;
  /** Canonical UI transfer state: PENDING | SUCCESSFUL | FAILED */
  transferStatus: CanonicalTransferStatus;
  /** Rejection or failure reason if FAILED */
  rejectionReason?: string | null;
  /** Timestamp when transfer was disbursed */
  disbursedAt?: string | null;
}

export interface BatchDisbursementConfirmationResult {
  confirmedDisbursements: PayrollDisbursement[];
  allDisbursements: PayrollDisbursement[];
  updatedPayrollRun?: PayrollRun;
  payrollRunMarkedPaid: boolean;
  confirmedAt: string;
}

export interface PayrollDisbursementsGridProps {
  /** Active payroll run ID for API hydration and batch confirmation */
  payrollRunId?: string | number;
  /** Active PayrollRun object whose status transitions to PAID on successful batch confirmation */
  payrollRun?: PayrollRun;
  /** Disbursement transaction records */
  disbursements?: PayrollDisbursement[];
  /** Alias for disbursements */
  transfers?: PayrollDisbursement[];
  /** Alias for disbursements */
  payments?: PayrollDisbursement[];
  /** Alias for disbursements */
  dataset?: PayrollDisbursement[];
  /** PayrollEntry records used to map and reconcile net_total values */
  payrollEntries?: PayrollEntry[];
  /** Alias for payrollEntries */
  entries?: PayrollEntry[];
  /** Controlled search query */
  searchQuery?: string;
  /** Controlled transfer status filter ('ALL' | 'PENDING' | 'SUCCESSFUL' | 'FAILED') */
  statusFilter?: 'ALL' | CanonicalTransferStatus | string;
  /** Callback when search query changes */
  onSearchChange?: (query: string) => void;
  /** Callback when transfer status filter changes */
  onStatusFilterChange?: (status: 'ALL' | CanonicalTransferStatus | string) => void;
  /** Currently selected disbursement row IDs */
  selectedRowIds?: (string | number)[];
  /** Callback when a disbursement row is clicked/selected */
  onSelectDisbursement?: (row: MappedPayrollDisbursementRow) => void;
  /** Callback when a single disbursement transfer status is updated (confirm or retry) */
  onUpdateTransferStatus?: (
    updatedDisbursement: PayrollDisbursement,
    nextStatus: CanonicalTransferStatus,
  ) => Promise<void> | void;
  /** Callback when batch confirmation is executed */
  onConfirmBatch?: (
    result: BatchDisbursementConfirmationResult,
  ) => Promise<void> | void;
  /** Callback fired specifically when PayrollRun status is updated to PAID */
  onPayrollRunPaid?: (
    updatedRun: PayrollRun,
    confirmedDisbursements: PayrollDisbursement[],
  ) => Promise<void> | void;
  /** Callback when PayrollRun changes (e.g. status updated to PAID) */
  onPayrollRunChange?: (updatedRun: PayrollRun) => void;
  /** Callback when disbursements dataset changes */
  onDisbursementsChange?: (updatedDisbursements: PayrollDisbursement[]) => void;
  /** Callback for refresh */
  onRefresh?: () => void;
  /** Loading state override */
  isLoading?: boolean;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Custom class name */
  className?: string;
}

export interface AchBatchTransmissionResult {
  batchId: string;
  filename: string;
  achContent: string;
  transmittedDisbursements: PayrollDisbursement[];
  updatedDisbursements: PayrollDisbursement[];
  transmittedCount: number;
  totalAmount: number;
  transmittedAt: string;
}

export interface RetryFailedDisbursementsResult {
  updatedDisbursements: PayrollDisbursement[];
  retriedDisbursements: PayrollDisbursement[];
  retriedCount: number;
  retriedAmount: number;
}

export interface PayrollDisbursementsQuickLaunchProps {
  /** Disbursement transaction records */
  disbursements?: PayrollDisbursement[];
  /** Alias for disbursements */
  transfers?: PayrollDisbursement[];
  /** Alias for disbursements */
  payments?: PayrollDisbursement[];
  /** Alias for disbursements */
  dataset?: PayrollDisbursement[];
  /** Associated PayrollEntry records used to enrich bank report exports */
  payrollEntries?: PayrollEntry[];
  /** Alias for payrollEntries */
  entries?: PayrollEntry[];
  /** Optional active payroll run ID */
  payrollRunId?: string | number;
  /** Optional active payroll run status (e.g. DRAFT, CALCULATED, APPROVED, PAID) */
  payrollRunStatus?: PayrollRunStatus | string;
  /** Optional selected disbursement row IDs */
  selectedRowIds?: (string | number)[];
  /** Optional selected disbursement objects */
  selectedDisbursements?: PayrollDisbursement[];
  /** Callback when [ TRANSMIT ACH BATCH ] is executed */
  onTransmitAchBatch?: (
    result: AchBatchTransmissionResult,
  ) => Promise<void> | void;
  /** Callback when [ RETRY FAILED TRANSFERS ] is executed */
  onRetryFailedTransfers?: (
    retriedDisbursements: PayrollDisbursement[],
    updatedDisbursements: PayrollDisbursement[],
  ) => Promise<void> | void;
  /** Callback when [ EXPORT BANK REPORT ] exports CSV content */
  onExportBankReport?: (csvContent: string) => void;
  /** Callback when disbursements dataset changes after transmission or retry */
  onDisbursementsChange?: (updatedDisbursements: PayrollDisbursement[]) => void;
  /** Loading / busy state override */
  isLoading?: boolean;
  /** Custom ACH batch filename */
  achFilename?: string;
  /** Custom bank report CSV filename */
  exportFilename?: string;
  /** Currency code (default 'USD') */
  currency?: string;
  /** Whether the quick launch bar remains persistently positioned above NavHub footer (default true) */
  isPersistent?: boolean;
  /** Custom class name */
  className?: string;
  /** Custom children or extra actions slot */
  children?: React.ReactNode;
}

// ── Backend v1 Payroll Integration DTOs ────────────────────────────────────

export type AchBankRoutingFormat = 'NACHA' | 'CSV' | 'ISO20022';

export interface ConvertTimeSyncDto {
  payroll_run_id: number;
  merchant_id: number;
  time_entry_ids: number[];
}

export interface ConvertTimeSyncSummaryDto {
  time_entries_processed: number;
  payroll_entries_created: number;
  payroll_entries_updated: number;
  total_regular_hours: number;
  total_overtime_hours: number;
  total_double_overtime_hours: number;
  total_base_pay: number;
  total_overtime_pay: number;
  total_double_overtime_pay: number;
}

export interface ConvertTimeSyncDataDto {
  payroll_run_id: number;
  merchant_id: number;
  processed_time_entry_ids: number[];
  payroll_entries: PayrollEntry[];
  summary: ConvertTimeSyncSummaryDto;
}

export interface SyncPayrollTipsDto {
  payroll_run_id: number;
  shift_id?: number;
  override_existing?: boolean;
}

export interface SyncPayrollTipsSkippedEntryDto {
  payroll_entry_id: number;
  collaborator_id: number;
  existing_tips_amount: number;
  aggregated_tips_amount: number;
  reason: string;
}

export interface SyncPayrollTipsSummaryDto {
  allocations_processed: number;
  settlements_processed: number;
  entries_updated: number;
  entries_skipped: number;
  unmatched_collaborator_ids: number[];
  total_tips_synced: number;
}

export interface SyncPayrollTipsAuditDto {
  audit_log_id: number;
  executed_by_user_id: number;
  executed_at: string;
}

export interface SyncPayrollTipsDataDto {
  payroll_run_id: number;
  merchant_id: number;
  shift_id: number | null;
  override_existing: boolean;
  updated_entries: PayrollEntry[];
  skipped_entries: SyncPayrollTipsSkippedEntryDto[];
  summary: SyncPayrollTipsSummaryDto;
  audit: SyncPayrollTipsAuditDto;
}

export interface GenerateAchFileDto {
  payroll_run_id: number;
  bank_routing_format: AchBankRoutingFormat;
}

export interface GeneratedAchFileResponse {
  content: string;
  filename: string;
  format: AchBankRoutingFormat;
  contentType: string;
  checksum?: string | null;
}





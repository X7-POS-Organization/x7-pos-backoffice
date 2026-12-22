import {
  LoyaltyPointsRoundingMode,
  LoyaltyProgramStatusFilter,
  type LoyaltyProgram,
  type LoyaltyProgramFormRoundingMode,
  type LoyaltyProgramsMetrics,
} from './types';
import { formatPoints, parseNumericValue } from './loyalty-customers-helpers';

export const LOYALTY_PROGRAM_FORM_ROUNDING_OPTIONS: readonly LoyaltyProgramFormRoundingMode[] =
  [
    LoyaltyPointsRoundingMode.NEAREST,
    LoyaltyPointsRoundingMode.FLOOR,
    LoyaltyPointsRoundingMode.CEIL,
  ] as const;

export const LOYALTY_ROUNDING_MODE_LABELS: Record<
  LoyaltyPointsRoundingMode,
  string
> = {
  [LoyaltyPointsRoundingMode.NEAREST]: 'NEAREST',
  [LoyaltyPointsRoundingMode.FLOOR]: 'FLOOR',
  [LoyaltyPointsRoundingMode.CEIL]: 'CEIL',
};

export function isLoyaltyProgramActive(program: LoyaltyProgram): boolean {
  if (typeof program.is_active === 'boolean') return program.is_active;
  if (typeof program.isActive === 'boolean') return program.isActive;
  return true;
}

export function getProgramDescription(program: LoyaltyProgram): string {
  const raw = program.description?.trim();
  return raw && raw.length > 0 ? raw : '—';
}

export type LoyaltyProgramActiveEarnRuleMode =
  | 'EARN_RATE_PERCENT'
  | 'POINTS_PER_CURRENCY';

export interface LoyaltyProgramActiveEarnRule {
  mode: LoyaltyProgramActiveEarnRuleMode;
  effectivePointsPerDollar: number;
  label: string;
}

export function getProgramPointsPerCurrency(
  program: Pick<LoyaltyProgram, 'points_per_currency' | 'pointsPerCurrency'>,
): number {
  return parseNumericValue(
    program.points_per_currency ?? program.pointsPerCurrency,
  );
}

export function getProgramRedeemPointsPerCurrency(
  program: LoyaltyProgram,
): number {
  return parseNumericValue(
    program.redeem_points_per_currency ?? program.redeemPointsPerCurrency,
  );
}

export function getProgramMinPointsToRedeem(program: LoyaltyProgram): number {
  return Math.max(
    0,
    Math.trunc(
      parseNumericValue(
        program.min_points_to_redeem ?? program.minPointsToRedeem,
      ),
    ),
  );
}

export function getProgramEarnRatePercent(
  program: Pick<LoyaltyProgram, 'earn_rate_percent' | 'earnRatePercent'>,
): number | null {
  const raw = program.earn_rate_percent ?? program.earnRatePercent;
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return null;
  }
  const parsed = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Resolves which earn rule is currently active for a loyalty program.
 * Mirrors backend computeEarnedLoyaltyPoints: when earn_rate_percent > 0,
 * it overrides points_per_currency with effectivePointsPerDollar = earn_rate_percent / 100.
 */
export function getProgramActiveEarnRule(
  program: Pick<
    LoyaltyProgram,
    | 'earn_rate_percent'
    | 'earnRatePercent'
    | 'points_per_currency'
    | 'pointsPerCurrency'
  >,
): LoyaltyProgramActiveEarnRule {
  const earnRatePercent = getProgramEarnRatePercent(program);
  if (earnRatePercent !== null && earnRatePercent > 0) {
    return {
      mode: 'EARN_RATE_PERCENT',
      effectivePointsPerDollar: earnRatePercent / 100,
      label: `${formatRateNumber(earnRatePercent)}% of spend`,
    };
  }

  const pointsPerCurrency = getProgramPointsPerCurrency(program);
  return {
    mode: 'POINTS_PER_CURRENCY',
    effectivePointsPerDollar: pointsPerCurrency,
    label: `${formatRateNumber(pointsPerCurrency)} pts / $1`,
  };
}

export function getProgramRoundingMode(
  program: LoyaltyProgram,
): LoyaltyPointsRoundingMode {
  const raw = String(
    program.points_rounding_mode ??
      program.pointsRoundingMode ??
      LoyaltyPointsRoundingMode.NEAREST,
  )
    .trim()
    .toUpperCase();

  if (raw === LoyaltyPointsRoundingMode.FLOOR) {
    return LoyaltyPointsRoundingMode.FLOOR;
  }
  if (raw === LoyaltyPointsRoundingMode.CEIL) {
    return LoyaltyPointsRoundingMode.CEIL;
  }
  return LoyaltyPointsRoundingMode.NEAREST;
}

export function getProgramCreatedAt(
  program: LoyaltyProgram,
): string | Date | null {
  return program.created_at ?? program.createdAt ?? null;
}

export function getProgramUpdatedAt(
  program: LoyaltyProgram,
): string | Date | null {
  return program.updated_at ?? program.updatedAt ?? null;
}

export function getRoundingModeLabel(
  mode: LoyaltyPointsRoundingMode | string | null | undefined,
): string {
  const normalized = String(mode ?? LoyaltyPointsRoundingMode.NEAREST)
    .trim()
    .toUpperCase();
  if (normalized in LOYALTY_ROUNDING_MODE_LABELS) {
    return LOYALTY_ROUNDING_MODE_LABELS[
      normalized as LoyaltyPointsRoundingMode
    ];
  }
  return normalized || LoyaltyPointsRoundingMode.NEAREST;
}

/**
 * Returns distinct Tailwind tag classes for NEAREST (blue), FLOOR (amber), and CEIL (violet).
 */
export function getRoundingModeBadgeClasses(
  mode: LoyaltyPointsRoundingMode | string | null | undefined,
): string {
  const normalized = String(mode ?? LoyaltyPointsRoundingMode.NEAREST)
    .trim()
    .toUpperCase();
  switch (normalized) {
    case LoyaltyPointsRoundingMode.NEAREST:
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case LoyaltyPointsRoundingMode.FLOOR:
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case LoyaltyPointsRoundingMode.CEIL:
      return 'bg-violet-100 text-violet-800 border border-violet-200';
    default:
      return 'bg-zinc-100 text-zinc-700 border border-zinc-200';
  }
}

export function formatProgramDate(
  value: string | Date | null | undefined,
): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatProgramCurrency(
  value: number,
  currency = 'USD',
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
}

export function formatRateNumber(value: number, maxDecimals = 2): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(safeValue);
}

/**
 * Frontend port of backend applyPointsRounding (with defensive CEIL support).
 */
export function applyPointsRounding(
  rawPoints: number,
  mode: LoyaltyPointsRoundingMode | string = LoyaltyPointsRoundingMode.NEAREST,
): number {
  if (!Number.isFinite(rawPoints) || rawPoints <= 0) return 0;
  const normalized = String(mode).trim().toUpperCase();
  if (normalized === LoyaltyPointsRoundingMode.FLOOR) {
    return Math.floor(rawPoints);
  }
  if (normalized === LoyaltyPointsRoundingMode.CEIL) {
    return Math.ceil(rawPoints);
  }
  return Math.round(rawPoints);
}

/**
 * Frontend port of backend computeEarnedLoyaltyPoints.
 * Tier multiplier defaults to 1 in the Loyalty Programs screen.
 */
export function computeEarnedLoyaltyPoints(
  netOrderValue: number,
  program: {
    earn_rate_percent?: number | string | null;
    earnRatePercent?: number | string | null;
    points_per_currency?: number | string | null;
    pointsPerCurrency?: number | string | null;
    points_rounding_mode?: LoyaltyPointsRoundingMode | string | null;
    pointsRoundingMode?: LoyaltyPointsRoundingMode | string | null;
  },
  tierMultiplier = 1,
): number {
  if (!Number.isFinite(netOrderValue) || netOrderValue <= 0) return 0;
  const multiplier = tierMultiplier > 0 ? tierMultiplier : 1;
  const earnRate = parseNumericValue(
    program.earn_rate_percent ?? program.earnRatePercent ?? 0,
  );
  let raw: number;
  if (earnRate > 0) {
    raw = netOrderValue * (earnRate / 100) * multiplier;
  } else {
    const pointsPerCurrency = parseNumericValue(
      program.points_per_currency ?? program.pointsPerCurrency ?? 0,
    );
    raw = netOrderValue * pointsPerCurrency * multiplier;
  }
  const roundingMode =
    program.points_rounding_mode ??
    program.pointsRoundingMode ??
    LoyaltyPointsRoundingMode.NEAREST;
  return applyPointsRounding(raw, roundingMode);
}

/**
 * Currency value of min_points_to_redeem using redeem_points_per_currency.
 * Returns null when redeem_points_per_currency <= 0.
 */
export function computeMinRedeemValue(program: LoyaltyProgram): number | null {
  const redeemRatio = getProgramRedeemPointsPerCurrency(program);
  if (redeemRatio <= 0) return null;
  const minPoints = getProgramMinPointsToRedeem(program);
  return minPoints / redeemRatio;
}

/**
 * Effective return % = (effectivePointsPerCurrency / redeem_points_per_currency) * 100.
 * Honors earn_rate_percent (> 0 overrides points_per_currency as earn_rate_percent / 100).
 * Returns null when redeem_points_per_currency <= 0.
 */
export function computeEffectiveReturnPercent(
  program: LoyaltyProgram,
): number | null {
  const redeemRatio = getProgramRedeemPointsPerCurrency(program);
  if (redeemRatio <= 0) return null;
  const { effectivePointsPerDollar } = getProgramActiveEarnRule(program);
  return (effectivePointsPerDollar / redeemRatio) * 100;
}

/**
 * Computes summary KPI metrics for the Loyalty Programs Header:
 * - Active Programs: count(is_active === true)
 * - Base Earn Rate: average points_per_currency of active programs
 * - Default Rounding Mode: most common points_rounding_mode among active programs
 * - Average Redemption Rate: average redeem_points_per_currency of active programs
 */
export function calculateLoyaltyProgramMetrics(
  programs: LoyaltyProgram[],
): LoyaltyProgramsMetrics {
  const activeProgramsList = programs.filter(isLoyaltyProgramActive);
  const activeCount = activeProgramsList.length;

  if (activeCount === 0) {
    return {
      activePrograms: 0,
      baseEarnRate: 0,
      defaultRoundingMode: null,
      averageRedemptionRate: 0,
      totalPrograms: programs.length,
    };
  }

  let pointsPerCurrencySum = 0;
  let redeemRateSum = 0;
  const modeCounts = new Map<LoyaltyPointsRoundingMode, number>();

  for (const program of activeProgramsList) {
    pointsPerCurrencySum += getProgramPointsPerCurrency(program);
    redeemRateSum += getProgramRedeemPointsPerCurrency(program);
    const mode = getProgramRoundingMode(program);
    modeCounts.set(mode, (modeCounts.get(mode) ?? 0) + 1);
  }

  const tieBreakOrder: LoyaltyPointsRoundingMode[] = [
    LoyaltyPointsRoundingMode.NEAREST,
    LoyaltyPointsRoundingMode.FLOOR,
    LoyaltyPointsRoundingMode.CEIL,
  ];

  let defaultRoundingMode: LoyaltyPointsRoundingMode | null = null;
  let maxCount = -1;
  for (const mode of tieBreakOrder) {
    const count = modeCounts.get(mode) ?? 0;
    if (count > 0 && count > maxCount) {
      maxCount = count;
      defaultRoundingMode = mode;
    }
  }

  return {
    activePrograms: activeCount,
    baseEarnRate: pointsPerCurrencySum / activeCount,
    defaultRoundingMode,
    averageRedemptionRate: redeemRateSum / activeCount,
    totalPrograms: programs.length,
  };
}

/**
 * Filters loyalty programs by search query (name, description, id) and status filter.
 */
export function filterLoyaltyPrograms(
  programs: LoyaltyProgram[],
  searchQuery: string,
  statusFilter: LoyaltyProgramStatusFilter = LoyaltyProgramStatusFilter.ALL,
): LoyaltyProgram[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return programs.filter((program) => {
    if (statusFilter !== LoyaltyProgramStatusFilter.ALL) {
      const active = isLoyaltyProgramActive(program);
      if (statusFilter === LoyaltyProgramStatusFilter.ACTIVE && !active) {
        return false;
      }
      if (statusFilter === LoyaltyProgramStatusFilter.INACTIVE && active) {
        return false;
      }
    }

    if (!normalizedQuery) return true;

    const searchableFields = [
      String(program.id ?? ''),
      program.name ?? '',
      program.description ?? '',
      program.merchant?.name ?? '',
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalizedQuery),
    );
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV export for LoyaltyProgram records.
 */
export function buildLoyaltyProgramsCsv(programs: LoyaltyProgram[]): string {
  const headers = [
    'ID',
    'Name',
    'Description',
    'Points per Currency',
    'Redeem Points Ratio',
    'Min Points to Redeem',
    'Earn Rate %',
    'Rounding Mode',
    'Status',
    'Created At',
    'Updated At',
  ];

  const rows = programs.map((program) => {
    const earnRate = getProgramEarnRatePercent(program);
    return [
      escapeCsvCell(program.id),
      escapeCsvCell(program.name),
      escapeCsvCell(program.description?.trim() ?? ''),
      escapeCsvCell(getProgramPointsPerCurrency(program)),
      escapeCsvCell(getProgramRedeemPointsPerCurrency(program)),
      escapeCsvCell(getProgramMinPointsToRedeem(program)),
      escapeCsvCell(earnRate !== null && earnRate > 0 ? `${earnRate}%` : ''),
      escapeCsvCell(getRoundingModeLabel(getProgramRoundingMode(program))),
      escapeCsvCell(isLoyaltyProgramActive(program) ? 'Active' : 'Inactive'),
      escapeCsvCell(formatProgramDate(getProgramCreatedAt(program))),
      escapeCsvCell(formatProgramDate(getProgramUpdatedAt(program))),
    ];
  });

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

/**
 * Triggers a browser download for the Loyalty Programs CSV export.
 */
export function downloadLoyaltyProgramsCsv(
  programs: LoyaltyProgram[],
  filename?: string,
): string {
  const csvContent = buildLoyaltyProgramsCsv(programs);
  const resolvedName =
    filename ?? `loyalty_programs_${new Date().toISOString().slice(0, 10)}.csv`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = resolvedName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return csvContent;
}

export function buildLoyaltyProgramsSummaryText(
  programs: LoyaltyProgram[],
): string {
  const metrics = calculateLoyaltyProgramMetrics(programs);
  return `Loyalty Programs: ${metrics.totalPrograms} total (${formatPoints(
    metrics.activePrograms,
  )} active) | Base Earn Rate: ${metrics.baseEarnRate.toFixed(
    2,
  )} pts / $1 | Default Rounding: ${
    metrics.defaultRoundingMode ?? 'None'
  } | Avg Redemption Rate: ${formatRateNumber(
    metrics.averageRedemptionRate,
  )} pts = $1`;
}

import React, { useMemo, useState } from 'react';
import { apiRequest, unwrapItem, type MaybeEnvelopedItem } from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import {
  LoyaltyPointsRoundingMode,
  type LoyaltyProgram,
  type LoyaltyProgramFormRoundingMode,
  type LoyaltyProgramPayload,
  type LoyaltyProgramSetupDrawerMode,
  type LoyaltyProgramSetupDrawerProps,
} from './types';
import {
  LOYALTY_PROGRAM_FORM_ROUNDING_OPTIONS,
  computeEarnedLoyaltyPoints,
  formatProgramCurrency,
  formatRateNumber,
  getProgramActiveEarnRule,
  getProgramEarnRatePercent,
  getProgramMinPointsToRedeem,
  getProgramPointsPerCurrency,
  getProgramRedeemPointsPerCurrency,
  getProgramRoundingMode,
  isLoyaltyProgramActive,
} from './loyalty-programs-helpers';
import { formatPoints } from './loyalty-customers-helpers';

const MAX_PROGRAM_NAME_LENGTH = 100;

const ROUNDING_MODE_OPTION_LABELS: Record<
  LoyaltyProgramFormRoundingMode,
  string
> = {
  [LoyaltyPointsRoundingMode.NEAREST]:
    'NEAREST (Round to nearest whole point)',
  [LoyaltyPointsRoundingMode.FLOOR]: 'FLOOR (Always round down)',
  [LoyaltyPointsRoundingMode.CEIL]: 'CEIL (Always round up)',
};

function buildClonedProgramName(sourceName: string): string {
  const suffix = ' (Copy)';
  const base = sourceName.trim();
  if (base.length + suffix.length <= MAX_PROGRAM_NAME_LENGTH) {
    return `${base}${suffix}`;
  }
  return `${base.slice(0, MAX_PROGRAM_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
}

function toFormRoundingMode(
  program?: LoyaltyProgram | null,
): LoyaltyProgramFormRoundingMode {
  if (!program) return LoyaltyPointsRoundingMode.NEAREST;
  return getProgramRoundingMode(program);
}

export const LoyaltyProgramSetupDrawer: React.FC<
  LoyaltyProgramSetupDrawerProps
> = ({ isOpen, mode, initialProgram, onClose, onSuccess }) => {
  if (!isOpen) return null;

  return (
    <LoyaltyProgramSetupDrawerContent
      key={`${mode}-${initialProgram?.id ?? 'new'}`}
      mode={mode}
      initialProgram={initialProgram}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};

interface DrawerContentProps {
  mode: LoyaltyProgramSetupDrawerMode;
  initialProgram?: LoyaltyProgram | null;
  onClose: () => void;
  onSuccess: (message: string, saved?: LoyaltyProgram) => void;
}

const LoyaltyProgramSetupDrawerContent: React.FC<DrawerContentProps> = ({
  mode,
  initialProgram,
  onClose,
  onSuccess,
}) => {
  const isEdit = mode === 'edit' && Boolean(initialProgram);
  const isClone = mode === 'clone' && Boolean(initialProgram);

  const initialValues = useMemo(() => {
    if (!initialProgram) {
      return {
        name: '',
        description: '',
        isActive: true,
        pointsPerCurrency: '1',
        redeemPointsPerCurrency: '100',
        minPointsToRedeem: '100',
        earnRatePercent: '',
        roundingMode:
          LoyaltyPointsRoundingMode.NEAREST as LoyaltyProgramFormRoundingMode,
      };
    }

    const earnRate = getProgramEarnRatePercent(initialProgram);
    return {
      name: isClone
        ? buildClonedProgramName(initialProgram.name)
        : initialProgram.name,
      description: initialProgram.description?.trim() ?? '',
      isActive: isClone ? true : isLoyaltyProgramActive(initialProgram),
      pointsPerCurrency: String(getProgramPointsPerCurrency(initialProgram)),
      redeemPointsPerCurrency: String(
        getProgramRedeemPointsPerCurrency(initialProgram),
      ),
      minPointsToRedeem: String(getProgramMinPointsToRedeem(initialProgram)),
      earnRatePercent: earnRate !== null ? String(earnRate) : '',
      roundingMode: toFormRoundingMode(initialProgram),
    };
  }, [initialProgram, isClone]);

  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [isActive, setIsActive] = useState(initialValues.isActive);
  const [pointsPerCurrency, setPointsPerCurrency] = useState(
    initialValues.pointsPerCurrency,
  );
  const [redeemPointsPerCurrency, setRedeemPointsPerCurrency] = useState(
    initialValues.redeemPointsPerCurrency,
  );
  const [minPointsToRedeem, setMinPointsToRedeem] = useState(
    initialValues.minPointsToRedeem,
  );
  const [earnRatePercent, setEarnRatePercent] = useState(
    initialValues.earnRatePercent,
  );
  const [roundingMode, setRoundingMode] =
    useState<LoyaltyProgramFormRoundingMode>(initialValues.roundingMode);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const livePreview = useMemo(() => {
    const parsedPointsPerCurrency = Number(pointsPerCurrency);
    const safePointsPerCurrency = Number.isFinite(parsedPointsPerCurrency)
      ? parsedPointsPerCurrency
      : 0;
    const parsedRedeemRatio = Number(redeemPointsPerCurrency);
    const parsedEarnRate =
      earnRatePercent.trim() !== '' ? Number(earnRatePercent) : null;
    const safeEarnRate =
      parsedEarnRate !== null && Number.isFinite(parsedEarnRate)
        ? parsedEarnRate
        : null;

    const previewProgram = {
      earn_rate_percent: safeEarnRate,
      points_per_currency: safePointsPerCurrency,
      points_rounding_mode: roundingMode,
    };

    const activeEarnRule = getProgramActiveEarnRule(previewProgram);
    const isEarnRateOverride = activeEarnRule.mode === 'EARN_RATE_PERCENT';
    const formattedEarnRate =
      isEarnRateOverride && safeEarnRate !== null
        ? formatRateNumber(safeEarnRate)
        : null;

    const earnedForTen = computeEarnedLoyaltyPoints(10, previewProgram, 1);
    const earnedForHundred = computeEarnedLoyaltyPoints(100, previewProgram, 1);

    const activeRuleSourceLabel =
      isEarnRateOverride && formattedEarnRate !== null
        ? `Earn Rate ${formattedEarnRate}%`
        : `${formatRateNumber(safePointsPerCurrency)} pts per $1`;

    const hundredPointsCurrencyValue =
      Number.isFinite(parsedRedeemRatio) && parsedRedeemRatio > 0
        ? 100 / parsedRedeemRatio
        : null;

    return {
      earnedForTen,
      earnedForHundred,
      isEarnRateOverride,
      formattedEarnRate,
      activeRuleSourceLabel,
      hundredPointsFormatted:
        hundredPointsCurrencyValue !== null
          ? formatProgramCurrency(hundredPointsCurrencyValue)
          : '$0.00',
      hasValidRedeemRatio: hundredPointsCurrencyValue !== null,
    };
  }, [pointsPerCurrency, redeemPointsPerCurrency, earnRatePercent, roundingMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Program name is required.');
      return;
    }
    if (trimmedName.length > MAX_PROGRAM_NAME_LENGTH) {
      setError(
        `Program name cannot exceed ${MAX_PROGRAM_NAME_LENGTH} characters.`,
      );
      return;
    }

    const isPointsLocked = livePreview.isEarnRateOverride;
    const trimmedPoints = pointsPerCurrency.trim();
    const rawParsedPoints = Number(trimmedPoints);
    const isPointsValid =
      trimmedPoints !== '' &&
      Number.isFinite(rawParsedPoints) &&
      rawParsedPoints >= 0;

    if (!isPointsLocked && !isPointsValid) {
      setError('Points per currency must be a number greater than or equal to 0.');
      return;
    }

    const parsedPoints = isPointsValid ? rawParsedPoints : 0;

    const trimmedRedeem = redeemPointsPerCurrency.trim();
    const parsedRedeem = Number(trimmedRedeem);
    if (
      trimmedRedeem === '' ||
      !Number.isFinite(parsedRedeem) ||
      parsedRedeem < 0
    ) {
      setError(
        'Redeem points per currency must be a number greater than or equal to 0.',
      );
      return;
    }

    const trimmedMinPoints = minPointsToRedeem.trim();
    const parsedMinPoints = Number(trimmedMinPoints);
    if (
      trimmedMinPoints === '' ||
      !Number.isInteger(parsedMinPoints) ||
      parsedMinPoints < 0
    ) {
      setError(
        'Min points to redeem must be an integer greater than or equal to 0.',
      );
      return;
    }

    const trimmedEarnRate = earnRatePercent.trim();
    let parsedEarnRate: number | null = null;
    if (trimmedEarnRate !== '') {
      const numEarnRate = Number(trimmedEarnRate);
      if (!Number.isFinite(numEarnRate) || numEarnRate < 0) {
        setError('Earn rate % must be a number greater than or equal to 0.');
        return;
      }
      parsedEarnRate = numEarnRate;
    }

    if (!LOYALTY_PROGRAM_FORM_ROUNDING_OPTIONS.includes(roundingMode)) {
      setError('Points rounding mode must be NEAREST, FLOOR, or CEIL.');
      return;
    }

    const trimmedDescription = description.trim();

    setSubmitting(true);
    try {
      if (isEdit && initialProgram) {
        const patchPayload: LoyaltyProgramPayload = {};

        if (trimmedName !== initialProgram.name.trim()) {
          patchPayload.name = trimmedName;
        }

        const initialDesc = initialProgram.description?.trim() ?? '';
        if (trimmedDescription !== initialDesc) {
          patchPayload.description = trimmedDescription;
        }

        if (isActive !== isLoyaltyProgramActive(initialProgram)) {
          patchPayload.is_active = isActive;
        }

        if (
          (!isPointsLocked || isPointsValid) &&
          parsedPoints !== getProgramPointsPerCurrency(initialProgram)
        ) {
          patchPayload.points_per_currency = parsedPoints;
        }

        if (
          parsedRedeem !== getProgramRedeemPointsPerCurrency(initialProgram)
        ) {
          patchPayload.redeem_points_per_currency = parsedRedeem;
        }

        if (parsedMinPoints !== getProgramMinPointsToRedeem(initialProgram)) {
          patchPayload.min_points_to_redeem = parsedMinPoints;
        }

        const initialEarnRate = getProgramEarnRatePercent(initialProgram);
        if (parsedEarnRate !== initialEarnRate) {
          patchPayload.earn_rate_percent = parsedEarnRate;
        }

        if (roundingMode !== getProgramRoundingMode(initialProgram)) {
          patchPayload.points_rounding_mode = roundingMode;
        }

        if (Object.keys(patchPayload).length === 0) {
          setError('No changes detected. Update at least one field before saving.');
          setSubmitting(false);
          return;
        }

        const response = await apiRequest<MaybeEnvelopedItem<LoyaltyProgram>>(
          `/loyalty-programs/${encodeURIComponent(String(initialProgram.id))}`,
          {
            method: 'PATCH',
            body: JSON.stringify(patchPayload),
          },
          `Failed to update loyalty program "${trimmedName}".`,
        );

        const saved = response ? unwrapItem(response) : undefined;
        onSuccess(
          `Loyalty program "${trimmedName}" (#${initialProgram.id}) was updated.`,
          saved,
        );
        onClose();
      } else {
        const createPayload: LoyaltyProgramPayload = {
          name: trimmedName,
          is_active: isActive,
          points_per_currency: parsedPoints,
          redeem_points_per_currency: parsedRedeem,
          min_points_to_redeem: parsedMinPoints,
          points_rounding_mode: roundingMode,
        };

        if (trimmedDescription.length > 0) {
          createPayload.description = trimmedDescription;
        }
        if (parsedEarnRate !== null) {
          createPayload.earn_rate_percent = parsedEarnRate;
        }

        const response = await apiRequest<MaybeEnvelopedItem<LoyaltyProgram>>(
          '/loyalty-programs',
          {
            method: 'POST',
            body: JSON.stringify(createPayload),
          },
          `Failed to create loyalty program "${trimmedName}".`,
        );

        const saved = response ? unwrapItem(response) : undefined;
        onSuccess(
          isClone
            ? `Cloned loyalty program "${trimmedName}" was created.`
            : `Loyalty program "${trimmedName}" was created.`,
          saved,
        );
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save loyalty program. Please check your inputs and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const drawerTitle = isEdit
    ? `Edit Loyalty Program #${initialProgram?.id}`
    : isClone
    ? 'Clone Loyalty Program'
    : 'New Loyalty Program';

  const drawerSubtitle = isEdit
    ? 'Update point earning, rounding, and redemption rules'
    : isClone
    ? `Prefilled from "${initialProgram?.name ?? ''}" — saves as a new program`
    : 'Define point generation and redemption conversion policies';

  const submitLabel = submitting
    ? 'Saving...'
    : isEdit
    ? 'Save Changes'
    : isClone
    ? 'Create Cloned Program'
    : 'Create Program';

  return (
    <SideDrawer
      title={drawerTitle}
      subtitle={drawerSubtitle}
      maxWidth={560}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="loyalty-program-setup-form"
        className="flex-1 flex flex-col min-h-0 bg-[#faf8f5] font-sans"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div
              role="alert"
              data-testid="loyalty-program-form-error"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold flex items-start gap-2"
            >
              <span
                className="material-symbols-outlined text-[18px] shrink-0"
                aria-hidden="true"
              >
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          {/* Live Conversion Preview */}
          <div
            data-testid="loyalty-program-live-preview"
            className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 flex items-start gap-3"
          >
            <div className="w-9 h-9 rounded-lg bg-[#ae001a]/10 text-[#ae001a] flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined text-[20px]"
                aria-hidden="true"
              >
                calculate
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Live Rule Preview
              </div>
              <p className="text-xs font-bold text-[#1d1c17] mt-0.5 tabular-nums">
                Spending $10.00 earns{' '}
                <span className="font-mono text-[#ae001a]">
                  {formatPoints(livePreview.earnedForTen)} pts
                </span>{' '}
                <span className="font-semibold text-[#5f5e5e]">
                  ({livePreview.activeRuleSourceLabel})
                </span>{' '}
                · 100 pts ={' '}
                <span className="font-mono text-[#1d1c17]">
                  {livePreview.hasValidRedeemRatio
                    ? livePreview.hundredPointsFormatted
                    : 'N/A'}
                </span>
              </p>
            </div>
          </div>

          {/* Identity & Status */}
          <div className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="program-name"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Program Name <span className="text-[#ae001a]">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#8c857b]">
                  {name.length} / {MAX_PROGRAM_NAME_LENGTH}
                </span>
              </div>
              <input
                id="program-name"
                type="text"
                required
                maxLength={MAX_PROGRAM_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                placeholder="e.g., VIP Dining Rewards"
                data-testid="program-name-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-medium focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="program-description"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Description
              </label>
              <textarea
                id="program-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                placeholder="Explain how customers earn and redeem points under this program..."
                data-testid="program-description-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#f0ede6]">
              <div>
                <span className="block text-[11px] font-bold text-[#1d1c17] uppercase tracking-wider">
                  Program Status
                </span>
                <span className="block text-[11px] text-[#5f5e5e]">
                  {isActive
                    ? 'Active — eligible for POS point earning and redemption'
                    : 'Inactive — paused from earning and redeeming points'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Toggle program active status"
                disabled={submitting}
                onClick={() => setIsActive((prev) => !prev)}
                data-testid="program-is-active-toggle"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                  isActive ? 'bg-emerald-600' : 'bg-zinc-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    isActive ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Earning & Redemption Rules */}
          <div className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#1d1c17]">
              Earning &amp; Redemption Rules
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="program-points-per-currency"
                    className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                  >
                    Points per Currency
                    {!livePreview.isEarnRateOverride && (
                      <>
                        {' '}
                        <span className="text-[#ae001a]">*</span>
                      </>
                    )}
                  </label>
                  {livePreview.isEarnRateOverride ? (
                    <span
                      title="Ignored: Earn Rate % is set and takes precedence"
                      className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap"
                    >
                      OVERRIDDEN
                    </span>
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                      ACTIVE RULE
                    </span>
                  )}
                </div>
                <input
                  id="program-points-per-currency"
                  type="number"
                  min={0}
                  step="any"
                  required={!livePreview.isEarnRateOverride}
                  value={pointsPerCurrency}
                  onChange={(e) => setPointsPerCurrency(e.target.value)}
                  disabled={submitting || livePreview.isEarnRateOverride}
                  aria-disabled={submitting || livePreview.isEarnRateOverride}
                  placeholder="e.g., 1.5"
                  data-testid="program-points-per-currency-input"
                  className={`px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none w-full transition-colors ${
                    livePreview.isEarnRateOverride
                      ? 'bg-[#f4f1eb] text-[#8a8880] border-[#e2dcd1] opacity-70 cursor-not-allowed'
                      : 'bg-[#fcfcfb] text-[#1d1c17] border-[#d5cfc4] focus:border-[#ae001a]'
                  }`}
                />
                {livePreview.isEarnRateOverride &&
                  livePreview.formattedEarnRate !== null && (
                    <p
                      role="status"
                      data-testid="program-points-overridden-notice"
                      className="text-[11px] font-medium text-amber-800 bg-amber-100 border border-amber-200 rounded-md px-2.5 py-1.5 leading-snug"
                    >
                      Locked while Earn Rate % is set (
                      {livePreview.formattedEarnRate}%). Clear Earn Rate % to
                      edit this value.
                    </p>
                  )}
                <p className="text-[11px] text-[#5f5e5e]">
                  Base points awarded per $1.00 spent.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="program-redeem-points-per-currency"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Redeem Points per Currency{' '}
                  <span className="text-[#ae001a]">*</span>
                </label>
                <input
                  id="program-redeem-points-per-currency"
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={redeemPointsPerCurrency}
                  onChange={(e) => setRedeemPointsPerCurrency(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g., 100"
                  data-testid="program-redeem-points-input"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
                />
                <p className="text-[11px] text-[#5f5e5e]">
                  Points required to redeem $1.00 in value.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="program-min-points-to-redeem"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Min Points to Redeem <span className="text-[#ae001a]">*</span>
                </label>
                <input
                  id="program-min-points-to-redeem"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={minPointsToRedeem}
                  onChange={(e) => setMinPointsToRedeem(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g., 100"
                  data-testid="program-min-points-input"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
                />
                <p className="text-[11px] text-[#5f5e5e]">
                  Minimum integer balance needed to redeem.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="program-rounding-mode"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Points Rounding Mode
                </label>
                <select
                  id="program-rounding-mode"
                  value={roundingMode}
                  onChange={(e) =>
                    setRoundingMode(
                      e.target.value as LoyaltyProgramFormRoundingMode,
                    )
                  }
                  disabled={submitting}
                  data-testid="program-rounding-mode-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-semibold focus:border-[#ae001a] focus:outline-none w-full cursor-pointer"
                >
                  {LOYALTY_PROGRAM_FORM_ROUNDING_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {ROUNDING_MODE_OPTION_LABELS[option]}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#5f5e5e]">
                  Determines how fractional points are rounded.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#f0ede6]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="program-earn-rate-percent"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Earn Rate % (Optional)
                </label>
                {livePreview.isEarnRateOverride && (
                  <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                    ACTIVE RULE
                  </span>
                )}
              </div>
              <input
                id="program-earn-rate-percent"
                type="number"
                min={0}
                step="any"
                value={earnRatePercent}
                onChange={(e) => setEarnRatePercent(e.target.value)}
                disabled={submitting}
                placeholder="Leave blank to use Points per Currency"
                data-testid="program-earn-rate-percent-input"
                className={`bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full ${
                  livePreview.isEarnRateOverride
                    ? 'border-emerald-300'
                    : 'border-[#d5cfc4]'
                }`}
              />
              {livePreview.isEarnRateOverride &&
                livePreview.formattedEarnRate !== null && (
                  <p
                    role="status"
                    data-testid="program-earn-rate-active-notice"
                    className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5 leading-snug tabular-nums"
                  >
                    Active rule: customers earn {livePreview.formattedEarnRate}%
                    of spend as points (e.g. $100 →{' '}
                    {formatPoints(livePreview.earnedForHundred)} pts).
                  </p>
                )}
              <p className="text-[11px] text-[#5f5e5e]">
                When set greater than 0, Earn Rate % overrides Points per
                Currency (calculated as order value × earn rate % / 100).
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-loyalty-program-btn"
            className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              {isEdit ? 'check' : 'add'}
            </span>
            <span>{submitLabel}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

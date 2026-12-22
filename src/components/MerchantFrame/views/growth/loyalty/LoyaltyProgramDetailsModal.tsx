import React from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { LoyaltyProgramDetailsModalProps } from './types';
import {
  formatProgramDate,
  formatRateNumber,
  getProgramActiveEarnRule,
  getProgramCreatedAt,
  getProgramEarnRatePercent,
  getProgramMinPointsToRedeem,
  getProgramPointsPerCurrency,
  getProgramRedeemPointsPerCurrency,
  getProgramRoundingMode,
  getProgramUpdatedAt,
  getRoundingModeBadgeClasses,
  getRoundingModeLabel,
  isLoyaltyProgramActive,
} from './loyalty-programs-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyProgramDetailsModal: React.FC<
  LoyaltyProgramDetailsModalProps
> = ({ isOpen, program, onClose, onEditProgram }) => {
  if (!isOpen || !program) return null;

  const active = isLoyaltyProgramActive(program);
  const trimmedDescription = program.description?.trim() ?? '';
  const pointsPerCurrency = getProgramPointsPerCurrency(program);
  const redeemPointsRatio = getProgramRedeemPointsPerCurrency(program);
  const minPoints = getProgramMinPointsToRedeem(program);
  const earnRatePercent = getProgramEarnRatePercent(program);
  const activeEarnRule = getProgramActiveEarnRule(program);
  const isEarnRateOverride = activeEarnRule.mode === 'EARN_RATE_PERCENT';
  const roundingMode = getProgramRoundingMode(program);
  const createdAt = getProgramCreatedAt(program);
  const updatedAt = getProgramUpdatedAt(program);

  const merchantId =
    program.merchant?.id ?? program.merchant_id ?? program.merchantId ?? null;
  const merchantName = program.merchant?.name?.trim() ?? '';
  const merchantDisplay =
    merchantName && merchantId !== null
      ? `${merchantName} (#${merchantId})`
      : merchantName
      ? merchantName
      : merchantId !== null
      ? `#${merchantId}`
      : '—';

  const handleEditClick = () => {
    onClose();
    onEditProgram?.(program);
  };

  return (
    <AppModal
      title={program.name}
      subtitle={`Loyalty Program #${program.id}`}
      size="2xl"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="loyalty-program-details-modal"
      >
        {/* Identity & Status Summary */}
        <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Program Name
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-[#1d1c17] break-words">
                {program.name}
              </span>
              <span className="text-xs font-mono font-bold text-[#5f5e5e] bg-white border border-[#e8e2d8] px-2 py-0.5 rounded">
                #{program.id}
              </span>
            </div>
          </div>

          <span
            data-testid="program-details-status-badge"
            className={`inline-block px-3 py-1 text-[11px] font-bold rounded uppercase tracking-wider shrink-0 ${
              active
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-zinc-200 text-zinc-700'
            }`}
          >
            {active ? 'Active' : 'Inactive'}
          </span>
        </div>

        {/* Full Description */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Description
          </span>
          <div
            data-testid="program-details-description"
            className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words"
          >
            {trimmedDescription.length > 0 ? (
              <span className="text-[#1d1c17]">{trimmedDescription}</span>
            ) : (
              <span className="text-[#8a8880] italic">
                No description provided.
              </span>
            )}
          </div>
        </div>

        {/* Key Conversion Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            data-testid="program-details-points-per-currency-card"
            className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Points per Currency
              </span>
              {isEarnRateOverride ? (
                <span
                  data-testid="program-details-points-overridden-badge"
                  title="Ignored: Earn Rate % is set and takes precedence"
                  className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap"
                >
                  OVERRIDDEN
                </span>
              ) : (
                <span
                  data-testid="program-details-points-active-badge"
                  className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap"
                >
                  ACTIVE RULE
                </span>
              )}
            </div>
            <span
              title={
                isEarnRateOverride
                  ? 'Ignored: Earn Rate % is set and takes precedence'
                  : undefined
              }
              className={`text-sm font-mono tabular-nums ${
                isEarnRateOverride
                  ? 'font-semibold text-[#8a8880] line-through'
                  : 'font-bold text-[#1d1c17]'
              }`}
            >
              {formatRateNumber(pointsPerCurrency)}{' '}
              <span
                className={`text-[11px] font-sans font-semibold ${
                  isEarnRateOverride ? 'text-[#8a8880]' : 'text-[#5f5e5e]'
                }`}
              >
                pts / $1
              </span>
            </span>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Redeem Points Ratio
            </span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {formatRateNumber(redeemPointsRatio)}{' '}
              <span className="text-[11px] font-sans font-semibold text-[#5f5e5e]">
                pts = $1
              </span>
            </span>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Min Points to Redeem
            </span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {formatPoints(minPoints)}{' '}
              <span className="text-[11px] font-sans font-semibold text-[#5f5e5e]">
                pts
              </span>
            </span>
          </div>

          <div
            data-testid="program-details-earn-rate-card"
            className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Earn Rate %
              </span>
              {isEarnRateOverride && (
                <span
                  data-testid="program-details-earn-rate-active-badge"
                  className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap"
                >
                  ACTIVE RULE
                </span>
              )}
            </div>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {isEarnRateOverride && earnRatePercent !== null ? (
                `${formatRateNumber(earnRatePercent)}%`
              ) : (
                <span className="text-[#8a8880]">—</span>
              )}
            </span>
          </div>
        </div>

        {/* Configuration & Audit Metadata */}
        <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-white">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Rounding Mode
            </dt>
            <dd>
              <span
                data-testid="program-details-rounding-mode"
                className={`inline-block px-2.5 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getRoundingModeBadgeClasses(
                  roundingMode,
                )}`}
              >
                {getRoundingModeLabel(roundingMode)}
              </span>
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Merchant
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right break-words">
              {merchantDisplay}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-white">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Created At
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right">
              {formatProgramDate(createdAt)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Updated At
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right">
              {formatProgramDate(updatedAt)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          data-testid="close-loyalty-program-details-btn"
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
        >
          Close
        </button>
        {onEditProgram && (
          <button
            type="button"
            onClick={handleEditClick}
            data-testid="edit-from-program-details-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#8f0015] text-white rounded-lg transition-colors cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              edit
            </span>
            <span>Edit Program</span>
          </button>
        )}
      </div>
    </AppModal>
  );
};

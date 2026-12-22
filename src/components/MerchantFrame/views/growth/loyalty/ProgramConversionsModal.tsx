import React, { useId, useMemo, useState } from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { ProgramConversionsModalProps } from './types';
import {
  computeEarnedLoyaltyPoints,
  computeEffectiveReturnPercent,
  computeMinRedeemValue,
  formatProgramCurrency,
  formatRateNumber,
  getProgramEarnRatePercent,
  getProgramMinPointsToRedeem,
  getProgramPointsPerCurrency,
  getProgramRedeemPointsPerCurrency,
  getProgramRoundingMode,
  getRoundingModeBadgeClasses,
  getRoundingModeLabel,
  isLoyaltyProgramActive,
} from './loyalty-programs-helpers';
import { formatPoints } from './loyalty-customers-helpers';

const SAMPLE_SPEND_PRESETS = [10, 50, 100, 250] as const;

export const ProgramConversionsModal: React.FC<
  ProgramConversionsModalProps
> = ({ isOpen, programs, onClose, currency = 'USD' }) => {
  const sampleSpendInputId = useId();
  const [sampleSpendInput, setSampleSpendInput] = useState('100');

  const parsedSampleSpend = useMemo(() => {
    const num = Number(sampleSpendInput);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [sampleSpendInput]);

  if (!isOpen) return null;

  return (
    <AppModal
      title="Program Point Conversions Calculator"
      subtitle="Read-only simulation of points earned, minimum redemption value, and effective return across loyalty programs"
      size="4xl"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="program-conversions-modal"
      >
        {/* Sample Spend Controls */}
        <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={sampleSpendInputId}
              className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]"
            >
              Sample Spend ({currency})
            </label>
            <div className="relative w-36">
              <span
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[#5f5e5e]"
                aria-hidden="true"
              >
                $
              </span>
              <input
                id={sampleSpendInputId}
                type="number"
                min={0}
                step="any"
                value={sampleSpendInput}
                onChange={(e) => setSampleSpendInput(e.target.value)}
                data-testid="conversions-sample-spend-input"
                aria-label="Sample spend amount"
                className="h-9 w-full pl-7 pr-3 bg-white border border-[#d5cfc4] rounded-lg text-xs font-mono font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {SAMPLE_SPEND_PRESETS.map((preset) => {
                const isActive = parsedSampleSpend === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSampleSpendInput(String(preset))}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1d1c17] text-white border-[#1d1c17]'
                        : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:border-[#ae001a] hover:text-[#ae001a]'
                    }`}
                  >
                    ${preset}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-[#5f5e5e]">
            Calculated at <span className="font-mono font-bold">1x</span> base
            tier multiplier, honoring{' '}
            <span className="font-semibold">Earn Rate %</span> overrides and
            each program&apos;s rounding mode.
          </p>
        </div>

        {/* Read-Only Conversions Table */}
        {programs.length === 0 ? (
          <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-6 text-center text-xs text-[#5f5e5e]">
            No loyalty programs available to calculate conversions.
          </div>
        ) : (
          <div className="border border-[#e8e2d8] rounded-xl overflow-hidden bg-white">
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <th className="py-3 px-4 whitespace-nowrap">Program</th>
                    <th className="py-3 px-4 whitespace-nowrap">Earn Rule</th>
                    <th className="py-3 px-4 whitespace-nowrap text-center">
                      Rounding
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">
                      Earned on {formatProgramCurrency(parsedSampleSpend, currency)}
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">
                      Min Redeem Value
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">
                      Effective Return %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e2d8]">
                  {programs.map((program) => {
                    const active = isLoyaltyProgramActive(program);
                    const earnRate = getProgramEarnRatePercent(program);
                    const pointsPerCurrency =
                      getProgramPointsPerCurrency(program);
                    const redeemRatio =
                      getProgramRedeemPointsPerCurrency(program);
                    const minPoints = getProgramMinPointsToRedeem(program);
                    const roundingMode = getProgramRoundingMode(program);
                    const earnedPoints = computeEarnedLoyaltyPoints(
                      parsedSampleSpend,
                      program,
                      1,
                    );
                    const minRedeemValue = computeMinRedeemValue(program);
                    const effectiveReturnPct =
                      computeEffectiveReturnPercent(program);

                    return (
                      <tr
                        key={program.id}
                        data-testid={`conversion-row-${program.id}`}
                        className="bg-white hover:bg-[#f8f3eb]/60 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="flex flex-col">
                              <span className="font-bold text-[#1d1c17]">
                                {program.name}
                              </span>
                              <span className="text-[10px] font-mono text-[#5f5e5e]">
                                #{program.id}
                              </span>
                            </div>
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-bold rounded uppercase ${
                                active
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-zinc-200 text-zinc-700'
                              }`}
                            >
                              {active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap text-[#5f5e5e]">
                          {earnRate !== null && earnRate > 0 ? (
                            <span className="font-mono font-semibold text-[#1d1c17]">
                              {formatRateNumber(earnRate)}%{' '}
                              <span className="text-[10px] font-sans text-[#5f5e5e]">
                                (override)
                              </span>
                            </span>
                          ) : (
                            <span className="font-mono font-semibold text-[#1d1c17]">
                              {formatRateNumber(pointsPerCurrency)}{' '}
                              <span className="text-[10px] font-sans text-[#5f5e5e]">
                                pts / $1
                              </span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap text-center">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getRoundingModeBadgeClasses(
                              roundingMode,
                            )}`}
                          >
                            {getRoundingModeLabel(roundingMode)}
                          </span>
                        </td>

                        <td
                          data-testid={`conversion-earned-points-${program.id}`}
                          className="py-3 px-4 whitespace-nowrap text-right font-mono font-extrabold text-[#1d1c17] tabular-nums"
                        >
                          {formatPoints(earnedPoints)}{' '}
                          <span className="text-[10px] font-sans font-semibold text-[#5f5e5e]">
                            pts
                          </span>
                        </td>

                        <td
                          data-testid={`conversion-min-redeem-value-${program.id}`}
                          className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums"
                        >
                          {minRedeemValue !== null ? (
                            <div className="flex flex-col items-end">
                              <span className="font-bold text-[#1d1c17]">
                                {formatProgramCurrency(minRedeemValue, currency)}
                              </span>
                              <span className="text-[10px] text-[#5f5e5e]">
                                {formatPoints(minPoints)} pts @{' '}
                                {formatRateNumber(redeemRatio)} pts/$1
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#8a8880]">—</span>
                          )}
                        </td>

                        <td
                          data-testid={`conversion-effective-return-${program.id}`}
                          className="py-3 px-4 whitespace-nowrap text-right font-mono font-bold text-[#1d1c17] tabular-nums"
                        >
                          {effectiveReturnPct !== null ? (
                            `${effectiveReturnPct.toFixed(2)}%`
                          ) : (
                            <span className="text-[#8a8880]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-between gap-3 shrink-0">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5f5e5e]">
          <span
            className="material-symbols-outlined text-[15px] text-amber-600"
            aria-hidden="true"
          >
            visibility
          </span>
          <span>Read-only conversion preview ({programs.length} programs)</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          data-testid="close-program-conversions-modal-btn"
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </AppModal>
  );
};

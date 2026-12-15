import React, { useMemo } from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { RedemptionComplianceSummaryModalProps } from './types';
import {
  calculateRedemptionComplianceSummary,
  formatRedemptionCurrency,
  formatRedemptionPoints,
  formatRedemptionTimestamp,
  getRedemptionAmount,
  getRedemptionCashierUserId,
  getRedemptionCreatedAt,
  getRedemptionLoyaltyCustomerId,
  getRedemptionOrderId,
  getRedemptionPoints,
} from './loyalty-redemptions-helpers';

function formatEffectiveRate(valuePerPoint: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(valuePerPoint);
}

export const RedemptionComplianceSummaryModal: React.FC<
  RedemptionComplianceSummaryModalProps
> = ({
  isOpen,
  redemptions,
  totalUnfilteredCount,
  onClose,
  currency = 'USD',
}) => {
  const summary = useMemo(
    () => calculateRedemptionComplianceSummary(redemptions),
    [redemptions],
  );

  if (!isOpen) return null;

  const isFilteredSubset =
    totalUnfilteredCount !== undefined &&
    totalUnfilteredCount > redemptions.length;

  const largest = summary.largestRedemption;

  return (
    <AppModal
      title="Redemption Compliance Summary"
      subtitle={
        isFilteredSubset
          ? `Read-only audit breakdown (${redemptions.length} of ${totalUnfilteredCount} redemptions in active filter scope)`
          : `Read-only audit breakdown across ${redemptions.length} ${
              redemptions.length === 1 ? 'redemption' : 'redemptions'
            }`
      }
      size="2xl"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="redemption-compliance-summary-modal"
      >
        {/* ── 1. Core Audit Totals ──────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Total Redemptions
            </div>
            <div
              data-testid="compliance-total-redemptions"
              className="text-xl font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionPoints(summary.totalRedemptions)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Total Points
            </div>
            <div
              data-testid="compliance-total-points"
              className="text-xl font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionPoints(summary.totalRedeemedPoints)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Total Value
            </div>
            <div
              data-testid="compliance-total-value"
              className="text-xl font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionCurrency(summary.totalRedeemedValue, currency)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Unique Cashiers
            </div>
            <div
              data-testid="compliance-unique-cashiers"
              className="text-xl font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionPoints(summary.uniqueCashiers)}
            </div>
          </div>
        </div>

        {/* ── 2. Averages & Effective Conversion Rate ───────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Avg Points / Redemption
            </div>
            <div
              data-testid="compliance-avg-points"
              className="text-lg font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionPoints(
                Number(summary.averagePointsPerRedemption.toFixed(2)),
              )}{' '}
              <span className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                pts
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Avg Value / Redemption
            </div>
            <div
              data-testid="compliance-avg-value"
              className="text-lg font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatRedemptionCurrency(
                summary.averageValuePerRedemption,
                currency,
              )}
            </div>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Effective Rate (Value / Pt)
            </div>
            <div
              data-testid="compliance-effective-rate"
              className="text-lg font-extrabold font-mono text-[#1d1c17] tabular-nums mt-1"
            >
              {formatEffectiveRate(summary.effectiveValuePerPoint, currency)}
              <span className="text-[11px] font-bold text-[#5f5e5e]">
                {' '}
                / pt
              </span>
            </div>
          </div>
        </div>

        {/* ── 3. Largest Single Redemption ──────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Largest Single Redemption
          </h4>
          {largest ? (
            <div
              data-testid="compliance-largest-redemption"
              className="bg-white border border-[#e8e2d8] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[#1d1c17] bg-[#f2ede5] border border-[#e8e2d8] px-2 py-0.5 rounded">
                    #{largest.id}
                  </span>
                  {getRedemptionOrderId(largest) !== null && (
                    <span className="font-mono font-semibold text-[#5f5e5e]">
                      Order #{getRedemptionOrderId(largest)}
                    </span>
                  )}
                  {getRedemptionLoyaltyCustomerId(largest) !== null && (
                    <span className="font-mono font-semibold text-[#5f5e5e]">
                      Customer #{getRedemptionLoyaltyCustomerId(largest)}
                    </span>
                  )}
                  {getRedemptionCashierUserId(largest) !== null && (
                    <span className="font-mono font-semibold text-[#5f5e5e]">
                      Cashier #{getRedemptionCashierUserId(largest)}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#5f5e5e]">
                  {formatRedemptionTimestamp(getRedemptionCreatedAt(largest))}
                </span>
              </div>

              <div className="text-right">
                <div className="font-mono font-extrabold text-lg text-[#1d1c17] tabular-nums">
                  {formatRedemptionCurrency(
                    getRedemptionAmount(largest),
                    currency,
                  )}
                </div>
                <div className="text-xs font-mono text-[#5f5e5e] tabular-nums">
                  {formatRedemptionPoints(getRedemptionPoints(largest))} pts
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-4 text-xs text-[#5f5e5e]">
              No redemption records available in the current scope.
            </div>
          )}
        </div>

        {/* ── 4. Top Cashiers by Redeemed Value ─────────────────────────── */}
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Top Cashiers by Redeemed Value
          </h4>
          {summary.topCashiers.length > 0 ? (
            <div className="border border-[#e8e2d8] rounded-lg overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <th className="py-2.5 px-4 whitespace-nowrap">Cashier</th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">
                      Redemptions
                    </th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">
                      Redeemed Points
                    </th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">
                      Redeemed Value
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e2d8] bg-white">
                  {summary.topCashiers.map((cashier) => (
                    <tr
                      key={cashier.cashierId}
                      data-testid={`compliance-top-cashier-${cashier.cashierId}`}
                    >
                      <td className="py-2.5 px-4 font-mono font-bold text-[#1d1c17] whitespace-nowrap">
                        Cashier #{cashier.cashierId}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right text-[#1d1c17] tabular-nums whitespace-nowrap">
                        {formatRedemptionPoints(cashier.redemptionCount)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right text-[#1d1c17] tabular-nums whitespace-nowrap">
                        {formatRedemptionPoints(cashier.totalRedeemedPoints)} pts
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-right text-[#1d1c17] tabular-nums whitespace-nowrap">
                        {formatRedemptionCurrency(
                          cashier.totalRedeemedValue,
                          currency,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-4 text-xs text-[#5f5e5e]">
              No cashier authorization activity recorded yet.
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-between gap-3 shrink-0">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5f5e5e]">
          <span
            className="material-symbols-outlined text-[15px] text-amber-600"
            aria-hidden="true"
          >
            lock
          </span>
          <span>Read-only immutable compliance view</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </AppModal>
  );
};

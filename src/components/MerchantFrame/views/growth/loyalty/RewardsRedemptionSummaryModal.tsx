import React, { useMemo } from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { RewardsRedemptionSummaryModalProps } from './types';
import { calculateRewardsRedemptionSummaryReport } from './loyalty-rewards-redemptions-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const RewardsRedemptionSummaryModal: React.FC<
  RewardsRedemptionSummaryModalProps
> = ({ isOpen, redemptions, totalUnfilteredCount, onClose }) => {
  const report = useMemo(
    () => calculateRewardsRedemptionSummaryReport(redemptions),
    [redemptions],
  );

  if (!isOpen) return null;

  const isFilteredSubset =
    totalUnfilteredCount !== undefined &&
    totalUnfilteredCount > redemptions.length;

  return (
    <AppModal
      title="Rewards Redemptions Summary Report"
      subtitle={
        isFilteredSubset
          ? `Read-only breakdown (${redemptions.length} of ${totalUnfilteredCount} redemptions in current filter scope)`
          : `Read-only breakdown across ${redemptions.length} ${
              redemptions.length === 1 ? 'redemption' : 'redemptions'
            }`
      }
      size="2xl"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="rewards-redemption-summary-modal"
      >
        {/* 1. Core Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Total Redemptions
            </div>
            <div
              data-testid="summary-total-redemptions"
              className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1"
            >
              {formatPoints(report.totalRedemptions)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Points Spent
            </div>
            <div
              data-testid="summary-total-points"
              className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1"
            >
              {formatPoints(report.totalRedeemedPoints)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Linked POS Orders
            </div>
            <div
              data-testid="summary-unique-orders"
              className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1"
            >
              {formatPoints(report.uniqueOrderCount)}
            </div>
          </div>

          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Avg Pts / Claim
            </div>
            <div
              data-testid="summary-avg-points"
              className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1"
            >
              {formatPoints(Number(report.averagePointsPerRedemption.toFixed(1)))}
            </div>
          </div>
        </div>

        {/* 2. Points by Reward */}
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Points Redeemed by Reward
          </h4>
          {report.byReward.length > 0 ? (
            <div className="border border-[#e8e2d8] rounded-lg overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <th className="py-2.5 px-4">Reward</th>
                    <th className="py-2.5 px-4 text-right">Claims</th>
                    <th className="py-2.5 px-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e2d8] bg-white">
                  {report.byReward.map((row) => (
                    <tr key={row.rewardId}>
                      <td className="py-2.5 px-4 font-semibold text-[#1d1c17]">
                        {row.rewardName}{' '}
                        <span className="font-mono text-[10px] text-[#5f5e5e]">
                          #{row.rewardId}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPoints(row.redemptionCount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-[#1d1c17]">
                        {formatPoints(row.totalRedeemedPoints)} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-4 text-xs text-[#5f5e5e]">
              No reward redemption records in the current scope.
            </div>
          )}
        </div>

        {/* 3. Points by Day */}
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Redemptions by Day
          </h4>
          {report.byDay.length > 0 ? (
            <div className="border border-[#e8e2d8] rounded-lg overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Redemptions</th>
                    <th className="py-2.5 px-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e2d8] bg-white">
                  {report.byDay.map((row) => (
                    <tr key={row.dateKey}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#1d1c17]">
                        {row.dateKey}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPoints(row.redemptionCount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-[#1d1c17]">
                        {formatPoints(row.totalRedeemedPoints)} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-4 text-xs text-[#5f5e5e]">
              No daily breakdown available.
            </div>
          )}
        </div>

        {/* 4. Top Customers */}
        <div className="flex flex-col gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
            Top Customers by Redeemed Points
          </h4>
          {report.topCustomers.length > 0 ? (
            <div className="border border-[#e8e2d8] rounded-lg overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4 text-right">Claims</th>
                    <th className="py-2.5 px-4 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e2d8] bg-white">
                  {report.topCustomers.map((row) => (
                    <tr key={row.loyaltyCustomerId}>
                      <td className="py-2.5 px-4 font-semibold text-[#1d1c17]">
                        {row.customerName}{' '}
                        <span className="font-mono text-[10px] text-[#5f5e5e]">
                          #{row.loyaltyCustomerId}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPoints(row.redemptionCount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-[#1d1c17]">
                        {formatPoints(row.totalRedeemedPoints)} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-4 text-xs text-[#5f5e5e]">
              No customer redemption activity recorded yet.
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
            summarize
          </span>
          <span>Read-only redemption reconciliation report</span>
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  unwrapItem,
  type MaybeEnvelopedItem,
} from '@/shared/api/http';
import { AppModal } from '@/shared/components/AppModal';
import type {
  LoyaltyPointTransactionOrderSummary,
  RewardsRedemptionReconcileModalProps,
} from './types';
import {
  getRewardsRedemptionCustomerName,
  getRewardsRedemptionOrderId,
  getRewardsRedemptionPoints,
  getRewardsRedemptionRewardName,
} from './loyalty-rewards-redemptions-helpers';
import { formatPoints } from './loyalty-customers-helpers';

type ReconciliationState = 'matched' | 'cancelled' | 'missing';

interface ReconciledOrderRow {
  redemptionId: number | string;
  orderId: number | string | null;
  customerName: string;
  rewardName: string;
  redeemedPoints: number;
  state: ReconciliationState;
  orderBusinessStatus: string | null;
  detail: string;
}

export const RewardsRedemptionReconcileModal: React.FC<
  RewardsRedemptionReconcileModalProps
> = ({ isOpen, redemptions, onClose, onOpenOrder }) => {
  const [isChecking, setIsChecking] = useState(false);
  const [rows, setRows] = useState<ReconciledOrderRow[]>([]);

  const runReconciliation = useCallback(async () => {
    setIsChecking(true);
    try {
      const uniqueOrderIds = Array.from(
        new Set(
          redemptions
            .map((r) => getRewardsRedemptionOrderId(r))
            .filter((id): id is number | string => id !== null)
            .map((id) => String(id)),
        ),
      );

      const orderStatusMap = new Map<
        string,
        { state: ReconciliationState; businessStatus: string | null; detail: string }
      >();

      await Promise.allSettled(
        uniqueOrderIds.map(async (orderIdKey) => {
          try {
            const response = await apiRequest<
              MaybeEnvelopedItem<LoyaltyPointTransactionOrderSummary>
            >(
              `/orders/${encodeURIComponent(orderIdKey)}`,
              { method: 'GET' },
              `Order #${orderIdKey} not found.`,
            );
            const order = unwrapItem(response);
            const businessStatus = String(
              order?.businessStatus ??
                order?.business_status ??
                order?.status ??
                '',
            )
              .trim()
              .toLowerCase();
            const logicalStatus = String(order?.status ?? '')
              .trim()
              .toLowerCase();

            if (
              businessStatus === 'cancelled' ||
              businessStatus === 'canceled' ||
              logicalStatus === 'deleted' ||
              logicalStatus === 'cancelled'
            ) {
              orderStatusMap.set(orderIdKey, {
                state: 'cancelled',
                businessStatus: businessStatus || logicalStatus || 'cancelled',
                detail: 'Order is cancelled or deleted in POS — liability review required.',
              });
            } else {
              orderStatusMap.set(orderIdKey, {
                state: 'matched',
                businessStatus: businessStatus || 'active',
                detail: 'Verified active POS order.',
              });
            }
          } catch (err) {
            orderStatusMap.set(orderIdKey, {
              state: 'missing',
              businessStatus: null,
              detail:
                err instanceof Error
                  ? err.message
                  : `Order #${orderIdKey} could not be found in POS.`,
            });
          }
        }),
      );

      const evaluated: ReconciledOrderRow[] = redemptions.map((record) => {
        const orderId = getRewardsRedemptionOrderId(record);
        const customerName = getRewardsRedemptionCustomerName(record);
        const rewardName = getRewardsRedemptionRewardName(record);
        const redeemedPoints = getRewardsRedemptionPoints(record);

        if (orderId === null) {
          return {
            redemptionId: record.id,
            orderId: null,
            customerName,
            rewardName,
            redeemedPoints,
            state: 'missing',
            orderBusinessStatus: null,
            detail: 'Redemption has no linked POS Order ID.',
          };
        }

        const lookup = orderStatusMap.get(String(orderId));
        return {
          redemptionId: record.id,
          orderId,
          customerName,
          rewardName,
          redeemedPoints,
          state: lookup?.state ?? 'missing',
          orderBusinessStatus: lookup?.businessStatus ?? null,
          detail: lookup?.detail ?? 'Order verification unavailable.',
        };
      });

      // Surface flagged issues (missing & cancelled) before matched rows
      const priority: Record<ReconciliationState, number> = {
        missing: 0,
        cancelled: 1,
        matched: 2,
      };
      evaluated.sort((a, b) => priority[a.state] - priority[b.state]);
      setRows(evaluated);
    } finally {
      setIsChecking(false);
    }
  }, [redemptions]);

  useEffect(() => {
    if (isOpen) {
      void runReconciliation();
    }
  }, [isOpen, runReconciliation]);

  const counts = useMemo(() => {
    let matched = 0;
    let cancelled = 0;
    let missing = 0;
    for (const row of rows) {
      if (row.state === 'matched') matched += 1;
      else if (row.state === 'cancelled') cancelled += 1;
      else missing += 1;
    }
    return { matched, cancelled, missing, total: rows.length };
  }, [rows]);

  if (!isOpen) return null;

  return (
    <AppModal
      title="POS Order Reconciliation Results"
      subtitle={`Cross-checked ${redemptions.length} catalog reward ${
        redemptions.length === 1 ? 'redemption' : 'redemptions'
      } against live POS orders`}
      size="2xl"
      onClose={onClose}
      closeOnBackdrop={!isChecking}
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="rewards-redemption-reconcile-modal"
      >
        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Checked
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#1d1c17] mt-1">
              {isChecking ? '...' : formatPoints(counts.total)}
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Matched POS
            </div>
            <div
              data-testid="reconcile-matched-count"
              className="text-xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1"
            >
              {isChecking ? '...' : formatPoints(counts.matched)}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
              Cancelled / Void
            </div>
            <div
              data-testid="reconcile-cancelled-count"
              className="text-xl font-extrabold font-mono tabular-nums text-amber-800 mt-1"
            >
              {isChecking ? '...' : formatPoints(counts.cancelled)}
            </div>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-lg p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#ae001a]">
              Missing Orders
            </div>
            <div
              data-testid="reconcile-missing-count"
              className="text-xl font-extrabold font-mono tabular-nums text-[#ae001a] mt-1"
            >
              {isChecking ? '...' : formatPoints(counts.missing)}
            </div>
          </div>
        </div>

        {/* Detailed Results Table */}
        {isChecking ? (
          <div className="space-y-2.5" aria-label="Reconciling POS orders">
            <div className="h-10 w-full bg-[#f2ede5] rounded-lg animate-pulse" />
            <div className="h-10 w-full bg-[#f2ede5] rounded-lg animate-pulse" />
            <div className="h-10 w-full bg-[#f2ede5] rounded-lg animate-pulse" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4 bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg text-xs text-[#5f5e5e]">
            No reward redemptions available to reconcile.
          </div>
        ) : (
          <div className="border border-[#e8e2d8] rounded-lg overflow-hidden max-h-80 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                <tr>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Customer &amp; Reward</th>
                  <th className="py-2.5 px-3 text-right">Points</th>
                  <th className="py-2.5 px-3 text-center">Reconciliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e2d8] bg-white">
                {rows.map((row) => (
                  <tr
                    key={row.redemptionId}
                    data-testid={`reconcile-row-${row.redemptionId}`}
                    className={
                      row.state === 'missing'
                        ? 'bg-red-50/40'
                        : row.state === 'cancelled'
                        ? 'bg-amber-50/40'
                        : 'bg-white'
                    }
                  >
                    <td className="py-2.5 px-3 align-top">
                      {row.orderId !== null ? (
                        onOpenOrder ? (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(row.orderId!)}
                            className="font-mono font-bold text-[#ae001a] hover:underline cursor-pointer"
                          >
                            #{row.orderId}
                          </button>
                        ) : (
                          <span className="font-mono font-bold text-[#1d1c17]">
                            #{row.orderId}
                          </span>
                        )
                      ) : (
                        <span className="text-[#8a8880]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold text-[#1d1c17]">
                        {row.customerName}
                      </div>
                      <div className="text-[11px] text-[#5f5e5e]">
                        {row.rewardName}
                      </div>
                      <div className="text-[10px] text-[#5f5e5e] mt-0.5">
                        {row.detail}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono font-bold tabular-nums text-[#1d1c17] whitespace-nowrap">
                      {formatPoints(row.redeemedPoints)} pts
                    </td>
                    <td className="py-2.5 px-3 align-top text-center whitespace-nowrap">
                      {row.state === 'matched' && (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Matched
                          {row.orderBusinessStatus
                            ? ` (${row.orderBusinessStatus})`
                            : ''}
                        </span>
                      )}
                      {row.state === 'cancelled' && (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200">
                          Cancelled
                        </span>
                      )}
                      {row.state === 'missing' && (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-100 text-[#ae001a] border border-red-200">
                          Missing
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          disabled={isChecking}
          onClick={() => void runReconciliation()}
          data-testid="rerun-pos-reconciliation-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[15px] ${
              isChecking ? 'animate-spin text-[#ae001a]' : ''
            }`}
            aria-hidden="true"
          >
            sync
          </span>
          <span>{isChecking ? 'Reconciling...' : 'Re-run Check'}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </AppModal>
  );
};

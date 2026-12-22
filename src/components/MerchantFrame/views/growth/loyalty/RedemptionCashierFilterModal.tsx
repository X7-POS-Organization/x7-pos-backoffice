import React, { useMemo } from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { RedemptionCashierFilterModalProps } from './types';
import {
  formatRedemptionCurrency,
  formatRedemptionPoints,
  getUniqueCashierStats,
} from './loyalty-redemptions-helpers';

export const RedemptionCashierFilterModal: React.FC<
  RedemptionCashierFilterModalProps
> = ({
  isOpen,
  redemptions,
  selectedCashierId,
  onSelectCashier,
  onClearFilter,
  onClose,
  currency = 'USD',
}) => {
  const cashierStats = useMemo(
    () => getUniqueCashierStats(redemptions),
    [redemptions],
  );

  if (!isOpen) return null;

  const hasActiveCashierFilter =
    Boolean(selectedCashierId) && selectedCashierId !== 'ALL';

  const handleChooseCashier = (cashierId: string) => {
    onSelectCashier(cashierId);
    onClose();
  };

  const handleClear = () => {
    onClearFilter();
    onClose();
  };

  return (
    <AppModal
      title="Filter by Authorizing Cashier"
      subtitle="Select a cashier to isolate their authorized point redemptions"
      size="lg"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 font-sans text-[#1d1c17]"
        data-testid="redemption-cashier-filter-modal"
      >
        {hasActiveCashierFilter && (
          <div className="p-3 rounded-lg bg-[#f8f3eb] border border-[#e8e2d8] flex items-center justify-between gap-3 text-xs">
            <span className="text-[#5f5e5e]">
              Currently filtering by{' '}
              <strong className="font-mono text-[#1d1c17]">
                Cashier #{selectedCashierId}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleClear}
              data-testid="clear-cashier-filter-inline-btn"
              className="text-[11px] font-bold uppercase tracking-wider text-[#ae001a] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {cashierStats.length === 0 ? (
          <div className="py-10 px-4 text-center bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg">
            <span
              className="material-symbols-outlined text-3xl text-[#8c857b] mb-2 block"
              aria-hidden="true"
            >
              badge
            </span>
            <p className="text-sm font-bold text-[#1d1c17]">
              No Authorizing Cashiers Found
            </p>
            <p className="text-xs text-[#5f5e5e] mt-1">
              Cashier activity will appear here once loyalty point redemptions
              are recorded.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden">
            {cashierStats.map((stat) => {
              const isSelected =
                hasActiveCashierFilter &&
                String(selectedCashierId) === String(stat.cashierId);

              return (
                <button
                  key={stat.cashierId}
                  type="button"
                  onClick={() => handleChooseCashier(stat.cashierId)}
                  data-testid={`cashier-filter-option-${stat.cashierId}`}
                  aria-pressed={isSelected}
                  className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                      : 'bg-white hover:bg-[#f8f3eb]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? 'bg-[#ae001a] text-white border-[#ae001a]'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        aria-hidden="true"
                      >
                        badge
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-[#1d1c17]">
                          Cashier #{stat.cashierId}
                        </span>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#ae001a] text-white">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#5f5e5e] mt-0.5">
                        {stat.redemptionCount}{' '}
                        {stat.redemptionCount === 1
                          ? 'redemption'
                          : 'redemptions'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono font-extrabold text-sm text-[#1d1c17] tabular-nums">
                      {formatRedemptionCurrency(
                        stat.totalRedeemedValue,
                        currency,
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-[#5f5e5e] tabular-nums">
                      {formatRedemptionPoints(stat.totalRedeemedPoints)} pts
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasActiveCashierFilter}
          data-testid="clear-cashier-filter-btn"
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#ae001a] rounded-lg hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Clear cashier filter
        </button>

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

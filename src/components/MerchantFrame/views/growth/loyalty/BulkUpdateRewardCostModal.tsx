import React, { useMemo, useState } from 'react';
import { apiRequest } from '@/shared/api/http';
import { AppModal } from '@/shared/components/AppModal';
import type { BulkUpdateRewardCostModalProps, LoyaltyReward } from './types';
import {
  getRewardCostPoints,
  getRewardTypeBadgeClasses,
  getRewardTypeLabel,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';
import { formatPoints } from './loyalty-customers-helpers';

type CostUpdateMode = 'fixed' | 'percent';

function computeNextCostPoints(
  currentCost: number,
  mode: CostUpdateMode,
  rawValue: string,
): number | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;

  if (mode === 'fixed') {
    if (!Number.isInteger(num) || num < 0) return null;
    return num;
  }

  const adjusted = Math.round(currentCost * (1 + num / 100));
  return Math.max(0, adjusted);
}

export const BulkUpdateRewardCostModal: React.FC<
  BulkUpdateRewardCostModalProps
> = ({ isOpen, rewards, initialSelectedIds = [], onClose, onSuccess }) => {
  if (!isOpen) return null;

  return (
    <BulkUpdateRewardCostModalContent
      key={initialSelectedIds.map(String).join(',') || 'all'}
      rewards={rewards}
      initialSelectedIds={initialSelectedIds}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};

interface ModalContentProps {
  rewards: LoyaltyReward[];
  initialSelectedIds: (number | string)[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const BulkUpdateRewardCostModalContent: React.FC<ModalContentProps> = ({
  rewards,
  initialSelectedIds,
  onClose,
  onSuccess,
}) => {
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>(
    initialSelectedIds.length > 0
      ? initialSelectedIds
      : rewards.filter(isLoyaltyRewardActive).map((r) => r.id),
  );
  const [mode, setMode] = useState<CostUpdateMode>('fixed');
  const [value, setValue] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRewards = useMemo(
    () => rewards.filter((r) => selectedIds.includes(r.id)),
    [rewards, selectedIds],
  );

  const allSelected =
    rewards.length > 0 && rewards.every((r) => selectedIds.includes(r.id));

  const toggleSelection = (id: number | string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rewards.map((r) => r.id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedRewards.length === 0) {
      setError('Select at least one reward to update.');
      return;
    }

    const trimmed = value.trim();
    const num = Number(trimmed);
    if (!trimmed || !Number.isFinite(num)) {
      setError(
        mode === 'fixed'
          ? 'Enter a valid non-negative integer point cost.'
          : 'Enter a valid percentage adjustment (e.g., 10 or -15).',
      );
      return;
    }

    if (mode === 'fixed' && (!Number.isInteger(num) || num < 0)) {
      setError('New point cost must be an integer greater than or equal to 0.');
      return;
    }

    if (mode === 'percent' && num < -100) {
      setError('Percentage reduction cannot be less than -100%.');
      return;
    }

    setSubmitting(true);
    try {
      const results = await Promise.allSettled(
        selectedRewards.map((reward) => {
          const nextCost = computeNextCostPoints(
            getRewardCostPoints(reward),
            mode,
            value,
          );
          if (nextCost === null) {
            return Promise.reject(
              new Error(`Invalid point cost computed for "${reward.name}".`),
            );
          }
          return apiRequest<unknown>(
            `/loyalty-rewards/${encodeURIComponent(String(reward.id))}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ cost_points: nextCost }),
            },
            `Failed to update point cost for "${reward.name}".`,
          );
        }),
      );

      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;

      if (succeeded === 0) {
        const firstRejected = results.find(
          (r): r is PromiseRejectedResult => r.status === 'rejected',
        );
        setError(
          firstRejected?.reason instanceof Error
            ? firstRejected.reason.message
            : 'Failed to update point cost for selected rewards.',
        );
        return;
      }

      const summary =
        failed > 0
          ? `Updated point cost for ${succeeded} of ${selectedRewards.length} rewards (${failed} failed).`
          : `Updated point cost for ${succeeded} ${
              succeeded === 1 ? 'loyalty reward' : 'loyalty rewards'
            }.`;
      onSuccess(summary);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to apply bulk point cost update.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      title="Bulk Update Point Cost"
      subtitle="Apply a fixed point cost or percentage adjustment across selected catalog rewards"
      size="2xl"
      onClose={() => !submitting && onClose()}
      closeOnBackdrop={!submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="bulk-update-reward-cost-modal"
        className="flex-1 flex flex-col min-h-0 font-sans text-[#1d1c17]"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div
              role="alert"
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

          {/* Mode & Value Controls */}
          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('fixed')}
                disabled={submitting}
                data-testid="bulk-cost-mode-fixed"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                  mode === 'fixed'
                    ? 'bg-[#1d1c17] text-white border-[#1d1c17]'
                    : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:text-[#ae001a]'
                }`}
              >
                Set Fixed Point Cost
              </button>
              <button
                type="button"
                onClick={() => setMode('percent')}
                disabled={submitting}
                data-testid="bulk-cost-mode-percent"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                  mode === 'percent'
                    ? 'bg-[#1d1c17] text-white border-[#1d1c17]'
                    : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:text-[#ae001a]'
                }`}
              >
                Adjust by Percentage (%)
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="bulk-cost-value-input"
                className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]"
              >
                {mode === 'fixed'
                  ? 'New Point Cost (pts)'
                  : 'Percentage Change (e.g., 10 for +10%, -20 for -20%)'}
              </label>
              <input
                id="bulk-cost-value-input"
                type="number"
                step={mode === 'fixed' ? 1 : 'any'}
                min={mode === 'fixed' ? 0 : -100}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                disabled={submitting}
                placeholder={mode === 'fixed' ? 'e.g., 250' : 'e.g., 15 or -10'}
                data-testid="bulk-cost-value-input"
                className="bg-white text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full max-w-xs"
              />
            </div>
          </div>

          {/* Rewards Picker with Live Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Select Rewards ({selectedIds.length} of {rewards.length}{' '}
                selected)
              </span>
              <button
                type="button"
                onClick={toggleSelectAll}
                disabled={submitting || rewards.length === 0}
                className="text-[11px] font-bold text-[#ae001a] hover:underline cursor-pointer disabled:opacity-50"
              >
                {allSelected ? 'Deselect All' : 'Select All'}
              </button>
            </div>

            {rewards.length === 0 ? (
              <div className="p-4 rounded-lg border border-[#e8e2d8] bg-[#fcfcfb] text-xs text-[#5f5e5e]">
                No loyalty rewards available in the catalog.
              </div>
            ) : (
              <div className="border border-[#e8e2d8] rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#ece8e0] border-b border-[#e8e2d8] text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    <tr>
                      <th className="py-2.5 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all rewards"
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-3">Reward</th>
                      <th className="py-2.5 px-3 text-center">Type</th>
                      <th className="py-2.5 px-3 text-right">Current Cost</th>
                      <th className="py-2.5 px-3 text-right">New Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e2d8] bg-white">
                    {rewards.map((reward) => {
                      const isChecked = selectedIds.includes(reward.id);
                      const currentCost = getRewardCostPoints(reward);
                      const nextCost = isChecked
                        ? computeNextCostPoints(currentCost, mode, value)
                        : null;

                      return (
                        <tr
                          key={reward.id}
                          onClick={() => toggleSelection(reward.id)}
                          className={`cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                              : 'hover:bg-[#f8f3eb]'
                          }`}
                        >
                          <td
                            className="py-2.5 px-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelection(reward.id)}
                              aria-label={`Select ${reward.name}`}
                              className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#1d1c17]">
                            {reward.name}{' '}
                            <span className="font-mono text-[10px] text-[#5f5e5e]">
                              #{reward.id}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 text-[9px] font-bold rounded-full uppercase ${getRewardTypeBadgeClasses(
                                reward.type,
                              )}`}
                            >
                              {getRewardTypeLabel(reward.type)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5f5e5e]">
                            {formatPoints(currentCost)} pts
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#ae001a]">
                            {nextCost !== null
                              ? `${formatPoints(nextCost)} pts`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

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
            disabled={submitting || selectedRewards.length === 0}
            data-testid="confirm-bulk-update-cost-btn"
            className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              {submitting ? 'sync' : 'check'}
            </span>
            <span>
              {submitting
                ? 'Updating...'
                : `Update Cost (${selectedRewards.length})`}
            </span>
          </button>
        </div>
      </form>
    </AppModal>
  );
};

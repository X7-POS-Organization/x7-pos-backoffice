import React, { useMemo, useState } from 'react';
import { apiRequest } from '@/shared/api/http';
import { AppModal } from '@/shared/components/AppModal';
import type { BulkToggleRewardStatusModalProps, LoyaltyReward } from './types';
import {
  getRewardTypeBadgeClasses,
  getRewardTypeLabel,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';

type StatusTargetAction = 'toggle' | 'activate' | 'deactivate';

export const BulkToggleRewardStatusModal: React.FC<
  BulkToggleRewardStatusModalProps
> = ({ isOpen, rewards, initialSelectedIds = [], onClose, onSuccess }) => {
  if (!isOpen) return null;

  return (
    <BulkToggleRewardStatusModalContent
      key={initialSelectedIds.map(String).join(',') || 'none'}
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

const BulkToggleRewardStatusModalContent: React.FC<ModalContentProps> = ({
  rewards,
  initialSelectedIds,
  onClose,
  onSuccess,
}) => {
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>(
    initialSelectedIds,
  );
  const [action, setAction] = useState<StatusTargetAction>('toggle');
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

  const resolveNextActive = (reward: LoyaltyReward): boolean => {
    const current = isLoyaltyRewardActive(reward);
    if (action === 'activate') return true;
    if (action === 'deactivate') return false;
    return !current;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedRewards.length === 0) {
      setError('Select at least one reward to update.');
      return;
    }

    setSubmitting(true);
    try {
      const results = await Promise.allSettled(
        selectedRewards.map((reward) => {
          const nextActive = resolveNextActive(reward);
          return apiRequest<unknown>(
            `/loyalty-rewards/${encodeURIComponent(String(reward.id))}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ is_active: nextActive }),
            },
            `Failed to update status for "${reward.name}".`,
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
            : 'Failed to update status for selected rewards.',
        );
        return;
      }

      const summary =
        failed > 0
          ? `Updated active status for ${succeeded} of ${selectedRewards.length} rewards (${failed} failed).`
          : `Updated active status for ${succeeded} ${
              succeeded === 1 ? 'loyalty reward' : 'loyalty rewards'
            }.`;
      onSuccess(summary);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update reward statuses.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      title="Toggle Reward Status"
      subtitle="Activate, deactivate, or invert availability across selected loyalty rewards"
      size="2xl"
      onClose={() => !submitting && onClose()}
      closeOnBackdrop={!submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="bulk-toggle-reward-status-modal"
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

          {/* Action Picker */}
          <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] block">
              Status Operation
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'toggle', label: 'Invert Current Status' },
                  { id: 'activate', label: 'Set All Active' },
                  { id: 'deactivate', label: 'Set All Inactive' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAction(opt.id)}
                  disabled={submitting}
                  data-testid={`bulk-status-action-${opt.id}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                    action === opt.id
                      ? 'bg-[#1d1c17] text-white border-[#1d1c17]'
                      : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:text-[#ae001a]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Rewards Picker */}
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
                      <th className="py-2.5 px-3 text-center">Current</th>
                      <th className="py-2.5 px-3 text-center">New Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e2d8] bg-white">
                    {rewards.map((reward) => {
                      const isChecked = selectedIds.includes(reward.id);
                      const currentActive = isLoyaltyRewardActive(reward);
                      const nextActive = resolveNextActive(reward);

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
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                                currentActive
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-zinc-200 text-zinc-700'
                              }`}
                            >
                              {currentActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {isChecked ? (
                              <span
                                className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                                  nextActive
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-zinc-200 text-zinc-700'
                                }`}
                              >
                                {nextActive ? 'Active' : 'Inactive'}
                              </span>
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
            data-testid="confirm-bulk-toggle-status-btn"
            className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              {submitting ? 'sync' : 'toggle_on'}
            </span>
            <span>
              {submitting
                ? 'Updating...'
                : `Apply Status (${selectedRewards.length})`}
            </span>
          </button>
        </div>
      </form>
    </AppModal>
  );
};

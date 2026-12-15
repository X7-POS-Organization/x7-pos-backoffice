import React from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type { LoyaltyRewardDetailsModalProps } from './types';
import {
  formatRewardCurrency,
  formatRewardDate,
  getRewardCashbackValue,
  getRewardCostPoints,
  getRewardCreatedAt,
  getRewardDiscountValue,
  getRewardFreeProductId,
  getRewardFreeProductName,
  getRewardProgramId,
  getRewardProgramName,
  getRewardTypeBadgeClasses,
  getRewardTypeLabel,
  getRewardUpdatedAt,
  isLoyaltyRewardActive,
} from './loyalty-rewards-helpers';
import { formatPoints } from './loyalty-customers-helpers';

export const LoyaltyRewardDetailsModal: React.FC<
  LoyaltyRewardDetailsModalProps
> = ({
  isOpen,
  reward,
  productNameById,
  currency = 'USD',
  onClose,
  onEditReward,
}) => {
  if (!isOpen || !reward) return null;

  const active = isLoyaltyRewardActive(reward);
  const trimmedDescription = reward.description?.trim() ?? '';
  const costPoints = getRewardCostPoints(reward);
  const discountValue = getRewardDiscountValue(reward);
  const cashbackValue = getRewardCashbackValue(reward);
  const freeProductId = getRewardFreeProductId(reward);
  const freeProductName = getRewardFreeProductName(reward, productNameById);
  const programId = getRewardProgramId(reward);
  const programName = getRewardProgramName(reward);
  const createdAt = getRewardCreatedAt(reward);
  const updatedAt = getRewardUpdatedAt(reward);

  const freeProductDisplay =
    freeProductId !== null
      ? freeProductName && !freeProductName.startsWith('Product #')
        ? `${freeProductName} (#${freeProductId})`
        : `Product #${freeProductId}`
      : '—';

  const programDisplay =
    programId !== null && !programName.startsWith('Program #')
      ? `${programName} (#${programId})`
      : programName;

  const handleEditClick = () => {
    onClose();
    onEditReward?.(reward);
  };

  return (
    <AppModal
      title={reward.name}
      subtitle={`Loyalty Reward #${reward.id}`}
      size="2xl"
      onClose={onClose}
      closeOnBackdrop
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 font-sans text-[#1d1c17]"
        data-testid="loyalty-reward-details-modal"
      >
        {/* Identity & Status Summary */}
        <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Reward Item
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-[#1d1c17] break-words">
                {reward.name}
              </span>
              <span className="text-xs font-mono font-bold text-[#5f5e5e] bg-white border border-[#e8e2d8] px-2 py-0.5 rounded">
                #{reward.id}
              </span>
              <span
                data-testid="reward-details-type-badge"
                className={`inline-block px-2.5 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getRewardTypeBadgeClasses(
                  reward.type,
                )}`}
              >
                {getRewardTypeLabel(reward.type)}
              </span>
            </div>
          </div>

          <span
            data-testid="reward-details-status-badge"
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
            data-testid="reward-details-description"
            className="bg-[#fcfcfb] border border-[#e8e2d8] rounded-lg p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words"
          >
            {trimmedDescription.length > 0 ? (
              <span className="text-[#1d1c17]">{trimmedDescription}</span>
            ) : (
              <span className="text-[#8a8880]">No description provided.</span>
            )}
          </div>
        </div>

        {/* Reward Value & Point Cost Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Cost Points
            </span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {formatPoints(costPoints)}{' '}
              <span className="text-[11px] font-sans font-semibold text-[#5f5e5e]">
                pts
              </span>
            </span>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Discount Value
            </span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {formatRewardCurrency(discountValue, currency)}
            </span>
          </div>

          <div className="bg-white border border-[#e8e2d8] rounded-lg p-3.5 flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              Cashback Value
            </span>
            <span className="text-sm font-mono font-bold tabular-nums text-[#1d1c17]">
              {formatRewardCurrency(cashbackValue, currency)}
            </span>
          </div>
        </div>

        {/* Relational & Audit Metadata */}
        <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-white">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Loyalty Program
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right break-words">
              {programDisplay}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Free Product
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right break-words">
              {freeProductDisplay}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-white">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Created At
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right">
              {formatRewardDate(createdAt)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
            <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
              Updated At
            </dt>
            <dd className="font-semibold text-[#1d1c17] text-right">
              {formatRewardDate(updatedAt)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          data-testid="close-loyalty-reward-details-btn"
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
        >
          Close
        </button>
        {onEditReward && (
          <button
            type="button"
            onClick={handleEditClick}
            data-testid="edit-from-reward-details-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#8f0015] text-white rounded-lg transition-colors cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              edit
            </span>
            <span>Edit Reward</span>
          </button>
        )}
      </div>
    </AppModal>
  );
};

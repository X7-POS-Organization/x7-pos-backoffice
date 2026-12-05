import React, { useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { LoyaltyCouponStatus, type LoyaltyCustomer } from './types';
import {
  getLoyaltyCustomerDisplayName,
  getLoyaltyProgramName,
  isLoyaltyCustomerActive,
} from './loyalty-customers-helpers';

interface RewardOption {
  id: number;
  name?: string | null;
  discount_value?: number | string | null;
  discountValue?: number | string | null;
  loyalty_program_id?: number | null;
  loyaltyProgramId?: number | null;
  loyalty_program?: { id: number; name?: string | null } | null;
  loyaltyProgram?: { id: number; name?: string | null } | null;
}

export interface IssueBatchCouponsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function defaultBatchExpiration(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
}

function shortRandomToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export const IssueBatchCouponsModal: React.FC<IssueBatchCouponsModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [members, setMembers] = useState<LoyaltyCustomer[]>([]);
  const [rewards, setRewards] = useState<RewardOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [rewardId, setRewardId] = useState('');
  const [prefix, setPrefix] = useState('PROMO');
  const [discountValue, setDiscountValue] = useState('');
  const [expiresDate, setExpiresDate] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setRewardId('');
    setPrefix('PROMO');
    setDiscountValue('');
    setExpiresDate(defaultBatchExpiration());
    setSelectedMemberIds([]);

    const loadCatalogs = async () => {
      setLoadingOptions(true);
      try {
        const [membersRes, rewardsRes] = await Promise.allSettled([
          apiRequest<MaybeEnvelopedList<LoyaltyCustomer>>(
            '/loyalty-customers?limit=100',
            { method: 'GET' },
            'Failed to load loyalty customers.',
          ),
          apiRequest<MaybeEnvelopedList<RewardOption>>(
            '/loyalty-rewards?limit=100',
            { method: 'GET' },
            'Failed to load loyalty rewards.',
          ),
        ]);

        if (cancelled) return;
        if (membersRes.status === 'fulfilled') {
          setMembers(unwrapList(membersRes.value).filter(isLoyaltyCustomerActive));
        }
        if (rewardsRes.status === 'fulfilled') {
          setRewards(unwrapList(rewardsRes.value));
        }
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    };

    void loadCatalogs();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const selectedReward = useMemo(
    () => rewards.find((r) => String(r.id) === rewardId) ?? null,
    [rewards, rewardId],
  );

  const eligibleMembers = useMemo(() => {
    if (!selectedReward) return members;
    const rewardPid =
      selectedReward.loyalty_program?.id ??
      selectedReward.loyaltyProgram?.id ??
      selectedReward.loyaltyProgramId ??
      selectedReward.loyalty_program_id;
    if (rewardPid === undefined || rewardPid === null) return members;
    return members.filter((m) => {
      const mPid =
        m.loyaltyProgram?.id ?? m.loyaltyProgramId ?? m.loyalty_program_id;
      return (
        mPid !== undefined &&
        mPid !== null &&
        Number(mPid) === Number(rewardPid)
      );
    });
  }, [members, selectedReward]);

  if (!isOpen) return null;

  const toggleMember = (id: number) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAll = () => {
    setSelectedMemberIds(eligibleMembers.map((m) => Number(m.id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!rewardId) {
      setError('Please select a reward.');
      return;
    }
    if (selectedMemberIds.length === 0) {
      setError('Please select at least one loyalty customer.');
      return;
    }
    if (!expiresDate) {
      setError('Expiration date is required.');
      return;
    }

    const cleanPrefix = (prefix.trim().toUpperCase() || 'PROMO').replace(
      /[^A-Z0-9-]/g,
      '',
    );

    setSubmitting(true);
    try {
      let issuedCount = 0;
      for (const memberId of selectedMemberIds) {
        const payload: Record<string, unknown> = {
          loyalty_customer_id: memberId,
          reward_id: Number(rewardId),
          code: `${cleanPrefix}-${memberId}-${shortRandomToken()}`,
          expires_at: `${expiresDate}T23:59:59.000Z`,
          status: LoyaltyCouponStatus.ACTIVE,
        };
        if (discountValue.trim() !== '') {
          payload.discount_value = Number(discountValue);
        }

        await apiRequest<unknown>(
          '/loyalty-coupons',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
          `Failed to issue coupon for member #${memberId}.`,
        );
        issuedCount += 1;
      }

      onSuccess(
        `Issued ${issuedCount} batch ${
          issuedCount === 1 ? 'coupon' : 'coupons'
        } successfully.`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to issue batch coupons.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Issue Batch Loyalty Coupons"
      subtitle="Generate unique promotional coupons for multiple loyalty members"
      maxWidth={540}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex-1 flex flex-col min-h-0 font-sans"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="batch-reward-select"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Reward *
              </label>
              <select
                id="batch-reward-select"
                value={rewardId}
                onChange={(e) => {
                  setRewardId(e.target.value);
                  setSelectedMemberIds([]);
                }}
                disabled={loadingOptions || submitting}
                required
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              >
                <option value="">
                  {loadingOptions ? 'Loading rewards...' : 'Select a reward...'}
                </option>
                {rewards.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name || 'Loyalty Reward'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="batch-prefix-input"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Code Prefix
              </label>
              <input
                id="batch-prefix-input"
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                disabled={submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono font-bold uppercase focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="batch-discount-input"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Discount Value ($)
              </label>
              <input
                id="batch-discount-input"
                type="number"
                min={0}
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                disabled={submitting}
                placeholder="Auto from reward"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="batch-expires-input"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Expiration Date *
              </label>
              <input
                id="batch-expires-input"
                type="date"
                value={expiresDate}
                onChange={(e) => setExpiresDate(e.target.value)}
                disabled={submitting}
                required
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>
          </div>

          {/* Target Members Checklist */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider">
                Eligible Loyalty Members ({selectedMemberIds.length} /{' '}
                {eligibleMembers.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-[11px] font-bold text-[#ae001a] hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMemberIds([])}
                  className="text-[11px] font-bold text-[#5f5e5e] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-44 overflow-y-auto border border-[#e8e2d8] rounded-lg divide-y divide-[#e8e2d8] bg-white">
              {eligibleMembers.length === 0 ? (
                <p className="p-3 text-xs text-[#5f5e5e] text-center">
                  No eligible active members available for this reward program.
                </p>
              ) : (
                eligibleMembers.map((m) => {
                  const idNum = Number(m.id);
                  const checked = selectedMemberIds.includes(idNum);
                  return (
                    <label
                      key={m.id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-[#f8f3eb] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#1d1c17]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(idNum)}
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a]"
                        />
                        <span>{getLoyaltyCustomerDisplayName(m)}</span>
                      </span>
                      <span className="text-[11px] text-[#5f5e5e]">
                        {getLoyaltyProgramName(m)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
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
            disabled={submitting || selectedMemberIds.length === 0}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Issuing...'
              : `Issue ${selectedMemberIds.length} ${
                  selectedMemberIds.length === 1 ? 'Coupon' : 'Coupons'
                }`}
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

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
} from './loyalty-customers-helpers';

interface RewardOption {
  id: number;
  name?: string | null;
  discount_value?: number | string | null;
  discountValue?: number | string | null;
  cashback_value?: number | string | null;
  cashbackValue?: number | string | null;
  loyalty_program_id?: number | null;
  loyaltyProgramId?: number | null;
  loyalty_program?: { id: number; name?: string | null } | null;
  loyaltyProgram?: { id: number; name?: string | null } | null;
}

export interface GenerateLoyaltyCouponModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function generateRandomCouponCode(prefix = 'X7-CPN'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${suffix}`;
}

function defaultExpirationDateInput(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
}

export const GenerateLoyaltyCouponModal: React.FC<
  GenerateLoyaltyCouponModalProps
> = ({ isOpen, onClose, onSuccess }) => {
  const [members, setMembers] = useState<LoyaltyCustomer[]>([]);
  const [rewards, setRewards] = useState<RewardOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [loyaltyCustomerId, setLoyaltyCustomerId] = useState('');
  const [rewardId, setRewardId] = useState('');
  const [code, setCode] = useState('');
  const [discountValue, setDiscountValue] = useState('');
  const [expiresDate, setExpiresDate] = useState('');
  const [status, setStatus] = useState<LoyaltyCouponStatus>(
    LoyaltyCouponStatus.ACTIVE,
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setLoyaltyCustomerId('');
    setRewardId('');
    setCode(generateRandomCouponCode());
    setDiscountValue('');
    setExpiresDate(defaultExpirationDateInput());
    setStatus(LoyaltyCouponStatus.ACTIVE);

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
          setMembers(unwrapList(membersRes.value));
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

  const selectedMember = useMemo(
    () => members.find((m) => String(m.id) === loyaltyCustomerId) ?? null,
    [members, loyaltyCustomerId],
  );

  const selectedMemberProgramId = useMemo(() => {
    if (!selectedMember) return null;
    const pid =
      selectedMember.loyaltyProgram?.id ??
      selectedMember.loyaltyProgramId ??
      selectedMember.loyalty_program_id;
    return pid !== undefined && pid !== null ? Number(pid) : null;
  }, [selectedMember]);

  const matchingRewards = useMemo(() => {
    if (selectedMemberProgramId === null) return rewards;
    return rewards.filter((r) => {
      const rPid =
        r.loyalty_program?.id ??
        r.loyaltyProgram?.id ??
        r.loyaltyProgramId ??
        r.loyalty_program_id;
      return (
        rPid !== undefined &&
        rPid !== null &&
        Number(rPid) === selectedMemberProgramId
      );
    });
  }, [rewards, selectedMemberProgramId]);

  if (!isOpen) return null;

  const handleRewardSelect = (nextRewardId: string) => {
    setRewardId(nextRewardId);
    const found = rewards.find((r) => String(r.id) === nextRewardId);
    if (found) {
      const defaultVal =
        found.discount_value ??
        found.discountValue ??
        found.cashback_value ??
        found.cashbackValue;
      if (defaultVal !== undefined && defaultVal !== null && defaultVal !== '') {
        setDiscountValue(String(defaultVal));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!loyaltyCustomerId) {
      setError('Please select a loyalty customer.');
      return;
    }
    if (!rewardId) {
      setError('Please select a loyalty reward.');
      return;
    }
    if (!code.trim()) {
      setError('Coupon code is required.');
      return;
    }
    if (!expiresDate) {
      setError('Expiration date is required.');
      return;
    }

    const payload: Record<string, unknown> = {
      loyalty_customer_id: Number(loyaltyCustomerId),
      reward_id: Number(rewardId),
      code: code.trim().toUpperCase(),
      expires_at: `${expiresDate}T23:59:59.000Z`,
      status,
    };

    if (discountValue.trim() !== '') {
      const parsedDiscount = Number(discountValue);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
        setError('Discount value must be a valid non-negative number.');
        return;
      }
      payload.discount_value = parsedDiscount;
    }

    setSubmitting(true);
    try {
      await apiRequest<unknown>(
        '/loyalty-coupons',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        'Failed to generate loyalty coupon.',
      );
      onSuccess(`Coupon ${String(payload.code)} generated successfully.`);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate loyalty coupon. Please check your inputs.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Generate Loyalty Coupon"
      subtitle="Issue a promotional voucher linked to a loyalty member and reward"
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
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          {!loadingOptions && (members.length === 0 || rewards.length === 0) && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">
                warning
              </span>
              <span>
                {members.length === 0
                  ? 'No enrolled loyalty customers found. Register a loyalty customer first.'
                  : 'No loyalty rewards found. Create at least one reward under Loyalty → Rewards.'}
              </span>
            </div>
          )}

          {/* Loyalty Customer */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="coupon-loyalty-customer"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Loyalty Customer *
            </label>
            <select
              id="coupon-loyalty-customer"
              value={loyaltyCustomerId}
              onChange={(e) => {
                setLoyaltyCustomerId(e.target.value);
                setRewardId('');
              }}
              disabled={loadingOptions || submitting}
              required
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
            >
              <option value="">
                {loadingOptions
                  ? 'Loading loyalty members...'
                  : 'Select a loyalty customer...'}
              </option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {getLoyaltyCustomerDisplayName(m)} ({getLoyaltyProgramName(m)})
                </option>
              ))}
            </select>
          </div>

          {/* Reward */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="coupon-reward-select"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Loyalty Reward *
            </label>
            <select
              id="coupon-reward-select"
              value={rewardId}
              onChange={(e) => handleRewardSelect(e.target.value)}
              disabled={loadingOptions || submitting}
              required
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
            >
              <option value="">
                {loadingOptions
                  ? 'Loading rewards...'
                  : matchingRewards.length === 0
                  ? 'No rewards match this customer program'
                  : 'Select a reward...'}
              </option>
              {matchingRewards.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name || 'Loyalty Reward'}
                </option>
              ))}
            </select>
          </div>

          {/* Code + Generator */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="coupon-code-input"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Coupon Code *
            </label>
            <div className="flex items-center gap-2">
              <input
                id="coupon-code-input"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                disabled={submitting}
                required
                placeholder="e.g., X7-CPN-A1B2C3"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono font-bold uppercase focus:border-[#ae001a] focus:outline-none flex-1"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCode(generateRandomCouponCode())}
                className="px-3 py-2 rounded-lg bg-white border border-[#d5cfc4] hover:border-[#ae001a] text-xs font-bold text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer flex items-center gap-1 shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">
                  autorenew
                </span>
                <span>Generate</span>
              </button>
            </div>
          </div>

          {/* Discount, Expiration & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="coupon-discount-value"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Discount Value ($)
              </label>
              <input
                id="coupon-discount-value"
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
                htmlFor="coupon-expires-at"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Expiration Date *
              </label>
              <input
                id="coupon-expires-at"
                type="date"
                value={expiresDate}
                onChange={(e) => setExpiresDate(e.target.value)}
                disabled={submitting}
                required
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="coupon-status-select"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Initial Status
              </label>
              <select
                id="coupon-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as LoyaltyCouponStatus)}
                disabled={submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              >
                <option value={LoyaltyCouponStatus.ACTIVE}>ACTIVE</option>
                <option value={LoyaltyCouponStatus.EXPIRED}>EXPIRED</option>
                <option value={LoyaltyCouponStatus.CANCELLED}>CANCELLED</option>
              </select>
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
            disabled={submitting || loadingOptions}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">
              confirmation_number
            </span>
            <span>{submitting ? 'Generating...' : 'Generate Coupon'}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

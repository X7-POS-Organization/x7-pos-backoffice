import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import type { LoyaltyCustomer } from './types';
import {
  getLoyaltyCustomerCurrentPoints,
  getLoyaltyCustomerLifetimePoints,
  isLoyaltyCustomerActive,
} from './loyalty-customers-helpers';

export interface BulkAdjustPointsModalProps {
  isOpen: boolean;
  targets: LoyaltyCustomer[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const BulkAdjustPointsModal: React.FC<BulkAdjustPointsModalProps> = ({
  isOpen,
  targets,
  onClose,
  onSuccess,
}) => {
  const [operation, setOperation] = useState<'add' | 'deduct'>('add');
  const [pointsDelta, setPointsDelta] = useState('50');
  const [includeLifetime, setIncludeLifetime] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setOperation('add');
      setPointsDelta('50');
      setIncludeLifetime(true);
    }
  }, [isOpen]);

  const activeTargets = useMemo(
    () => targets.filter(isLoyaltyCustomerActive),
    [targets],
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (activeTargets.length === 0) {
      setError('There are no active loyalty customers in the current selection.');
      return;
    }

    const amount = Number(pointsDelta);
    if (!Number.isInteger(amount) || amount <= 0) {
      setError('Points amount must be a positive integer.');
      return;
    }

    setSubmitting(true);
    try {
      let updatedCount = 0;
      for (const member of activeTargets) {
        const current = getLoyaltyCustomerCurrentPoints(member);
        const lifetime = getLoyaltyCustomerLifetimePoints(member);

        const nextCurrent =
          operation === 'add'
            ? Math.round(current + amount)
            : Math.max(0, Math.round(current - amount));
        const nextLifetime =
          operation === 'add' && includeLifetime
            ? Math.round(lifetime + amount)
            : Math.round(lifetime);

        await apiRequest<unknown>(
          `/loyalty-customers/${encodeURIComponent(member.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              current_points: nextCurrent,
              lifetime_points: nextLifetime,
            }),
          },
          `Failed to adjust points for member #${member.id}.`,
        );
        updatedCount += 1;
      }

      const verb = operation === 'add' ? 'Added' : 'Deducted';
      onSuccess(
        `${verb} ${amount} pts across ${updatedCount} active ${
          updatedCount === 1 ? 'member' : 'members'
        }.`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to apply bulk point adjustments.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Bulk Adjust Loyalty Points"
      subtitle={`Targeting ${activeTargets.length} active ${
        activeTargets.length === 1 ? 'member' : 'members'
      }`}
      maxWidth={480}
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

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOperation('add')}
              className={`py-2 px-3 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                operation === 'add'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#f8f3eb]'
              }`}
            >
              + Add Points
            </button>
            <button
              type="button"
              onClick={() => setOperation('deduct')}
              className={`py-2 px-3 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                operation === 'deduct'
                  ? 'bg-[#ae001a] text-white border-[#ae001a]'
                  : 'bg-white text-[#5f5e5e] border-[#d5cfc4] hover:bg-[#f8f3eb]'
              }`}
            >
              - Deduct Points
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="bulk-points-delta"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Points Amount *
            </label>
            <input
              id="bulk-points-delta"
              type="number"
              min={1}
              step={1}
              required
              value={pointsDelta}
              onChange={(e) => setPointsDelta(e.target.value)}
              disabled={submitting}
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-sm font-mono focus:border-[#ae001a] focus:outline-none w-full"
            />
          </div>

          {operation === 'add' && (
            <label className="flex items-center gap-2 text-xs text-[#1d1c17] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={includeLifetime}
                onChange={(e) => setIncludeLifetime(e.target.checked)}
                className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a]"
              />
              <span>Also increment Lifetime Points accumulated</span>
            </label>
          )}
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
            disabled={submitting || activeTargets.length === 0}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Applying...' : 'Apply Adjustment'}
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

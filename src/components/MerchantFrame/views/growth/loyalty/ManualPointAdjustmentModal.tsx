import React, { useEffect, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import {
  LoyaltyPointsSource,
  type LoyaltyCustomer,
  type ManualPointAdjustmentModalProps,
} from './types';
import {
  formatPoints,
  getLoyaltyCustomerCurrentPoints,
  getLoyaltyCustomerDisplayName,
} from './loyalty-customers-helpers';
import { formatSignedPoints } from './loyalty-point-transactions-helpers';

export const ManualPointAdjustmentModal: React.FC<
  ManualPointAdjustmentModalProps
> = ({ isOpen, onClose, onSuccess }) => {
  const [customers, setCustomers] = useState<LoyaltyCustomer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  const [loyaltyCustomerId, setLoyaltyCustomerId] = useState('');
  const [pointsInput, setPointsInput] = useState('');
  const [description, setDescription] = useState('');
  const [orderIdInput, setOrderIdInput] = useState('');
  const [paymentIdInput, setPaymentIdInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setLoyaltyCustomerId('');
    setPointsInput('');
    setDescription('');
    setOrderIdInput('');
    setPaymentIdInput('');

    const loadCustomers = async () => {
      setLoadingCustomers(true);
      try {
        const response = await getWithFallback<
          MaybeEnvelopedList<LoyaltyCustomer>
        >(
          ['/loyalty-customers?limit=100'],
          'Failed to load loyalty customers.',
        );
        if (!cancelled) {
          setCustomers(unwrapList(response));
        }
      } catch {
        if (!cancelled) {
          setCustomers([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingCustomers(false);
        }
      }
    };

    void loadCustomers();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const parsedPreviewPoints =
    pointsInput.trim() !== '' && /^-?\d+$/.test(pointsInput.trim())
      ? Number(pointsInput.trim())
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const customerIdNum = Number(loyaltyCustomerId);
    if (!loyaltyCustomerId || !Number.isInteger(customerIdNum) || customerIdNum <= 0) {
      setError('Please select a loyalty customer.');
      return;
    }

    const trimmedPoints = pointsInput.trim();
    const parsedPoints = Number(trimmedPoints);
    if (
      trimmedPoints === '' ||
      !Number.isInteger(parsedPoints) ||
      parsedPoints === 0
    ) {
      setError('Points must be a non-zero integer (positive to issue, negative to deduct).');
      return;
    }

    const payload: Record<string, unknown> = {
      loyalty_customer_id: customerIdNum,
      points: parsedPoints,
      source: LoyaltyPointsSource.MANUAL_ADJUST,
    };

    if (description.trim().length > 0) {
      payload.description = description.trim();
    }

    if (orderIdInput.trim().length > 0) {
      const parsedOrderId = Number(orderIdInput.trim());
      if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
        setError('Order ID must be a positive integer.');
        return;
      }
      payload.order_id = parsedOrderId;
    }

    if (paymentIdInput.trim().length > 0) {
      const parsedPaymentId = Number(paymentIdInput.trim());
      if (!Number.isInteger(parsedPaymentId) || parsedPaymentId <= 0) {
        setError('Payment ID must be a positive integer.');
        return;
      }
      payload.payment_id = parsedPaymentId;
    }

    setSubmitting(true);
    try {
      await apiRequest<unknown>(
        '/loyalty-points-transactions',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        'Failed to post manual point adjustment.',
      );

      onSuccess(
        `Manual adjustment posted: ${formatSignedPoints(
          parsedPoints,
        )} pts for Loyalty Customer #${customerIdNum}.`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to post manual point adjustment. Please verify your inputs.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Manual Point Adjustment"
      subtitle="Post a signed MANUAL_ADJUST transaction directly to the loyalty ledger"
      maxWidth={520}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="manual-point-adjustment-form"
        className="flex-1 flex flex-col min-h-0 font-sans"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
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

          {!loadingCustomers && customers.length === 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-amber-600 shrink-0"
                aria-hidden="true"
              >
                warning
              </span>
              <span>
                No enrolled loyalty customers found. Register a loyalty customer
                before posting manual adjustments.
              </span>
            </div>
          )}

          {/* Loyalty Customer */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="manual-adjust-customer"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Loyalty Customer *
            </label>
            <select
              id="manual-adjust-customer"
              value={loyaltyCustomerId}
              onChange={(e) => setLoyaltyCustomerId(e.target.value)}
              disabled={loadingCustomers || submitting}
              required
              data-testid="manual-adjust-customer-select"
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
            >
              <option value="">
                {loadingCustomers
                  ? 'Loading loyalty customers...'
                  : 'Select a loyalty customer...'}
              </option>
              {customers.map((member) => (
                <option key={member.id} value={member.id}>
                  #{member.id} — {getLoyaltyCustomerDisplayName(member)} (
                  {formatPoints(getLoyaltyCustomerCurrentPoints(member))} pts)
                </option>
              ))}
            </select>
          </div>

          {/* Points */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="manual-adjust-points"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Points (Non-Zero Integer) *
              </label>
              {parsedPreviewPoints !== null && parsedPreviewPoints !== 0 && (
                <span
                  className={`text-[11px] font-mono font-bold ${
                    parsedPreviewPoints > 0
                      ? 'text-emerald-700'
                      : 'text-[#ba1a1a]'
                  }`}
                >
                  {parsedPreviewPoints > 0 ? 'Credit' : 'Debit'}:{' '}
                  {formatSignedPoints(parsedPreviewPoints)} pts
                </span>
              )}
            </div>
            <input
              id="manual-adjust-points"
              type="number"
              step={1}
              required
              value={pointsInput}
              onChange={(e) => setPointsInput(e.target.value)}
              disabled={submitting}
              placeholder="e.g., 250 or -100"
              data-testid="manual-adjust-points-input"
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-sm font-mono focus:border-[#ae001a] focus:outline-none w-full"
            />
            <p className="text-[11px] text-[#5f5e5e]">
              Enter a positive integer to issue points or a negative integer to
              deduct points. Source is recorded as{' '}
              <code className="bg-[#f2ede5] px-1 py-0.5 rounded font-mono text-[10px]">
                MANUAL_ADJUST
              </code>
              .
            </p>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="manual-adjust-description"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Description / Audit Note
            </label>
            <textarea
              id="manual-adjust-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              placeholder="Reason for manual point adjustment (e.g., VIP service recovery bonus)"
              data-testid="manual-adjust-description-input"
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full resize-none"
            />
          </div>

          {/* Optional References */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="manual-adjust-order-id"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Order ID (Optional)
              </label>
              <input
                id="manual-adjust-order-id"
                type="number"
                min={1}
                step={1}
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value)}
                disabled={submitting}
                placeholder="e.g., 1042"
                data-testid="manual-adjust-order-id-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="manual-adjust-payment-id"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Payment ID (Optional)
              </label>
              <input
                id="manual-adjust-payment-id"
                type="number"
                min={1}
                step={1}
                value={paymentIdInput}
                onChange={(e) => setPaymentIdInput(e.target.value)}
                disabled={submitting}
                placeholder="e.g., 508"
                data-testid="manual-adjust-payment-id-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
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
            disabled={submitting || loadingCustomers || customers.length === 0}
            data-testid="submit-manual-point-adjustment-btn"
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              tune
            </span>
            <span>{submitting ? 'Posting...' : 'Post Adjustment'}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

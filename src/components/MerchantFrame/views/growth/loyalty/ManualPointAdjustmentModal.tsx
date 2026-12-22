import React, { useEffect, useMemo, useState } from 'react';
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
  type LoyaltyPointTransactionOrderSummary,
  type LoyaltyPointTransactionPaymentSummary,
  type ManualPointAdjustmentModalProps,
} from './types';
import {
  formatJoinedDate,
  formatPoints,
  getLoyaltyCustomerCurrentPoints,
  getLoyaltyCustomerDisplayName,
} from './loyalty-customers-helpers';
import { formatCouponCurrency } from './loyalty-coupons-helpers';
import { formatSignedPoints } from './loyalty-point-transactions-helpers';

function resolvePosCustomerId(member: LoyaltyCustomer | null): string | null {
  if (!member) return null;
  const candidates = [
    member.customerId,
    member.customer_id,
    member.customer?.id,
  ];
  for (const raw of candidates) {
    if (raw === undefined || raw === null) continue;
    const trimmed = String(raw).trim();
    if (trimmed.length > 0) return trimmed;
  }
  return null;
}

function formatOptionalShortDate(
  value: string | Date | null | undefined,
): string | null {
  const formatted = formatJoinedDate(value);
  return formatted === '—' ? null : formatted;
}

function formatOptionalMoney(
  value: number | string | null | undefined,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num =
    typeof value === 'number'
      ? value
      : Number(value.replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return null;
  return formatCouponCurrency(num);
}

function formatOptionalLabelToken(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/_/g, ' ').toUpperCase();
}

function formatOrderOptionLabel(
  order: LoyaltyPointTransactionOrderSummary,
): string {
  const parts: string[] = [`#${order.id}`];

  const shortDate = formatOptionalShortDate(
    order.createdAt ?? order.created_at,
  );
  if (shortDate) {
    parts.push(shortDate);
  }

  const total = formatOptionalMoney(
    order.total ?? order.totalAmount ?? order.total_amount,
  );
  if (total) {
    parts.push(total);
  }

  const status = formatOptionalLabelToken(
    order.businessStatus ?? order.business_status ?? order.status,
  );
  if (status) {
    parts.push(status);
  }

  return parts.join(' — ');
}

function formatPaymentOptionLabel(
  payment: LoyaltyPointTransactionPaymentSummary,
): string {
  const parts: string[] = [`#${payment.id}`];

  const type = formatOptionalLabelToken(
    payment.type ?? payment.paymentMethod ?? payment.payment_method,
  );
  if (type) {
    parts.push(type);
  }

  const amount = formatOptionalMoney(payment.amount);
  if (amount) {
    parts.push(amount);
  }

  const status = formatOptionalLabelToken(payment.status);
  if (status) {
    parts.push(status);
  }

  return parts.join(' — ');
}

export const ManualPointAdjustmentModal: React.FC<
  ManualPointAdjustmentModalProps
> = ({ isOpen, onClose, onSuccess }) => {
  const [customers, setCustomers] = useState<LoyaltyCustomer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  const [loyaltyCustomerId, setLoyaltyCustomerId] = useState('');
  const [pointsInput, setPointsInput] = useState('');
  const [description, setDescription] = useState('');

  const [orders, setOrders] = useState<LoyaltyPointTransactionOrderSummary[]>(
    [],
  );
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');

  const [payments, setPayments] = useState<
    LoyaltyPointTransactionPaymentSummary[]
  >([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === loyaltyCustomerId) ?? null,
    [customers, loyaltyCustomerId],
  );

  const posCustomerId = useMemo(
    () => resolvePosCustomerId(selectedCustomer),
    [selectedCustomer],
  );

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setLoyaltyCustomerId('');
    setPointsInput('');
    setDescription('');
    setOrders([]);
    setLoadingOrders(false);
    setSelectedOrderId('');
    setPayments([]);
    setLoadingPayments(false);
    setSelectedPaymentId('');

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

  useEffect(() => {
    if (!isOpen || !loyaltyCustomerId || !posCustomerId) {
      setOrders([]);
      setLoadingOrders(false);
      setSelectedOrderId('');
      return;
    }

    let cancelled = false;
    setSelectedOrderId('');
    setSelectedPaymentId('');
    setPayments([]);
    setOrders([]);
    setLoadingOrders(true);

    const loadOrders = async () => {
      try {
        const response = await getWithFallback<
          MaybeEnvelopedList<LoyaltyPointTransactionOrderSummary>
        >(
          [
            `/orders?customerId=${encodeURIComponent(posCustomerId)}&limit=50&sortOrder=DESC`,
          ],
          'Failed to load orders for this customer.',
        );
        if (!cancelled) {
          setOrders(unwrapList(response));
        }
      } catch {
        if (!cancelled) {
          setOrders([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingOrders(false);
        }
      }
    };

    void loadOrders();
    return () => {
      cancelled = true;
    };
  }, [isOpen, loyaltyCustomerId, posCustomerId]);

  useEffect(() => {
    if (!isOpen || !selectedOrderId) {
      setPayments([]);
      setLoadingPayments(false);
      setSelectedPaymentId('');
      return;
    }

    let cancelled = false;
    setSelectedPaymentId('');
    setPayments([]);
    setLoadingPayments(true);

    const loadPayments = async () => {
      try {
        const response = await getWithFallback<
          MaybeEnvelopedList<LoyaltyPointTransactionPaymentSummary>
        >(
          [
            `/cash-transactions?orderId=${encodeURIComponent(selectedOrderId)}&limit=50`,
          ],
          'Failed to load payments for this order.',
        );
        if (!cancelled) {
          const list = unwrapList(response);
          setPayments(list);
          if (
            list.length === 1 &&
            list[0]?.id !== undefined &&
            list[0]?.id !== null
          ) {
            setSelectedPaymentId(String(list[0].id));
          }
        }
      } catch {
        if (!cancelled) {
          setPayments([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingPayments(false);
        }
      }
    };

    void loadPayments();
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedOrderId]);

  if (!isOpen) return null;

  const handleCustomerChange = (nextCustomerId: string) => {
    setLoyaltyCustomerId(nextCustomerId);
    setSelectedOrderId('');
    setSelectedPaymentId('');
    setOrders([]);
    setPayments([]);
  };

  const handleOrderChange = (nextOrderId: string) => {
    setSelectedOrderId(nextOrderId);
    setSelectedPaymentId('');
    setPayments([]);
  };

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

    if (selectedOrderId) {
      payload.order_id = Number(selectedOrderId);
    }

    if (selectedOrderId && selectedPaymentId) {
      payload.payment_id = Number(selectedPaymentId);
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
              onChange={(e) => handleCustomerChange(e.target.value)}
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
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="manual-adjust-order"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Order (Optional)
                </label>
                <select
                  id="manual-adjust-order"
                  value={selectedOrderId}
                  onChange={(e) => handleOrderChange(e.target.value)}
                  disabled={
                    !loyaltyCustomerId ||
                    !posCustomerId ||
                    loadingOrders ||
                    submitting
                  }
                  data-testid="manual-adjust-order-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {!loyaltyCustomerId ? (
                    <option value="">Select a customer first</option>
                  ) : !posCustomerId ? (
                    <option value="">No linked customer record</option>
                  ) : loadingOrders ? (
                    <option value="">Loading orders...</option>
                  ) : (
                    <>
                      <option value="">No order</option>
                      {orders.map((order) => (
                        <option key={order.id} value={String(order.id)}>
                          {formatOrderOptionLabel(order)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {loyaltyCustomerId &&
                  posCustomerId &&
                  !loadingOrders &&
                  orders.length === 0 && (
                    <p className="text-[11px] text-[#5f5e5e]">
                      No orders for this customer
                    </p>
                  )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="manual-adjust-payment"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Payment (Optional)
                </label>
                <select
                  id="manual-adjust-payment"
                  value={selectedPaymentId}
                  onChange={(e) => setSelectedPaymentId(e.target.value)}
                  disabled={!selectedOrderId || loadingPayments || submitting}
                  data-testid="manual-adjust-payment-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {!selectedOrderId ? (
                    <option value="">Select an order first</option>
                  ) : loadingPayments ? (
                    <option value="">Loading payments...</option>
                  ) : (
                    <>
                      <option value="">No payment</option>
                      {payments.map((payment) => (
                        <option key={payment.id} value={String(payment.id)}>
                          {formatPaymentOptionLabel(payment)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {selectedOrderId &&
                  !loadingPayments &&
                  payments.length === 0 && (
                    <p className="text-[11px] text-[#5f5e5e]">
                      No payments for this order
                    </p>
                  )}
              </div>
            </div>
            <p className="text-[11px] text-[#5f5e5e]">
              Optional audit references. Only orders and payments that belong to
              the selected customer are listed.
            </p>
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

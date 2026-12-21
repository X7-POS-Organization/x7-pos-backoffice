import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency, roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  ORDER_PAYMENT_METHOD_ICONS,
  ORDER_PAYMENT_METHOD_LABELS,
  PAYMENT_PROVIDER_SUGGESTIONS,
  recalculateOrderAfterPayment,
} from '@/modules/restaurant-operations/pos/lib/order-payments-format';
import type {
  CreateOrderPaymentPayload,
  OrderPaymentMethod,
  OrderPaymentOrderRef,
  PosOrderPayment,
} from '@/modules/restaurant-operations/pos/types/order-payments';

export interface RecordOrderPaymentModalProps {
  orders: OrderPaymentOrderRef[];
  defaultOrderId?: number;
  /** When set, pre-populates the modal as a refund (`is_refund = true`) for this payment. */
  refundSource?: PosOrderPayment | null;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (payload: CreateOrderPaymentPayload) => void;
}

const METHODS: OrderPaymentMethod[] = ['cash', 'card', 'online', 'qr'];
const TIP_PERCENT_PRESETS = [0, 10, 15, 20];

function parseNonNegative(raw: string): number {
  if (raw.trim() === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export const RecordOrderPaymentModal: React.FC<RecordOrderPaymentModalProps> = ({
  orders,
  defaultOrderId,
  refundSource = null,
  currency = 'USD',
  submitting,
  error,
  onCancel,
  onSubmit,
}) => {
  const isRefundMode = refundSource !== null;

  const initialOrder = useMemo(() => {
    const targetId = refundSource?.orderId ?? defaultOrderId;
    if (targetId) {
      return orders.find((o) => o.id === targetId) ?? null;
    }
    return orders.find((o) => !o.isPaid && o.balanceDue > 0) ?? orders[0] ?? null;
  }, [orders, defaultOrderId, refundSource]);

  const [orderId, setOrderId] = useState<string>(initialOrder ? String(initialOrder.id) : '');
  const [method, setMethod] = useState<OrderPaymentMethod>(refundSource?.method ?? 'cash');
  const [provider, setProvider] = useState<string>(refundSource?.provider ?? '');
  const [reference, setReference] = useState<string>(
    refundSource?.reference ? `REFUND-${refundSource.reference}` : '',
  );
  const [amountStr, setAmountStr] = useState<string>(
    refundSource
      ? refundSource.amount.toFixed(2)
      : initialOrder && initialOrder.balanceDue > 0
      ? initialOrder.balanceDue.toFixed(2)
      : '',
  );
  const [tipStr, setTipStr] = useState<string>(
    refundSource ? '0.00' : '0.00',
  );
  const [isRefund, setIsRefund] = useState<boolean>(isRefundMode);
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedOrder = useMemo(
    () => orders.find((o) => String(o.id) === orderId) ?? null,
    [orders, orderId],
  );

  const amountNum = parseNonNegative(amountStr);
  const tipNum = parseNonNegative(tipStr);
  const amountValid = !Number.isNaN(amountNum) && amountNum > 0;
  const tipValid = !Number.isNaN(tipNum) && tipNum >= 0;

  const projectedOrder = useMemo(() => {
    if (!selectedOrder) return null;
    return recalculateOrderAfterPayment(selectedOrder, {
      amount: amountValid ? amountNum : 0,
      tipAmount: tipValid ? tipNum : 0,
      isRefund,
    });
  }, [selectedOrder, amountValid, amountNum, tipValid, tipNum, isRefund]);

  const handleOrderChange = (nextOrderId: string) => {
    setOrderId(nextOrderId);
    const matched = orders.find((o) => String(o.id) === nextOrderId);
    if (matched && !isRefund && matched.balanceDue > 0) {
      setAmountStr(matched.balanceDue.toFixed(2));
    }
  };

  const applyTipPreset = (pct: number) => {
    const base = amountValid ? amountNum : selectedOrder?.balanceDue ?? 0;
    const tip = roundMoney(base * (pct / 100));
    setTipStr(tip.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const resolvedOrderId = Number(orderId);
    if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
      setValidationError('Please select an order to settle.');
      return;
    }

    if (!amountValid) {
      setValidationError('Payment amount must be greater than $0.00.');
      return;
    }

    if (!tipValid) {
      setValidationError('Tip amount must be $0.00 or greater.');
      return;
    }

    if (isRefund && selectedOrder && amountNum > selectedOrder.paidTotal + 0.001) {
      setValidationError(
        `Refund amount (${formatCurrency(amountNum, currency)}) cannot exceed order paid total (${formatCurrency(selectedOrder.paidTotal, currency)}).`,
      );
      return;
    }

    onSubmit({
      orderId: resolvedOrderId,
      amount: roundMoney(amountNum),
      method,
      provider: provider.trim() || null,
      reference: reference.trim() || null,
      tipAmount: roundMoney(tipNum),
      isRefund,
      status: isRefund ? 'refunded' : 'completed',
    });
  };

  return (
    <AppModal
      title={
        isRefundMode && refundSource
          ? `Refund Payment #OP-${refundSource.id}`
          : 'Record Order Payment'
      }
      subtitle="POINT OF SALE · ORDER PAYMENTS & SETTLEMENTS"
      onClose={onCancel}
      closeDisabled={submitting}
      size="2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isRefundMode ? 'Record order refund form' : 'Record order payment form'}
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-left">
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                payments
              </span>
              Tender Details &amp; Provider Binding
            </h3>

            {/* Parent Order */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="op-order-id" className={LABEL_CLASS}>
                Order *
              </label>
              <select
                id="op-order-id"
                value={orderId}
                onChange={(e) => handleOrderChange(e.target.value)}
                disabled={submitting || isRefundMode}
                className={INPUT_CLASS}
              >
                <option value="">Select order…</option>
                {orders.map((o) => (
                  <option key={o.id} value={String(o.id)}>
                    Order #{o.orderNumber} (ID {o.id}) · Total {formatCurrency(o.total, currency)} ·
                    Due {formatCurrency(o.balanceDue, currency)}
                  </option>
                ))}
              </select>
            </div>

            {/* Method Selector Pills */}
            <div className="flex flex-col gap-1.5">
              <span className={LABEL_CLASS}>Payment Method *</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Payment method">
                {METHODS.map((m) => {
                  const active = method === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setMethod(m);
                        if (m === 'cash') setProvider('');
                      }}
                      aria-pressed={active}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ae001a] text-white border-[#ae001a] shadow-xs'
                          : 'bg-[#fef9f1] text-[#1d1c17] border-[#e8e2d8] hover:border-[#ae001a]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {ORDER_PAYMENT_METHOD_ICONS[m]}
                      </span>
                      {ORDER_PAYMENT_METHOD_LABELS[m]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Provider & Reference */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-provider" className={LABEL_CLASS}>
                  Payment Provider
                </label>
                <select
                  id="op-provider"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  {PAYMENT_PROVIDER_SUGGESTIONS.map((p) => (
                    <option key={p.value || 'none'} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-reference" className={LABEL_CLASS}>
                  Provider Reference / Auth Code
                </label>
                <input
                  id="op-reference"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. TXN-9021, pi_3Px..., CLV-441"
                  disabled={submitting}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>

            {/* Amount & Tip Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-amount" className={LABEL_CLASS}>
                  {isRefund ? `Refund Amount (${currency}) *` : `Tender Amount (${currency}) *`}
                </label>
                <input
                  id="op-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-tip-amount" className={LABEL_CLASS}>
                  Tip Amount ({currency})
                </label>
                <input
                  id="op-tip-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={tipStr}
                  onChange={(e) => setTipStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
                {!isRefund && (
                  <div className="flex flex-wrap gap-1.5 mt-0.5">
                    {TIP_PERCENT_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => applyTipPreset(pct)}
                        disabled={submitting}
                        className="px-2 py-0.5 text-[10px] font-bold uppercase rounded border border-[#e8e2d8] bg-[#fef9f1] hover:border-[#ae001a] hover:text-[#ae001a] transition-colors cursor-pointer"
                      >
                        {pct === 0 ? 'No tip' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Refund toggle */}
            <div className="flex items-center gap-2">
              <input
                id="op-is-refund"
                type="checkbox"
                checked={isRefund}
                onChange={(e) => setIsRefund(e.target.checked)}
                disabled={submitting || isRefundMode}
                className="accent-[#ae001a] w-4 h-4 cursor-pointer"
              />
              <label htmlFor="op-is-refund" className="text-xs font-medium text-[#1d1c17] cursor-pointer">
                Mark as refund entry (<code className="font-mono">is_refund = true</code>)
              </label>
            </div>
          </div>

          {/* Live Order Balance & Tip Settlement Preview */}
          {selectedOrder && projectedOrder && (
            <div
              data-testid="op-settlement-preview"
              className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3"
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Updated paid_total
                </p>
                <p
                  data-testid="op-preview-paid-total"
                  className="text-base font-bold text-green-700 tabular-nums mt-0.5"
                >
                  {formatCurrency(projectedOrder.paidTotal, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Updated tip_total
                </p>
                <p
                  data-testid="op-preview-tip-total"
                  className="text-base font-bold text-blue-700 tabular-nums mt-0.5"
                >
                  {formatCurrency(projectedOrder.tipTotal, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Updated balance_due
                </p>
                <p
                  data-testid="op-preview-balance-due"
                  className={`text-base font-black tabular-nums mt-0.5 ${
                    projectedOrder.balanceDue > 0 ? 'text-[#ae001a]' : 'text-green-700'
                  }`}
                >
                  {formatCurrency(projectedOrder.balanceDue, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Settlement Status
                </p>
                <p
                  data-testid="op-preview-is-paid"
                  className={`text-xs font-black uppercase mt-1.5 inline-block px-2 py-0.5 rounded ${
                    projectedOrder.isPaid
                      ? 'bg-green-500/15 text-green-700'
                      : 'bg-amber-500/15 text-amber-800'
                  }`}
                >
                  {projectedOrder.isPaid ? 'Paid (Settled)' : 'Balance Open'}
                </p>
              </div>
            </div>
          )}

          {(validationError || error) && (
            <ModalFormError message={validationError ?? error ?? ''} />
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#e8e2d8] shrink-0">
          <ModalFormFooter
            onCancel={onCancel}
            submitLabel={isRefund ? 'Record Refund' : 'Record Payment'}
            isSubmitting={submitting}
            submitDisabled={!amountValid || !tipValid}
            destructive={isRefund}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default RecordOrderPaymentModal;

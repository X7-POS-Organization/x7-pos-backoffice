import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import {
  LoyaltyPointsSource,
  type PointReversalModalProps,
} from './types';
import {
  formatSignedPoints,
  getPointTransactionDescription,
  getPointTransactionLoyaltyCustomerId,
  getPointTransactionOrderId,
  getPointTransactionPaymentId,
  getPointTransactionPoints,
  getPointTransactionSourceLabel,
} from './loyalty-point-transactions-helpers';

export const PointReversalModal: React.FC<PointReversalModalProps> = ({
  isOpen,
  transactions,
  initialTransactionId,
  onClose,
  onSuccess,
}) => {
  const [selectedTxId, setSelectedTxId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setReason('');
    if (
      initialTransactionId !== undefined &&
      initialTransactionId !== null &&
      transactions.some((tx) => String(tx.id) === String(initialTransactionId))
    ) {
      setSelectedTxId(String(initialTransactionId));
    } else if (transactions.length > 0) {
      setSelectedTxId(String(transactions[0].id));
    } else {
      setSelectedTxId('');
    }
  }, [isOpen, initialTransactionId, transactions]);

  const selectedTransaction = useMemo(
    () => transactions.find((tx) => String(tx.id) === selectedTxId) ?? null,
    [transactions, selectedTxId],
  );

  if (!isOpen) return null;

  const originalPoints = selectedTransaction
    ? getPointTransactionPoints(selectedTransaction)
    : 0;
  const reversalPoints = originalPoints === 0 ? 0 : -originalPoints;
  const linkedOrderId = selectedTransaction
    ? getPointTransactionOrderId(selectedTransaction)
    : null;
  const linkedPaymentId = selectedTransaction
    ? getPointTransactionPaymentId(selectedTransaction)
    : null;
  const loyaltyCustomerId = selectedTransaction
    ? getPointTransactionLoyaltyCustomerId(selectedTransaction)
    : null;
  const reversalSource: LoyaltyPointsSource =
    linkedOrderId !== null
      ? LoyaltyPointsSource.ORDER_REVERSAL
      : LoyaltyPointsSource.MANUAL_ADJUST;

  const isZeroPointBlocked =
    selectedTransaction !== null && originalPoints === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedTransaction) {
      setError('Please select a transaction to reverse.');
      return;
    }

    if (originalPoints === 0) {
      setError('Cannot reverse a transaction with 0 points.');
      return;
    }

    if (loyaltyCustomerId === null || Number.isNaN(Number(loyaltyCustomerId))) {
      setError(
        'The selected transaction is missing a valid loyalty customer ID.',
      );
      return;
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Please provide a reason for this reversal.');
      return;
    }

    const payload: Record<string, unknown> = {
      loyalty_customer_id: Number(loyaltyCustomerId),
      points: reversalPoints,
      source: reversalSource,
      description: `Reversal of transaction #${selectedTransaction.id}: ${trimmedReason}`,
    };

    if (linkedOrderId !== null && !Number.isNaN(Number(linkedOrderId))) {
      payload.order_id = Number(linkedOrderId);
    }

    if (linkedPaymentId !== null && !Number.isNaN(Number(linkedPaymentId))) {
      payload.payment_id = Number(linkedPaymentId);
    }

    setSubmitting(true);
    try {
      await apiRequest<unknown>(
        '/loyalty-points-transactions',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        `Failed to post reversal for transaction #${selectedTransaction.id}.`,
      );

      onSuccess(
        `Posted ${getPointTransactionSourceLabel(
          reversalSource,
        )} (${formatSignedPoints(reversalPoints)} pts) for Transaction #${
          selectedTransaction.id
        }.`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to post point reversal. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Point Transaction Reversal Tool"
      subtitle="Post an offsetting reversal entry against an existing point transaction"
      maxWidth={520}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="point-reversal-form"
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

          {transactions.length === 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-amber-600 shrink-0"
                aria-hidden="true"
              >
                warning
              </span>
              <span>
                No transactions are currently loaded in the ledger to reverse.
              </span>
            </div>
          )}

          {/* Transaction Selector */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="reversal-transaction-select"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Original Transaction *
            </label>
            <select
              id="reversal-transaction-select"
              value={selectedTxId}
              onChange={(e) => {
                setSelectedTxId(e.target.value);
                setError(null);
              }}
              disabled={submitting || transactions.length === 0}
              required
              data-testid="reversal-transaction-select"
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
            >
              <option value="">Select a transaction to reverse...</option>
              {transactions.map((tx) => (
                <option key={tx.id} value={tx.id}>
                  #{tx.id} · {getPointTransactionSourceLabel(tx.source)} ·{' '}
                  {formatSignedPoints(getPointTransactionPoints(tx))} pts ·{' '}
                  {getPointTransactionDescription(tx)}
                </option>
              ))}
            </select>
          </div>

          {/* Original vs Reversal Summary */}
          {selectedTransaction && (
            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white border border-[#e8e2d8] rounded-lg p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    Original Points
                  </div>
                  <div
                    data-testid="reversal-original-points"
                    className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${
                      originalPoints > 0
                        ? 'text-emerald-700'
                        : originalPoints < 0
                        ? 'text-[#ba1a1a]'
                        : 'text-[#5f5e5e]'
                    }`}
                  >
                    {formatSignedPoints(originalPoints)} pts
                  </div>
                </div>

                <div className="bg-white border border-[#e8e2d8] rounded-lg p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                    Reversal Posting
                  </div>
                  <div
                    data-testid="reversal-offset-points"
                    className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${
                      reversalPoints > 0
                        ? 'text-emerald-700'
                        : reversalPoints < 0
                        ? 'text-[#ba1a1a]'
                        : 'text-[#5f5e5e]'
                    }`}
                  >
                    {formatSignedPoints(reversalPoints)} pts
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f5e5e] pt-1 border-t border-[#e8e2d8]">
                <span>
                  Customer:{' '}
                  <strong className="font-mono text-[#1d1c17]">
                    {loyaltyCustomerId !== null ? `#${loyaltyCustomerId}` : '—'}
                  </strong>
                </span>
                <span>
                  Reversal Source:{' '}
                  <code className="bg-white border border-[#d5cfc4] px-1.5 py-0.5 rounded font-mono text-[10px] font-bold text-[#1d1c17]">
                    {reversalSource}
                  </code>
                </span>
                {linkedOrderId !== null && (
                  <span>
                    Order:{' '}
                    <strong className="font-mono text-[#ae001a]">
                      #{linkedOrderId}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {isZeroPointBlocked && (
            <div
              role="alert"
              data-testid="reversal-zero-points-warning"
              className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-start gap-2"
            >
              <span
                className="material-symbols-outlined text-[18px] text-amber-700 shrink-0"
                aria-hidden="true"
              >
                block
              </span>
              <span>
                This transaction has 0 points and cannot be reversed. Select a
                transaction with a non-zero point value.
              </span>
            </div>
          )}

          {/* Reversal Reason */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="reversal-reason-input"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Reversal Reason *
            </label>
            <textarea
              id="reversal-reason-input"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting || isZeroPointBlocked}
              placeholder="Explain why this transaction is being reversed (e.g., voided POS order, duplicate credit)"
              data-testid="reversal-reason-input"
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full resize-none"
            />
            {selectedTransaction && (
              <p className="text-[11px] text-[#5f5e5e]">
                Audit description preview:{' '}
                <span className="font-mono text-[#1d1c17]">
                  Reversal of transaction #{selectedTransaction.id}:{' '}
                  {reason.trim() || '<reason>'}
                </span>
              </p>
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
            disabled={
              submitting ||
              !selectedTransaction ||
              isZeroPointBlocked ||
              loyaltyCustomerId === null
            }
            data-testid="submit-point-reversal-btn"
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              undo
            </span>
            <span>{submitting ? 'Reversing...' : 'Post Reversal'}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};

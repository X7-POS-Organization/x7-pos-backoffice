import React, { useEffect, useState } from 'react';
import {
  apiRequest,
  unwrapItem,
  type MaybeEnvelopedItem,
} from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import type {
  LoyaltyPointTransactionOrderSummary,
  LoyaltyPointTransactionPaymentSummary,
  LoyaltyPointTransactionReferenceDrawerProps,
} from './types';
import { formatCouponCurrency } from './loyalty-coupons-helpers';
import { formatPointTransactionDate } from './loyalty-point-transactions-helpers';

export const LoyaltyPointTransactionReferenceDrawer: React.FC<
  LoyaltyPointTransactionReferenceDrawerProps
> = ({ target, onClose, currency = 'USD' }) => {
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] =
    useState<LoyaltyPointTransactionOrderSummary | null>(null);
  const [paymentDetails, setPaymentDetails] =
    useState<LoyaltyPointTransactionPaymentSummary | null>(null);

  useEffect(() => {
    if (!target) {
      setOrderDetails(null);
      setPaymentDetails(null);
      setFallbackNotice(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFallbackNotice(null);

    if (target.kind === 'order') {
      setPaymentDetails(null);
      setOrderDetails(target.fallback ?? { id: target.id });

      const loadOrder = async () => {
        try {
          const response = await apiRequest<
            MaybeEnvelopedItem<LoyaltyPointTransactionOrderSummary>
          >(
            `/orders/${encodeURIComponent(String(target.id))}`,
            { method: 'GET' },
            `Failed to load Order #${target.id}.`,
          );
          if (cancelled) return;
          const resolved = unwrapItem(response);
          setOrderDetails({
            ...(target.fallback ?? {}),
            ...(resolved ?? {}),
            id: resolved?.id ?? target.id,
          });
        } catch {
          if (cancelled) return;
          setOrderDetails(target.fallback ?? { id: target.id });
          setFallbackNotice(
            'Live order endpoint is unavailable; displaying embedded transaction snapshot.',
          );
        } finally {
          if (!cancelled) setLoading(false);
        }
      };

      void loadOrder();
    } else {
      setOrderDetails(null);
      setPaymentDetails(target.fallback ?? { id: target.id });

      const loadPayment = async () => {
        try {
          const response = await apiRequest<
            MaybeEnvelopedItem<LoyaltyPointTransactionPaymentSummary>
          >(
            `/cash-transactions/${encodeURIComponent(String(target.id))}`,
            { method: 'GET' },
            `Failed to load Payment #${target.id}.`,
          );
          if (cancelled) return;
          const resolved = unwrapItem(response);
          setPaymentDetails({
            ...(target.fallback ?? {}),
            ...(resolved ?? {}),
            id: resolved?.id ?? target.id,
          });
        } catch {
          if (cancelled) return;
          setPaymentDetails(target.fallback ?? { id: target.id });
          setFallbackNotice(
            'Live cash transaction endpoint is unavailable; displaying embedded transaction snapshot.',
          );
        } finally {
          if (!cancelled) setLoading(false);
        }
      };

      void loadPayment();
    }

    return () => {
      cancelled = true;
    };
  }, [target]);

  if (!target) return null;

  const isOrder = target.kind === 'order';
  const drawerTitle = isOrder
    ? `POS Order #${target.id}`
    : `Cash Payment #${target.id}`;
  const drawerSubtitle = target.transactionId
    ? `Linked from Point Transaction #${target.transactionId}`
    : isOrder
    ? 'Referenced Order Record (Read-Only)'
    : 'Referenced Payment Record (Read-Only)';

  const resolvedOrderStatus =
    orderDetails?.businessStatus ??
    orderDetails?.business_status ??
    orderDetails?.status ??
    null;
  const resolvedOrderTotal =
    orderDetails?.total ??
    orderDetails?.totalAmount ??
    orderDetails?.total_amount ??
    null;
  const resolvedOrderNumber =
    orderDetails?.orderNumber ?? orderDetails?.order_number ?? null;
  const resolvedOrderCreatedAt =
    orderDetails?.createdAt ?? orderDetails?.created_at ?? null;

  const resolvedPaymentType =
    paymentDetails?.type ??
    paymentDetails?.paymentMethod ??
    paymentDetails?.payment_method ??
    null;
  const resolvedPaymentAmount = paymentDetails?.amount ?? null;
  const resolvedPaymentStatus = paymentDetails?.status ?? null;
  const resolvedPaymentCreatedAt =
    paymentDetails?.createdAt ?? paymentDetails?.created_at ?? null;

  return (
    <SideDrawer
      title={drawerTitle}
      subtitle={drawerSubtitle}
      onClose={onClose}
      maxWidth={480}
    >
      <div
        className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 text-sm text-[#1d1c17] font-sans"
        data-testid={`point-transaction-${target.kind}-reference-drawer`}
      >
        {fallbackNotice && (
          <div
            role="status"
            className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2"
          >
            <span
              className="material-symbols-outlined text-[16px] text-amber-700 shrink-0"
              aria-hidden="true"
            >
              info
            </span>
            <span>{fallbackNotice}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-label="Loading reference details">
            <div className="h-16 w-full bg-[#f2ede5] rounded-lg animate-pulse" />
            <div className="h-36 w-full bg-[#f2ede5] rounded-lg animate-pulse" />
          </div>
        ) : isOrder ? (
          <>
            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#5f5e5e]">
                Business Status
              </span>
              <span className="px-2.5 py-1 text-[11px] font-bold rounded uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                {resolvedOrderStatus || 'Unknown'}
              </span>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Order ID</dt>
                <dd className="font-mono font-bold text-[#1d1c17]">
                  #{orderDetails?.id ?? target.id}
                </dd>
              </div>
              {resolvedOrderNumber && (
                <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                  <dt className="font-bold text-[#5f5e5e] uppercase">
                    Order Number
                  </dt>
                  <dd className="font-mono font-semibold text-[#1d1c17]">
                    {resolvedOrderNumber}
                  </dd>
                </div>
              )}
              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">
                  Business Status
                </dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {resolvedOrderStatus || '—'}
                </dd>
              </div>
              {resolvedOrderTotal !== null && (
                <div className="flex justify-between px-4 py-3 bg-white">
                  <dt className="font-bold text-[#5f5e5e] uppercase">Total</dt>
                  <dd className="font-mono font-bold text-[#1d1c17]">
                    {formatCouponCurrency(resolvedOrderTotal, currency)}
                  </dd>
                </div>
              )}
              {resolvedOrderCreatedAt && (
                <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                  <dt className="font-bold text-[#5f5e5e] uppercase">
                    Created At
                  </dt>
                  <dd className="font-semibold text-[#1d1c17]">
                    {formatPointTransactionDate(resolvedOrderCreatedAt)}
                  </dd>
                </div>
              )}
            </dl>
          </>
        ) : (
          <>
            <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#5f5e5e]">
                Payment Amount
              </span>
              <span className="text-2xl font-extrabold font-mono text-[#ae001a] tabular-nums">
                {resolvedPaymentAmount !== null
                  ? formatCouponCurrency(resolvedPaymentAmount, currency)
                  : '—'}
              </span>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Payment ID</dt>
                <dd className="font-mono font-bold text-[#1d1c17]">
                  #{paymentDetails?.id ?? target.id}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Type</dt>
                <dd className="font-semibold text-[#1d1c17] uppercase">
                  {resolvedPaymentType || '—'}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Amount</dt>
                <dd className="font-mono font-bold text-[#1d1c17]">
                  {resolvedPaymentAmount !== null
                    ? formatCouponCurrency(resolvedPaymentAmount, currency)
                    : '—'}
                </dd>
              </div>
              {resolvedPaymentStatus && (
                <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                  <dt className="font-bold text-[#5f5e5e] uppercase">Status</dt>
                  <dd className="font-semibold text-[#1d1c17] uppercase">
                    {resolvedPaymentStatus}
                  </dd>
                </div>
              )}
              {resolvedPaymentCreatedAt && (
                <div className="flex justify-between px-4 py-3 bg-white">
                  <dt className="font-bold text-[#5f5e5e] uppercase">
                    Created At
                  </dt>
                  <dd className="font-semibold text-[#1d1c17]">
                    {formatPointTransactionDate(resolvedPaymentCreatedAt)}
                  </dd>
                </div>
              )}
              {paymentDetails?.notes && (
                <div className="flex justify-between gap-4 px-4 py-3 bg-[#f8f3eb]/40">
                  <dt className="font-bold text-[#5f5e5e] uppercase shrink-0">
                    Notes
                  </dt>
                  <dd className="font-medium text-[#1d1c17] text-right">
                    {paymentDetails.notes}
                  </dd>
                </div>
              )}
            </dl>
          </>
        )}
      </div>

      <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </SideDrawer>
  );
};

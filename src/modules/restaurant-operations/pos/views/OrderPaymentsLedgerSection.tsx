import React, { useMemo, useState } from 'react';
import {
  ICON_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  splitDateTime,
  TH_CLASS,
} from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  filterOrderPaymentsLocally,
  formatPaymentOrderLabel,
  formatProviderName,
  ORDER_PAYMENT_METHOD_BADGE_CLASSES,
  ORDER_PAYMENT_METHOD_ICONS,
  ORDER_PAYMENT_METHOD_LABELS,
  ORDER_PAYMENT_STATUS_BADGE_CLASSES,
  ORDER_PAYMENT_STATUS_LABELS,
} from '@/modules/restaurant-operations/pos/lib/order-payments-format';
import type {
  OrderPaymentMethod,
  PosOrderPayment,
} from '@/modules/restaurant-operations/pos/types/order-payments';

export interface OrderPaymentsLedgerSectionProps {
  payments: PosOrderPayment[];
  loading: boolean;
  currency?: string;
  onOpenRecordModal: () => void;
  onRefundPayment: (payment: PosOrderPayment) => void;
}

export const OrderPaymentsLedgerSection: React.FC<OrderPaymentsLedgerSectionProps> = ({
  payments,
  loading,
  currency = 'USD',
  onOpenRecordModal,
  onRefundPayment,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'' | OrderPaymentMethod>('');
  const [kindFilter, setKindFilter] = useState<'' | 'payment' | 'refund'>('');

  const visiblePayments = useMemo(
    () =>
      filterOrderPaymentsLocally(payments, {
        search: searchQuery,
        method: methodFilter,
        kind: kindFilter,
        orderId: '',
      }),
    [payments, searchQuery, methodFilter, kindFilter],
  );

  const hasFilters = Boolean(searchQuery.trim() || methodFilter || kindFilter);

  const clearFilters = () => {
    setSearchQuery('');
    setMethodFilter('');
    setKindFilter('');
  };

  return (
    <section
      aria-label="Order payments ledger"
      data-testid="order-payments-ledger-section"
      className="flex flex-col gap-4"
    >
      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-[#e8e2d8] p-4 rounded-xl shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <span
            className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[20px]"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order #, provider, reference, or method..."
            aria-label="Search order payments"
            data-testid="order-payments-search-input"
            className="w-full pl-11 pr-4 py-2 bg-[#fef9f1] rounded border border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a] outline-none text-sm transition-all"
          />
        </div>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as '' | OrderPaymentMethod)}
          aria-label="Filter order payments by method"
          data-testid="order-payments-method-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">All Methods</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="online">Online</option>
          <option value="qr">QR Payment</option>
        </select>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as '' | 'payment' | 'refund')}
          aria-label="Filter order payments by kind"
          data-testid="order-payments-kind-filter"
          className="px-3 py-2 bg-[#fef9f1] border border-[#e8e2d8] rounded text-sm focus:border-[#ae001a] outline-none"
        >
          <option value="">Payments &amp; Refunds</option>
          <option value="payment">Payments Only</option>
          <option value="refund">Refunds Only</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className={`${SECONDARY_BUTTON} rounded cursor-pointer`}
          >
            Reset Ledger Filters
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRecordModal}
          data-testid="record-order-payment-btn"
          className={`${PRIMARY_BUTTON} rounded cursor-pointer ml-auto`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          RECORD PAYMENT
        </button>
      </div>

      {/* Data Body Grid */}
      <div className="bg-white border border-[#e8e2d8] overflow-hidden rounded-xl shadow-sm">
        <div className="p-4 bg-[#222222] flex justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-white uppercase tracking-widest">
              ORDER PAYMENTS &amp; SETTLEMENTS LEDGER
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ae001a] text-white">
              {loading && payments.length === 0
                ? '…'
                : `${visiblePayments.length} ${
                    visiblePayments.length === 1 ? 'record' : 'records'
                  }`}
            </span>
          </div>
          <span className="text-white/60 text-xs">Cash · Card · Online · QR</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
              <tr>
                <th className={TH_CLASS}>Payment &amp; Order</th>
                <th className={TH_CLASS}>Method</th>
                <th className={TH_CLASS}>Provider &amp; Reference</th>
                <th className={`${TH_CLASS} text-right`}>Amount</th>
                <th className={`${TH_CLASS} text-right`}>Tip Breakdown</th>
                <th className={`${TH_CLASS} text-center`}>Status</th>
                <th className={`${TH_CLASS} text-center`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e2d8]">
              {loading && payments.length === 0 ? (
                [1, 2].map((row) => (
                  <tr key={row}>
                    {[28, 22, 32, 18, 18, 18, 14].map((w, idx) => (
                      <td key={idx} className="px-4 py-4">
                        <div
                          className="h-4 bg-[#ece8e0] rounded animate-pulse"
                          style={{ width: `${w * 3}px` }}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visiblePayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center">
                    <div
                      className="flex flex-col items-center gap-2"
                      data-testid="order-payments-ledger-empty"
                    >
                      <span
                        className="material-symbols-outlined text-[#5f5e5e] text-4xl"
                        aria-hidden="true"
                      >
                        {hasFilters ? 'search_off' : 'payments'}
                      </span>
                      <p className="text-sm text-[#5f5e5e]">
                        {hasFilters
                          ? 'No order payments match your active ledger filters.'
                          : 'No settlement entries recorded yet. Click "+ RECORD PAYMENT" to settle an order via cash, card, online, or QR.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                visiblePayments.map((payment) => {
                  const orderLabel = formatPaymentOrderLabel(payment);
                  const ts = splitDateTime(payment.createdAt);

                  return (
                    <tr
                      key={payment.id}
                      data-testid={`order-payment-row-${payment.id}`}
                      className="hover:bg-[#f8f3eb] transition-colors"
                    >
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#1d1c17]">#OP-{payment.id}</span>
                          <span className="text-xs font-semibold text-[#ae001a]">
                            Order {orderLabel}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#ece8e0] text-[#5f5e5e]">
                            CASCADE
                          </span>
                        </div>
                        <span className="block text-[11px] text-[#5f5e5e] mt-0.5">
                          {ts.date} {ts.time}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded ${ORDER_PAYMENT_METHOD_BADGE_CLASSES[payment.method]}`}
                          >
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              {ORDER_PAYMENT_METHOD_ICONS[payment.method]}
                            </span>
                            {ORDER_PAYMENT_METHOD_LABELS[payment.method]}
                          </span>
                          {payment.isRefund && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-500/10 text-[#ae001a] border border-red-200">
                              REFUND
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <span className="block font-semibold text-[#1d1c17]">
                          {formatProviderName(payment.provider)}
                        </span>
                        <span className="block text-[11px] font-mono text-[#5f5e5e] mt-0.5">
                          {payment.reference ?? '—'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                        <span
                          data-testid={`order-payment-amount-${payment.id}`}
                          className={`block font-black tabular-nums ${
                            payment.isRefund ? 'text-[#ae001a]' : 'text-[#1d1c17]'
                          }`}
                        >
                          {payment.isRefund ? '−' : ''}
                          {formatCurrency(payment.amount, currency)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                        <span
                          data-testid={`order-payment-tip-${payment.id}`}
                          className={`block font-bold tabular-nums ${
                            payment.tipAmount > 0 ? 'text-blue-700' : 'text-[#5f5e5e]'
                          }`}
                        >
                          {payment.tipAmount > 0
                            ? `+${formatCurrency(payment.tipAmount, currency)}`
                            : formatCurrency(0, currency)}
                        </span>
                        <span className="block text-[10.5px] text-[#5f5e5e]">
                          {payment.tipAmount > 0 ? 'Tip included' : 'No tip'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${ORDER_PAYMENT_STATUS_BADGE_CLASSES[payment.status]}`}
                        >
                          {ORDER_PAYMENT_STATUS_LABELS[payment.status]}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-center">
                        {!payment.isRefund && payment.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={() => onRefundPayment(payment)}
                            aria-label={`Refund order payment ${payment.id}`}
                            title="Issue refund for this payment"
                            className={`${ICON_BUTTON} cursor-pointer`}
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              currency_exchange
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#8a8880]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

export default OrderPaymentsLedgerSection;

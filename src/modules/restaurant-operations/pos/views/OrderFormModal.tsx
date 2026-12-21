import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import {
  computeOrderFinancials,
  formatCurrency,
  formatOrderNumber,
  ORDER_STATUS_FILTER_OPTIONS,
  ORDER_TYPE_LABELS,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  CreateOrderPayload,
  OrderBusinessStatus,
  OrderRelationOptions,
  OrderType,
  PosOrder,
  UpdateOrderPayload,
} from '@/modules/restaurant-operations/pos/types/orders';

export interface OrderFormModalProps {
  order: PosOrder | null;
  relations: OrderRelationOptions;
  defaultMerchantId: number;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateOrderPayload) => void;
  onSubmitUpdate: (id: number, payload: UpdateOrderPayload) => void;
}

const EDITABLE_STATUS_OPTIONS = ORDER_STATUS_FILTER_OPTIONS.filter(
  (opt): opt is { value: OrderBusinessStatus; label: string } => opt.value !== '',
);

const ORDER_TYPES: OrderType[] = ['dine_in', 'take_out', 'delivery'];

function toNumericInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0.00';
  return value.toFixed(2);
}

function parseNonNegativeMoney(raw: string): number {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export const OrderFormModal: React.FC<OrderFormModalProps> = ({
  order,
  relations,
  defaultMerchantId,
  currency = 'USD',
  submitting,
  error,
  onCancel,
  onSubmitCreate,
  onSubmitUpdate,
}) => {
  const isEdit = order !== null;

  const merchantOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of relations.merchants) map.set(m.id, m.name);
    if (order?.merchantId && !map.has(order.merchantId)) {
      map.set(order.merchantId, order.merchant?.name ?? `Merchant #${order.merchantId}`);
    }
    if (defaultMerchantId > 0 && !map.has(defaultMerchantId)) {
      map.set(defaultMerchantId, `Merchant #${defaultMerchantId}`);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [relations.merchants, order, defaultMerchantId]);

  const [merchantId, setMerchantId] = useState<string>(
    String(order?.merchantId || defaultMerchantId || merchantOptions[0]?.id || ''),
  );
  const [orderNumber, setOrderNumber] = useState<string>(order?.orderNumber ?? '');
  const [type, setType] = useState<OrderType>(order?.type ?? 'dine_in');
  const [status, setStatus] = useState<OrderBusinessStatus>(order?.status ?? 'pending');
  const [tableId, setTableId] = useState<string>(
    order?.tableId
      ? String(order.tableId)
      : !isEdit && relations.tables[0]
      ? String(relations.tables[0].id)
      : '',
  );
  const [collaboratorId, setCollaboratorId] = useState<string>(
    order?.collaboratorId
      ? String(order.collaboratorId)
      : relations.collaborators[0]
      ? String(relations.collaborators[0].id)
      : '',
  );
  const [customerId, setCustomerId] = useState<string>(
    order?.customerId
      ? String(order.customerId)
      : !isEdit && relations.customers[0]
      ? String(relations.customers[0].id)
      : '',
  );
  const [cashShiftId, setCashShiftId] = useState<string>(() => {
    if (order?.cashShiftId) return String(order.cashShiftId);
    const openShift = relations.cashShifts.find(
      (s) => String(s.status ?? '').toLowerCase() === 'open',
    );
    return openShift ? String(openShift.id) : '';
  });
  const [deliveryAddress, setDeliveryAddress] = useState<string>(order?.deliveryAddress ?? '');
  const [notes, setNotes] = useState<string>(order?.notes ?? '');

  // Financial aggregates (2-decimal monetary precision)
  const [subtotalStr, setSubtotalStr] = useState<string>(toNumericInput(order?.subtotal ?? 0));
  const [taxTotalStr, setTaxTotalStr] = useState<string>(toNumericInput(order?.taxTotal ?? 0));
  const [discountTotalStr, setDiscountTotalStr] = useState<string>(
    toNumericInput(order?.discountTotal ?? 0),
  );
  const [tipTotalStr, setTipTotalStr] = useState<string>(toNumericInput(order?.tipTotal ?? 0));
  const [paidTotalStr, setPaidTotalStr] = useState<string>(toNumericInput(order?.paidTotal ?? 0));
  const [validationError, setValidationError] = useState<string | null>(null);

  const subtotalNum = parseNonNegativeMoney(subtotalStr);
  const taxNum = parseNonNegativeMoney(taxTotalStr);
  const discountNum = parseNonNegativeMoney(discountTotalStr);
  const tipNum = parseNonNegativeMoney(tipTotalStr);
  const paidNum = parseNonNegativeMoney(paidTotalStr);

  const moneyValid =
    !Number.isNaN(subtotalNum) &&
    subtotalNum >= 0 &&
    !Number.isNaN(taxNum) &&
    taxNum >= 0 &&
    !Number.isNaN(discountNum) &&
    discountNum >= 0 &&
    !Number.isNaN(tipNum) &&
    tipNum >= 0 &&
    !Number.isNaN(paidNum) &&
    paidNum >= 0;

  const financials = useMemo(
    () =>
      computeOrderFinancials({
        subtotal: Number.isNaN(subtotalNum) ? 0 : subtotalNum,
        taxTotal: Number.isNaN(taxNum) ? 0 : taxNum,
        discountTotal: Number.isNaN(discountNum) ? 0 : discountNum,
        tipTotal: Number.isNaN(tipNum) ? 0 : tipNum,
        paidTotal: Number.isNaN(paidNum) ? 0 : paidNum,
      }),
    [subtotalNum, taxNum, discountNum, tipNum, paidNum],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const resolvedMerchantId = Number(merchantId);
    if (!Number.isInteger(resolvedMerchantId) || resolvedMerchantId <= 0) {
      setValidationError('A valid merchant binding is required.');
      return;
    }

    const resolvedCollaboratorId = Number(collaboratorId);
    if (!isEdit && (!Number.isInteger(resolvedCollaboratorId) || resolvedCollaboratorId <= 0)) {
      setValidationError('Please select a staff collaborator (cashier or waitstaff).');
      return;
    }

    if (!moneyValid) {
      setValidationError('All monetary amounts must be valid non-negative numbers.');
      return;
    }

    const resolvedTableId =
      type === 'dine_in' && tableId.trim() !== '' ? Number(tableId) : null;
    const resolvedCustomerId = customerId.trim() !== '' ? Number(customerId) : null;
    const resolvedCashShiftId = cashShiftId.trim() !== '' ? Number(cashShiftId) : null;

    if (!isEdit && (!resolvedCustomerId || !Number.isInteger(resolvedCustomerId) || resolvedCustomerId <= 0)) {
      setValidationError('Please select a customer for this order.');
      return;
    }

    if (
      !isEdit &&
      type === 'dine_in' &&
      (!resolvedTableId || !Number.isInteger(resolvedTableId) || resolvedTableId <= 0)
    ) {
      setValidationError('Please assign a dining table for Dine In orders (or switch to Take Out / Delivery).');
      return;
    }

    if (isEdit && order) {
      const payload: UpdateOrderPayload = {
        merchantId: resolvedMerchantId,
        tableId: resolvedTableId,
        collaboratorId:
          Number.isInteger(resolvedCollaboratorId) && resolvedCollaboratorId > 0
            ? resolvedCollaboratorId
            : null,
        customerId: resolvedCustomerId,
        cashShiftId: resolvedCashShiftId,
        type,
        businessStatus: status,
        ...(orderNumber.trim() ? { orderNumber: orderNumber.trim() } : {}),
        subtotal: financials.subtotal,
        taxTotal: financials.taxTotal,
        discountTotal: financials.discountTotal,
        tipTotal: financials.tipTotal,
        total: financials.total,
        paidTotal: financials.paidTotal,
        balanceDue: financials.balanceDue,
        deliveryAddress: type === 'delivery' ? deliveryAddress.trim() || null : null,
        notes: notes.trim() || null,
      };
      onSubmitUpdate(order.id, payload);
    } else {
      const payload: CreateOrderPayload = {
        merchantId: resolvedMerchantId,
        tableId: resolvedTableId,
        collaboratorId: resolvedCollaboratorId,
        customerId: resolvedCustomerId,
        cashShiftId: resolvedCashShiftId,
        type,
        businessStatus: status,
        ...(orderNumber.trim() ? { orderNumber: orderNumber.trim() } : {}),
        subtotal: financials.subtotal,
        taxTotal: financials.taxTotal,
        discountTotal: financials.discountTotal,
        tipTotal: financials.tipTotal,
        total: financials.total,
        paidTotal: financials.paidTotal,
        balanceDue: financials.balanceDue,
        ...(type === 'delivery' && deliveryAddress.trim()
          ? { deliveryAddress: deliveryAddress.trim() }
          : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
      onSubmitCreate(payload);
    }
  };

  return (
    <AppModal
      title={isEdit ? `Edit Order ${formatOrderNumber(order)}` : 'Create New Order'}
      subtitle="POINT OF SALE · ORDERS MANAGEMENT"
      onClose={onCancel}
      closeDisabled={submitting}
      size="3xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isEdit ? 'Edit order form' : 'New order form'}
      >
        <div className="p-6 space-y-6 overflow-y-auto flex-1 text-left">
          {/* Section 1: Core Order Classification & Relational Bindings */}
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                link
              </span>
              Relational Entity Bindings &amp; Lifecycle
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-merchant-id" className={LABEL_CLASS}>
                  Merchant *
                </label>
                <select
                  id="order-merchant-id"
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  {merchantOptions.length === 0 ? (
                    <option value="">No merchant resolved</option>
                  ) : (
                    merchantOptions.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.name} (#{m.id})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-type" className={LABEL_CLASS}>
                  Order Type *
                </label>
                <select
                  id="order-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as OrderType)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  {ORDER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ORDER_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-status" className={LABEL_CLASS}>
                  Business Status *
                </label>
                <select
                  id="order-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderBusinessStatus)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  {EDITABLE_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-collaborator-id" className={LABEL_CLASS}>
                  Collaborator (Staff) *
                </label>
                <select
                  id="order-collaborator-id"
                  value={collaboratorId}
                  onChange={(e) => setCollaboratorId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select staff member…</option>
                  {relations.collaborators.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                      {c.role ? ` (${c.role})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-customer-id" className={LABEL_CLASS}>
                  Customer {!isEdit ? '*' : ''}
                </label>
                <select
                  id="order-customer-id"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select customer…</option>
                  {relations.customers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                      {c.email ? ` · ${c.email}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-table-id" className={LABEL_CLASS}>
                  Table {type === 'dine_in' ? '(Dine In) *' : '(Optional)'}
                </label>
                <select
                  id="order-table-id"
                  value={type === 'dine_in' ? tableId : ''}
                  onChange={(e) => setTableId(e.target.value)}
                  disabled={submitting || type !== 'dine_in'}
                  className={INPUT_CLASS}
                >
                  <option value="">
                    {type === 'dine_in' ? 'Select dining table…' : 'Not applicable'}
                  </option>
                  {relations.tables.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      Table {t.number}
                      {t.capacity ? ` · ${t.capacity} seats` : ''}
                      {t.location ? ` (${t.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-cash-shift-id" className={LABEL_CLASS}>
                  Cash Shift
                </label>
                <select
                  id="order-cash-shift-id"
                  value={cashShiftId}
                  onChange={(e) => setCashShiftId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Auto-assign active shift</option>
                  {relations.cashShifts.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      Shift #CS-{s.id}
                      {s.status ? ` (${s.status})` : ''}
                      {s.cashDrawerId ? ` · Drawer #${s.cashDrawerId}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-number" className={LABEL_CLASS}>
                  Order Number (Optional)
                </label>
                <input
                  id="order-number"
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="Auto-generated if left blank (e.g. ORD-0042)"
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {type === 'delivery' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-delivery-address" className={LABEL_CLASS}>
                  Delivery Address
                </label>
                <input
                  id="order-delivery-address"
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street address, apartment, delivery instructions..."
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>

          {/* Section 2: Financial Aggregates (2-Decimal Precision) */}
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                payments
              </span>
              Financial Aggregates (2-Decimal Precision)
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-subtotal" className={LABEL_CLASS}>
                  Subtotal
                </label>
                <input
                  id="order-subtotal"
                  type="number"
                  min="0"
                  step="0.01"
                  value={subtotalStr}
                  onChange={(e) => setSubtotalStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-total" className={LABEL_CLASS}>
                  Tax Total
                </label>
                <input
                  id="order-tax-total"
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxTotalStr}
                  onChange={(e) => setTaxTotalStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-discount-total" className={LABEL_CLASS}>
                  Discount Total
                </label>
                <input
                  id="order-discount-total"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountTotalStr}
                  onChange={(e) => setDiscountTotalStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tip-total" className={LABEL_CLASS}>
                  Tip Total
                </label>
                <input
                  id="order-tip-total"
                  type="number"
                  min="0"
                  step="0.01"
                  value={tipTotalStr}
                  onChange={(e) => setTipTotalStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-paid-total" className={LABEL_CLASS}>
                  Paid Total
                </label>
                <input
                  id="order-paid-total"
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidTotalStr}
                  onChange={(e) => setPaidTotalStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Live Computed Totals Strip */}
            <div
              data-testid="order-form-financial-preview"
              className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Calculated Total
                </p>
                <p
                  data-testid="order-form-computed-total"
                  className="text-lg font-black text-[#1d1c17] tabular-nums mt-0.5"
                >
                  {formatCurrency(financials.total, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  Subtotal + Tax + Tip − Discount
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Paid Total
                </p>
                <p className="text-lg font-bold text-green-700 tabular-nums mt-0.5">
                  {formatCurrency(financials.paidTotal, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  {financials.isPaid ? 'Fully settled' : 'Collected tender amount'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Balance Due
                </p>
                <p
                  data-testid="order-form-computed-balance"
                  className={`text-lg font-black tabular-nums mt-0.5 ${
                    financials.balanceDue > 0 ? 'text-[#ae001a]' : 'text-green-700'
                  }`}
                >
                  {formatCurrency(financials.balanceDue, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  {financials.balanceDue > 0 ? 'Remaining to collect' : 'Zero balance'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="order-notes" className={LABEL_CLASS}>
                Order Notes (Optional)
              </label>
              <textarea
                id="order-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen pacing instructions, guest preferences, or internal cashier notes..."
                disabled={submitting}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#e8e2d8] shrink-0 space-y-3">
          {(validationError || error) && (
            <ModalFormError message={validationError ?? error ?? ''} />
          )}
          <ModalFormFooter
            onCancel={onCancel}
            submitLabel={isEdit ? 'Save Order Changes' : 'Create Order'}
            isSubmitting={submitting}
            submitDisabled={!moneyValid}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default OrderFormModal;

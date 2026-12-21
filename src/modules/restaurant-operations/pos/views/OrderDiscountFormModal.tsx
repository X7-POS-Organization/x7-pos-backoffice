import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency, roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  computeOrderDiscountAmount,
  recalculateOrderAfterDiscount,
  sumOrderDiscounts,
  validateOrderDiscount,
} from '@/modules/restaurant-operations/pos/lib/order-discounts-format';
import type {
  CreateOrderDiscountPayload,
  OrderDiscountCatalogOptions,
  OrderDiscountType,
  PosOrderDiscount,
  UpdateOrderDiscountPayload,
} from '@/modules/restaurant-operations/pos/types/order-discounts';

export interface OrderDiscountFormModalProps {
  record: PosOrderDiscount | null;
  catalog: OrderDiscountCatalogOptions;
  existingDiscounts: PosOrderDiscount[];
  defaultOrderId?: number;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateOrderDiscountPayload) => void;
  onSubmitUpdate: (id: number, payload: UpdateOrderDiscountPayload) => void;
}

function parseNumber(raw: string): number {
  if (raw.trim() === '') return NaN;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export const OrderDiscountFormModal: React.FC<OrderDiscountFormModalProps> = ({
  record,
  catalog,
  existingDiscounts,
  defaultOrderId,
  currency = 'USD',
  submitting,
  error,
  onCancel,
  onSubmitCreate,
  onSubmitUpdate,
}) => {
  const isEdit = record !== null;

  const [orderId, setOrderId] = useState<string>(
    record?.orderId
      ? String(record.orderId)
      : defaultOrderId
      ? String(defaultOrderId)
      : catalog.orders[0]
      ? String(catalog.orders[0].id)
      : '',
  );
  const [name, setName] = useState<string>(record?.name ?? '');
  const [discountType, setDiscountType] = useState<OrderDiscountType>(
    record?.discountType ?? 'percentage',
  );
  const [promoValueMode, setPromoValueMode] = useState<'percentage' | 'fixed'>('fixed');
  const [promoCode, setPromoCode] = useState<string>(record?.promoCode ?? '');
  const [selectedPromoPresetId, setSelectedPromoPresetId] = useState<string>('');
  const [valueStr, setValueStr] = useState<string>(
    record ? String(record.value) : '10',
  );
  const [reason, setReason] = useState<string>(record?.reason ?? '');
  const [submitValidationError, setSubmitValidationError] = useState<string | null>(null);

  const selectedOrder = useMemo(
    () => catalog.orders.find((o) => String(o.id) === orderId) ?? record?.order ?? null,
    [catalog.orders, orderId, record],
  );

  const valueNum = parseNumber(valueStr);

  const computedAmount = useMemo(() => {
    if (!selectedOrder || Number.isNaN(valueNum) || valueNum <= 0) return 0;
    return computeOrderDiscountAmount({
      subtotal: selectedOrder.subtotal,
      discountType,
      value: valueNum,
      promoValueMode,
    });
  }, [selectedOrder, discountType, valueNum, promoValueMode]);

  const existingOtherDiscounts = useMemo(() => {
    if (!selectedOrder) return 0;
    return sumOrderDiscounts(existingDiscounts, selectedOrder.id, record?.id);
  }, [existingDiscounts, selectedOrder, record]);

  const validation = useMemo(() => {
    if (!selectedOrder) {
      return { valid: false, error: 'Please select a parent order.' };
    }
    return validateOrderDiscount({
      subtotal: selectedOrder.subtotal,
      existingOtherDiscounts,
      discountType,
      value: valueNum,
      amount: computedAmount,
      promoCode,
      promoValueMode,
    });
  }, [
    selectedOrder,
    existingOtherDiscounts,
    discountType,
    valueNum,
    computedAmount,
    promoCode,
    promoValueMode,
  ]);

  const projectedOrder = useMemo(() => {
    if (!selectedOrder) return null;
    const nextTotalDiscount = roundMoney(existingOtherDiscounts + computedAmount);
    return recalculateOrderAfterDiscount(selectedOrder, nextTotalDiscount);
  }, [selectedOrder, existingOtherDiscounts, computedAmount]);

  const handleApplyPromoPreset = (presetId: string) => {
    setSelectedPromoPresetId(presetId);
    const coupon = catalog.promoCodes.find((c) => String(c.id) === presetId);
    if (!coupon) return;
    setDiscountType('promo_code');
    setPromoCode(coupon.code);
    setName(coupon.name);
    setPromoValueMode(coupon.discountType);
    setValueStr(String(coupon.value));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitValidationError(null);

    const resolvedOrderId = Number(orderId);
    if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
      setSubmitValidationError('Please select a parent order.');
      return;
    }

    if (!validation.valid) {
      setSubmitValidationError(validation.error);
      return;
    }

    const cleanPromo = discountType === 'promo_code' ? promoCode.trim().toUpperCase() : null;
    const cleanName =
      name.trim() ||
      (cleanPromo
        ? `Promo ${cleanPromo}`
        : discountType === 'percentage'
        ? `${roundMoney(valueNum)}% Order Discount`
        : `${formatCurrency(computedAmount, currency)} Order Reduction`);

    if (isEdit && record) {
      const payload: UpdateOrderDiscountPayload = {
        orderId: resolvedOrderId,
        name: cleanName,
        discountType,
        value: roundMoney(valueNum),
        amount: computedAmount,
        promoCode: cleanPromo,
        reason: reason.trim() || null,
      };
      onSubmitUpdate(record.id, payload);
    } else {
      const payload: CreateOrderDiscountPayload = {
        orderId: resolvedOrderId,
        name: cleanName,
        discountType,
        value: roundMoney(valueNum),
        amount: computedAmount,
        ...(cleanPromo ? { promoCode: cleanPromo } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      };
      onSubmitCreate(payload);
    }
  };

  const activeValueMode = discountType === 'promo_code' ? promoValueMode : discountType;

  return (
    <AppModal
      title={isEdit ? `Edit Order Discount #${record.id}` : 'Apply Discount to Order'}
      subtitle="POINT OF SALE · ORDER DISCOUNTS & PROMOTIONS"
      onClose={onCancel}
      closeDisabled={submitting}
      size="2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isEdit ? 'Edit order discount form' : 'Apply order discount form'}
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-left">
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                sell
              </span>
              Order Binding &amp; Discount Configuration
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="discount-order-id" className={LABEL_CLASS}>
                  Parent Order *
                </label>
                <select
                  id="discount-order-id"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select order…</option>
                  {catalog.orders.map((o) => (
                    <option key={o.id} value={String(o.id)}>
                      Order #{o.orderNumber} (ID {o.id}) · Sub {formatCurrency(o.subtotal, currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="discount-type" className={LABEL_CLASS}>
                  Discount Type *
                </label>
                <select
                  id="discount-type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as OrderDiscountType)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount ({currency})</option>
                  <option value="promo_code">Promotional Code</option>
                </select>
              </div>
            </div>

            {discountType === 'promo_code' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#f8f3eb]/80 p-3.5 rounded-lg border border-[#e8e2d8]">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="discount-promo-code" className={LABEL_CLASS}>
                    Promo Code *
                  </label>
                  <input
                    id="discount-promo-code"
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HAPPYHOUR15"
                    disabled={submitting}
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="discount-promo-mode" className={LABEL_CLASS}>
                    Promo Deduction Mode
                  </label>
                  <select
                    id="discount-promo-mode"
                    value={promoValueMode}
                    onChange={(e) =>
                      setPromoValueMode(e.target.value as 'percentage' | 'fixed')
                    }
                    disabled={submitting}
                    className={INPUT_CLASS}
                  >
                    <option value="fixed">Fixed ({currency})</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="discount-promo-preset" className={LABEL_CLASS}>
                    Catalog Coupon Preset
                  </label>
                  <select
                    id="discount-promo-preset"
                    value={selectedPromoPresetId}
                    onChange={(e) => handleApplyPromoPreset(e.target.value)}
                    disabled={submitting || catalog.promoCodes.length === 0}
                    className={INPUT_CLASS}
                  >
                    <option value="">
                      {catalog.promoCodes.length > 0
                        ? 'Select coupon…'
                        : 'Manual code entry'}
                    </option>
                    {catalog.promoCodes.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.code} ({c.discountType === 'percentage' ? `${c.value}%` : formatCurrency(c.value, currency)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="discount-name" className={LABEL_CLASS}>
                  Discount Name / Label
                </label>
                <input
                  id="discount-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Happy Hour Special, VIP Comp"
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="discount-value" className={LABEL_CLASS}>
                  {activeValueMode === 'percentage'
                    ? 'Percentage Value (0 – 100%) *'
                    : `Fixed Deduction (${currency}) *`}
                </label>
                <input
                  id="discount-value"
                  type="number"
                  min="0.01"
                  max={activeValueMode === 'percentage' ? '100' : undefined}
                  step="0.01"
                  value={valueStr}
                  onChange={(e) => setValueStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="discount-reason" className={LABEL_CLASS}>
                Reason / Authorization Note (Optional)
              </label>
              <input
                id="discount-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Manager approval note, loyalty reward, or service recovery reason..."
                disabled={submitting}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Live Order Total Recalculation Preview */}
          {selectedOrder && projectedOrder && (
            <div
              data-testid="discount-recalculation-preview"
              className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Order Subtotal Cap
                </p>
                <p className="text-lg font-bold text-[#1d1c17] tabular-nums mt-0.5">
                  {formatCurrency(selectedOrder.subtotal, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  Max allowed discount on #{selectedOrder.orderNumber}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Updated discount_total
                </p>
                <p
                  data-testid="discount-preview-amount"
                  className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5"
                >
                  −{formatCurrency(projectedOrder.discountTotal, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  This entry: −{formatCurrency(computedAmount, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Recalculated Order Total
                </p>
                <p
                  data-testid="discount-preview-net-total"
                  className="text-lg font-black text-[#ae001a] tabular-nums mt-0.5"
                >
                  {formatCurrency(projectedOrder.total, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  Balance due: {formatCurrency(projectedOrder.balanceDue, currency)}
                </p>
              </div>
            </div>
          )}

          {(!validation.valid && valueStr.trim() !== '') && (
            <ModalFormError message={validation.error ?? ''} />
          )}
          {(submitValidationError || error) && validation.valid && (
            <ModalFormError message={submitValidationError ?? error ?? ''} />
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#e8e2d8] shrink-0">
          <ModalFormFooter
            onCancel={onCancel}
            submitLabel={isEdit ? 'Save Discount Changes' : 'Apply Discount'}
            isSubmitting={submitting}
            submitDisabled={!validation.valid}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default OrderDiscountFormModal;

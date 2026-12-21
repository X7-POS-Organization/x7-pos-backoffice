import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency, roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  computeOrderTaxAmount,
  formatTaxRate,
  roundRate,
} from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import type {
  CreateOrderTaxPayload,
  OrderTaxCatalogOptions,
  OrderTaxRateType,
  PosOrderTax,
  UpdateOrderTaxPayload,
} from '@/modules/restaurant-operations/pos/types/order-taxes';

export interface OrderTaxFormModalProps {
  record: PosOrderTax | null;
  catalog: OrderTaxCatalogOptions;
  defaultOrderId?: number;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateOrderTaxPayload) => void;
  onSubmitUpdate: (id: number, payload: UpdateOrderTaxPayload) => void;
}

function parseNonNegative(raw: string): number {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export const OrderTaxFormModal: React.FC<OrderTaxFormModalProps> = ({
  record,
  catalog,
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
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [name, setName] = useState<string>(record?.name ?? '');
  const [rateType, setRateType] = useState<OrderTaxRateType>(record?.rateType ?? 'percentage');
  const [rateStr, setRateStr] = useState<string>(
    record ? String(record.rate) : '0.0800',
  );
  const [manualAmountOverride, setManualAmountOverride] = useState<boolean>(isEdit);
  const [amountStr, setAmountStr] = useState<string>(
    record ? record.amount.toFixed(2) : '0.00',
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedOrder = useMemo(
    () => catalog.orders.find((o) => String(o.id) === orderId) ?? record?.order ?? null,
    [catalog.orders, orderId, record],
  );

  const rateNum = parseNonNegative(rateStr);
  const rateValid = !Number.isNaN(rateNum) && rateNum >= 0;

  const autoComputedAmount = useMemo(() => {
    if (!rateValid) return 0;
    return computeOrderTaxAmount(selectedOrder?.subtotal ?? 0, rateNum, rateType);
  }, [selectedOrder, rateNum, rateType, rateValid]);

  const effectiveAmountNum = manualAmountOverride
    ? parseNonNegative(amountStr)
    : autoComputedAmount;
  const amountValid = !Number.isNaN(effectiveAmountNum) && effectiveAmountNum >= 0;

  const handleApplyPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const rule = catalog.taxRules.find((r) => String(r.id) === presetId);
    if (!rule) return;
    setName(rule.name);
    const nextType: OrderTaxRateType = rule.taxType === 'fixed' ? 'fixed' : 'percentage';
    setRateType(nextType);
    setRateStr(rule.rate.toFixed(4));
    setManualAmountOverride(false);
  };

  const handleOrderChange = (nextOrderId: string) => {
    setOrderId(nextOrderId);
    if (!isEdit) {
      setManualAmountOverride(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const resolvedOrderId = Number(orderId);
    if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
      setValidationError('Please select a parent order.');
      return;
    }

    const cleanName = name.trim();
    if (!cleanName) {
      setValidationError('Tax name is required (e.g. Sales Tax, VAT, City Tax).');
      return;
    }

    if (!rateValid || !amountValid) {
      setValidationError('Rate and monetary amount must be valid non-negative decimal numbers.');
      return;
    }

    const cleanRate = roundRate(rateNum);
    const cleanAmount = roundMoney(effectiveAmountNum);

    if (isEdit && record) {
      const payload: UpdateOrderTaxPayload = {
        orderId: resolvedOrderId,
        name: cleanName,
        rate: cleanRate,
        rateType,
        amount: cleanAmount,
      };
      onSubmitUpdate(record.id, payload);
    } else {
      const payload: CreateOrderTaxPayload = {
        orderId: resolvedOrderId,
        name: cleanName,
        rate: cleanRate,
        rateType,
        amount: cleanAmount,
      };
      onSubmitCreate(payload);
    }
  };

  return (
    <AppModal
      title={isEdit ? `Edit Order Tax #${record.id}` : 'Apply Tax to Order'}
      subtitle="POINT OF SALE · ORDER TAXES & FISCAL RULES"
      onClose={onCancel}
      closeDisabled={submitting}
      size="2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isEdit ? 'Edit order tax form' : 'Apply order tax form'}
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-left">
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                percent
              </span>
              Parent Order Binding &amp; Fiscal Rule
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-order-id" className={LABEL_CLASS}>
                  Parent Order *
                </label>
                <select
                  id="order-tax-order-id"
                  value={orderId}
                  onChange={(e) => handleOrderChange(e.target.value)}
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
                <p className="text-[11px] text-[#5f5e5e]">
                  Bound via <code className="font-mono">order_id</code> with ON DELETE CASCADE.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-preset" className={LABEL_CLASS}>
                  Merchant Tax Rule Preset (Optional)
                </label>
                <select
                  id="order-tax-preset"
                  value={selectedPresetId}
                  onChange={(e) => handleApplyPreset(e.target.value)}
                  disabled={submitting || catalog.taxRules.length === 0}
                  className={INPUT_CLASS}
                >
                  <option value="">
                    {catalog.taxRules.length > 0
                      ? 'Choose a configured fiscal rule…'
                      : 'No merchant tax rule presets loaded'}
                  </option>
                  {catalog.taxRules.map((rule) => (
                    <option key={rule.id} value={String(rule.id)}>
                      {rule.name} (
                      {formatTaxRate(
                        rule.rate,
                        rule.taxType === 'fixed' ? 'fixed' : 'percentage',
                        currency,
                      )}
                      )
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5 md:col-span-1">
                <label htmlFor="order-tax-name" className={LABEL_CLASS}>
                  Tax Name *
                </label>
                <input
                  id="order-tax-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sales Tax, City Tax, VAT"
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-rate-type" className={LABEL_CLASS}>
                  Rate Type *
                </label>
                <select
                  id="order-tax-rate-type"
                  value={rateType}
                  onChange={(e) => {
                    setRateType(e.target.value as OrderTaxRateType);
                    setManualAmountOverride(false);
                  }}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="percentage">Fractional / Percentage</option>
                  <option value="fixed">Fixed Amount</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-rate" className={LABEL_CLASS}>
                  Tax Rate {rateType === 'fixed' ? `(${currency})` : '(Decimal / %)'} *
                </label>
                <input
                  id="order-tax-rate"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={rateStr}
                  onChange={(e) => {
                    setRateStr(e.target.value);
                    setManualAmountOverride(false);
                  }}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
                <span className="text-[11px] text-[#5f5e5e]">
                  {rateType === 'percentage'
                    ? 'Enter fractional (e.g. 0.0825) or percentage (8.25).'
                    : 'Fixed monetary surcharge per order.'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-tax-amount" className={LABEL_CLASS}>
                  Calculated Tax Amount ({currency}) *
                </label>
                <input
                  id="order-tax-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    manualAmountOverride ? amountStr : autoComputedAmount.toFixed(2)
                  }
                  onChange={(e) => {
                    setManualAmountOverride(true);
                    setAmountStr(e.target.value);
                  }}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex items-center gap-2 pb-2">
                <input
                  id="order-tax-auto-calc"
                  type="checkbox"
                  checked={!manualAmountOverride}
                  onChange={(e) => {
                    const useAuto = e.target.checked;
                    setManualAmountOverride(!useAuto);
                    if (!useAuto) {
                      setAmountStr(autoComputedAmount.toFixed(2));
                    }
                  }}
                  disabled={submitting}
                  className="accent-[#ae001a] w-4 h-4 cursor-pointer"
                />
                <label htmlFor="order-tax-auto-calc" className="text-xs text-[#5f5e5e] cursor-pointer">
                  Auto-compute from parent order subtotal ({formatCurrency(selectedOrder?.subtotal ?? 0, currency)})
                </label>
              </div>
            </div>
          </div>

          {/* Fiscal Precision Preview */}
          <div
            data-testid="order-tax-precision-preview"
            className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                Taxable Order Base
              </p>
              <p className="text-lg font-bold text-[#1d1c17] tabular-nums mt-0.5">
                {formatCurrency(selectedOrder?.subtotal ?? 0, currency)}
              </p>
              <p className="text-[10.5px] text-[#5f5e5e]">
                {selectedOrder ? `Order #${selectedOrder.orderNumber}` : 'Select parent order'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                Effective Rate
              </p>
              <p
                data-testid="order-tax-preview-rate"
                className="text-lg font-bold text-blue-700 tabular-nums mt-0.5"
              >
                {rateValid ? formatTaxRate(rateNum, rateType, currency) : '—'}
              </p>
              <p className="text-[10.5px] text-[#5f5e5e] font-mono">
                Stored: {rateValid ? roundRate(rateNum).toFixed(4) : '0.0000'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                Tax Contribution
              </p>
              <p
                data-testid="order-tax-preview-amount"
                className="text-lg font-black text-[#ae001a] tabular-nums mt-0.5"
              >
                {amountValid ? formatCurrency(effectiveAmountNum, currency) : '—'}
              </p>
              <p className="text-[10.5px] text-[#5f5e5e]">2-decimal fiscal precision</p>
            </div>
          </div>

          {(validationError || error) && (
            <ModalFormError message={validationError ?? error ?? ''} />
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#e8e2d8] shrink-0">
          <ModalFormFooter
            onCancel={onCancel}
            submitLabel={isEdit ? 'Save Tax Entry' : 'Apply Tax'}
            isSubmitting={submitting}
            submitDisabled={!rateValid || !amountValid}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default OrderTaxFormModal;

import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency, roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import { computeItemTotalWithModifiers } from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import type {
  CreateOrderItemModifierPayload,
  OrderItemModifierCatalogOptions,
  PosOrderItemModifier,
  UpdateOrderItemModifierPayload,
} from '@/modules/restaurant-operations/pos/types/order-item-modifiers';

export interface OrderItemModifierFormModalProps {
  record: PosOrderItemModifier | null;
  catalog: OrderItemModifierCatalogOptions;
  existingAttachments: PosOrderItemModifier[];
  defaultOrderItemId?: number;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateOrderItemModifierPayload) => void;
  onSubmitUpdate: (id: number, payload: UpdateOrderItemModifierPayload) => void;
}

function parseNonNegativeMoney(raw: string): number {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export const OrderItemModifierFormModal: React.FC<OrderItemModifierFormModalProps> = ({
  record,
  catalog,
  existingAttachments,
  defaultOrderItemId,
  currency = 'USD',
  submitting,
  error,
  onCancel,
  onSubmitCreate,
  onSubmitUpdate,
}) => {
  const isEdit = record !== null;

  const initialOrderItemId = record?.orderItemId
    ? String(record.orderItemId)
    : defaultOrderItemId
    ? String(defaultOrderItemId)
    : catalog.orderItems[0]
    ? String(catalog.orderItems[0].id)
    : '';

  const [orderItemId, setOrderItemId] = useState<string>(initialOrderItemId);
  const [modifierId, setModifierId] = useState<string>(
    record?.modifierId ? String(record.modifierId) : '',
  );
  const [priceStr, setPriceStr] = useState<string>(
    record ? record.price.toFixed(2) : '0.00',
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedOrderItem = useMemo(
    () => catalog.orderItems.find((oi) => String(oi.id) === orderItemId) ?? record?.orderItem ?? null,
    [catalog.orderItems, orderItemId, record],
  );

  // Show modifiers scoped to the selected order item's product plus global modifiers (productId === null)
  const compatibleModifiers = useMemo(() => {
    if (!selectedOrderItem || selectedOrderItem.productId <= 0) return catalog.modifiers;
    const filtered = catalog.modifiers.filter(
      (m) => m.productId === null || m.productId === selectedOrderItem.productId,
    );
    return filtered.length > 0 ? filtered : catalog.modifiers;
  }, [catalog.modifiers, selectedOrderItem]);

  const selectedModifier = useMemo(
    () => catalog.modifiers.find((m) => String(m.id) === modifierId) ?? record?.modifier ?? null,
    [catalog.modifiers, modifierId, record],
  );

  const handleModifierChange = (nextModifierId: string) => {
    setModifierId(nextModifierId);
    const matched = catalog.modifiers.find((m) => String(m.id) === nextModifierId);
    if (matched) {
      setPriceStr(matched.priceDelta.toFixed(2));
    }
  };

  const priceNum = parseNonNegativeMoney(priceStr);
  const priceValid = !Number.isNaN(priceNum) && priceNum >= 0;

  // Compute projected overall item total including existing sibling modifiers + this modifier's price
  const projectedCalc = useMemo(() => {
    if (!selectedOrderItem) return null;
    const effectivePrice = priceValid ? roundMoney(priceNum) : 0;
    const simulatedList: PosOrderItemModifier[] = [
      ...existingAttachments.filter((a) => (isEdit && record ? a.id !== record.id : true)),
      {
        id: record?.id ?? -1,
        orderItemId: selectedOrderItem.id,
        modifierId: Number(modifierId) || 0,
        price: effectivePrice,
        orderItem: selectedOrderItem,
        modifier: selectedModifier,
      },
    ];
    return computeItemTotalWithModifiers(selectedOrderItem, simulatedList);
  }, [
    selectedOrderItem,
    existingAttachments,
    isEdit,
    record,
    modifierId,
    priceNum,
    priceValid,
    selectedModifier,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const resolvedOrderItemId = Number(orderItemId);
    if (!Number.isInteger(resolvedOrderItemId) || resolvedOrderItemId <= 0) {
      setValidationError('Please select a parent order item.');
      return;
    }

    const resolvedModifierId = Number(modifierId);
    if (!Number.isInteger(resolvedModifierId) || resolvedModifierId <= 0) {
      setValidationError('Please select a modifier option to attach.');
      return;
    }

    if (!priceValid) {
      setValidationError('Price surcharge must be a valid non-negative number.');
      return;
    }

    const cleanPrice = roundMoney(priceNum);

    if (isEdit && record) {
      const payload: UpdateOrderItemModifierPayload = {
        orderItemId: resolvedOrderItemId,
        modifierId: resolvedModifierId,
        price: cleanPrice,
      };
      onSubmitUpdate(record.id, payload);
    } else {
      const payload: CreateOrderItemModifierPayload = {
        orderItemId: resolvedOrderItemId,
        modifierId: resolvedModifierId,
        price: cleanPrice,
      };
      onSubmitCreate(payload);
    }
  };

  return (
    <AppModal
      title={isEdit ? `Edit Item Modifier #${record.id}` : 'Attach Modifier to Order Item'}
      subtitle="POINT OF SALE · ORDER ITEM MODIFIERS"
      onClose={onCancel}
      closeDisabled={submitting}
      size="2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isEdit ? 'Edit order item modifier form' : 'Attach order item modifier form'}
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-left">
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                tune
              </span>
              Relational Binding (OrderItem &amp; Modifier)
            </h3>

            <div className="grid grid-cols-1 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="oim-order-item-id" className={LABEL_CLASS}>
                  Parent Order Item *
                </label>
                <select
                  id="oim-order-item-id"
                  value={orderItemId}
                  onChange={(e) => setOrderItemId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select order item…</option>
                  {catalog.orderItems.map((oi) => (
                    <option key={oi.id} value={String(oi.id)}>
                      Item #{oi.id} · {oi.productName}
                      {oi.variantName ? ` (${oi.variantName})` : ''} · {oi.quantity}×{' '}
                      {formatCurrency(oi.unitPrice, currency)}
                      {oi.orderNumber ? ` · Order #${oi.orderNumber}` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#5f5e5e]">
                  Bound with ON DELETE CASCADE — deleting the parent order item automatically removes
                  this modifier record.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="oim-modifier-id" className={LABEL_CLASS}>
                    Modifier Option *
                  </label>
                  <select
                    id="oim-modifier-id"
                    value={modifierId}
                    onChange={(e) => handleModifierChange(e.target.value)}
                    disabled={submitting}
                    className={INPUT_CLASS}
                  >
                    <option value="">Select modifier…</option>
                    {compatibleModifiers.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.name} (+{formatCurrency(m.priceDelta, currency)})
                        {m.productName ? ` · ${m.productName}` : ' · Global'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="oim-price" className={LABEL_CLASS}>
                    Price Surcharge ({currency}) *
                  </label>
                  <input
                    id="oim-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={priceStr}
                    onChange={(e) => setPriceStr(e.target.value)}
                    disabled={submitting}
                    className={INPUT_CLASS}
                  />
                  {selectedModifier && (
                    <span className="text-[11px] text-[#5f5e5e]">
                      Catalog default delta: +{formatCurrency(selectedModifier.priceDelta, currency)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Live Price Surcharge Impact Preview */}
          {projectedCalc && (
            <div
              data-testid="oim-surcharge-preview"
              className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Item Base Total
                </p>
                <p className="text-lg font-bold text-[#1d1c17] tabular-nums mt-0.5">
                  {formatCurrency(projectedCalc.baseTotalPrice, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  Qty: {projectedCalc.quantity} · Before modifiers
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Total Modifier Surcharges
                </p>
                <p
                  data-testid="oim-preview-surcharge"
                  className="text-lg font-bold text-purple-700 tabular-nums mt-0.5"
                >
                  +{formatCurrency(projectedCalc.totalModifierSurcharge, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  +{formatCurrency(projectedCalc.unitModifierSurcharge, currency)} / unit (
                  {projectedCalc.modifierCount}{' '}
                  {projectedCalc.modifierCount === 1 ? 'modifier' : 'modifiers'})
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Overall Item Total
                </p>
                <p
                  data-testid="oim-preview-overall-total"
                  className="text-lg font-black text-[#ae001a] tabular-nums mt-0.5"
                >
                  {formatCurrency(projectedCalc.overallItemTotal, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">Base + Modifier Surcharges</p>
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
            submitLabel={isEdit ? 'Save Modifier Changes' : 'Attach Modifier'}
            isSubmitting={submitting}
            submitDisabled={!priceValid}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default OrderItemModifierFormModal;

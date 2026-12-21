import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { INPUT_CLASS, LABEL_CLASS } from '@/modules/restaurant-operations/pos/lib/payment-format';
import { formatCurrency } from '@/modules/restaurant-operations/pos/lib/orders-format';
import {
  computeOrderItemTotals,
  KITCHEN_STATUS_FILTER_OPTIONS,
} from '@/modules/restaurant-operations/pos/lib/order-items-format';
import type {
  CreateOrderItemPayload,
  OrderItemCatalogOptions,
  OrderItemKitchenStatus,
  PosOrderItem,
  UpdateOrderItemPayload,
} from '@/modules/restaurant-operations/pos/types/order-items';

export interface OrderItemFormModalProps {
  item: PosOrderItem | null;
  catalog: OrderItemCatalogOptions;
  defaultOrderId?: number;
  currency?: string;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateOrderItemPayload) => void;
  onSubmitUpdate: (id: number, payload: UpdateOrderItemPayload) => void;
}

const EDITABLE_KITCHEN_STATUSES = KITCHEN_STATUS_FILTER_OPTIONS.filter(
  (opt): opt is { value: OrderItemKitchenStatus; label: string } => opt.value !== '',
);

function parseNumber(raw: string): number {
  if (raw.trim() === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export const OrderItemFormModal: React.FC<OrderItemFormModalProps> = ({
  item,
  catalog,
  defaultOrderId,
  currency = 'USD',
  submitting,
  error,
  onCancel,
  onSubmitCreate,
  onSubmitUpdate,
}) => {
  const isEdit = item !== null;

  const initialProductId = item?.productId
    ? String(item.productId)
    : catalog.products[0]
    ? String(catalog.products[0].id)
    : '';

  const initialPrice = item
    ? item.price.toFixed(2)
    : catalog.products[0]
    ? catalog.products[0].basePrice.toFixed(2)
    : '0.00';

  const [orderId, setOrderId] = useState<string>(
    item?.orderId
      ? String(item.orderId)
      : defaultOrderId
      ? String(defaultOrderId)
      : catalog.orders[0]
      ? String(catalog.orders[0].id)
      : '',
  );
  const [productId, setProductId] = useState<string>(initialProductId);
  const [variantId, setVariantId] = useState<string>(
    item?.variantId ? String(item.variantId) : '',
  );
  const [quantityStr, setQuantityStr] = useState<string>(String(item?.quantity ?? 1));
  const [priceStr, setPriceStr] = useState<string>(initialPrice);
  const [discountStr, setDiscountStr] = useState<string>((item?.discount ?? 0).toFixed(2));
  const [taxStr, setTaxStr] = useState<string>((item?.tax ?? 0).toFixed(2));
  const [kitchenStatus, setKitchenStatus] = useState<OrderItemKitchenStatus>(
    item?.kitchenStatus ?? 'pending',
  );
  const [notes, setNotes] = useState<string>(item?.notes ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const productVariants = useMemo(() => {
    const pid = Number(productId);
    if (!Number.isInteger(pid) || pid <= 0) return [];
    return catalog.variants.filter((v) => v.productId === pid || v.productId === null);
  }, [catalog.variants, productId]);

  const handleProductChange = (nextProductId: string) => {
    setProductId(nextProductId);
    setVariantId('');
    const matched = catalog.products.find((p) => String(p.id) === nextProductId);
    if (matched) {
      setPriceStr(matched.basePrice.toFixed(2));
    }
  };

  const handleVariantChange = (nextVariantId: string) => {
    setVariantId(nextVariantId);
    if (!nextVariantId) {
      const matchedProduct = catalog.products.find((p) => String(p.id) === productId);
      if (matchedProduct) setPriceStr(matchedProduct.basePrice.toFixed(2));
      return;
    }
    const matchedVariant = catalog.variants.find((v) => String(v.id) === nextVariantId);
    if (matchedVariant && matchedVariant.price > 0) {
      setPriceStr(matchedVariant.price.toFixed(2));
    }
  };

  const qtyNum = parseNumber(quantityStr);
  const priceNum = parseNumber(priceStr);
  const discountNum = parseNumber(discountStr);
  const taxNum = parseNumber(taxStr);

  const numbersValid =
    Number.isInteger(qtyNum) &&
    qtyNum >= 1 &&
    !Number.isNaN(priceNum) &&
    priceNum >= 0 &&
    !Number.isNaN(discountNum) &&
    discountNum >= 0 &&
    !Number.isNaN(taxNum) &&
    taxNum >= 0;

  const computed = useMemo(
    () =>
      computeOrderItemTotals({
        quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
        price: Number.isFinite(priceNum) ? priceNum : 0,
        discount: Number.isFinite(discountNum) ? discountNum : 0,
        tax: Number.isFinite(taxNum) ? taxNum : 0,
      }),
    [qtyNum, priceNum, discountNum, taxNum],
  );

  const discountExceedsSubtotal =
    !Number.isNaN(discountNum) && discountNum > computed.lineSubtotal + 0.001;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const resolvedOrderId = Number(orderId);
    if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
      setValidationError('Please select a parent order.');
      return;
    }

    const resolvedProductId = Number(productId);
    if (!Number.isInteger(resolvedProductId) || resolvedProductId <= 0) {
      setValidationError('Please select a product.');
      return;
    }

    if (!numbersValid) {
      setValidationError('Quantity must be an integer ≥ 1 and all monetary values must be ≥ 0.');
      return;
    }

    if (discountExceedsSubtotal) {
      setValidationError('Line discount cannot exceed the line subtotal (quantity × unit price).');
      return;
    }

    const resolvedVariantId = variantId.trim() !== '' ? Number(variantId) : null;

    if (isEdit && item) {
      const payload: UpdateOrderItemPayload = {
        orderId: resolvedOrderId,
        productId: resolvedProductId,
        variantId: resolvedVariantId,
        quantity: computed.quantity,
        price: computed.price,
        discount: computed.discount,
        totalPrice: computed.totalPrice,
        tax: computed.tax,
        kitchenStatus,
        notes: notes.trim() || null,
      };
      onSubmitUpdate(item.id, payload);
    } else {
      const payload: CreateOrderItemPayload = {
        orderId: resolvedOrderId,
        productId: resolvedProductId,
        variantId: resolvedVariantId,
        quantity: computed.quantity,
        price: computed.price,
        discount: computed.discount,
        totalPrice: computed.totalPrice,
        tax: computed.tax,
        kitchenStatus,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
      onSubmitCreate(payload);
    }
  };

  return (
    <AppModal
      title={isEdit ? `Edit Line Item #${item.id}` : 'Add Order Line Item'}
      subtitle="POINT OF SALE · ORDER LINE ITEMS"
      onClose={onCancel}
      closeDisabled={submitting}
      size="2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0"
        aria-label={isEdit ? 'Edit order item form' : 'Add order item form'}
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-left">
          {/* Section 1: Relational Bindings (Order, Product, Variant) */}
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                restaurant_menu
              </span>
              Order, Product &amp; Variant Binding
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-order-id" className={LABEL_CLASS}>
                  Order *
                </label>
                <select
                  id="order-item-order-id"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select order…</option>
                  {catalog.orders.map((o) => (
                    <option key={o.id} value={String(o.id)}>
                      #{o.orderNumber} (ID {o.id})
                      {o.tableNumber ? ` · Table ${o.tableNumber}` : ''}
                      {o.type ? ` · ${o.type.replace('_', ' ')}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-kitchen-status" className={LABEL_CLASS}>
                  Kitchen Prep Status *
                </label>
                <select
                  id="order-item-kitchen-status"
                  value={kitchenStatus}
                  onChange={(e) => setKitchenStatus(e.target.value as OrderItemKitchenStatus)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  {EDITABLE_KITCHEN_STATUSES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-product-id" className={LABEL_CLASS}>
                  Product *
                </label>
                <select
                  id="order-item-product-id"
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                >
                  <option value="">Select product…</option>
                  {catalog.products.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name} ({formatCurrency(p.basePrice, currency)})
                      {p.sku ? ` · ${p.sku}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-variant-id" className={LABEL_CLASS}>
                  Variant (Optional)
                </label>
                <select
                  id="order-item-variant-id"
                  value={variantId}
                  onChange={(e) => handleVariantChange(e.target.value)}
                  disabled={submitting || !productId}
                  className={INPUT_CLASS}
                >
                  <option value="">Standard / No Variant</option>
                  {productVariants.map((v) => (
                    <option key={v.id} value={String(v.id)}>
                      {v.name} ({formatCurrency(v.price, currency)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Quantity, Price, Discount & Tax */}
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#1d1c17] border-b border-[#e8e2d8] pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#ae001a]" aria-hidden="true">
                calculate
              </span>
              Pricing &amp; Line Calculation
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-quantity" className={LABEL_CLASS}>
                  Quantity *
                </label>
                <input
                  id="order-item-quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={quantityStr}
                  onChange={(e) => setQuantityStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-price" className={LABEL_CLASS}>
                  Unit Price *
                </label>
                <input
                  id="order-item-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-discount" className={LABEL_CLASS}>
                  Line Discount
                </label>
                <input
                  id="order-item-discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountStr}
                  onChange={(e) => setDiscountStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="order-item-tax" className={LABEL_CLASS}>
                  Tax Amount
                </label>
                <input
                  id="order-item-tax"
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxStr}
                  onChange={(e) => setTaxStr(e.target.value)}
                  disabled={submitting}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Live Calculation Preview: total_price = (quantity * price) - discount */}
            <div
              data-testid="order-item-calculation-preview"
              className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Line Subtotal
                </p>
                <p
                  data-testid="order-item-computed-subtotal"
                  className="text-lg font-bold text-[#1d1c17] tabular-nums mt-0.5"
                >
                  {formatCurrency(computed.lineSubtotal, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  {computed.quantity} × {formatCurrency(computed.price, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Line Discount
                </p>
                <p className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                  −{formatCurrency(computed.discount, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">
                  Tax: {formatCurrency(computed.tax, currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                  Calculated Total Price
                </p>
                <p
                  data-testid="order-item-computed-total"
                  className="text-lg font-black text-[#ae001a] tabular-nums mt-0.5"
                >
                  {formatCurrency(computed.totalPrice, currency)}
                </p>
                <p className="text-[10.5px] text-[#5f5e5e]">(Qty × Price) − Discount</p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="order-item-notes" className={LABEL_CLASS}>
                Kitchen / Preparation Notes (Optional)
              </label>
              <textarea
                id="order-item-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="No onions, medium rare, allergy warning, course pacing..."
                disabled={submitting}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {(validationError || error) && (
            <ModalFormError message={validationError ?? error ?? ''} />
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#e8e2d8] shrink-0">
          <ModalFormFooter
            onCancel={onCancel}
            submitLabel={isEdit ? 'Save Line Item' : 'Add Line Item'}
            isSubmitting={submitting}
            submitDisabled={!numbersValid || discountExceedsSubtotal}
          />
        </div>
      </form>
    </AppModal>
  );
};

export default OrderItemFormModal;

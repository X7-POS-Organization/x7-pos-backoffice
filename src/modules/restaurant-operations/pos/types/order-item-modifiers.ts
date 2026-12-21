// Domain types for Point of Sale Order Item Modifiers (`order_item_modifiers`).
// Relates via Many-to-One to OrderItem (`order_item_id`, ON DELETE CASCADE) and Modifier (`modifier_id`).

export interface OrderItemModifierParentRef {
  id: number;
  orderId: number;
  orderNumber?: string | null;
  productId: number;
  productName: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  /** Parent item base total before modifier surcharges: `(quantity * unitPrice) - discount`. */
  baseTotalPrice: number;
  status?: 'active' | 'deleted';
}

export interface ModifierCatalogRef {
  id: number;
  name: string;
  priceDelta: number;
  isActive: boolean;
  productId: number | null;
  productName?: string | null;
}

export interface PosOrderItemModifier {
  id: number;
  orderItemId: number;
  modifierId: number;
  /** Snapshot surcharge price stored at attachment time (2-decimal precision). */
  price: number;
  orderItem: OrderItemModifierParentRef | null;
  modifier: ModifierCatalogRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Raw payload accepted from `/order-item-modifiers` (supports camelCase and snake_case). */
export interface RawPosOrderItemModifier {
  id: number;
  orderItemId?: number | null;
  order_item_id?: number | null;
  modifierId?: number | null;
  modifier_id?: number | null;
  price?: number | string | null;
  priceDelta?: number | string | null;
  price_delta?: number | string | null;
  orderItem?: {
    id?: number;
    orderId?: number | null;
    order_id?: number | null;
    order?: { id?: number; orderNumber?: string | null; order_number?: string | null } | null;
    productId?: number | null;
    product_id?: number | null;
    product?: { id?: number; name?: string | null } | null;
    variant?: { id?: number; name?: string | null } | null;
    quantity?: number | string | null;
    price?: number | string | null;
    discount?: number | string | null;
    totalPrice?: number | string | null;
    total_price?: number | string | null;
    status?: string | null;
  } | null;
  order_item?: RawPosOrderItemModifier['orderItem'];
  modifier?: {
    id?: number;
    name?: string | null;
    priceDelta?: number | string | null;
    price_delta?: number | string | null;
    isActive?: boolean;
    is_active?: boolean;
    productId?: number | null;
    product_id?: number | null;
    product?: { id?: number; name?: string | null } | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

export interface OrderItemModifierCatalogOptions {
  orderItems: OrderItemModifierParentRef[];
  modifiers: ModifierCatalogRef[];
}

export interface OrderItemModifiersQuery {
  page?: number;
  limit?: number;
  orderItemId?: number;
  modifierId?: number;
}

export interface OrderItemModifiersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderItemModifiersPage {
  data: PosOrderItemModifier[];
  paginationMeta: OrderItemModifiersPaginationMeta;
}

export interface CreateOrderItemModifierPayload {
  orderItemId: number;
  modifierId: number;
  price: number;
}

export interface UpdateOrderItemModifierPayload {
  orderItemId?: number;
  modifierId?: number;
  price?: number;
}

export interface AdjustedOrderItemCalculation {
  orderItemId: number;
  quantity: number;
  baseTotalPrice: number;
  /** Sum of attached modifier prices per single unit of the order item. */
  unitModifierSurcharge: number;
  /** Total modifier surcharge across the item's quantity (`unitModifierSurcharge * quantity`). */
  totalModifierSurcharge: number;
  /** Final item total including modifier surcharges (`baseTotalPrice + totalModifierSurcharge`). */
  overallItemTotal: number;
  modifierCount: number;
}

export interface OrderItemModifiersSummaryMetrics {
  totalAttachments: number;
  customizedItemCount: number;
  totalUnitSurcharge: number;
  totalLineSurcharge: number;
  averageSurcharge: number;
}

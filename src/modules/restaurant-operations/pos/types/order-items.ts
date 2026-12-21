// Domain types for Point of Sale Order Line Items (`order_item`).
// Relates to Order (`order_id`), Product (`product_id`), and optional Variant (`variant_id`).

export type OrderItemKitchenStatus =
  | 'pending'
  | 'held'
  | 'preparing'
  | 'in_preparation'
  | 'ready'
  | 'served'
  | 'cancelled';

export type OrderItemLogicalStatus = 'active' | 'deleted';

export interface OrderItemOrderRef {
  id: number;
  orderNumber: string;
  type?: string | null;
  businessStatus?: string | null;
  tableNumber?: string | null;
}

export interface OrderItemProductRef {
  id: number;
  name: string;
  sku?: string | null;
  basePrice: number;
  categoryName?: string | null;
}

export interface OrderItemVariantRef {
  id: number;
  name: string;
  sku?: string | null;
  price: number;
  productId: number | null;
}

export interface PosOrderItem {
  id: number;
  orderId: number;
  productId: number;
  variantId: number | null;
  quantity: number;
  price: number;
  discount: number;
  tax: number;
  /** Gross line subtotal: `quantity * price` (2-decimal precision). */
  lineSubtotal: number;
  /** Net line total: `(quantity * price) - discount` (2-decimal precision). */
  totalPrice: number;
  kitchenStatus: OrderItemKitchenStatus;
  status: OrderItemLogicalStatus;
  notes?: string | null;
  order: OrderItemOrderRef | null;
  product: OrderItemProductRef | null;
  variant: OrderItemVariantRef | null;
  createdAt: string;
  updatedAt?: string | null;
}

/** Raw shape returned by `/order-items` (tolerates both camelCase and snake_case keys). */
export interface RawPosOrderItem {
  id: number;
  orderId?: number | null;
  order_id?: number | null;
  productId?: number | null;
  product_id?: number | null;
  variantId?: number | null;
  variant_id?: number | null;
  quantity?: number | string | null;
  price?: number | string | null;
  unitPrice?: number | string | null;
  unit_price?: number | string | null;
  discount?: number | string | null;
  discountAmount?: number | string | null;
  discount_amount?: number | string | null;
  tax?: number | string | null;
  taxAmount?: number | string | null;
  tax_amount?: number | string | null;
  taxTotal?: number | string | null;
  tax_total?: number | string | null;
  totalPrice?: number | string | null;
  total_price?: number | string | null;
  kitchenStatus?: string | null;
  kitchen_status?: string | null;
  preparationStatus?: string | null;
  preparation_status?: string | null;
  status?: string | null;
  notes?: string | null;
  order?: {
    id?: number;
    orderNumber?: string | null;
    order_number?: string | null;
    type?: string | null;
    businessStatus?: string | null;
    status?: string | null;
    table?: { number?: string | number | null } | null;
  } | null;
  product?: {
    id?: number;
    name?: string | null;
    sku?: string | null;
    basePrice?: number | string | null;
    base_price?: number | string | null;
    price?: number | string | null;
    category?: { name?: string | null } | null;
  } | null;
  variant?: {
    id?: number;
    name?: string | null;
    sku?: string | null;
    price?: number | string | null;
    productId?: number | null;
    product_id?: number | null;
    product?: { id?: number } | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

export interface OrderItemCatalogOptions {
  orders: OrderItemOrderRef[];
  products: OrderItemProductRef[];
  variants: OrderItemVariantRef[];
}

export interface OrderItemsQuery {
  page?: number;
  limit?: number;
  orderId?: number;
  productId?: number;
  kitchenStatus?: OrderItemKitchenStatus | '';
  status?: OrderItemLogicalStatus;
}

export interface OrderItemsPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderItemsPage {
  data: PosOrderItem[];
  paginationMeta: OrderItemsPaginationMeta;
}

export interface CreateOrderItemPayload {
  orderId: number;
  productId: number;
  variantId?: number | null;
  quantity: number;
  price: number;
  discount: number;
  totalPrice: number;
  tax?: number;
  kitchenStatus: OrderItemKitchenStatus;
  notes?: string | null;
}

export interface UpdateOrderItemPayload {
  orderId?: number;
  productId?: number;
  variantId?: number | null;
  quantity?: number;
  price?: number;
  discount?: number;
  totalPrice?: number;
  tax?: number;
  kitchenStatus?: OrderItemKitchenStatus;
  notes?: string | null;
}

export interface OrderItemsSummaryMetrics {
  totalLines: number;
  totalUnits: number;
  inKitchenCount: number;
  readyCount: number;
  grossSubtotal: number;
  totalDiscounts: number;
  totalTax: number;
  netTotal: number;
}

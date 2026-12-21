// Domain types for Point of Sale Order Discounts & Promotions (`order_discounts` + `orders.discount_total`).

export type OrderDiscountType = 'percentage' | 'fixed' | 'promo_code';

export interface OrderDiscountOrderRef {
  id: number;
  orderNumber: string;
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  tipTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  businessStatus?: string | null;
  type?: string | null;
  logicalStatus?: 'active' | 'deleted';
}

export interface PromoCodeCatalogRef {
  id: number;
  code: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  value: number;
  minSubtotal?: number | null;
  isActive: boolean;
}

export interface PosOrderDiscount {
  id: number;
  orderId: number;
  name: string;
  discountType: OrderDiscountType;
  /** Raw discount parameter: percentage points (e.g. 15 for 15%) or fixed dollar amount (e.g. 6.00). */
  value: number;
  /** Applied monetary deduction rounded to 2 decimal places, guaranteed <= order subtotal. */
  amount: number;
  promoCode?: string | null;
  reason?: string | null;
  order: OrderDiscountOrderRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Raw payload accepted from `/order-discounts` (supports camelCase and snake_case keys). */
export interface RawPosOrderDiscount {
  id: number;
  orderId?: number | null;
  order_id?: number | null;
  name?: string | null;
  title?: string | null;
  discountType?: string | null;
  discount_type?: string | null;
  type?: string | null;
  value?: number | string | null;
  percentage?: number | string | null;
  amount?: number | string | null;
  discountAmount?: number | string | null;
  discount_amount?: number | string | null;
  promoCode?: string | null;
  promo_code?: string | null;
  couponCode?: string | null;
  coupon_code?: string | null;
  reason?: string | null;
  order?: {
    id?: number;
    orderNumber?: string | null;
    order_number?: string | null;
    subtotal?: number | string | null;
    taxTotal?: number | string | null;
    tax_total?: number | string | null;
    discountTotal?: number | string | null;
    discount_total?: number | string | null;
    tipTotal?: number | string | null;
    tip_total?: number | string | null;
    total?: number | string | null;
    paidTotal?: number | string | null;
    paid_total?: number | string | null;
    balanceDue?: number | string | null;
    balance_due?: number | string | null;
    businessStatus?: string | null;
    status?: string | null;
    type?: string | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

export interface OrderDiscountCatalogOptions {
  orders: OrderDiscountOrderRef[];
  promoCodes: PromoCodeCatalogRef[];
}

export interface OrderDiscountsQuery {
  page?: number;
  limit?: number;
  orderId?: number;
  discountType?: OrderDiscountType | '';
}

export interface OrderDiscountsPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderDiscountsPage {
  data: PosOrderDiscount[];
  paginationMeta: OrderDiscountsPaginationMeta;
}

export interface CreateOrderDiscountPayload {
  orderId: number;
  name: string;
  discountType: OrderDiscountType;
  value: number;
  amount: number;
  promoCode?: string | null;
  reason?: string | null;
}

export interface UpdateOrderDiscountPayload {
  orderId?: number;
  name?: string;
  discountType?: OrderDiscountType;
  value?: number;
  amount?: number;
  promoCode?: string | null;
  reason?: string | null;
}

export interface OrderDiscountsSummaryMetrics {
  totalDiscountsCount: number;
  discountedOrdersCount: number;
  totalSavingsAmount: number;
  averageDiscountPct: number;
}

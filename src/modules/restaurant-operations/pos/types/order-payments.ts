// Domain types for POS Order Payments & Settlements (`order_payments`).
// Belongs to Order (`order_id`) with ON DELETE CASCADE.

export type OrderPaymentMethod = 'cash' | 'card' | 'online' | 'qr';

export type OrderPaymentStatus = 'completed' | 'pending' | 'failed' | 'refunded' | 'voided';

export interface OrderPaymentOrderRef {
  id: number;
  orderNumber: string;
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  tipTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  isPaid: boolean;
  collaboratorId?: number | null;
  type?: string | null;
  businessStatus?: string | null;
}

export interface PosOrderPayment {
  id: number;
  orderId: number;
  amount: number;
  method: OrderPaymentMethod;
  provider: string | null;
  reference: string | null;
  tipAmount: number;
  isRefund: boolean;
  status: OrderPaymentStatus;
  order: OrderPaymentOrderRef | null;
  createdAt: string;
  updatedAt?: string | null;
}

/** Raw payload accepted from `/order-payments` (supports camelCase and snake_case keys). */
export interface RawPosOrderPayment {
  id: number;
  orderId?: number | null;
  order_id?: number | null;
  amount?: number | string | null;
  method?: string | null;
  paymentMethod?: string | null;
  payment_method?: string | null;
  provider?: string | null;
  paymentProvider?: string | null;
  payment_provider?: string | null;
  reference?: string | null;
  transactionReference?: string | null;
  transaction_reference?: string | null;
  tipAmount?: number | string | null;
  tip_amount?: number | string | null;
  isRefund?: boolean | null;
  is_refund?: boolean | null;
  status?: string | null;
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
    isPaid?: boolean | null;
    is_paid?: boolean | null;
    type?: string | null;
    businessStatus?: string | null;
    status?: string | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

export interface OrderPaymentsQuery {
  page?: number;
  limit?: number;
  orderId?: number;
  method?: OrderPaymentMethod | '';
  isRefund?: boolean;
}

export interface OrderPaymentsPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderPaymentsPage {
  data: PosOrderPayment[];
  paginationMeta: OrderPaymentsPaginationMeta;
}

export interface CreateOrderPaymentPayload {
  orderId: number;
  amount: number;
  method: OrderPaymentMethod;
  provider?: string | null;
  reference?: string | null;
  tipAmount: number;
  isRefund: boolean;
  status?: OrderPaymentStatus;
}

export interface OrderPaymentsSummaryMetrics {
  totalPaymentsCount: number;
  grossCollected: number;
  tipsCollected: number;
  refundsIssued: number;
  netSettled: number;
  openOrdersBalanceDue: number;
}

// Domain types for Point of Sale Order Taxes (`order_taxes`).
// Belongs to Order (`order_id`) with ON DELETE CASCADE.

export type OrderTaxRateType = 'percentage' | 'fixed';

export interface OrderTaxOrderRef {
  id: number;
  orderNumber: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  businessStatus?: string | null;
  type?: string | null;
  logicalStatus?: 'active' | 'deleted';
}

export interface MerchantTaxRulePreset {
  id: number;
  name: string;
  taxType: 'percentage' | 'fixed' | 'compound';
  rate: number;
  isActive: boolean;
}

export interface PosOrderTax {
  id: number;
  orderId: number;
  name: string;
  /** Fractional/percentage or fixed rate stored with 4-decimal precision (e.g. 0.0825 or 2.5000). */
  rate: number;
  rateType: OrderTaxRateType;
  /** Computed monetary tax contribution stored with 2-decimal precision. */
  amount: number;
  order: OrderTaxOrderRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Raw payload from `/order-taxes` (supports both camelCase and snake_case keys). */
export interface RawPosOrderTax {
  id: number;
  orderId?: number | null;
  order_id?: number | null;
  name?: string | null;
  taxName?: string | null;
  tax_name?: string | null;
  rate?: number | string | null;
  taxRate?: number | string | null;
  tax_rate?: number | string | null;
  rateType?: string | null;
  rate_type?: string | null;
  taxType?: string | null;
  tax_type?: string | null;
  amount?: number | string | null;
  taxAmount?: number | string | null;
  tax_amount?: number | string | null;
  order?: {
    id?: number;
    orderNumber?: string | null;
    order_number?: string | null;
    subtotal?: number | string | null;
    taxTotal?: number | string | null;
    tax_total?: number | string | null;
    total?: number | string | null;
    businessStatus?: string | null;
    status?: string | null;
    type?: string | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
}

export interface OrderTaxCatalogOptions {
  orders: OrderTaxOrderRef[];
  taxRules: MerchantTaxRulePreset[];
}

export interface OrderTaxesQuery {
  page?: number;
  limit?: number;
  orderId?: number;
  name?: string;
}

export interface OrderTaxesPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderTaxesPage {
  data: PosOrderTax[];
  paginationMeta: OrderTaxesPaginationMeta;
}

export interface CreateOrderTaxPayload {
  orderId: number;
  name: string;
  rate: number;
  amount: number;
  rateType?: OrderTaxRateType;
}

export interface UpdateOrderTaxPayload {
  orderId?: number;
  name?: string;
  rate?: number;
  amount?: number;
  rateType?: OrderTaxRateType;
}

export interface OrderTaxesSummaryMetrics {
  totalEntries: number;
  taxedOrdersCount: number;
  totalTaxAmount: number;
  averageEffectiveRatePct: number;
}

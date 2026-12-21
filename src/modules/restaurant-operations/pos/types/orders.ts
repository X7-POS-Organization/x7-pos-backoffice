// Domain types for Point of Sale Orders Management (`/orders`).
// Maps to the TypeORM `orders` entity and its relational bindings:
// Merchant, Table, Collaborator, Customer, and CashShift.

export type OrderType = 'dine_in' | 'take_out' | 'delivery';

export type OrderBusinessStatus =
  | 'pending'
  | 'open'
  | 'in_progress'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'partially_paid'
  | 'paid'
  | 'closed'
  | 'cancelled';

export type OrderLogicalStatus = 'active' | 'deleted';

export interface OrderMerchantRef {
  id: number;
  name: string;
}

export interface OrderTableRef {
  id: number;
  number: string;
  capacity?: number | null;
  status?: string | null;
  location?: string | null;
}

export interface OrderCollaboratorRef {
  id: number;
  name: string;
  role?: string | null;
  status?: string | null;
}

export interface OrderCustomerRef {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface OrderCashShiftRef {
  id: number;
  status?: string | null;
  cashDrawerId?: number | null;
  openedAt?: string | null;
}

export interface OrderFinancialAggregates {
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  tipTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
}

export interface PosOrder extends OrderFinancialAggregates {
  id: number;
  orderNumber: string;
  displayId?: string | null;
  type: OrderType;
  /** Business lifecycle status (`orders.status` / `businessStatus`). */
  status: OrderBusinessStatus;
  /** Logical persistence status (`active` | `deleted`). */
  logicalStatus: OrderLogicalStatus;
  kitchenStatus?: string | null;
  isPaid: boolean;
  deliveryAddress?: string | null;
  notes?: string | null;
  merchantId: number;
  tableId: number | null;
  collaboratorId: number | null;
  customerId: number | null;
  cashShiftId: number | null;
  merchant: OrderMerchantRef | null;
  table: OrderTableRef | null;
  collaborator: OrderCollaboratorRef | null;
  customer: OrderCustomerRef | null;
  cashShift: OrderCashShiftRef | null;
  createdAt: string;
  updatedAt?: string | null;
  closedAt?: string | null;
  readyAt?: string | null;
}

/** Raw shape accepted from `GET /orders` (supports both camelCase and snake_case fields). */
export interface RawPosOrder {
  id: number;
  orderNumber?: string | null;
  order_number?: string | null;
  displayId?: string | null;
  display_id?: string | null;
  type?: string | null;
  businessStatus?: string | null;
  business_status?: string | null;
  status?: string | null;
  logicalStatus?: string | null;
  logical_status?: string | null;
  kitchenStatus?: string | null;
  kitchen_status?: string | null;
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
  deliveryAddress?: string | null;
  delivery_address?: string | null;
  notes?: string | null;
  merchantId?: number | null;
  merchant_id?: number | null;
  tableId?: number | null;
  table_id?: number | null;
  collaboratorId?: number | null;
  collaborator_id?: number | null;
  customerId?: number | null;
  customer_id?: number | null;
  cashShiftId?: number | null;
  cash_shift_id?: number | null;
  merchant?: Partial<OrderMerchantRef> | null;
  table?: {
    id?: number;
    number?: string | number;
    name?: string;
    capacity?: number | null;
    status?: string | null;
    location?: string | null;
  } | null;
  collaborator?: Partial<OrderCollaboratorRef> | null;
  customer?: Partial<OrderCustomerRef> | null;
  cashShift?: {
    id?: number;
    status?: string | null;
    cashDrawerId?: number | null;
    cash_drawer_id?: number | null;
    openedAt?: string | null;
    opened_at?: string | null;
  } | null;
  cash_shift?: {
    id?: number;
    status?: string | null;
    cashDrawerId?: number | null;
    cash_drawer_id?: number | null;
    openedAt?: string | null;
    opened_at?: string | null;
  } | null;
  createdAt?: string | null;
  created_at?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
  closedAt?: string | null;
  closed_at?: string | null;
  readyAt?: string | null;
  ready_at?: string | null;
}

export interface OrderRelationOptions {
  merchants: OrderMerchantRef[];
  tables: OrderTableRef[];
  collaborators: OrderCollaboratorRef[];
  customers: OrderCustomerRef[];
  cashShifts: OrderCashShiftRef[];
}

export interface OrdersQuery {
  page?: number;
  limit?: number;
  type?: OrderType | '';
  businessStatus?: OrderBusinessStatus | '';
  status?: OrderLogicalStatus;
  search?: string;
  tableId?: number;
  collaboratorId?: number;
  customerId?: number;
  sortBy?: 'createdAt' | 'closedAt' | 'orderNumber' | 'total';
  sortOrder?: 'ASC' | 'DESC';
}

export interface OrdersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrdersPage {
  data: PosOrder[];
  paginationMeta: OrdersPaginationMeta;
}

export interface CreateOrderPayload {
  merchantId: number;
  tableId?: number | null;
  collaboratorId: number;
  customerId?: number | null;
  cashShiftId?: number | null;
  type: OrderType;
  businessStatus?: OrderBusinessStatus;
  orderNumber?: string;
  subtotal?: number;
  taxTotal?: number;
  discountTotal?: number;
  tipTotal?: number;
  total?: number;
  paidTotal?: number;
  balanceDue?: number;
  deliveryAddress?: string | null;
  notes?: string | null;
}

export interface UpdateOrderPayload {
  merchantId?: number;
  tableId?: number | null;
  collaboratorId?: number | null;
  customerId?: number | null;
  cashShiftId?: number | null;
  type?: OrderType;
  businessStatus?: OrderBusinessStatus;
  orderNumber?: string;
  subtotal?: number;
  taxTotal?: number;
  discountTotal?: number;
  tipTotal?: number;
  total?: number;
  paidTotal?: number;
  balanceDue?: number;
  deliveryAddress?: string | null;
  notes?: string | null;
}

export interface OrdersSummaryMetrics {
  totalOrders: number;
  activeOrders: number;
  grossTotal: number;
  paidTotal: number;
  balanceDueTotal: number;
  subtotalTotal: number;
  taxTotal: number;
  discountTotal: number;
  tipTotal: number;
}

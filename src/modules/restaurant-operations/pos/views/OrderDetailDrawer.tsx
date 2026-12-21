import React from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { formatDateTime } from '@/modules/restaurant-operations/pos/lib/payment-format';
import {
  formatCurrency,
  formatOrderNumber,
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
  ORDER_TYPE_BADGE_CLASSES,
  ORDER_TYPE_ICONS,
  ORDER_TYPE_LABELS,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import type { OrderBusinessStatus, PosOrder } from '@/modules/restaurant-operations/pos/types/orders';

export interface OrderDetailDrawerProps {
  order: PosOrder;
  currency?: string;
  updatingStatus?: boolean;
  onClose: () => void;
  onEdit: (order: PosOrder) => void;
  onDelete: (order: PosOrder) => void;
  onQuickStatusChange: (order: PosOrder, nextStatus: OrderBusinessStatus) => void;
  onCollectPayment?: (order: PosOrder) => void;
}

const LIFECYCLE_ACTIONS: Array<{
  status: OrderBusinessStatus;
  label: string;
  icon: string;
  tone: string;
}> = [
  {
    status: 'in_progress',
    label: 'In Progress',
    icon: 'play_arrow',
    tone: 'border-blue-300 text-blue-700 hover:bg-blue-50',
  },
  {
    status: 'completed',
    label: 'Complete',
    icon: 'task_alt',
    tone: 'border-emerald-300 text-emerald-700 hover:bg-emerald-50',
  },
  {
    status: 'paid',
    label: 'Mark Paid',
    icon: 'payments',
    tone: 'border-green-300 text-green-700 hover:bg-green-50',
  },
  {
    status: 'cancelled',
    label: 'Cancel',
    icon: 'cancel',
    tone: 'border-red-300 text-[#ae001a] hover:bg-red-50',
  },
];

export const OrderDetailDrawer: React.FC<OrderDetailDrawerProps> = ({
  order,
  currency = 'USD',
  updatingStatus = false,
  onClose,
  onEdit,
  onDelete,
  onQuickStatusChange,
  onCollectPayment,
}) => {
  const displayNumber = formatOrderNumber(order);

  return (
    <SideDrawer
      title={`Order ${displayNumber}`}
      subtitle={`ORDER ID #${order.id} · ${ORDER_TYPE_LABELS[order.type].toUpperCase()}`}
      onClose={onClose}
      maxWidth={560}
    >
      <div className="flex-1 overflow-y-auto p-6 space-y-6 text-left">
        {/* Status & Type Header Badges */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e8e2d8]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase px-2.5 py-1 rounded ${ORDER_TYPE_BADGE_CLASSES[order.type]}`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {ORDER_TYPE_ICONS[order.type]}
              </span>
              {ORDER_TYPE_LABELS[order.type]}
            </span>
            <span
              data-testid="detail-order-status"
              className={`text-[11px] font-bold uppercase px-2.5 py-1 rounded ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}
            >
              {ORDER_STATUS_LABELS[order.status]}
            </span>
            {order.isPaid && (
              <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded bg-green-500/10 text-green-700 border border-green-200">
                Settled
              </span>
            )}
          </div>
          <span className="text-xs text-[#5f5e5e]">{formatDateTime(order.createdAt)}</span>
        </div>

        {/* Relational Entity Bindings */}
        <section aria-label="Relational bindings" className="space-y-3">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-[#5f5e5e]">
            Relational Bindings
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Merchant
              </span>
              <span className="block font-bold text-[#1d1c17] mt-0.5">
                {order.merchant?.name ?? (order.merchantId ? `Merchant #${order.merchantId}` : '—')}
              </span>
            </div>

            <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Customer
              </span>
              <span className="block font-bold text-[#1d1c17] mt-0.5">
                {order.customer?.name ?? 'Walk-in Guest'}
              </span>
              {order.customer?.email && (
                <span className="block text-xs text-[#5f5e5e] truncate">{order.customer.email}</span>
              )}
            </div>

            <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Table
              </span>
              <span className="block font-bold text-[#1d1c17] mt-0.5">
                {order.table ? `Table ${order.table.number}` : 'Unassigned'}
              </span>
              {order.table?.location && (
                <span className="block text-xs text-[#5f5e5e]">{order.table.location}</span>
              )}
            </div>

            <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Collaborator (Staff)
              </span>
              <span className="block font-bold text-[#1d1c17] mt-0.5">
                {order.collaborator?.name ?? 'Unassigned'}
              </span>
              {order.collaborator?.role && (
                <span className="block text-xs text-[#5f5e5e] capitalize">
                  {order.collaborator.role}
                </span>
              )}
            </div>

            <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg sm:col-span-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Cash Shift
              </span>
              <span className="block font-bold text-[#1d1c17] mt-0.5">
                {order.cashShift
                  ? `Cash Shift #CS-${order.cashShift.id}${
                      order.cashShift.status ? ` · ${order.cashShift.status}` : ''
                    }`
                  : 'Not linked to a cash shift'}
              </span>
            </div>
          </div>
        </section>

        {/* Financial Aggregates Breakdown */}
        <section
          aria-label="Financial breakdown"
          data-testid="detail-financial-breakdown"
          className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-xs"
        >
          <div className="px-4 py-2.5 bg-[#222222] text-white flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-widest">
              Financial Aggregates
            </span>
            <span className="text-[11px] text-white/60 uppercase">{currency}</span>
          </div>
          <div className="p-4 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5f5e5e]">Subtotal</span>
              <span className="font-semibold text-[#1d1c17] tabular-nums">
                {formatCurrency(order.subtotal, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5f5e5e]">Tax Total</span>
              <span className="font-semibold text-[#1d1c17] tabular-nums">
                {formatCurrency(order.taxTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5f5e5e]">Discount Total</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                −{formatCurrency(order.discountTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5f5e5e]">Tip Total</span>
              <span className="font-semibold text-[#1d1c17] tabular-nums">
                {formatCurrency(order.tipTotal, currency)}
              </span>
            </div>
            <div className="border-t border-[#e8e2d8] pt-2.5 flex justify-between text-base">
              <span className="font-bold text-[#1d1c17]">Order Total</span>
              <span className="font-black text-[#1d1c17] tabular-nums">
                {formatCurrency(order.total, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5f5e5e]">Paid Total</span>
              <span className="font-bold text-green-700 tabular-nums">
                {formatCurrency(order.paidTotal, currency)}
              </span>
            </div>
            <div className="border-t border-[#e8e2d8] pt-2.5 flex justify-between text-base">
              <span className="font-bold text-[#1d1c17]">Balance Due</span>
              <span
                className={`font-black tabular-nums ${
                  order.balanceDue > 0 ? 'text-[#ae001a]' : 'text-green-700'
                }`}
              >
                {formatCurrency(order.balanceDue, currency)}
              </span>
            </div>
          </div>
        </section>

        {/* Delivery & Notes */}
        {(order.deliveryAddress || order.notes) && (
          <section className="space-y-2 text-sm">
            {order.deliveryAddress && (
              <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                  Delivery Address
                </span>
                <p className="text-[#1d1c17] mt-0.5">{order.deliveryAddress}</p>
              </div>
            )}
            {order.notes && (
              <div className="p-3 bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                  Notes
                </span>
                <p className="text-[#1d1c17] mt-0.5">{order.notes}</p>
              </div>
            )}
          </section>
        )}

        {/* Lifecycle Quick Transitions */}
        <section aria-label="Order lifecycle transitions" className="space-y-2.5">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-[#5f5e5e]">
            Real-Time Lifecycle Actions
          </h3>
          <div className="flex flex-wrap gap-2">
            {LIFECYCLE_ACTIONS.map((action) => {
              const isCurrent = order.status === action.status;
              return (
                <button
                  key={action.status}
                  type="button"
                  disabled={updatingStatus || isCurrent}
                  onClick={() => onQuickStatusChange(order, action.status)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${action.tone}`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {action.icon}
                  </span>
                  {action.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-[#e8e2d8] bg-[#fef9f1] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onDelete(order)}
          className="px-4 py-2 border border-red-200 text-[#ae001a] hover:bg-red-50 rounded text-[11px] font-bold uppercase tracking-widest transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            delete
          </span>
          Delete
        </button>

        <div className="flex items-center gap-2">
          {order.balanceDue > 0 && onCollectPayment && (
            <button
              type="button"
              onClick={() => onCollectPayment(order)}
              className="px-4 py-2 bg-[#222222] hover:bg-[#3a3a3a] text-white rounded text-[11px] font-bold uppercase tracking-widest transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                credit_card
              </span>
              Collect Payment
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(order)}
            className="px-5 py-2 bg-[#ae001a] hover:bg-[#930015] text-white rounded text-[11px] font-bold uppercase tracking-widest transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              edit
            </span>
            Edit Order
          </button>
        </div>
      </div>
    </SideDrawer>
  );
};

export default OrderDetailDrawer;

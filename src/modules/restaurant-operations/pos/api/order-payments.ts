import {
  apiRequest,
  unwrapItem,
  unwrapList,
  type MaybeEnvelopedItem,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import { getStoredUser } from '@/platform/auth/lib/auth-storage';
import { roundMoney } from '@/modules/restaurant-operations/pos/lib/orders-format';
import { normalizeOrderPayment } from '@/modules/restaurant-operations/pos/lib/order-payments-format';
import type {
  CreateOrderPaymentPayload,
  OrderPaymentOrderRef,
  OrderPaymentsPage,
  OrderPaymentsPaginationMeta,
  OrderPaymentsQuery,
  PosOrderPayment,
  RawPosOrderPayment,
} from '@/modules/restaurant-operations/pos/types/order-payments';

interface OrderPaymentsEnvelope {
  data?: RawPosOrderPayment[];
  items?: RawPosOrderPayment[];
  paginationMeta?: Partial<OrderPaymentsPaginationMeta>;
  meta?: Partial<OrderPaymentsPaginationMeta>;
}

const BASE = '/order-payments';
const FALLBACK = '/order-payment';

async function requestWithFallback<T>(
  suffix: string,
  init: RequestInit,
  fallbackMessage: string,
): Promise<T> {
  try {
    return await apiRequest<T>(`${BASE}${suffix}`, init, fallbackMessage);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return apiRequest<T>(`${FALLBACK}${suffix}`, init, fallbackMessage);
    }
    throw err;
  }
}

/**
 * Lists order payment settlement rows (`GET /order-payments`).
 * Gracefully returns an empty page on 404/405 when a backend only exposes `/v1/payment-processing`.
 */
export async function listOrderPayments(
  query: OrderPaymentsQuery = {},
  orderLookup?: Map<number, OrderPaymentOrderRef>,
): Promise<OrderPaymentsPage> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 50));
  if (query.orderId) params.set('orderId', String(query.orderId));
  if (query.method) params.set('method', query.method);
  if (query.isRefund !== undefined) params.set('isRefund', String(query.isRefund));

  try {
    const json = await requestWithFallback<OrderPaymentsEnvelope | RawPosOrderPayment[]>(
      `?${params.toString()}`,
      { method: 'GET' },
      'Failed to load order payments.',
    );
    const rawRows = Array.isArray(json) ? json : unwrapList(json);
    const data = rawRows.map((row) => normalizeOrderPayment(row, orderLookup));
    const rawMeta = !Array.isArray(json) ? (json?.paginationMeta ?? json?.meta) : undefined;
    const limit = Number(rawMeta?.limit ?? query.limit ?? 50);
    const total = Number(rawMeta?.total ?? data.length);
    const page = Number(rawMeta?.page ?? query.page ?? 1);
    const totalPages = Math.max(
      1,
      Number(rawMeta?.totalPages ?? Math.ceil(total / Math.max(1, limit))),
    );
    return { data, paginationMeta: { page, limit, total, totalPages } };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return {
        data: [],
        paginationMeta: { page: 1, limit: query.limit ?? 50, total: 0, totalPages: 1 },
      };
    }
    throw err;
  }
}

async function resolveActiveCollaboratorId(
  orderId: number,
  orderLookup?: Map<number, OrderPaymentOrderRef>,
): Promise<number | null> {
  const fromOrder = orderLookup?.get(orderId)?.collaboratorId;
  if (fromOrder && Number.isInteger(fromOrder) && fromOrder > 0) {
    return fromOrder;
  }

  try {
    const json = await apiRequest<MaybeEnvelopedList<Record<string, unknown>>>(
      '/collaborators?limit=100',
      { method: 'GET' },
      '',
    );
    const list = unwrapList(json).filter(
      (c) => String(c.status ?? 'active').toLowerCase() !== 'deleted',
    );
    const currentUserId = getStoredUser()?.id;
    if (currentUserId != null) {
      const matched = list.find((c) => {
        const uObj = c.user as { id?: number } | undefined;
        const uid = Number(c.user_id ?? c.userId ?? uObj?.id ?? 0);
        return uid === Number(currentUserId);
      });
      if (matched && Number.isInteger(Number(matched.id)) && Number(matched.id) > 0) {
        return Number(matched.id);
      }
    }
    const first = list.find((c) => Number.isInteger(Number(c.id)) && Number(c.id) > 0);
    return first ? Number(first.id) : null;
  } catch {
    return null;
  }
}

function buildCreateOrderPaymentBody(
  payload: CreateOrderPaymentPayload,
  collaboratorId?: number | null,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    orderId: payload.orderId,
    amount: payload.amount,
    method: payload.method,
    tipAmount: payload.tipAmount,
    isRefund: payload.isRefund,
  };
  if (collaboratorId != null && Number.isInteger(collaboratorId) && collaboratorId > 0) {
    body.collaboratorId = collaboratorId;
  }
  if (payload.provider) body.provider = payload.provider;
  if (payload.reference) body.reference = payload.reference;
  return body;
}

/** Records a new payment or refund entry (`POST /order-payments`). */
export async function createOrderPayment(
  payload: CreateOrderPaymentPayload,
  orderLookup?: Map<number, OrderPaymentOrderRef>,
): Promise<PosOrderPayment> {
  const collaboratorId = await resolveActiveCollaboratorId(payload.orderId, orderLookup);
  const json = await requestWithFallback<MaybeEnvelopedItem<RawPosOrderPayment>>(
    '',
    { method: 'POST', body: JSON.stringify(buildCreateOrderPaymentBody(payload, collaboratorId)) },
    payload.isRefund ? 'Failed to record order refund.' : 'Failed to record order payment.',
  );
  return normalizeOrderPayment(unwrapItem(json), orderLookup);
}

/**
 * Synchronizes parent order `paid_total`, `balance_due`, `tip_total`, `total`, and `is_paid`
 * after recording a payment or refund (`PUT /orders/:id`, with `PATCH` and minimal-DTO fallback).
 */
export async function syncOrderPaymentSettlement(
  orderId: number,
  settlement: {
    paidTotal: number;
    balanceDue: number;
    tipTotal: number;
    total: number;
    isPaid: boolean;
    businessStatus?: string | null;
  },
): Promise<void> {
  const body = JSON.stringify({
    paidTotal: roundMoney(settlement.paidTotal),
    balanceDue: roundMoney(settlement.balanceDue),
    tipTotal: roundMoney(settlement.tipTotal),
    total: roundMoney(settlement.total),
    isPaid: settlement.isPaid,
    ...(settlement.businessStatus ? { businessStatus: settlement.businessStatus } : {}),
  });
  const minimalBody = JSON.stringify({
    tipTotal: roundMoney(settlement.tipTotal),
    ...(settlement.businessStatus ? { businessStatus: settlement.businessStatus } : {}),
  });
  try {
    await apiRequest<void>(
      `/orders/${orderId}`,
      { method: 'PUT', body },
      `Failed to update order #${orderId} balance.`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      await apiRequest<void>(
        `/orders/${orderId}`,
        { method: 'PUT', body: minimalBody },
        `Failed to update order #${orderId} balance.`,
      );
      return;
    }
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      await apiRequest<void>(
        `/orders/${orderId}`,
        { method: 'PATCH', body: minimalBody },
        `Failed to update order #${orderId} balance.`,
      );
      return;
    }
    throw err;
  }
}

/** Fetches active orders with full financial aggregates for settlement dropdowns & balance sync. */
export async function listSettlementOrders(): Promise<OrderPaymentOrderRef[]> {
  try {
    const json = await apiRequest<MaybeEnvelopedList<Record<string, unknown>>>(
      '/orders?limit=100&status=active&sortBy=createdAt&sortOrder=DESC',
      { method: 'GET' },
      'Failed to load orders for settlement.',
    );
    return unwrapList(json)
      .map((raw) => {
        const id = Number(raw.id);
        const total = roundMoney(raw.total ?? 0);
        const paidTotal = roundMoney(raw.paidTotal ?? raw.paid_total ?? 0);
        const balanceDue =
          raw.balanceDue != null || raw.balance_due != null
            ? roundMoney(raw.balanceDue ?? raw.balance_due)
            : Math.max(0, roundMoney(total - paidTotal));
        const collabObj = raw.collaborator as { id?: number } | null | undefined;
        const rawCollabId = raw.collaboratorId ?? raw.collaborator_id ?? collabObj?.id ?? null;
        const collaboratorId =
          rawCollabId != null && Number.isInteger(Number(rawCollabId)) && Number(rawCollabId) > 0
            ? Number(rawCollabId)
            : null;
        return {
          id,
          orderNumber: String(
            raw.orderNumber ?? raw.order_number ?? raw.displayId ?? String(id).padStart(4, '0'),
          ),
          subtotal: roundMoney(raw.subtotal ?? 0),
          taxTotal: roundMoney(raw.taxTotal ?? raw.tax_total ?? 0),
          discountTotal: roundMoney(raw.discountTotal ?? raw.discount_total ?? 0),
          tipTotal: roundMoney(raw.tipTotal ?? raw.tip_total ?? 0),
          total,
          paidTotal,
          balanceDue,
          isPaid: Boolean(raw.isPaid ?? raw.is_paid ?? (total > 0 && balanceDue === 0)),
          collaboratorId,
          type: raw.type != null ? String(raw.type) : null,
          businessStatus:
            raw.businessStatus != null
              ? String(raw.businessStatus)
              : raw.status != null
              ? String(raw.status)
              : null,
        };
      })
      .filter((o) => Number.isInteger(o.id) && o.id > 0);
  } catch {
    return [];
  }
}

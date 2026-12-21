import { apiRequest, unwrapItem, unwrapList, type MaybeEnvelopedItem, type MaybeEnvelopedList } from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import { getStoredUser } from '@/platform/auth/lib/auth-storage';
import { getCurrentMerchantId } from '@/modules/platform-saas/users/api/users';
import {
  normalizeOrder,
  type RelationLookupMaps,
} from '@/modules/restaurant-operations/pos/lib/orders-format';
import type {
  CreateOrderPayload,
  OrderCashShiftRef,
  OrderCollaboratorRef,
  OrderCustomerRef,
  OrderMerchantRef,
  OrderRelationOptions,
  OrdersPage,
  OrdersPaginationMeta,
  OrdersQuery,
  OrderTableRef,
  PosOrder,
  RawPosOrder,
  UpdateOrderPayload,
} from '@/modules/restaurant-operations/pos/types/orders';

interface OrdersEnvelope {
  data?: RawPosOrder[];
  items?: RawPosOrder[];
  paginationMeta?: Partial<OrdersPaginationMeta>;
  meta?: Partial<OrdersPaginationMeta>;
}

/** Lists POS orders (`GET /orders`) with normalized financial aggregates and relational refs. */
export async function listOrders(
  query: OrdersQuery = {},
  lookups?: RelationLookupMaps,
): Promise<OrdersPage> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 50));
  params.set('status', query.status ?? 'active');
  if (query.type) params.set('type', query.type);
  if (query.businessStatus) params.set('businessStatus', query.businessStatus);
  if (query.tableId) params.set('tableId', String(query.tableId));
  if (query.collaboratorId) params.set('collaboratorId', String(query.collaboratorId));
  if (query.customerId) params.set('customerId', String(query.customerId));
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);

  const json = await apiRequest<OrdersEnvelope | RawPosOrder[]>(
    `/orders?${params.toString()}`,
    { method: 'GET' },
    'Failed to load orders. Please verify the backend connection.',
  );

  const rawRows = Array.isArray(json) ? json : unwrapList(json);
  const data = rawRows.map((row) => normalizeOrder(row, lookups));

  const rawMeta = !Array.isArray(json) ? (json?.paginationMeta ?? json?.meta) : undefined;
  const limit = Number(rawMeta?.limit ?? query.limit ?? 50);
  const total = Number(rawMeta?.total ?? data.length);
  const page = Number(rawMeta?.page ?? query.page ?? 1);
  const totalPages = Math.max(1, Number(rawMeta?.totalPages ?? Math.ceil(total / Math.max(1, limit))));

  return {
    data,
    paginationMeta: { page, limit, total, totalPages },
  };
}

/** Fetches a single order by ID (`GET /orders/:id`). */
export async function getOrder(id: number, lookups?: RelationLookupMaps): Promise<PosOrder> {
  const json = await apiRequest<MaybeEnvelopedItem<RawPosOrder>>(
    `/orders/${id}`,
    { method: 'GET' },
    `Failed to load order #${id}.`,
  );
  return normalizeOrder(unwrapItem(json), lookups);
}

let cachedOrderCancelStatus = 'cancelled';

function toBackendOrderBusinessStatus(status: string, cancelOverride?: string): string {
  if (status === 'cancelled' || status === 'canceled') {
    return cancelOverride ?? cachedOrderCancelStatus;
  }
  if (status === 'preparing') return 'in_progress';
  return status;
}

function findMatchingOrderCancelEnum(errorMessage: string, alreadyTried: string): string | null {
  const match = errorMessage.match(/must be one of the following values:\s*([^.;\n]+)/i);
  if (!match) return null;
  const allowed = match[1]
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  for (const candidate of ['cancelled', 'canceled', 'voided', 'CANCELLED', 'CANCELED']) {
    const found = allowed.find((v) => v.toLowerCase() === candidate.toLowerCase());
    if (found && found !== alreadyTried) return found;
  }
  return null;
}

/**
 * Builds the whitelisted `POST /orders` body accepted by the NestJS `CreateOrderDto`
 * (`forbidNonWhitelisted: true`): omits server-computed fields (`cashShiftId`, `orderNumber`,
 * `subtotal`, `taxTotal`, `total`, `paidTotal`, `balanceDue`) and null optional IDs.
 */
function buildCreateOrderBody(
  payload: CreateOrderPayload,
  cancelOverride?: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    merchantId: payload.merchantId,
    collaboratorId: payload.collaboratorId,
    type: payload.type,
  };
  if (payload.businessStatus) {
    body.businessStatus = toBackendOrderBusinessStatus(payload.businessStatus, cancelOverride);
  }
  if (payload.customerId != null && Number.isInteger(payload.customerId) && payload.customerId > 0) {
    body.customerId = payload.customerId;
  }
  if (
    payload.type === 'dine_in' &&
    payload.tableId != null &&
    Number.isInteger(payload.tableId) &&
    payload.tableId > 0
  ) {
    body.tableId = payload.tableId;
  }
  if (payload.discountTotal != null && Number.isFinite(payload.discountTotal)) {
    body.discountTotal = payload.discountTotal;
  }
  if (payload.tipTotal != null && Number.isFinite(payload.tipTotal)) {
    body.tipTotal = payload.tipTotal;
  }
  if (payload.type === 'delivery' && payload.deliveryAddress?.trim()) {
    body.deliveryAddress = payload.deliveryAddress.trim();
  }
  if (payload.notes?.trim()) {
    body.notes = payload.notes.trim();
  }
  return body;
}

/** Builds a clean `PUT/PATCH /orders/:id` body matching `UpdateOrderDto` (`PartialType(CreateOrderDto)`). */
function buildUpdateOrderBody(
  payload: UpdateOrderPayload,
  cancelOverride?: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (payload.merchantId != null && payload.merchantId > 0) body.merchantId = payload.merchantId;
  if (payload.collaboratorId != null && payload.collaboratorId > 0) {
    body.collaboratorId = payload.collaboratorId;
  }
  if (payload.customerId != null && payload.customerId > 0) body.customerId = payload.customerId;
  if (payload.type) body.type = payload.type;
  if (payload.type === 'dine_in' && payload.tableId != null && payload.tableId > 0) {
    body.tableId = payload.tableId;
  }
  if (payload.businessStatus) {
    body.businessStatus = toBackendOrderBusinessStatus(payload.businessStatus, cancelOverride);
  }
  if (payload.discountTotal != null && Number.isFinite(payload.discountTotal)) {
    body.discountTotal = payload.discountTotal;
  }
  if (payload.tipTotal != null && Number.isFinite(payload.tipTotal)) {
    body.tipTotal = payload.tipTotal;
  }
  if (payload.deliveryAddress !== undefined && payload.deliveryAddress !== null) {
    body.deliveryAddress = payload.deliveryAddress;
  }
  if (payload.notes !== undefined && payload.notes !== null) {
    body.notes = payload.notes;
  }
  return body;
}

/** Creates a new POS order (`POST /orders`). */
export async function createOrder(
  payload: CreateOrderPayload,
  lookups?: RelationLookupMaps,
): Promise<PosOrder> {
  const body = buildCreateOrderBody(payload);
  try {
    const json = await apiRequest<MaybeEnvelopedItem<RawPosOrder>>(
      '/orders',
      { method: 'POST', body: JSON.stringify(body) },
      'Failed to create order.',
    );
    return normalizeOrder(unwrapItem(json), lookups);
  } catch (err) {
    if (err instanceof ApiError && err.status === 400 && payload.businessStatus === 'cancelled') {
      const alt = findMatchingOrderCancelEnum(err.message, String(body.businessStatus ?? ''));
      if (alt) {
        cachedOrderCancelStatus = alt;
        const retryJson = await apiRequest<MaybeEnvelopedItem<RawPosOrder>>(
          '/orders',
          { method: 'POST', body: JSON.stringify(buildCreateOrderBody(payload, alt)) },
          'Failed to create order.',
        );
        return normalizeOrder(unwrapItem(retryJson), lookups);
      }
    }
    throw err;
  }
}

async function sendUpdateOrderRequest(
  id: number,
  serialized: string,
): Promise<MaybeEnvelopedItem<RawPosOrder>> {
  try {
    return await apiRequest<MaybeEnvelopedItem<RawPosOrder>>(
      `/orders/${id}`,
      { method: 'PUT', body: serialized },
      `Failed to update order #${id}.`,
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return apiRequest<MaybeEnvelopedItem<RawPosOrder>>(
        `/orders/${id}`,
        { method: 'PATCH', body: serialized },
        `Failed to update order #${id}.`,
      );
    }
    throw err;
  }
}

/**
 * Updates an existing POS order (`PUT /orders/:id`, falling back to `PATCH /orders/:id`
 * if the backend route only accepts PATCH).
 */
export async function updateOrder(
  id: number,
  payload: UpdateOrderPayload,
  lookups?: RelationLookupMaps,
): Promise<PosOrder> {
  const body = buildUpdateOrderBody(payload);
  try {
    const json = await sendUpdateOrderRequest(id, JSON.stringify(body));
    return normalizeOrder(unwrapItem(json), lookups);
  } catch (err) {
    if (err instanceof ApiError && err.status === 400 && payload.businessStatus === 'cancelled') {
      const alt = findMatchingOrderCancelEnum(err.message, String(body.businessStatus ?? ''));
      if (alt) {
        cachedOrderCancelStatus = alt;
        const retryJson = await sendUpdateOrderRequest(
          id,
          JSON.stringify(buildUpdateOrderBody(payload, alt)),
        );
        return normalizeOrder(unwrapItem(retryJson), lookups);
      }
    }
    throw err;
  }
}

/** Soft-deletes or removes a POS order (`DELETE /orders/:id`). */
export function deleteOrder(id: number): Promise<void> {
  return apiRequest<void>(
    `/orders/${id}`,
    { method: 'DELETE' },
    `Failed to delete order #${id}.`,
  );
}

async function fetchOptionalList<T>(path: string): Promise<T[]> {
  try {
    const json = await apiRequest<MaybeEnvelopedList<T>>(path, { method: 'GET' }, '');
    return unwrapList(json);
  } catch {
    return [];
  }
}

/**
 * Loads relational lookup directories for Merchant, Table, Collaborator, Customer, and CashShift.
 * Tolerates 403/404 on optional modules so missing entitlements never break Orders Management.
 */
export async function loadOrderRelations(explicitMerchantId?: number): Promise<OrderRelationOptions> {
  const storedUser = getStoredUser();
  const activeMerchantId = explicitMerchantId ?? getCurrentMerchantId() ?? storedUser?.merchant?.id ?? null;

  const [rawTables, rawCollaborators, rawCustomers, rawCashShifts] = await Promise.all([
    fetchOptionalList<Record<string, unknown>>('/tables?limit=100'),
    fetchOptionalList<Record<string, unknown>>('/collaborators?limit=100'),
    fetchOptionalList<Record<string, unknown>>('/customers?limit=100'),
    fetchOptionalList<Record<string, unknown>>('/cash-shifts?limit=100'),
  ]);

  const merchants: OrderMerchantRef[] = [];
  if (activeMerchantId && activeMerchantId > 0) {
    const merchantMeta = storedUser?.merchant as { id: number; name?: string } | undefined;
    const sessionMerchantName = merchantMeta?.name;
    merchants.push({
      id: activeMerchantId,
      name: sessionMerchantName || `Merchant #${activeMerchantId}`,
    });
  }

  const tables: OrderTableRef[] = rawTables
    .filter((t) => String(t.status ?? '').toLowerCase() !== 'deleted')
    .map((t) => ({
      id: Number(t.id),
      number: String(t.number ?? t.name ?? t.id),
      capacity: t.capacity != null ? Number(t.capacity) : null,
      status: t.status != null ? String(t.status) : null,
      location: t.location != null ? String(t.location) : null,
    }))
    .filter((t) => Number.isInteger(t.id) && t.id > 0);

  const collaborators: OrderCollaboratorRef[] = rawCollaborators
    .filter((c) => String(c.status ?? '').toLowerCase() !== 'deleted')
    .map((c) => ({
      id: Number(c.id),
      name: String(c.name ?? `Staff #${c.id}`),
      role: c.role != null ? String(c.role) : null,
      status: c.status != null ? String(c.status) : null,
    }))
    .filter((c) => Number.isInteger(c.id) && c.id > 0);

  const customers: OrderCustomerRef[] = rawCustomers
    .filter((c) => String(c.status ?? '').toLowerCase() !== 'deleted')
    .map((c) => ({
      id: Number(c.id),
      name: String(c.name ?? `Customer #${c.id}`),
      email: c.email != null ? String(c.email) : null,
      phone: c.phone != null ? String(c.phone) : null,
    }))
    .filter((c) => Number.isInteger(c.id) && c.id > 0);

  const cashShifts: OrderCashShiftRef[] = rawCashShifts
    .map((s) => ({
      id: Number(s.id),
      status: s.status != null ? String(s.status) : null,
      cashDrawerId:
        s.cashDrawerId != null
          ? Number(s.cashDrawerId)
          : s.cash_drawer_id != null
          ? Number(s.cash_drawer_id)
          : null,
      openedAt:
        s.openedAt != null
          ? String(s.openedAt)
          : s.opened_at != null
          ? String(s.opened_at)
          : null,
    }))
    .filter((s) => Number.isInteger(s.id) && s.id > 0);

  return {
    merchants,
    tables,
    collaborators,
    customers,
    cashShifts,
  };
}

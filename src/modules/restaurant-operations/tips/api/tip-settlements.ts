import { apiRequest, unwrapItem, type MaybeEnvelopedItem } from '@/shared/api/http';
import { getStoredUser } from '@/platform/auth/lib/auth-storage';
import type {
  TipSettlement,
  TipSettlementStatus,
  SettlementMethod,
  FetchTipSettlementsParams,
  TipSettlementsSummaryMetrics,
  CreateTipSettlementDto,
} from '@/modules/restaurant-operations/tips/types/tip-settlements';

export interface FetchTipSettlementsResponse {
  data: TipSettlement[];
  meta?: {
    total: number;
    company_id: string;
    merchant_id: string;
    indexes_used?: string[];
  };
}

/**
 * Loads tip settlement records via GET /api/tip-settlements (NestJS camelCase query DTO).
 */
export async function fetchTipSettlements(
  params: FetchTipSettlementsParams = {}
): Promise<TipSettlement[]> {
  const query = new URLSearchParams();
  query.append('limit', '100');

  if (params.collaborator_id !== undefined && params.collaborator_id !== '') {
    const collabNum = Number(params.collaborator_id);
    if (Number.isInteger(collabNum) && collabNum > 0) {
      query.append('collaboratorId', String(collabNum));
    }
  }
  if (params.shift_id !== undefined && params.shift_id !== '') {
    const shiftNum = Number(params.shift_id);
    if (Number.isInteger(shiftNum) && shiftNum > 0) {
      query.append('shiftId', String(shiftNum));
    }
  }
  if (params.settlement_method && params.settlement_method !== 'ALL') {
    query.append('settlementMethod', String(params.settlement_method).toLowerCase());
  }

  const path = `/tip-settlements?${query.toString()}`;

  const json = await apiRequest<FetchTipSettlementsResponse | TipSettlement[]>(
    path,
    { method: 'GET' },
    'Failed to load tip settlements. Please try again.',
  );
  let rawSettlements: Array<TipSettlement | Record<string, unknown>> = [];

  if (Array.isArray(json)) {
    rawSettlements = json;
  } else if (json && Array.isArray(json.data)) {
    rawSettlements = json.data;
  }

  let normalized = rawSettlements.map(normalizeTipSettlement);

  // Client-side filtering for fields not present in backend GetTipSettlementQueryDto
  if (params.status && params.status !== 'ALL') {
    normalized = normalized.filter((s) => s.status === params.status);
  }
  if (params.order_id !== undefined && params.order_id !== '') {
    normalized = normalized.filter((s) => String(s.order_id ?? '') === String(params.order_id));
  }
  if (params.search && params.search.trim() !== '') {
    const term = params.search.trim().toLowerCase();
    normalized = normalized.filter((s) => {
      const fullName = s.collaborator
        ? `${s.collaborator.first_name ?? ''} ${s.collaborator.last_name ?? ''}`.trim().toLowerCase()
        : '';
      return (
        `#stl-${s.id}`.toLowerCase().includes(term) ||
        `#clb-${s.collaborator_id}`.toLowerCase().includes(term) ||
        (s.shift_id != null && `#sft-${s.shift_id}`.toLowerCase().includes(term)) ||
        (s.order_id != null && `#ord-${s.order_id}`.toLowerCase().includes(term)) ||
        fullName.includes(term)
      );
    });
  }
  if (params.date_from) {
    const fromMs = new Date(params.date_from).getTime();
    if (!Number.isNaN(fromMs)) {
      normalized = normalized.filter((s) => {
        const ts = s.settled_at || s.created_at;
        return !ts || new Date(ts).getTime() >= fromMs;
      });
    }
  }
  if (params.date_to) {
    const toMs = new Date(`${params.date_to}T23:59:59.999Z`).getTime();
    if (!Number.isNaN(toMs)) {
      normalized = normalized.filter((s) => {
        const ts = s.settled_at || s.created_at;
        return !ts || new Date(ts).getTime() <= toMs;
      });
    }
  }

  return normalized;
}

/**
 * Creates a new TipSettlement record via POST /api/tip-settlements using backend camelCase DTO.
 */
export async function createTipSettlement(dto: CreateTipSettlementDto): Promise<TipSettlement> {
  const storedUser = getStoredUser();
  const resolvedSettledBy = Number(dto.settled_by ?? storedUser?.id ?? 1);

  const backendPayload = {
    collaboratorId: Number(dto.collaborator_id),
    shiftId: Number(dto.shift_id),
    totalAmount: Number(dto.total_amount),
    settlementMethod: String(dto.settlement_method).toLowerCase(),
    settledBy: Number.isInteger(resolvedSettledBy) && resolvedSettledBy > 0 ? resolvedSettledBy : 1,
  };

  const json = await apiRequest<MaybeEnvelopedItem<TipSettlement>>(
    '/tip-settlements',
    { method: 'POST', body: JSON.stringify(backendPayload) },
    'Failed to create tip settlement.',
  );
  return normalizeTipSettlement(unwrapItem(json));
}

/**
 * Updates a TipSettlement status (e.g. SETTLED via PATCH /api/tip-settlements/liquidated).
 */
export async function updateTipSettlementStatus(
  id: number,
  status: TipSettlementStatus,
  settledBy?: number | string | null,
  notes?: string
): Promise<TipSettlement> {
  if (status === 'SETTLED') {
    const json = await apiRequest<
      { data?: TipSettlement | TipSettlement[] } | TipSettlement | TipSettlement[]
    >(
      '/tip-settlements/liquidated',
      {
        method: 'PATCH',
        body: JSON.stringify({ settlementIds: [Number(id)] }),
      },
      'Failed to liquidate tip settlement.',
    );

    const payload =
      json && typeof json === 'object' && 'data' in json && json.data !== undefined
        ? json.data
        : json;
    const item = Array.isArray(payload) ? payload[0] : payload;
    return normalizeTipSettlement(
      (item as TipSettlement | Record<string, unknown>) ?? {
        id,
        status: 'SETTLED',
        settled_by: settledBy ?? null,
        settled_at: new Date().toISOString(),
        notes,
      },
    );
  }

  const json = await apiRequest<MaybeEnvelopedItem<TipSettlement>>(
    `/tip-settlements/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        ...(settledBy ? { settledBy: Number(settledBy) } : {}),
      }),
    },
    'Failed to update settlement status.',
  );
  return normalizeTipSettlement({
    ...(unwrapItem(json) as unknown as Record<string, unknown>),
    status,
    notes,
  });
}

export function normalizeTipSettlement(
  raw: TipSettlement | Record<string, unknown>,
): TipSettlement {
  const item = raw as Record<string, unknown>;

  // If already canonical snake_case (no camelCase backend properties), preserve shape cleanly
  const isBackendCamel =
    'totalAmount' in item ||
    'settlementMethod' in item ||
    'collaboratorId' in item ||
    'shiftId' in item;

  if (!isBackendCamel) {
    const typed = raw as TipSettlement;
    const rawStatus = String(typed.status ?? '').toUpperCase();
    return {
      ...typed,
      total_amount: Number(typed.total_amount) || 0,
      settlement_method: String(typed.settlement_method ?? 'CASH').toUpperCase() as SettlementMethod,
      status: (rawStatus === 'LIQUIDATED' ? 'SETTLED' : rawStatus || 'PENDING') as TipSettlementStatus,
    };
  }

  const nestedCollab = item.collaborator as
    | { id?: number; name?: string; first_name?: string; last_name?: string; email?: string; role?: string }
    | undefined;
  let normalizedCollab: TipSettlement['collaborator'];
  if (nestedCollab) {
    if (nestedCollab.first_name || nestedCollab.last_name) {
      normalizedCollab = {
        id: Number(nestedCollab.id ?? item.collaboratorId ?? 0),
        first_name: nestedCollab.first_name ?? '',
        last_name: nestedCollab.last_name ?? '',
        email: nestedCollab.email,
        role: nestedCollab.role,
      };
    } else if (nestedCollab.name) {
      const parts = nestedCollab.name.trim().split(/\s+/);
      normalizedCollab = {
        id: Number(nestedCollab.id ?? item.collaboratorId ?? 0),
        first_name: parts[0] ?? nestedCollab.name,
        last_name: parts.slice(1).join(' '),
        email: nestedCollab.email,
        role: nestedCollab.role,
      };
    }
  }

  const nestedSettledBy = item.settledBy as
    | { id?: number; name?: string; email?: string }
    | number
    | null
    | undefined;
  const settledById =
    nestedSettledBy && typeof nestedSettledBy === 'object'
      ? nestedSettledBy.id ?? null
      : (nestedSettledBy as number | null | undefined) ?? null;
  const settledByUser =
    nestedSettledBy && typeof nestedSettledBy === 'object'
      ? {
          id: Number(nestedSettledBy.id ?? 0),
          name: nestedSettledBy.name || nestedSettledBy.email || `User #${nestedSettledBy.id}`,
          email: nestedSettledBy.email,
        }
      : undefined;

  const settledAt = (item.settledAt ?? item.settled_at ?? null) as string | null;
  const rawStatus = String(item.status ?? '').toUpperCase();
  const status: TipSettlementStatus =
    rawStatus === 'LIQUIDATED' || rawStatus === 'SETTLED'
      ? 'SETTLED'
      : rawStatus === 'CANCELLED'
      ? 'CANCELLED'
      : settledAt
      ? 'SETTLED'
      : 'PENDING';

  return {
    id: Number(item.id ?? 0),
    company_id: String(item.companyId ?? item.company_id ?? ''),
    merchant_id: String(item.merchantId ?? item.merchant_id ?? ''),
    collaborator_id: Number(item.collaboratorId ?? item.collaborator_id ?? nestedCollab?.id ?? 0),
    shift_id: (item.shiftId ?? item.shift_id ?? undefined) as number | string | undefined,
    order_id:
      item.orderId != null || item.order_id != null
        ? Number(item.orderId ?? item.order_id)
        : null,
    total_amount: Number(item.totalAmount ?? item.total_amount ?? 0) || 0,
    settlement_method: String(
      item.settlementMethod ?? item.settlement_method ?? 'CASH',
    ).toUpperCase() as SettlementMethod,
    status,
    settled_at: settledAt,
    settled_by: settledById,
    created_at: (item.createdAt ?? item.created_at) as string | undefined,
    notes: item.notes as string | undefined,
    collaborator: normalizedCollab,
    settledByUser,
  };
}

export function formatSettlementCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSettlementDateTime(isoString?: string | null): string {
  if (!isoString) return 'Pending Execution';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return 'Pending Execution';
  
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export function calculateTipSettlementsSummaryMetrics(
  settlements: TipSettlement[]
): TipSettlementsSummaryMetrics {
  const settledList = settlements.filter((s) => s.status === 'SETTLED');
  const pendingList = settlements.filter((s) => s.status === 'PENDING');
  const cancelledList = settlements.filter((s) => s.status === 'CANCELLED');

  const totalSettledAmount = settledList.reduce((acc, s) => acc + s.total_amount, 0);

  const cashAmount = settlements
    .filter((s) => s.settlement_method === 'CASH' && s.status === 'SETTLED')
    .reduce((acc, s) => acc + s.total_amount, 0);

  const payrollAmount = settlements
    .filter((s) => s.settlement_method === 'PAYROLL' && s.status === 'SETTLED')
    .reduce((acc, s) => acc + s.total_amount, 0);

  const bankTransferAmount = settlements
    .filter((s) => s.settlement_method === 'BANK_TRANSFER' && s.status === 'SETTLED')
    .reduce((acc, s) => acc + s.total_amount, 0);

  const avgSettledAmount =
    settledList.length > 0 ? totalSettledAmount / settledList.length : 0;

  return {
    totalSettledAmount,
    totalCount: settlements.length,
    settledCount: settledList.length,
    pendingCount: pendingList.length,
    cancelledCount: cancelledList.length,
    avgSettledAmount,
    cashAmount,
    payrollAmount,
    bankTransferAmount,
  };
}

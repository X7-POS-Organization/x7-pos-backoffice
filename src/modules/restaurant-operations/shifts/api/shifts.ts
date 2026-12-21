import {
  apiRequest,
  getActiveSuperAdminMerchantId,
  unwrapItem,
  unwrapList,
  type MaybeEnvelopedItem,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { getStoredUser } from '@/platform/auth/lib/auth-storage';
import { ApiError } from '@/shared/lib/api-error';
import type {
  ShiftAssignment,
  CreateShiftAssignmentDto,
  UpdateShiftAssignmentDto,
  Collaborator,
  ShiftTemplatePreset,
  ShiftSwapRequest,
  ShiftSwapStatus,
  OpenShift,
  CreateOpenShiftDto,
  OpenShiftFilterParams,
  LaborForecastingSummary,
  LaborForecastingFilterParams,
  UpdateLaborBudgetTargetsDto,
} from '@/modules/restaurant-operations/shifts/types/shifts';

export const SHIFT_PRESETS: ShiftTemplatePreset[] = [
  { id: 'p1', name: 'Morning Opening', startTime: '07:00 AM', endTime: '03:00 PM', defaultHours: 8, breakDuration: 30 },
  { id: 'p2', name: 'Mid-Day Support', startTime: '11:00 AM', endTime: '07:00 PM', defaultHours: 8, breakDuration: 30 },
  { id: 'p3', name: 'Peak Dinner', startTime: '04:00 PM', endTime: '11:00 PM', defaultHours: 7, breakDuration: 30 },
  { id: 'p4', name: 'Closing Shift', startTime: '05:00 PM', endTime: '01:00 AM', defaultHours: 8, breakDuration: 45 },
  { id: 'p5', name: 'Bar Night', startTime: '06:00 PM', endTime: '02:00 AM', defaultHours: 8, breakDuration: 45 },
];

export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const cleaned = timeStr.trim().toUpperCase();
  const isPM = cleaned.includes('PM');
  const isAM = cleaned.includes('AM');
  const rawTime = cleaned.replace(/AM|PM/g, '').trim();
  const parts = rawTime.split(':');
  let hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;

  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

export function parseShiftInterval(
  dateStr: string,
  startTimeStr: string,
  endTimeStr: string
): { startMs: number; endMs: number } {
  const startMin = parseTimeToMinutes(startTimeStr);
  let endMin = parseTimeToMinutes(endTimeStr);

  if (endMin <= startMin) {
    endMin += 24 * 60;
  }

  const baseDate = new Date(`${dateStr}T00:00:00`).getTime();
  return {
    startMs: baseDate + startMin * 60 * 1000,
    endMs: baseDate + endMin * 60 * 1000,
  };
}

export function findOverlappingShift(
  shifts: ShiftAssignment[],
  collaboratorId: string,
  dateStr: string,
  startTimeStr: string,
  endTimeStr: string,
  excludeShiftId?: string
): ShiftAssignment | undefined {
  const candidate = parseShiftInterval(dateStr, startTimeStr, endTimeStr);

  return shifts.find((s) => {
    if (s.collaboratorId !== collaboratorId) return false;
    if (excludeShiftId && s.id === excludeShiftId) return false;

    const existing = parseShiftInterval(s.date, s.startTime, s.endTime);
    return candidate.startMs < existing.endMs && existing.startMs < candidate.endMs;
  });
}

export function calculateProjectedWeeklyHours(
  shifts: ShiftAssignment[],
  collaboratorId: string,
  candidateHours: number,
  excludeShiftId?: string
): number {
  const existingSum = shifts
    .filter((s) => s.collaboratorId === collaboratorId && s.id !== excludeShiftId)
    .reduce((acc, s) => acc + (s.hours || 0), 0);

  return existingSum + candidateHours;
}

type BackendShiftRole =
  | 'waiter'
  | 'cook'
  | 'bartender'
  | 'host'
  | 'cashier'
  | 'manager'
  | 'busser'
  | 'delivery';

function toBackendShiftRole(role?: string): BackendShiftRole {
  const lower = String(role ?? '').toLowerCase().trim();
  if (lower.includes('cook') || lower.includes('kitchen') || lower.includes('chef')) return 'cook';
  if (lower.includes('bartend') || lower.includes('bar')) return 'bartender';
  if (lower.includes('host')) return 'host';
  if (lower.includes('cash')) return 'cashier';
  if (lower.includes('manager') || lower.includes('supervis') || lower.includes('admin')) {
    return 'manager';
  }
  if (lower.includes('buss')) return 'busser';
  if (lower.includes('deliver') || lower.includes('driver')) return 'delivery';
  return 'waiter';
}

function formatIsoTo12Hour(iso?: string | null): string {
  if (!iso) return '09:00 AM';
  // Already formatted like "08:00 AM"
  if (/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(iso.trim())) return iso.trim();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '09:00 AM';
  const hours24 = d.getHours();
  const mins = d.getMinutes();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const h12 = hours24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

function toLocalDateYmd(iso?: string | null): string {
  if (!iso) return new Date().toISOString().split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return iso.trim();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function combineDateAndTimeToIso(dateYmd: string, timeStr: string, addDayIfBeforeStart?: Date): string {
  const minutes = parseTimeToMinutes(timeStr);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const base = new Date(`${dateYmd}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    return new Date().toISOString();
  }
  base.setHours(hours, mins, 0, 0);
  if (addDayIfBeforeStart && base.getTime() <= addDayIfBeforeStart.getTime()) {
    base.setDate(base.getDate() + 1);
  }
  return base.toISOString();
}

function normalizeCollaboratorRecord(raw: Collaborator | Record<string, unknown>): Collaborator {
  const item = raw as Record<string, unknown>;
  const name =
    (item.name as string | undefined) ||
    `${(item.first_name as string | undefined) ?? ''} ${(item.last_name as string | undefined) ?? ''}`.trim() ||
    `Collaborator #${item.id ?? ''}`;
  const rawRole = String(item.role ?? 'Staff');
  const displayRole = rawRole.charAt(0).toUpperCase() + rawRole.slice(1);
  return {
    id: String(item.id ?? ''),
    name,
    role: displayRole,
    department: (item.department as string | undefined) || 'Operations',
    avatarUrl: (item.avatarUrl ?? item.avatar_url) as string | undefined,
    email: item.email as string | undefined,
  };
}

function isSoftDeletedRecord(raw: ShiftAssignment | Record<string, unknown>): boolean {
  const item = raw as Record<string, unknown>;
  const status = String(item.status ?? '').toLowerCase();
  if (status === 'deleted' || status === 'cancelled' || status === 'canceled') return true;
  const nestedShift = item.shift as { status?: unknown } | undefined;
  const shiftStatus = String(nestedShift?.status ?? '').toLowerCase();
  if (shiftStatus === 'deleted' || shiftStatus === 'cancelled' || shiftStatus === 'canceled') {
    return true;
  }
  return false;
}

function normalizeShiftRecord(
  raw: ShiftAssignment | Record<string, unknown>,
  source: 'assignment' | 'shift' = 'shift',
): ShiftAssignment {
  const item = raw as Record<string, unknown>;
  // Already in UI ShiftAssignment shape (e.g. unit test mocks)
  if (typeof item.date === 'string' && typeof item.collaboratorName === 'string') {
    return raw as ShiftAssignment;
  }

  const nestedCollab = item.collaborator as { id?: number | string; name?: string; role?: string } | undefined;
  const nestedShift = item.shift as
    | { id?: number | string; status?: string; startTime?: string; start_time?: string; endTime?: string; end_time?: string; role?: string }
    | undefined;
  const startRaw = (item.startTime ?? item.start_time ?? nestedShift?.startTime ?? nestedShift?.start_time) as
    | string
    | undefined;
  const endRaw = (item.endTime ?? item.end_time ?? nestedShift?.endTime ?? nestedShift?.end_time) as
    | string
    | undefined;
  const date = toLocalDateYmd(startRaw);
  const startTime = formatIsoTo12Hour(startRaw);
  const endTime = endRaw ? formatIsoTo12Hour(endRaw) : '05:00 PM';

  let hours = Number(item.hours ?? 0);
  if (!hours && startRaw && endRaw) {
    const diff = (new Date(endRaw).getTime() - new Date(startRaw).getTime()) / 3_600_000;
    hours = diff > 0 ? Math.round(diff * 100) / 100 : 8;
  } else if (!hours) {
    hours = 8;
  }

  const rawStatus = String(item.status ?? nestedShift?.status ?? 'active').toLowerCase();
  const uiStatus: ShiftAssignment['status'] =
    rawStatus === 'draft'
      ? 'draft'
      : rawStatus === 'absent'
      ? 'absent'
      : rawStatus === 'completed' || rawStatus === 'confirmed'
      ? 'confirmed'
      : 'published';

  const rawRole = String(
    item.roleDuringShift ?? item.role ?? nestedShift?.role ?? nestedCollab?.role ?? 'Staff',
  );
  const displayRole = rawRole.charAt(0).toUpperCase() + rawRole.slice(1);

  const resolvedShiftId = String(item.shiftId ?? item.shift_id ?? nestedShift?.id ?? item.id ?? '');
  const assignmentId =
    source === 'assignment' && item.id != null ? String(item.id) : undefined;

  return {
    id: resolvedShiftId,
    ...(assignmentId ? { assignmentId } : {}),
    collaboratorId: String(item.collaboratorId ?? item.collaborator_id ?? nestedCollab?.id ?? ''),
    collaboratorName:
      nestedCollab?.name ||
      (item.collaboratorId ?? item.collaborator_id
        ? `Collaborator #${item.collaboratorId ?? item.collaborator_id}`
        : 'Unassigned'),
    role: displayRole,
    department: (item.department as string | undefined) || 'Operations',
    date,
    startTime,
    endTime,
    presetName: (item.presetName as string | undefined) || 'Scheduled Shift',
    status: uiStatus,
    hours,
    breakDuration: Number(item.breakDuration ?? 30),
    assignedRole: displayRole,
    notes: item.notes as string | undefined,
  };
}

export async function fetchCollaborators(): Promise<Collaborator[]> {
  const data = await apiRequest<MaybeEnvelopedList<Collaborator>>(
    '/collaborators?limit=100',
    { method: 'GET' },
    'Failed to fetch collaborators.',
  );
  return unwrapList(data).map(normalizeCollaboratorRecord);
}

export async function fetchOpenShifts(
  params?: OpenShiftFilterParams
): Promise<OpenShift[]> {
  const query = new URLSearchParams();
  if (params?.merchant_id) query.set('merchant_id', params.merchant_id);
  if (params?.role && params.role !== 'ALL') query.set('role', params.role);
  if (params?.startDate) query.set('date_range_start', params.startDate);
  if (params?.endDate) query.set('date_range_end', params.endDate);

  const data = await apiRequest<MaybeEnvelopedList<OpenShift>>(
    `/v1/open-shifts?${query.toString()}`,
    { method: 'GET' },
    'Failed to fetch open shifts.',
  );
  return unwrapList(data);
}

export async function publishOpenShift(
  dto: CreateOpenShiftDto
): Promise<OpenShift> {
  const estimatedGrossEarnings = dto.hours * dto.hourlyRate;
  return apiRequest<OpenShift>(
    '/v1/open-shifts',
    {
      method: 'POST',
      body: JSON.stringify({
        ...dto,
        collaborator_id: null,
        status: 'OPEN_FOR_PICKUP',
        estimated_gross_earnings: estimatedGrossEarnings,
      }),
    },
    'Failed to publish open shift.',
  );
}

export async function claimOpenShift(
  shiftId: string,
  collaboratorId: string,
  collaboratorName: string,
  userRole: string,
  userWeeklyHours = 0,
  _userShifts: ShiftAssignment[] = []
): Promise<{
  openShift: OpenShift;
  shiftAssignment?: ShiftAssignment;
  overtimeTriggered: boolean;
  message: string;
}> {
  void _userShifts;
  return apiRequest(
    `/v1/open-shifts/${shiftId}/claim`,
    {
      method: 'POST',
      body: JSON.stringify({
        collaborator_id: collaboratorId,
        collaborator_name: collaboratorName,
        user_role: userRole,
        user_weekly_hours: userWeeklyHours,
      }),
    },
    'Failed to claim open shift.',
  );
}

export async function approveOpenShiftPickup(
  shiftId: string,
  requestId: string,
  approvedBy = 'Carlos Mendoza (Supervisor)'
): Promise<{ openShift: OpenShift; shiftAssignment: ShiftAssignment }> {
  return apiRequest<{ openShift: OpenShift; shiftAssignment: ShiftAssignment }>(
    `/v1/open-shifts/${shiftId}/pickup-requests/${requestId}/approve`,
    { method: 'POST', body: JSON.stringify({ approved_by: approvedBy }) },
    'Failed to approve pickup request.',
  );
}

export async function rejectOpenShiftPickup(
  shiftId: string,
  requestId: string,
  reason: string,
  rejectedBy = 'Carlos Mendoza (Supervisor)'
): Promise<OpenShift> {
  return apiRequest<OpenShift>(
    `/v1/open-shifts/${shiftId}/pickup-requests/${requestId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason, rejected_by: rejectedBy }),
    },
    'Failed to reject pickup request.',
  );
}

export async function cancelOpenShift(shiftId: string): Promise<boolean> {
  await apiRequest<void>(
    `/v1/open-shifts/${shiftId}`,
    { method: 'DELETE' },
    'Failed to cancel open shift.',
  );
  return true;
}

export async function fetchShiftAssignments(
  startDate?: string,
  endDate?: string
): Promise<ShiftAssignment[]> {
  const query = new URLSearchParams();
  query.set('limit', '100');
  if (startDate) query.set('startDate', startDate);
  if (endDate) query.set('endDate', endDate);

  const [assignmentsRes, shiftsRes] = await Promise.allSettled([
    apiRequest<MaybeEnvelopedList<ShiftAssignment>>(
      '/shift-assignments?limit=100',
      { method: 'GET' },
      'Failed to fetch shift assignments.',
    ),
    apiRequest<MaybeEnvelopedList<ShiftAssignment>>(
      `/shifts?${query.toString()}`,
      { method: 'GET' },
      'Failed to fetch shifts.',
    ),
  ]);

  const rawAssignments =
    assignmentsRes.status === 'fulfilled' ? unwrapList(assignmentsRes.value) : [];
  const rawShifts =
    shiftsRes.status === 'fulfilled' ? unwrapList(shiftsRes.value) : [];

  // Track shifts explicitly marked deleted so linked shift-assignments don't resurrect them
  const deletedShiftIds = new Set<string>();
  for (const raw of rawShifts) {
    if (isSoftDeletedRecord(raw)) {
      const rec = raw as unknown as Record<string, unknown>;
      if (rec.id != null) deletedShiftIds.add(String(rec.id));
    }
  }

  const assignmentList = rawAssignments
    .filter((raw) => !isSoftDeletedRecord(raw))
    .map((raw) => normalizeShiftRecord(raw, 'assignment'))
    .filter((a) => !deletedShiftIds.has(String(a.id)));

  const shiftList = rawShifts
    .filter((raw) => !isSoftDeletedRecord(raw))
    .map((raw) => normalizeShiftRecord(raw, 'shift'));

  // Merge: prefer ShiftAssignment records (which include collaborator), plus any unassigned Shifts
  const coveredShiftIds = new Set(assignmentList.map((a) => String(a.id)));
  const merged = [
    ...assignmentList,
    ...shiftList.filter((s) => !coveredShiftIds.has(String(s.id))),
  ];

  if (startDate || endDate) {
    return merged.filter((s) => {
      if (startDate && s.date < startDate) return false;
      if (endDate && s.date > endDate) return false;
      return true;
    });
  }
  return merged;
}

export async function createShiftAssignment(
  dto: CreateShiftAssignmentDto
): Promise<ShiftAssignment> {
  const storedUser = getStoredUser();
  const superAdminMerchantId = getActiveSuperAdminMerchantId();
  const resolvedMerchantId = Number(
    superAdminMerchantId ||
      (storedUser as { merchant?: { id?: number }; merchantId?: number } | null)?.merchant?.id ||
      (storedUser as { merchantId?: number } | null)?.merchantId ||
      1,
  );

  const startIso = combineDateAndTimeToIso(dto.date, dto.startTime);
  const endIso = combineDateAndTimeToIso(dto.date, dto.endTime, new Date(startIso));
  const backendRole = toBackendShiftRole(dto.assignedRole || dto.role);

  const shiftRes = await apiRequest<MaybeEnvelopedItem<Record<string, unknown>>>(
    '/shifts',
    {
      method: 'POST',
      body: JSON.stringify({
        merchantId: Number.isInteger(resolvedMerchantId) && resolvedMerchantId > 0 ? resolvedMerchantId : 1,
        startTime: startIso,
        endTime: endIso,
        role: backendRole,
        status: 'active',
      }),
    },
    'Failed to create shift.',
  );

  const createdShift = unwrapItem(shiftRes);
  const shiftId = Number(createdShift?.id ?? 0);
  const collabIdNum = Number(dto.collaboratorId);

  if (shiftId > 0 && Number.isInteger(collabIdNum) && collabIdNum > 0) {
    try {
      await apiRequest(
        '/shift-assignments',
        {
          method: 'POST',
          body: JSON.stringify({
            shiftId,
            collaboratorId: collabIdNum,
            roleDuringShift: backendRole,
            startTime: startIso,
            endTime: endIso,
            status: 'active',
          }),
        },
        'Failed to assign collaborator to shift.',
      );
    } catch {
      // Shift itself was created; assignment error is non-fatal (e.g. scope/overlap)
    }
  }

  return {
    id: shiftId > 0 ? String(shiftId) : String(createdShift?.id ?? Date.now()),
    collaboratorId: dto.collaboratorId,
    collaboratorName: dto.collaboratorName,
    role: dto.role,
    department: dto.department,
    avatarUrl: dto.avatarUrl,
    date: dto.date,
    startTime: dto.startTime,
    endTime: dto.endTime,
    presetName: dto.presetName,
    status: dto.status ?? 'published',
    hours: dto.hours,
    breakDuration: dto.breakDuration,
    assignedRole: dto.assignedRole,
    notes: dto.notes,
  };
}

export async function updateShiftAssignment(
  id: string,
  dto: UpdateShiftAssignmentDto
): Promise<ShiftAssignment> {
  const payload: Record<string, unknown> = {};
  if (dto.date && dto.startTime) {
    const startIso = combineDateAndTimeToIso(dto.date, dto.startTime);
    payload.startTime = startIso;
    if (dto.endTime) {
      payload.endTime = combineDateAndTimeToIso(dto.date, dto.endTime, new Date(startIso));
    }
  }
  if (dto.role || dto.assignedRole) {
    payload.role = toBackendShiftRole(dto.assignedRole || dto.role);
  }

  const res = await apiRequest<MaybeEnvelopedItem<Record<string, unknown>>>(
    `/shifts/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Failed to update shift assignment.',
  );
  return normalizeShiftRecord(unwrapItem(res));
}

async function removeSingleShiftAssignment(shiftId: string, assignmentId: string): Promise<boolean> {
  const attempts: Array<{ path: string; init: RequestInit }> = [
    { path: `/shift-assignments/${assignmentId}`, init: { method: 'DELETE' } },
    { path: `/shift-assignment/${assignmentId}`, init: { method: 'DELETE' } },
    { path: `/shifts/${shiftId}/assignments/${assignmentId}`, init: { method: 'DELETE' } },
    {
      path: `/shift-assignments/${assignmentId}`,
      init: { method: 'PATCH', body: JSON.stringify({ status: 'deleted' }) },
    },
    {
      path: `/shift-assignments/${assignmentId}`,
      init: { method: 'PUT', body: JSON.stringify({ status: 'deleted' }) },
    },
  ];

  let lastNon404Error: unknown = null;
  for (const attempt of attempts) {
    try {
      await apiRequest<void>(
        attempt.path,
        attempt.init,
        `Failed to remove shift assignment #${assignmentId}.`,
      );
      return true;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        continue;
      }
      lastNon404Error = err;
    }
  }

  if (lastNon404Error) {
    throw lastNon404Error;
  }
  return false;
}

export async function deleteShiftAssignment(
  id: string,
  assignmentId?: string,
): Promise<boolean> {
  // 1. Discover every active shift-assignment linked to this shift (by prop, filtered query, full list, or embedded on /shifts/:id)
  const assignmentIdsToDelete = new Set<string>();
  if (assignmentId) assignmentIdsToDelete.add(String(assignmentId));

  const collectFromList = (rows: Array<Record<string, unknown>>, matchAll = false) => {
    for (const raw of rows) {
      if (isSoftDeletedRecord(raw)) continue;
      const nestedShift = raw.shift as { id?: number | string } | undefined;
      const linkedShiftId = String(raw.shiftId ?? raw.shift_id ?? nestedShift?.id ?? '');
      const rawId = raw.id ?? raw.assignmentId ?? raw.shiftAssignmentId;
      if ((matchAll || linkedShiftId === String(id)) && rawId != null) {
        assignmentIdsToDelete.add(String(rawId));
      }
    }
  };

  const discoveryCalls: Array<{ path: string; matchAll: boolean }> = [
    { path: `/shift-assignments?shiftId=${encodeURIComponent(id)}&limit=50`, matchAll: true },
    { path: '/shift-assignments?limit=50', matchAll: false },
    { path: '/shift-assignments?limit=100', matchAll: false },
  ];

  for (const call of discoveryCalls) {
    try {
      const rawList = await apiRequest<MaybeEnvelopedList<Record<string, unknown>>>(
        call.path,
        { method: 'GET' },
        '',
      );
      collectFromList(unwrapList(rawList), call.matchAll);
      if (assignmentIdsToDelete.size > 0) break;
    } catch {
      // Try next discovery query
    }
  }

  // Fallback: inspect GET /shifts/:id in case assignments are embedded on the shift entity
  if (assignmentIdsToDelete.size === 0) {
    try {
      const shiftDetail = await apiRequest<MaybeEnvelopedItem<Record<string, unknown>>>(
        `/shifts/${id}`,
        { method: 'GET' },
        '',
      );
      const unwrapped = unwrapItem(shiftDetail) as Record<string, unknown> | undefined;
      const embedded = (unwrapped?.shiftAssignments ??
        unwrapped?.shift_assignments ??
        unwrapped?.assignments) as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(embedded)) {
        collectFromList(embedded, true);
      }
    } catch {
      // Non-fatal
    }
  }

  // 2. Remove every linked assignment before deleting /shifts/:id
  let deletedAnyAssignment = false;
  for (const aId of assignmentIdsToDelete) {
    const removed = await removeSingleShiftAssignment(id, aId);
    if (removed) deletedAnyAssignment = true;
  }

  // 3. Delete the parent operational shift (/shifts/:id)
  try {
    await apiRequest<void>(
      `/shifts/${id}`,
      { method: 'DELETE' },
      'Failed to delete shift.',
    );
  } catch (err) {
    if (deletedAnyAssignment && err instanceof ApiError && err.status === 404) {
      return true;
    }
    throw err;
  }
  return true;
}

export async function publishWeeklyRoster(
  startDate: string,
  endDate: string
): Promise<{ updatedCount: number; shifts: ShiftAssignment[] }> {
  return apiRequest<{ updatedCount: number; shifts: ShiftAssignment[] }>(
    '/shifts/publish',
    { method: 'POST', body: JSON.stringify({ startDate, endDate }) },
    'Failed to publish weekly roster.',
  );
}

export interface ShiftSwapFilterParams {
  merchant_id?: string;
  status?: ShiftSwapStatus | 'ALL';
  startDate?: string;
  endDate?: string;
  requester_id?: string;
  recipient_id?: string;
  search?: string;
}

export async function fetchShiftSwapRequests(
  params?: ShiftSwapFilterParams
): Promise<ShiftSwapRequest[]> {
  const query = new URLSearchParams();
  if (params?.merchant_id) query.set('merchant_id', params.merchant_id);
  if (params?.status && params.status !== 'ALL') query.set('status', params.status);
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  if (params?.requester_id) query.set('requester_id', params.requester_id);
  if (params?.recipient_id) query.set('recipient_id', params.recipient_id);

  try {
    const data = await apiRequest<MaybeEnvelopedList<ShiftSwapRequest>>(
      `/v1/shift-swaps?${query.toString()}`,
      { method: 'GET' },
      'Failed to fetch shift swaps.',
    );
    return unwrapList(data);
  } catch (err) {
    // Backend does not expose /v1/shift-swaps yet; return empty list cleanly instead of failing the view
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function approveShiftSwapRequest(
  swapId: string,
  approvedBy = 'Carlos Mendoza (Floor Manager)'
): Promise<{ swap: ShiftSwapRequest; shift: ShiftAssignment }> {
  return apiRequest<{ swap: ShiftSwapRequest; shift: ShiftAssignment }>(
    `/v1/shift-swaps/${swapId}/approve`,
    { method: 'POST', body: JSON.stringify({ approved_by: approvedBy }) },
    'Failed to approve shift swap.',
  );
}

export async function rejectShiftSwapRequest(
  swapId: string,
  reason: string,
  rejectedBy = 'Carlos Mendoza (Supervisor)'
): Promise<ShiftSwapRequest> {
  return apiRequest<ShiftSwapRequest>(
    `/v1/shift-swaps/${swapId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason, rejected_by: rejectedBy }),
    },
    'Failed to reject shift swap.',
  );
}

export async function createShiftSwapRequest(
  dto: Omit<ShiftSwapRequest, 'id' | 'createdAt' | 'status'>
): Promise<ShiftSwapRequest> {
  return apiRequest<ShiftSwapRequest>(
    '/v1/shift-swaps',
    { method: 'POST', body: JSON.stringify(dto) },
    'Failed to create shift swap request.',
  );
}

export async function fetchMyShiftAssignments(
  startDate?: string,
  endDate?: string,
  collaboratorId = ''
): Promise<ShiftAssignment[]> {
  const query = new URLSearchParams();
  if (startDate) query.set('start_date', startDate);
  if (endDate) query.set('end_date', endDate);
  if (collaboratorId) query.set('collaborator_id', collaboratorId);

  const data = await apiRequest<MaybeEnvelopedList<ShiftAssignment>>(
    `/v1/shift-assignments/me?${query.toString()}`,
    { method: 'GET' },
    'Failed to fetch personal shifts.',
  );
  return unwrapList(data);
}

export async function submitShiftAbsenceNotice(
  shiftId: string,
  reason: string,
  notes?: string
): Promise<ShiftAssignment> {
  return apiRequest<ShiftAssignment>(
    `/v1/shift-assignments/${shiftId}/absence`,
    { method: 'POST', body: JSON.stringify({ reason, notes }) },
    'Failed to submit absence notice.',
  );
}

export function generateShiftICS(shifts: ShiftAssignment[], collaboratorName = 'Collaborator'): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//X7 POS Restaurant Operations//Personal Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${collaboratorName} Work Schedule`,
  ];

  const formatICSDate = (dateStr: string, timeStr: string): string => {
    const cleanTime = timeStr.trim().toUpperCase();
    const isPM = cleanTime.includes('PM');
    const isAM = cleanTime.includes('AM');
    const raw = cleanTime.replace(/AM|PM/g, '').trim();
    const parts = raw.split(':');
    let h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;

    const [yyyy, mm, dd] = dateStr.split('-');
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${yyyy}${mm}${dd}T${pad(h)}${pad(m)}00Z`;
  };

  shifts.forEach((shift) => {
    const startIso = formatICSDate(shift.date, shift.startTime);
    let endIso = formatICSDate(shift.date, shift.endTime);
    if (endIso <= startIso) {
      const [y, m, d] = shift.date.split('-').map(Number);
      const nextDay = new Date(y, m - 1, d + 1);
      const yyyy = nextDay.getFullYear();
      const mm = String(nextDay.getMonth() + 1).padStart(2, '0');
      const dd = String(nextDay.getDate()).padStart(2, '0');
      endIso = formatICSDate(`${yyyy}-${mm}-${dd}`, shift.endTime);
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${shift.id}@x7pos.com`);
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`);
    lines.push(`DTSTART:${startIso}`);
    lines.push(`DTEND:${endIso}`);
    lines.push(`SUMMARY:Shift: ${shift.assignedRole || shift.role} (${shift.department || 'Floor'})`);
    lines.push(
      `DESCRIPTION:Assigned Role: ${shift.assignedRole || shift.role}\\nDepartment: ${
        shift.department || 'Main Floor'
      }\\nHours: ${shift.hours}h\\nNotes: ${shift.notes || 'None'}`
    );
    lines.push(`LOCATION:${shift.department || 'X7 POS Restaurant'}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadICSFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function fetchLaborForecasting(
  params?: LaborForecastingFilterParams
): Promise<LaborForecastingSummary> {
  const query = new URLSearchParams();
  if (params?.merchantId) query.set('merchant_id', params.merchantId);
  if (params?.startDate) query.set('start_date', params.startDate);
  if (params?.endDate) query.set('end_date', params.endDate);

  return apiRequest<LaborForecastingSummary>(
    `/v1/labor-forecasting?${query.toString()}`,
    { method: 'GET' },
    'Failed to fetch labor forecasting.',
  );
}

export async function updateLaborBudgetTargets(
  dto: UpdateLaborBudgetTargetsDto
): Promise<{ targetLaborCostPercentage: number; maxWeeklyLaborBudget: number }> {
  return apiRequest<{ targetLaborCostPercentage: number; maxWeeklyLaborBudget: number }>(
    '/v1/labor-forecasting/budget-targets',
    { method: 'PATCH', body: JSON.stringify(dto) },
    'Failed to update labor budget targets.',
  );
}

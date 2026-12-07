// Datos de prueba de Marketing Automation Actions con la forma real de la API (camelCase,
// columnas bigint como string, relación `automation`). Solo los usan los tests.
import { normalizeMarketingAutomationAction } from './marketing-automation-actions-api';
import type { MarketingAutomationAction } from './marketing-automation-actions-types';

export interface ApiActionRow {
  id: string | number;
  automationId: string | number;
  automation: { id: string | number; name: string };
  sequence: number;
  actionType: string;
  targetId: string | number | null;
  payload: string | null;
  delaySeconds: number | null;
  status: 'active' | 'deleted';
  createdAt: string;
}

const row = (
  id: number,
  automationId: number,
  automationName: string,
  sequence: number,
  actionType: string,
  extra: Partial<ApiActionRow> = {},
): ApiActionRow => ({
  id: String(id),
  automationId: String(automationId),
  automation: { id: String(automationId), name: automationName },
  sequence,
  actionType,
  targetId: null,
  payload: null,
  delaySeconds: 0,
  status: 'active',
  createdAt: `2026-11-${String(10 + (id % 18)).padStart(2, '0')}T09:30:00.000Z`,
  ...extra,
});

/**
 * 7 acciones activas en 3 automatizaciones:
 * - Welcome Journey (4): pasos 1, 2, 3 → profundidad 3
 * - Win-back (7): pasos 1, 2 → profundidad 2
 * - Birthday Treat (9): pasos 1, 2 → profundidad 2
 * Profundidad media = (3 + 2 + 2) / 3 = 2.33 → "2.3".
 */
export const API_ACTIONS: ApiActionRow[] = [
  row(11, 4, 'Welcome Journey', 1, 'send_email', {
    payload: '{"template_id":1,"subject":"Welcome!"}',
    delaySeconds: 0,
  }),
  row(12, 4, 'Welcome Journey', 2, 'assign_coupon', {
    targetId: '12',
    payload: '{"coupon_code":"WELCOME10"}',
    delaySeconds: 3600,
  }),
  row(13, 4, 'Welcome Journey', 3, 'send_sms', { delaySeconds: 90 }),
  row(21, 7, 'Win-back', 1, 'add_to_segment', { targetId: '3', delaySeconds: null }),
  row(22, 7, 'Win-back', 2, 'send_push', { delaySeconds: 86400 }),
  row(31, 9, 'Birthday Treat', 1, 'send_email', { delaySeconds: 0 }),
  row(32, 9, 'Birthday Treat', 2, 'webhook', {
    payload: '{"url":"https://hooks.example.com/birthday"}',
    delaySeconds: 5400,
  }),
];

export const ACTIONS: MarketingAutomationAction[] = API_ACTIONS.map(normalizeMarketingAutomationAction);

export const API_AUTOMATIONS = [
  { id: '4', name: 'Welcome Journey', trigger: 'on_new_customer', action: 'send_email', active: true, status: 'active' },
  { id: '7', name: 'Win-back', trigger: 'inactivity', action: 'move_segment', active: false, status: 'active' },
  { id: '9', name: 'Birthday Treat', trigger: 'birthday', action: 'assign_coupon', active: true, status: 'active' },
];

/** Envelope paginado real del back-end (statusCode, message, data, paginationMeta). */
export function apiPage<T>(data: T[], meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {}) {
  const limit = meta.limit ?? 100;
  const total = meta.total ?? data.length;
  const page = meta.page ?? 1;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Marketing automation actions retrieved successfully',
    data,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

// Utilidades de los tests de Marketing Automations: datos con la forma real del back-end
// (formatter camelCase, bigint como string) y un Web Storage en memoria.
import { vi } from 'vitest';
import { normalizeMarketingAutomation } from './marketing-automations-api';
import type { MarketingAutomation } from './marketing-automations-types';

/** Automatización tal como la devuelve el back-end (formatMarketingAutomationResponse). */
export type BackendAutomation = {
  id: string | number;
  merchantId: string | number;
  merchant: { id: number; name: string };
  name: string;
  trigger: string;
  action: string;
  actionPayload: string | null;
  active: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export function backendAutomation(overrides: Partial<BackendAutomation> = {}): BackendAutomation {
  return {
    id: '1',
    merchantId: '7',
    merchant: { id: 7, name: 'Restaurant ABC' },
    name: 'Welcome Email',
    trigger: 'on_new_customer',
    action: 'send_email',
    actionPayload: '{"template_id":1,"subject":"Welcome!"}',
    active: true,
    status: 'active',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-02T12:30:00.000Z',
    ...overrides,
  };
}

export const welcomeEmail = backendAutomation();
export const birthdayCoupon = backendAutomation({
  id: '2',
  name: 'Birthday Coupon',
  trigger: 'birthday',
  action: 'assign_coupon',
  actionPayload: '{"coupon_id":5}',
  active: false,
  createdAt: '2026-10-15T09:00:00.000Z',
  updatedAt: '2026-10-15T09:00:00.000Z',
});
export const thankYouSms = backendAutomation({
  id: '3',
  name: 'Thank-you SMS',
  trigger: 'on_order_paid',
  action: 'send_sms',
  actionPayload: null,
  active: true,
  createdAt: '2026-09-20T18:45:00.000Z',
  updatedAt: '2026-09-21T08:00:00.000Z',
});

/** Versión normalizada (snake_case) para los tests de componentes. */
export const toAutomation = (raw: BackendAutomation): MarketingAutomation => normalizeMarketingAutomation(raw);

/** Cuerpo de GET /marketing-automations (data + paginationMeta). */
export function listResponse(
  rows: BackendAutomation[],
  meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {},
) {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? 10;
  const total = meta.total ?? rows.length;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Marketing automations retrieved successfully',
    data: rows,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

/** Cuerpo de PUT / DELETE /marketing-automations/:id. */
export const oneResponse = (row: BackendAutomation, message = 'Marketing automation updated successfully') => ({
  statusCode: 200,
  message,
  data: row,
});

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  } as Storage;
}

/**
 * Node 26 expone un `localStorage` global sin fichero de respaldo (undefined) que tapa el de jsdom;
 * apiRequest lo lee para el token. Si no está disponible se sustituye por uno en memoria
 * (vi.unstubAllGlobals lo retira al terminar cada test).
 */
export function ensureWebStorage(): void {
  if (typeof globalThis.localStorage?.getItem !== 'function') vi.stubGlobal('localStorage', memoryStorage());
  if (typeof globalThis.sessionStorage?.getItem !== 'function') vi.stubGlobal('sessionStorage', memoryStorage());
}

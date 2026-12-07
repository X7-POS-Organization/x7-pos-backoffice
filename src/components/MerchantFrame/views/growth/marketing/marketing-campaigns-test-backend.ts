import { vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import type { RawMarketingCampaign } from './marketing-campaigns-api';

// Back-end falso en memoria de /marketing-campaigns para los tests: reproduce el contrato real
// del controlador (sobre { statusCode, message, data, paginationMeta }, respuesta en camelCase,
// límite 1..100, exclusión de `deleted` sin filtro de estado, alta siempre en DRAFT y
// forbidNonWhitelisted) sobre `fakeBackend`.

export const TEST_MERCHANT_ID = 7;

/** Web Storage en memoria: Node 25+ tapa el localStorage de jsdom con un global indefinido. */
function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, String(value)),
  };
}

/** apiRequest lee el token de localStorage: llamarlo en beforeEach (unstubAllGlobals lo quita). */
export function ensureWebStorage(): void {
  if (typeof globalThis.localStorage?.getItem !== 'function') vi.stubGlobal('localStorage', memoryStorage());
  if (typeof globalThis.sessionStorage?.getItem !== 'function') vi.stubGlobal('sessionStorage', memoryStorage());
}

const CHANNELS = ['email', 'sms', 'push', 'inapp', 'popup'];
const STATUSES = ['draft', 'scheduled', 'sent', 'cancelled', 'deleted'];
const CREATE_KEYS = ['name', 'channel', 'content', 'scheduledAt'];

/** Campaña tal como la devuelve el formateador del servicio (camelCase + merchant). */
export function campaignFixture(overrides: RawMarketingCampaign & { id: number }): RawMarketingCampaign {
  return {
    merchantId: TEST_MERCHANT_ID,
    merchant: { id: TEST_MERCHANT_ID, name: 'Test Merchant' },
    name: `Campaign ${overrides.id}`,
    channel: 'email',
    content: `Content of campaign ${overrides.id}`,
    status: 'draft',
    scheduledAt: null,
    createdAt: `2026-11-${String(10 + (overrides.id % 18)).padStart(2, '0')}T10:00:00.000Z`,
    updatedAt: `2026-11-${String(10 + (overrides.id % 18)).padStart(2, '0')}T12:00:00.000Z`,
    ...overrides,
  };
}

const SORT_FIELDS: Record<string, keyof RawMarketingCampaign> = {
  name: 'name',
  channel: 'channel',
  status: 'status',
  scheduledAt: 'scheduledAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

const badRequest = (message: string) => jsonResponse({ statusCode: 400, message, error: 'Bad Request' }, 400);

export interface CampaignsBackendOptions {
  /** Respuesta de error para GET /marketing-campaigns (p. ej. 500). */
  failList?: number;
  /** Rutas adicionales o que sustituyen a las del back-end falso. */
  routes?: Parameters<typeof fakeBackend>[0];
}

export function createCampaignsBackend(initial: RawMarketingCampaign[] = [], options: CampaignsBackendOptions = {}) {
  const store: RawMarketingCampaign[] = initial.map((campaign) => ({ ...campaign }));
  let nextId = Math.max(0, ...store.map((campaign) => Number(campaign.id))) + 1;
  let clock = Date.parse('2026-12-01T09:00:00.000Z');
  const tick = () => new Date((clock += 60_000)).toISOString();

  const list = (_init: RequestInit | undefined, url: string) => {
    if (options.failList) return jsonResponse({ message: 'Database unavailable' }, options.failList);
    const params = new URL(url, 'http://localhost').searchParams;
    const page = Number(params.get('page') ?? 1);
    const limit = Number(params.get('limit') ?? 10);
    if (!Number.isInteger(page) || page < 1) return badRequest('Page number must be greater than 0');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return badRequest('Limit must be between 1 and 100');
    const status = params.get('status');
    const channel = params.get('channel');
    const name = params.get('name');
    if (status && !STATUSES.includes(status)) return badRequest('status must be one of the following values');
    if (channel && !CHANNELS.includes(channel)) return badRequest('channel must be one of the following values');

    let rows = store.filter((campaign) => (status ? campaign.status === status : campaign.status !== 'deleted'));
    if (channel) rows = rows.filter((campaign) => campaign.channel === channel);
    if (name) rows = rows.filter((campaign) => String(campaign.name).toLowerCase().includes(name.toLowerCase()));

    const sortField = SORT_FIELDS[params.get('sortBy') ?? 'createdAt'] ?? 'createdAt';
    const direction = (params.get('sortOrder') ?? 'DESC') === 'ASC' ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const av = a[sortField] as string | null;
      const bv = b[sortField] as string | null;
      // Postgres: NULLS LAST en ASC, NULLS FIRST en DESC.
      if (av === bv) return Number(b.id) - Number(a.id);
      if (av === null) return direction === 1 ? 1 : -1;
      if (bv === null) return direction === 1 ? -1 : 1;
      return String(av) < String(bv) ? -direction : direction;
    });

    const total = rows.length;
    const totalPages = Math.ceil(total / limit);
    return jsonResponse({
      statusCode: 200,
      message: 'Marketing campaigns retrieved successfully',
      data: rows.slice((page - 1) * limit, page * limit),
      paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
    });
  };

  const create = (init: RequestInit | undefined) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const extra = Object.keys(body).filter((key) => !CREATE_KEYS.includes(key));
    if (extra.length > 0) return badRequest(`property ${extra[0]} should not exist`);
    if (typeof body.name !== 'string' || !body.name.trim()) return badRequest('Name cannot be empty');
    if (body.name.length > 255) return badRequest('Name cannot exceed 255 characters');
    if (typeof body.channel !== 'string' || !CHANNELS.includes(body.channel))
      return badRequest('channel must be one of the following values: email, sms, push, inapp, popup');
    if (typeof body.content !== 'string' || !body.content.trim()) return badRequest('Content cannot be empty');
    if (body.scheduledAt !== undefined && Number.isNaN(Date.parse(String(body.scheduledAt))))
      return badRequest('scheduledAt must be a valid ISO 8601 date string');
    const now = tick();
    const campaign = campaignFixture({
      id: nextId++,
      name: body.name.trim(),
      channel: body.channel,
      content: body.content.trim(),
      status: 'draft',
      scheduledAt: (body.scheduledAt as string | undefined) ?? null,
      createdAt: now,
      updatedAt: now,
    });
    store.push(campaign);
    return jsonResponse({ statusCode: 201, message: 'Marketing campaign created successfully', data: campaign }, 201);
  };

  const update = (id: number, init: RequestInit | undefined) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const extra = Object.keys(body).filter((key) => ![...CREATE_KEYS, 'status'].includes(key));
    if (extra.length > 0) return badRequest(`property ${extra[0]} should not exist`);
    const campaign = store.find((row) => Number(row.id) === id && row.status !== 'deleted');
    if (!campaign) return jsonResponse({ statusCode: 404, message: 'Marketing campaign not found' }, 404);
    if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim()))
      return badRequest('Name cannot be empty');
    if (body.content !== undefined && (typeof body.content !== 'string' || !body.content.trim()))
      return badRequest('Content cannot be empty');
    if (body.channel !== undefined && !CHANNELS.includes(String(body.channel)))
      return badRequest('channel must be one of the following values: email, sms, push, inapp, popup');
    if (body.status !== undefined && !STATUSES.includes(String(body.status)))
      return badRequest('status must be one of the following values: draft, scheduled, sent, cancelled, deleted');
    if (body.scheduledAt !== undefined && body.scheduledAt !== null && Number.isNaN(Date.parse(String(body.scheduledAt))))
      return badRequest('scheduledAt must be a valid ISO 8601 date string');
    if (typeof body.name === 'string') campaign.name = body.name.trim();
    if (typeof body.content === 'string') campaign.content = body.content.trim();
    if (body.channel !== undefined) campaign.channel = String(body.channel);
    if (body.status !== undefined) campaign.status = String(body.status);
    if (body.scheduledAt !== undefined) campaign.scheduledAt = (body.scheduledAt as string | null) ?? null;
    campaign.updatedAt = tick();
    return jsonResponse({ statusCode: 200, message: 'Marketing campaign updated successfully', data: { ...campaign } });
  };

  // fakeBackend enruta por ruta exacta: se registra el PUT de cada id posible.
  const putRoutes = Object.fromEntries(
    Array.from({ length: 1000 }, (_, i) => [
      `PUT /marketing-campaigns/${i + 1}`,
      (init: RequestInit | undefined) => update(i + 1, init),
    ]),
  );

  const fetchMock = fakeBackend({
    '/marketing-campaigns': list,
    'POST /marketing-campaigns': create,
    ...putRoutes,
    ...options.routes,
  });

  return { fetchMock, store };
}

/** URLs de los GET a /marketing-campaigns que recibió el back-end falso. */
export function listRequestUrls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls
    .map(([input, init]) => ({ url: String(input), method: (init?.method ?? 'GET').toUpperCase() }))
    .filter(({ url, method }) => method === 'GET' && /\/marketing-campaigns(\?|$)/.test(url))
    .map(({ url }) => new URL(url, 'http://localhost'));
}

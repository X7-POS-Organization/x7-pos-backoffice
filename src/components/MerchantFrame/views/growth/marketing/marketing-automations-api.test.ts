import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  createMarketingAutomation,
  deleteMarketingAutomation,
  listAllMarketingAutomations,
  listMarketingAutomations,
  normalizeMarketingAutomation,
  setMarketingAutomationActive,
  updateMarketingAutomation,
} from './marketing-automations-api';
import {
  backendAutomation,
  birthdayCoupon,
  ensureWebStorage,
  listResponse,
  oneResponse,
  welcomeEmail,
} from './marketing-automations-test-utils';

beforeEach(ensureWebStorage);
afterEach(() => vi.unstubAllGlobals());

const lastUrl = (fetchMock: ReturnType<typeof fakeBackend>) =>
  new URL(String(fetchMock.mock.calls.at(-1)?.[0]), 'http://localhost');

describe('marketing-automations-api — contrato del back-end (Historia 10)', () => {
  it('normaliza la respuesta camelCase del formatter a los campos snake_case de la historia', () => {
    expect(normalizeMarketingAutomation(welcomeEmail)).toEqual({
      id: 1,
      merchant_id: 7,
      name: 'Welcome Email',
      trigger: 'on_new_customer',
      action: 'send_email',
      action_payload: '{"template_id":1,"subject":"Welcome!"}',
      active: true,
      status: 'active',
      created_at: '2026-11-01T10:00:00.000Z',
      updated_at: '2026-11-02T12:30:00.000Z',
    });
  });

  it('acepta también snake_case y toma merchant.id si falta merchantId', () => {
    const normalized = normalizeMarketingAutomation({
      id: 9,
      merchant: { id: '4' },
      name: 'Win-back',
      trigger: 'inactivity',
      action: 'move_segment',
      action_payload: null,
      active: false,
      status: 'DELETED',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    });
    expect(normalized).toMatchObject({
      id: 9,
      merchant_id: 4,
      action_payload: null,
      active: false,
      status: 'deleted',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    });
  });

  it('GET /marketing-automations con paginación, sortBy y filtros, sin parámetros vacíos', async () => {
    const fetchMock = fakeBackend({
      '/marketing-automations': listResponse([welcomeEmail, birthdayCoupon], { total: 12, totalPages: 2 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listMarketingAutomations({
      page: 1,
      limit: 10,
      name: '  Welcome ',
      trigger: 'on_new_customer',
      action: '',
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });

    const url = lastUrl(fetchMock);
    expect(url.pathname).toBe('/api/marketing-automations');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: '1',
      limit: '10',
      name: 'Welcome',
      trigger: 'on_new_customer',
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });
    expect(result).toMatchObject({ page: 1, limit: 10, total: 12, totalPages: 2, hasNext: true, hasPrev: false });
    expect(result.data.map((a) => a.id)).toEqual([1, 2]);
  });

  it('PUT /marketing-automations/:id envía solo los campos del DTO y devuelve el registro normalizado', async () => {
    const fetchMock = fakeBackend({
      'PUT /marketing-automations/1': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({ name: 'Hello', actionPayload: null });
        return jsonResponse(oneResponse(backendAutomation({ name: 'Hello', actionPayload: null })));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const updated = await updateMarketingAutomation(1, { name: 'Hello', actionPayload: null });
    expect(updated).toMatchObject({ id: 1, name: 'Hello', action_payload: null });
    expect(calledRoutes(fetchMock)).toEqual(['PUT /marketing-automations/1']);
  });

  it('el interruptor active hace PUT { active } y devuelve el valor que guardó el back-end', async () => {
    const fetchMock = fakeBackend({
      'PUT /marketing-automations/1': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({ active: false });
        return jsonResponse(oneResponse(backendAutomation({ active: false })));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    expect((await setMarketingAutomationActive(1, false)).active).toBe(false);
  });

  it('DELETE /marketing-automations/:id es una baja lógica: devuelve status deleted', async () => {
    const fetchMock = fakeBackend({
      'DELETE /marketing-automations/1': oneResponse(
        backendAutomation({ status: 'deleted' }),
        'Marketing automation deleted successfully',
      ),
    });
    vi.stubGlobal('fetch', fetchMock);

    expect((await deleteMarketingAutomation(1)).status).toBe('deleted');
  });

  it('propaga el mensaje de error del back-end', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'PUT /marketing-automations/1': () => jsonResponse({ message: 'Marketing automation not found' }, 404),
      }),
    );
    await expect(setMarketingAutomationActive(1, true)).rejects.toThrow('Marketing automation not found');
  });
});

describe('marketing-automations-api — todas las automatizaciones para el Quick Launch (Historia 9)', () => {
  it('recorre GET /marketing-automations con limit=100 hasta la última página, por ID y sin duplicados', async () => {
    const pages: Record<string, ReturnType<typeof listResponse>> = {
      1: listResponse([backendAutomation({ id: '3' }), backendAutomation({ id: '1' })], {
        page: 1,
        limit: 100,
        total: 201,
        totalPages: 3,
      }),
      2: listResponse([backendAutomation({ id: '1' }), backendAutomation({ id: '2' })], {
        page: 2,
        limit: 100,
        total: 201,
        totalPages: 3,
      }),
      3: listResponse([backendAutomation({ id: '4' })], { page: 3, limit: 100, total: 201, totalPages: 3 }),
    };
    const fetchMock = fakeBackend({
      '/marketing-automations': (_init: RequestInit | undefined, url: string) =>
        jsonResponse(pages[new URL(url, 'http://localhost').searchParams.get('page') ?? '1']),
    });
    vi.stubGlobal('fetch', fetchMock);

    const all = await listAllMarketingAutomations();

    expect(all.map((a) => a.id)).toEqual([1, 2, 3, 4]);
    const urls = fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost'));
    expect(urls.map((u) => u.searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(urls.every((u) => u.searchParams.get('limit') === '100')).toBe(true);
  });
});

describe('marketing-automations-api — alta', () => {
  it('createMarketingAutomation hace POST /marketing-automations con el cuerpo del DTO y normaliza la respuesta', async () => {
    const fetchMock = fakeBackend({
      'POST /marketing-automations': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          name: 'Birthday Coupon',
          trigger: 'birthday',
          action: 'assign_coupon',
          active: true,
          actionPayload: '{"coupon_id":5}',
        });
        return jsonResponse(oneResponse(birthdayCoupon, 'Marketing automation created successfully'), 201);
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await createMarketingAutomation({
      name: 'Birthday Coupon',
      trigger: 'birthday',
      action: 'assign_coupon',
      active: true,
      actionPayload: '{"coupon_id":5}',
    });

    expect(calledRoutes(fetchMock)).toEqual(['POST /marketing-automations']);
    expect(created).toMatchObject({ id: 2, name: 'Birthday Coupon', trigger: 'birthday', active: false });
  });

  it('propaga el mensaje de validación del back-end', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'POST /marketing-automations': () => jsonResponse({ message: ['Name cannot exceed 255 characters'] }, 400),
      }),
    );
    await expect(
      createMarketingAutomation({ name: 'x'.repeat(300), trigger: 'birthday', action: 'send_email' }),
    ).rejects.toThrow(/Name cannot exceed 255 characters/);
  });
});

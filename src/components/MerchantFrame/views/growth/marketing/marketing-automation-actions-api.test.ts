import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  createMarketingAutomationAction,
  listAllMarketingAutomationActions,
  listAllMarketingAutomations,
  normalizeMarketingAutomationAction,
} from './marketing-automation-actions-api';
import { API_ACTIONS, API_AUTOMATIONS, apiPage } from './marketing-automation-actions-fixtures';

function urlsOf(fetchMock: ReturnType<typeof fakeBackend>, path: string): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((url) => url.pathname.replace(/^\/api/, '') === path);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('marketing-automation-actions-api', () => {
  it('normalizes the camelCase response (bigint ids as strings) to the snake_case binding', () => {
    expect(normalizeMarketingAutomationAction(API_ACTIONS[1])).toEqual({
      id: 12,
      automation_id: 4,
      automation_name: 'Welcome Journey',
      sequence: 2,
      action_type: 'assign_coupon',
      target_id: 12,
      payload: '{"coupon_code":"WELCOME10"}',
      delay_seconds: 3600,
      status: 'active',
      created_at: API_ACTIONS[1].createdAt,
    });
  });

  it('also accepts snake_case rows and keeps the deleted status', () => {
    expect(
      normalizeMarketingAutomationAction({
        id: 5,
        automation_id: '2',
        sequence: 4,
        action_type: 'webhook',
        target_id: null,
        payload: { url: 'https://x.test' },
        delay_seconds: null,
        status: 'deleted',
        created_at: '2026-11-02T00:00:00.000Z',
      }),
    ).toEqual({
      id: 5,
      automation_id: 2,
      automation_name: null,
      sequence: 4,
      action_type: 'webhook',
      target_id: null,
      payload: '{"url":"https://x.test"}',
      delay_seconds: null,
      status: 'deleted',
      created_at: '2026-11-02T00:00:00.000Z',
    });
  });

  it('loads every page with limit=100 sorted by sequence ascending', async () => {
    const fetchMock = fakeBackend({
      '/marketing-automation-actions': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        const data = page === 1 ? API_ACTIONS.slice(0, 4) : page === 2 ? API_ACTIONS.slice(4, 6) : API_ACTIONS.slice(6);
        return jsonResponse(apiPage(data, { page, limit: 100, total: 7, totalPages: 3 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = await listAllMarketingAutomationActions();

    expect(rows.map((row) => row.id)).toEqual([11, 12, 13, 21, 22, 31, 32]);
    const urls = urlsOf(fetchMock, '/marketing-automation-actions');
    expect(urls.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3']);
    for (const url of urls) {
      expect(url.searchParams.get('limit')).toBe('100');
      expect(url.searchParams.get('sortBy')).toBe('sequence');
      expect(url.searchParams.get('sortOrder')).toBe('ASC');
      // El DTO no admite ?status= (forbidNonWhitelisted): nunca se envía.
      expect(url.searchParams.has('status')).toBe(false);
    }
  });

  it('creates an action with POST and the camelCase DTO body', async () => {
    const fetchMock = fakeBackend({
      'POST /marketing-automation-actions': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          automationId: 4,
          sequence: 4,
          actionType: 'notify_manager',
          delaySeconds: 60,
        });
        return jsonResponse(
          {
            statusCode: 201,
            message: 'Marketing automation action created successfully',
            data: { ...API_ACTIONS[0], id: '40', sequence: 4, actionType: 'notify_manager', delaySeconds: 60 },
          },
          201,
        );
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await createMarketingAutomationAction({
      automationId: 4,
      sequence: 4,
      actionType: 'notify_manager',
      delaySeconds: 60,
    });

    expect(created).toMatchObject({ id: 40, automation_id: 4, sequence: 4, action_type: 'notify_manager' });
    expect(calledRoutes(fetchMock)).toEqual(['POST /marketing-automation-actions']);
  });

  it('surfaces the backend error message', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'POST /marketing-automation-actions': () =>
          jsonResponse({ message: 'Marketing automation not found or you do not have access to it' }, 404),
      }),
    );

    await expect(
      createMarketingAutomationAction({ automationId: 99, sequence: 1, actionType: 'send_email' }),
    ).rejects.toThrow('Marketing automation not found or you do not have access to it');
  });

  it('lists the parent automations (all pages, read-only) for the picker', async () => {
    const fetchMock = fakeBackend({
      '/marketing-automations': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        return jsonResponse(apiPage(page === 1 ? API_AUTOMATIONS.slice(0, 2) : API_AUTOMATIONS.slice(2), { page, total: 3, totalPages: 2 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const automations = await listAllMarketingAutomations();

    expect(automations).toEqual([
      { id: 4, name: 'Welcome Journey', trigger: 'on_new_customer', active: true },
      { id: 7, name: 'Win-back', trigger: 'inactivity', active: false },
      { id: 9, name: 'Birthday Treat', trigger: 'birthday', active: true },
    ]);
    expect(urlsOf(fetchMock, '/marketing-automations').map((url) => url.searchParams.get('limit'))).toEqual(['100', '100']);
  });
});

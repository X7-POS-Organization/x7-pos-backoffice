import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes } from '@/test/fetch';
import {
  BroadcastIncompleteError,
  broadcastInstantCampaign,
  bulkRescheduleCampaigns,
  createMarketingCampaign,
  getMarketingCampaignMetrics,
  listAllMarketingCampaigns,
  listMarketingCampaigns,
  listReschedulableCampaigns,
  normalizeMarketingCampaign,
  updateMarketingCampaign,
} from './marketing-campaigns-api';
import {
  campaignFixture,
  createCampaignsBackend,
  ensureWebStorage,
  listRequestUrls,
} from './marketing-campaigns-test-backend';

beforeEach(ensureWebStorage);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('marketing-campaigns-api — contrato del back-end (Historia 3)', () => {
  it('normalizes the camelCase response of the service formatter to the snake_case entity fields', () => {
    expect(
      normalizeMarketingCampaign({
        id: 4,
        merchantId: 9,
        merchant: { id: 9, name: 'Main' },
        name: 'Summer Sale',
        channel: 'email',
        content: 'Get 20% off',
        status: 'scheduled',
        scheduledAt: '2026-12-24T10:00:00.000Z',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-02T10:00:00.000Z',
      }),
    ).toEqual({
      id: 4,
      merchant_id: 9,
      name: 'Summer Sale',
      channel: 'email',
      content: 'Get 20% off',
      status: 'scheduled',
      scheduled_at: '2026-12-24T10:00:00.000Z',
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-02T10:00:00.000Z',
    });
  });

  it('also accepts snake_case fields and falls back to merchant.id', () => {
    const campaign = normalizeMarketingCampaign({
      id: '5',
      merchant: { id: 3 },
      name: 'Flash',
      channel: 'SMS',
      content: 'Flash sale',
      status: 'SENT',
      scheduled_at: null,
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-01T11:00:00.000Z',
    });
    expect(campaign).toMatchObject({ id: 5, merchant_id: 3, channel: 'sms', status: 'sent', scheduled_at: null });
  });

  it('lists a page with the paginationMeta of the envelope and only non-empty query params', async () => {
    const { fetchMock } = createCampaignsBackend(
      Array.from({ length: 12 }, (_, i) => campaignFixture({ id: i + 1, channel: i % 2 ? 'sms' : 'email' })),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await listMarketingCampaigns({ page: 2, limit: 5, channel: 'email', name: '  ' });
    expect(result).toMatchObject({ page: 2, limit: 5, total: 6, totalPages: 2, hasNext: false, hasPrev: true });
    expect(result.data).toHaveLength(1);
    const url = listRequestUrls(fetchMock)[0];
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '2', limit: '5', channel: 'email' });
  });

  it('computes the metrics over ALL campaigns with one count per status and per channel', async () => {
    const statuses = ['draft', 'draft', 'scheduled', 'scheduled', 'scheduled', 'sent', 'cancelled', 'deleted'];
    const channels = ['email', 'sms', 'push', 'inapp', 'popup', 'email', 'email', 'sms'];
    const { fetchMock } = createCampaignsBackend([
      ...statuses.map((status, i) =>
        campaignFixture({
          id: i + 1,
          status,
          channel: channels[i],
          scheduledAt: status === 'scheduled' ? `2026-12-2${i}T10:00:00.000Z` : null,
        }),
      ),
      // Más campañas que el límite de una página: los conteos no dependen de la paginación.
      ...Array.from({ length: 120 }, (_, i) => campaignFixture({ id: 100 + i, status: 'sent', channel: 'push' })),
    ]);
    vi.stubGlobal('fetch', fetchMock);

    const metrics = await getMarketingCampaignMetrics();

    expect(metrics.by_status).toEqual({ draft: 2, scheduled: 3, sent: 121, cancelled: 1 });
    expect(metrics.by_channel).toEqual({ email: 3, sms: 1, push: 121, inapp: 1, popup: 1 });
    expect(metrics.total).toBe(127);
    expect(metrics.active).toBe(126);
    expect(metrics.next_scheduled_at).toBe('2026-12-22T10:00:00.000Z');

    const urls = listRequestUrls(fetchMock);
    expect(urls).toHaveLength(9);
    for (const url of urls) expect(url.searchParams.get('limit')).toBe('1');
    expect(urls.map((url) => url.searchParams.get('status')).filter(Boolean).sort()).toEqual([
      'cancelled',
      'draft',
      'scheduled',
      'sent',
    ]);
    expect(urls.map((url) => url.searchParams.get('channel')).filter(Boolean).sort()).toEqual([
      'email',
      'inapp',
      'popup',
      'push',
      'sms',
    ]);
    const scheduled = urls.find((url) => url.searchParams.get('status') === 'scheduled');
    expect(scheduled?.searchParams.get('sortBy')).toBe('scheduledAt');
    expect(scheduled?.searchParams.get('sortOrder')).toBe('ASC');
  });

  it('creates a campaign with POST and returns it normalized (always DRAFT)', async () => {
    const { fetchMock, store } = createCampaignsBackend();
    vi.stubGlobal('fetch', fetchMock);

    const created = await createMarketingCampaign({
      name: 'Black Friday',
      channel: 'push',
      content: 'Doors open at 8!',
      scheduledAt: '2026-12-24T10:00:00.000Z',
    });

    expect(calledRoutes(fetchMock)).toEqual(['POST /marketing-campaigns']);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: 'Black Friday',
      channel: 'push',
      content: 'Doors open at 8!',
      scheduledAt: '2026-12-24T10:00:00.000Z',
    });
    expect(created).toMatchObject({
      id: 1,
      merchant_id: 7,
      name: 'Black Friday',
      status: 'draft',
      scheduled_at: '2026-12-24T10:00:00.000Z',
    });
    expect(store).toHaveLength(1);
  });

  it('updates a campaign with PUT /marketing-campaigns/:id (Historia 4)', async () => {
    const { fetchMock, store } = createCampaignsBackend([campaignFixture({ id: 3, status: 'draft' })]);
    vi.stubGlobal('fetch', fetchMock);

    const updated = await updateMarketingCampaign(3, { status: 'cancelled' });

    expect(calledRoutes(fetchMock)).toEqual(['PUT /marketing-campaigns/3']);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ status: 'cancelled' });
    expect(updated).toMatchObject({ id: 3, status: 'cancelled' });
    expect(store[0].status).toBe('cancelled');
  });

  it('surfaces the backend validation message', async () => {
    const { fetchMock } = createCampaignsBackend();
    vi.stubGlobal('fetch', fetchMock);
    await expect(createMarketingCampaign({ name: 'x', channel: 'email', content: '   ' })).rejects.toThrow(
      'Content cannot be empty',
    );
  });
});

describe('marketing-campaigns-api — acciones del Quick Launch (Historia 2)', () => {
  it('loads every page of 100 (the backend maximum) without duplicates', async () => {
    const { fetchMock } = createCampaignsBackend(Array.from({ length: 230 }, (_, i) => campaignFixture({ id: i + 1 })));
    vi.stubGlobal('fetch', fetchMock);

    const all = await listAllMarketingCampaigns({ sortBy: 'createdAt', sortOrder: 'DESC' });

    expect(all).toHaveLength(230);
    expect(new Set(all.map((campaign) => campaign.id)).size).toBe(230);
    const urls = listRequestUrls(fetchMock);
    expect(urls.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3']);
    for (const url of urls) {
      expect(url.searchParams.get('limit')).toBe('100');
      expect(url.searchParams.get('sortBy')).toBe('createdAt');
    }
  });

  it('lists the reschedulable campaigns: SCHEDULED (next first) then DRAFT', async () => {
    const { fetchMock } = createCampaignsBackend([
      campaignFixture({ id: 1, status: 'draft' }),
      campaignFixture({ id: 2, status: 'scheduled', scheduledAt: '2099-12-31T12:00:00.000Z' }),
      campaignFixture({ id: 3, status: 'scheduled', scheduledAt: '2099-12-24T12:00:00.000Z' }),
      campaignFixture({ id: 4, status: 'sent' }),
      campaignFixture({ id: 5, status: 'cancelled' }),
    ]);
    vi.stubGlobal('fetch', fetchMock);

    const campaigns = await listReschedulableCampaigns();
    expect(campaigns.map((campaign) => campaign.id)).toEqual([3, 2, 1]);
  });

  it('broadcasts an instant campaign: POST scheduled now, then PUT status sent', async () => {
    const { fetchMock, store } = createCampaignsBackend();
    vi.stubGlobal('fetch', fetchMock);
    const now = new Date('2026-12-06T09:30:00.000Z');

    const sent = await broadcastInstantCampaign({ name: 'Kitchen closes early', channel: 'sms', content: 'Last call' }, now);

    expect(calledRoutes(fetchMock)).toEqual(['POST /marketing-campaigns', 'PUT /marketing-campaigns/1']);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: 'Kitchen closes early',
      channel: 'sms',
      content: 'Last call',
      scheduledAt: '2026-12-06T09:30:00.000Z',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ status: 'sent' });
    expect(sent).toMatchObject({ id: 1, status: 'sent', scheduled_at: '2026-12-06T09:30:00.000Z' });
    expect(store[0].status).toBe('sent');
  });

  it('reports a broadcast whose campaign stayed as draft', async () => {
    const { fetchMock } = createCampaignsBackend([], {
      routes: { 'PUT /marketing-campaigns/1': () => new Response(JSON.stringify({ message: 'Boom' }), { status: 500 }) },
    });
    vi.stubGlobal('fetch', fetchMock);

    const error = await broadcastInstantCampaign({ name: 'Alert', channel: 'push', content: 'Now' }).catch((e) => e);
    expect(error).toBeInstanceOf(BroadcastIncompleteError);
    expect(error.campaign).toMatchObject({ id: 1, status: 'draft' });
    expect(error.message).toBe('Campaign "Alert" was saved as draft but could not be marked as sent: Boom');
  });

  it('bulk reschedules with one PUT per campaign and collects the failures', async () => {
    const { fetchMock, store } = createCampaignsBackend(
      Array.from({ length: 7 }, (_, i) => campaignFixture({ id: i + 1, status: i % 2 ? 'scheduled' : 'draft' })),
      {
        routes: {
          'PUT /marketing-campaigns/4': () =>
            new Response(JSON.stringify({ message: 'Marketing campaign not found' }), { status: 404 }),
        },
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const campaigns = (await listMarketingCampaigns({ limit: 100, sortBy: 'createdAt', sortOrder: 'ASC' })).data;
    fetchMock.mockClear();

    const result = await bulkRescheduleCampaigns(campaigns, '2099-01-15T10:00:00.000Z');

    expect(calledRoutes(fetchMock)).toHaveLength(7);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.method).toBe('PUT');
      expect(JSON.parse(String(init?.body))).toEqual({ scheduledAt: '2099-01-15T10:00:00.000Z', status: 'scheduled' });
    }
    expect(result.updated.map((campaign) => campaign.id).sort()).toEqual([1, 2, 3, 5, 6, 7]);
    expect(result.updated.every((campaign) => campaign.status === 'scheduled')).toBe(true);
    expect(result.failed).toEqual([{ campaign: expect.objectContaining({ id: 4 }), message: 'Marketing campaign not found' }]);
    expect(store.filter((campaign) => campaign.scheduledAt === '2099-01-15T10:00:00.000Z')).toHaveLength(6);
    expect(store.find((campaign) => campaign.id === 4)?.scheduledAt).toBeNull();
  });
});

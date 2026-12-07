import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes } from '@/test/fetch';
import { MarketingCampaignsView } from './MarketingCampaignsView';
import { MARKETING_HUB_ID } from './marketing-navigation';
import {
  campaignFixture,
  createCampaignsBackend,
  ensureWebStorage,
  listRequestUrls,
  type CampaignsBackendOptions,
} from './marketing-campaigns-test-backend';
import type { RawMarketingCampaign } from './marketing-campaigns-api';
import { formatCampaignDate, toDateTimeLocalValue } from './marketing-campaigns-format';

/** 3 DRAFT, 2 SCHEDULED, 2 SENT, 1 CANCELLED y 1 eliminada (no cuenta). */
const CAMPAIGNS: RawMarketingCampaign[] = [
  campaignFixture({ id: 1, name: 'Welcome series', channel: 'email', status: 'draft' }),
  campaignFixture({ id: 2, name: 'Flash sale', channel: 'sms', status: 'draft' }),
  campaignFixture({ id: 3, name: 'App banner', channel: 'inapp', status: 'draft' }),
  campaignFixture({
    id: 4,
    name: 'Christmas Eve',
    channel: 'push',
    status: 'scheduled',
    scheduledAt: '2099-12-24T12:00:00.000Z',
  }),
  campaignFixture({
    id: 5,
    name: 'New Year',
    channel: 'email',
    status: 'scheduled',
    scheduledAt: '2099-12-31T12:00:00.000Z',
  }),
  campaignFixture({ id: 6, name: 'Black Friday', channel: 'email', status: 'sent', scheduledAt: '2026-11-27T12:00:00.000Z' }),
  campaignFixture({ id: 7, name: 'Exit intent', channel: 'popup', status: 'sent' }),
  campaignFixture({ id: 8, name: 'Old promo', channel: 'sms', status: 'cancelled' }),
  campaignFixture({ id: 9, name: 'Removed', channel: 'email', status: 'deleted' }),
];

function setup(campaigns: RawMarketingCampaign[] = CAMPAIGNS, options: CampaignsBackendOptions = {}) {
  const backend = createCampaignsBackend(campaigns, options);
  vi.stubGlobal('fetch', backend.fetchMock);
  const onNavigate = vi.fn();
  render(<MarketingCampaignsView onNavigate={onNavigate} />);
  return { ...backend, onNavigate };
}

const kpiValue = (id: string) => screen.getByTestId(`marketing-campaigns-kpi-${id}-value`);
const channelCount = (channel: string) => screen.getByTestId(`marketing-campaigns-channel-${channel}-count`);

beforeEach(ensureWebStorage);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MarketingCampaignsView — header (Historia 3)', () => {
  it('renders MARKETING CAMPAIGNS COMMAND HUB with the metrics of all the merchant campaigns', async () => {
    const { fetchMock } = setup();

    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING CAMPAIGNS COMMAND HUB' })).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('active')).toHaveTextContent('7'));
    expect(kpiValue('draft')).toHaveTextContent('3');
    expect(kpiValue('scheduled')).toHaveTextContent('2');
    expect(kpiValue('sent')).toHaveTextContent('2');
    expect(kpiValue('cancelled')).toHaveTextContent('1');
    expect(screen.getByText('8 total · 1 cancelled')).toBeInTheDocument();
    expect(screen.getByText(/^Next send Dec 24, 2099/)).toBeInTheDocument();

    // Desglose por canal: la campaña eliminada no cuenta.
    expect(channelCount('email')).toHaveTextContent('3');
    expect(channelCount('sms')).toHaveTextContent('2');
    expect(channelCount('push')).toHaveTextContent('1');
    expect(channelCount('inapp')).toHaveTextContent('1');
    expect(channelCount('popup')).toHaveTextContent('1');

    // Conteos por consulta (paginationMeta.total), no a partir de una página del listado.
    expect(listRequestUrls(fetchMock).filter((url) => url.searchParams.get('limit') === '1')).toHaveLength(9);
  });

  it('counts accurately beyond the 100-per-page limit of the API', async () => {
    setup(Array.from({ length: 230 }, (_, i) => campaignFixture({ id: i + 1, status: 'sent', channel: 'sms' })));
    await waitFor(() => expect(kpiValue('sent')).toHaveTextContent('230'));
    expect(channelCount('sms')).toHaveTextContent('230');
    expect(screen.getByText('230 campaigns across 5 channels')).toBeInTheDocument();
  });

  it('+ CREATE CAMPAIGN creates a DRAFT with POST and refreshes the header', async () => {
    const { fetchMock, store } = setup();
    await waitFor(() => expect(kpiValue('draft')).toHaveTextContent('3'));

    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.selectOptions(within(dialog).getByLabelText('Channel *'), 'popup');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calledRoutes(fetchMock)).toContain('POST /marketing-campaigns');
    expect(store.at(-1)).toMatchObject({ name: 'Spring launch', channel: 'popup', status: 'draft' });
    expect(await screen.findByText('Campaign "Spring launch" created as draft.')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('draft')).toHaveTextContent('4'));
    expect(channelCount('popup')).toHaveTextContent('2');
    expect(kpiValue('active')).toHaveTextContent('8');
  });

  it('keeps the drawer open with the backend message when the creation fails', async () => {
    setup(CAMPAIGNS, {
      routes: {
        'POST /marketing-campaigns': () =>
          new Response(JSON.stringify({ statusCode: 404, message: 'Merchant not found' }), { status: 404 }),
      },
    });
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    expect(await within(dialog).findByText('Merchant not found')).toBeInTheDocument();
  });

  it('shows the metrics error in the header', async () => {
    setup(CAMPAIGNS, { failList: 500 });
    const header = screen.getByTestId('marketing-campaigns-header');
    expect(await within(header).findByRole('alert')).toHaveTextContent('Database unavailable');
  });

  it('goes back to the MARKETING SYSTEM COMMAND HUB', async () => {
    const { onNavigate } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

const gridRows = () =>
  within(screen.getByRole('table', { name: 'Marketing campaigns' }))
    .getAllByRole('row')
    .slice(1);

describe('MarketingCampaignsView — grid (Historia 4)', () => {
  it('lists the merchant campaigns newest first, mapped to the MarketingCampaign columns', async () => {
    const { fetchMock } = setup();
    expect(screen.getAllByTestId('marketing-campaigns-skeleton-row')).toHaveLength(3);

    await screen.findByTestId('marketing-campaign-row-8');
    expect(gridRows().map((row) => row.getAttribute('data-testid'))).toEqual(
      [8, 7, 6, 5, 4, 3, 2, 1].map((id) => `marketing-campaign-row-${id}`),
    );
    // La campaña eliminada (baja lógica) no aparece.
    expect(screen.queryByTestId('marketing-campaign-row-9')).not.toBeInTheDocument();

    const row = screen.getByTestId('marketing-campaign-row-4');
    expect(within(row).getByText('#4')).toBeInTheDocument();
    expect(within(row).getByText('Christmas Eve')).toBeInTheDocument();
    expect(within(row).getByText('PUSH')).toBeInTheDocument();
    expect(within(row).getByText('Content of campaign 4')).toBeInTheDocument();
    expect(screen.getByTestId('marketing-campaign-4-status')).toHaveTextContent('Scheduled');
    expect(screen.getByTestId('marketing-campaign-4-meta')).toHaveTextContent(/^Merchant #7 · Updated /);
    expect(screen.getByText('8 campaigns')).toBeInTheDocument();

    const gridRequest = listRequestUrls(fetchMock).find((url) => url.searchParams.get('limit') === '10');
    expect(Object.fromEntries(gridRequest!.searchParams)).toEqual({
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });
  });

  it('paginates with the server pagination', async () => {
    const { fetchMock } = setup(Array.from({ length: 23 }, (_, i) => campaignFixture({ id: i + 1 })));
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(screen.getByText('Page 2 of 3')).toBeInTheDocument());
    const last = listRequestUrls(fetchMock).filter((url) => url.searchParams.get('limit') === '10').at(-1);
    expect(last?.searchParams.get('page')).toBe('2');
  });

  it('shows long content as an excerpt with the full text in a tooltip', async () => {
    const content = `${'Big weekend offer on every pizza and pasta dish. '.repeat(3)}Book now!`;
    setup([campaignFixture({ id: 1, content })]);
    const excerpt = await screen.findByTestId('marketing-campaign-1-content');
    expect(excerpt.textContent).toMatch(/…$/);
    await userEvent.hover(excerpt);
    expect(screen.getByRole('tooltip').textContent).toBe(content);
  });

  it('changes the status from the campaign drawer: the pill and the header update', async () => {
    const { fetchMock, store } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'View campaign Flash sale' }));
    const dialog = await screen.findByRole('dialog', { name: 'Flash sale' });
    await waitFor(() => expect(kpiValue('cancelled')).toHaveTextContent('1'));

    await userEvent.click(within(within(dialog).getByRole('group', { name: 'Change status' })).getByRole('button', { name: 'Cancelled' }));

    await waitFor(() => expect(screen.getByTestId('marketing-campaign-2-status')).toHaveTextContent('Cancelled'));
    expect(screen.getByTestId('marketing-campaign-2-status')).toHaveAttribute('data-status', 'cancelled');
    expect(within(dialog).getByTestId('campaign-detail-status')).toHaveTextContent('Cancelled');
    expect(calledRoutes(fetchMock)).toContain('PUT /marketing-campaigns/2');
    expect(store.find((campaign) => campaign.id === 2)?.status).toBe('cancelled');
    expect(await screen.findByText('Campaign "Flash sale" is now CANCELLED.')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('cancelled')).toHaveTextContent('2'));
    expect(kpiValue('draft')).toHaveTextContent('2');
    expect(kpiValue('active')).toHaveTextContent('6');
  });

  it('keeps the previous pill and shows the error when the status change fails', async () => {
    setup(CAMPAIGNS, {
      routes: {
        'PUT /marketing-campaigns/2': () =>
          new Response(JSON.stringify({ statusCode: 404, message: 'Marketing campaign not found' }), { status: 404 }),
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'View campaign Flash sale' }));
    const dialog = await screen.findByRole('dialog', { name: 'Flash sale' });
    await userEvent.click(within(within(dialog).getByRole('group', { name: 'Change status' })).getByRole('button', { name: 'Sent' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Marketing campaign not found');
    expect(screen.getByTestId('marketing-campaign-2-status')).toHaveTextContent('Draft');
  });

  it('shows a new campaign at the top of the grid with its Draft pill', async () => {
    setup();
    await screen.findByTestId('marketing-campaign-row-8');
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() => expect(gridRows()[0]).toHaveTextContent('Spring launch'));
    expect(within(gridRows()[0]).getByText('Draft')).toBeInTheDocument();
  });

  it('shows the error state and recovers with Retry', async () => {
    const options: CampaignsBackendOptions = { failList: 500 };
    setup(CAMPAIGNS, options);
    const error = await screen.findByTestId('marketing-campaigns-error');
    expect(error).toHaveTextContent('Database unavailable');

    options.failList = undefined;
    await userEvent.click(within(error).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('marketing-campaign-row-8')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('active')).toHaveTextContent('7'));
  });

  it('shows the empty state and opens + CREATE CAMPAIGN from it', async () => {
    setup([]);
    expect(await screen.findByTestId('marketing-campaigns-empty-state')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create the first campaign' }));
    expect(await screen.findByRole('dialog', { name: 'New Campaign' })).toBeInTheDocument();
  });
});

const quickLaunch = () => screen.getByRole('toolbar', { name: 'Marketing Campaigns quick launch' });

/** Captura las descargas: el Blob de cada CSV y el nombre del archivo del enlace. */
function captureDownloads() {
  const blobs: Blob[] = [];
  const files: string[] = [];
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return 'blob:mock';
  });
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push(this.download);
  });
  return {
    blobs,
    files,
    restore: () => {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
      click.mockRestore();
    },
  };
}

describe('MarketingCampaignsView — quick launch (Historia 2)', () => {
  it('positions the action toolbar below the grid, persistently at the bottom of the screen', async () => {
    setup();
    await screen.findByTestId('marketing-campaign-row-8');
    const grid = screen.getByTestId('marketing-campaigns-grid');
    const toolbar = quickLaunch();
    expect(grid.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar).toHaveClass('sticky', 'bottom-10', 'md:bottom-6', 'z-30');
    for (const name of ['BROADCAST INSTANT CAMPAIGN', 'BULK RESCHEDULE', 'EXPORT CAMPAIGN ANALYTICS']) {
      expect(within(toolbar).getByRole('button', { name })).toBeEnabled();
    }
    // La vista no monta su propia NavHub: la barra inferior la pone MerchantFrame.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('keeps the toolbar visible while the grid loads, is empty or fails', async () => {
    const options: CampaignsBackendOptions = { failList: 500 };
    setup([], options);
    expect(quickLaunch()).toBeInTheDocument();
    await screen.findByTestId('marketing-campaigns-error');
    expect(quickLaunch()).toBeInTheDocument();
    options.failList = undefined;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByTestId('marketing-campaigns-empty-state');
    expect(quickLaunch()).toBeInTheDocument();
  });

  it('BROADCAST INSTANT CAMPAIGN creates the alert and records it as SENT now', async () => {
    const { fetchMock, store } = setup();
    await waitFor(() => expect(kpiValue('sent')).toHaveTextContent('2'));

    await userEvent.click(within(quickLaunch()).getByRole('button', { name: 'BROADCAST INSTANT CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'Broadcast Instant Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Kitchen closes early');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'Last orders at 9 PM');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review broadcast' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Broadcast now' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const routes = calledRoutes(fetchMock);
    const post = routes.indexOf('POST /marketing-campaigns');
    expect(routes[post + 1]).toBe('PUT /marketing-campaigns/10');
    const created = store.find((campaign) => campaign.id === 10);
    expect(created).toMatchObject({ name: 'Kitchen closes early', channel: 'push', status: 'sent' });
    expect(Math.abs(Date.parse(String(created?.scheduledAt)) - Date.now())).toBeLessThan(60_000);

    expect(await screen.findByText('Campaign "Kitchen closes early" broadcast via PUSH.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('marketing-campaign-10-status')).toHaveTextContent('Sent'));
    expect(gridRows()[0]).toHaveAttribute('data-testid', 'marketing-campaign-row-10');
    await waitFor(() => expect(kpiValue('sent')).toHaveTextContent('3'));
  });

  it('BROADCAST INSTANT CAMPAIGN reports a campaign that could only be saved as draft', async () => {
    setup(CAMPAIGNS, {
      routes: {
        'PUT /marketing-campaigns/10': () => new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 500 }),
      },
    });
    await userEvent.click(within(quickLaunch()).getByRole('button', { name: 'BROADCAST INSTANT CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'Broadcast Instant Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Alert');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'Now');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review broadcast' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Broadcast now' }));

    expect(
      await screen.findByText('Campaign "Alert" was saved as draft but could not be marked as sent: Database unavailable'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('marketing-campaign-10-status')).toHaveTextContent('Draft'));
  });

  it('BULK RESCHEDULE moves the selected campaigns to the new date as SCHEDULED', async () => {
    const { fetchMock, store } = setup();
    await waitFor(() => expect(kpiValue('scheduled')).toHaveTextContent('2'));

    await userEvent.click(within(quickLaunch()).getByRole('button', { name: 'BULK RESCHEDULE' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bulk Reschedule' });
    // Solo DRAFT y SCHEDULED: 2 programadas + 3 borradores.
    await within(dialog).findByText('0 of 5 selected');
    expect(within(dialog).queryByRole('checkbox', { name: /Black Friday/ })).not.toBeInTheDocument();

    const sendAt = new Date(Date.now() + 10 * 24 * 3600 * 1000);
    sendAt.setSeconds(0, 0);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select Welcome series (#1)' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Select Christmas Eve (#4)' }));
    fireEvent.change(within(dialog).getByLabelText('New send date *'), {
      target: { value: toDateTimeLocalValue(sendAt) },
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reschedule 2 campaigns' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm reschedule' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calledRoutes(fetchMock).filter((route) => route.startsWith('PUT')).sort()).toEqual([
      'PUT /marketing-campaigns/1',
      'PUT /marketing-campaigns/4',
    ]);
    for (const id of [1, 4]) {
      expect(store.find((campaign) => campaign.id === id)).toMatchObject({
        status: 'scheduled',
        scheduledAt: sendAt.toISOString(),
      });
    }
    expect(await screen.findByText('2 campaigns rescheduled.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('marketing-campaign-1-status')).toHaveTextContent('Scheduled'));
    expect(screen.getByTestId('marketing-campaign-1-scheduled')).toHaveTextContent(formatCampaignDate(sendAt.toISOString()));
    await waitFor(() => expect(kpiValue('scheduled')).toHaveTextContent('3'));
    expect(kpiValue('draft')).toHaveTextContent('2');
  });

  it('EXPORT CAMPAIGN ANALYTICS downloads a CSV built from every page of campaigns', async () => {
    const many = Array.from({ length: 150 }, (_, i) =>
      campaignFixture({ id: i + 1, status: i < 100 ? 'sent' : 'draft', channel: i % 2 ? 'sms' : 'email' }),
    );
    const { fetchMock } = setup(many);
    const downloads = captureDownloads();
    try {
      await waitFor(() => expect(gridRows()).toHaveLength(10));
      fetchMock.mockClear();
      await userEvent.click(within(quickLaunch()).getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' }));

      await waitFor(() => expect(downloads.files).toHaveLength(1));
      expect(downloads.files[0]).toMatch(/^marketing-campaign-analytics-\d{4}-\d{2}-\d{2}\.csv$/);
      const pages = listRequestUrls(fetchMock).filter((url) => url.searchParams.get('limit') === '100');
      expect(pages.map((url) => url.searchParams.get('page'))).toEqual(['1', '2']);

      const csv = await downloads.blobs[0].text();
      expect(csv).toContain('Total Campaigns,150');
      expect(csv).toContain('SENT,100,66.7%');
      expect(csv).toContain('DRAFT,50,33.3%');
      expect(csv).toContain('EMAIL,75,50.0%,25,0,50,0');
      expect(csv.split('\r\n').filter((line) => /^\d+,7,Campaign /.test(line))).toHaveLength(150);
      expect(await screen.findByText(`Exported 150 campaigns to ${downloads.files[0]}.`)).toBeInTheDocument();
    } finally {
      downloads.restore();
    }
  });

  it('EXPORT CAMPAIGN ANALYTICS reports a failed export', async () => {
    const options: CampaignsBackendOptions = {};
    setup(CAMPAIGNS, options);
    const downloads = captureDownloads();
    try {
      await screen.findByTestId('marketing-campaign-row-8');
      options.failList = 503;
      await userEvent.click(within(quickLaunch()).getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' }));
      expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
      expect(downloads.files).toHaveLength(0);
      expect(within(quickLaunch()).getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' })).toBeEnabled();
    } finally {
      downloads.restore();
    }
  });
});

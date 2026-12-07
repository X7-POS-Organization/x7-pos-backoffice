import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  MarketingCampaignAudienceQuickLaunch,
  type MarketingCampaignAudienceQuickLaunchProps,
} from './MarketingCampaignAudienceQuickLaunch';
import { audienceRow, rawAudience } from './marketing-campaign-audience-fixtures';

const bouncedA = audienceRow({ id: 1, customer_id: 42, status: 'failed', error_message: 'Mailbox does not exist' });
const bouncedB = audienceRow({ id: 2, customer_id: 43, status: 'failed', error_message: 'Invalid email address' });
// FAILED después de entregarse: se reintenta, pero no es un rebote.
const failedAfterDelivery = audienceRow({
  id: 3,
  customer_id: 44,
  status: 'failed',
  delivered_at: '2026-12-01T10:01:00.000Z',
  error_message: 'Tracking pixel error',
});
const delivered = audienceRow({ id: 4, customer_id: 45, status: 'delivered' });
const rows = [bouncedA, bouncedB, failedAfterDelivery, delivered];

const okRow = (id: number, status: string) => jsonResponse({ statusCode: 200, data: rawAudience({ id, status }) });

function renderQuickLaunch(overrides: Partial<MarketingCampaignAudienceQuickLaunchProps> = {}) {
  const props: MarketingCampaignAudienceQuickLaunchProps = {
    rows,
    totalRows: rows.length,
    filtered: false,
    disabled: false,
    onCompleted: vi.fn(),
    onNotify: vi.fn(),
    ...overrides,
  };
  render(<MarketingCampaignAudienceQuickLaunch {...props} />);
  return props;
}

const button = (name: string) => screen.getByRole('button', { name });

let createObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  createObjectURL = vi.fn(() => 'blob:audience');
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Historia 15 — MarketingCampaignAudienceQuickLaunch', () => {
  it('renders persistently above the NavHub footer (sticky toolbar 8 px above the NavHub)', () => {
    renderQuickLaunch();
    const toolbar = screen.getByRole('toolbar', { name: 'Campaign Audience quick launch' });
    expect(toolbar).toHaveAttribute('data-testid', 'marketing-campaign-audience-quick-launch');
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.className).toContain('bottom-10 md:bottom-6');
    expect(toolbar.className).toContain('z-30');
    expect(within(toolbar).getByRole('heading', { level: 3, name: 'Quick Launch' })).toBeInTheDocument();
  });

  it('offers the three actions with their exact labels', () => {
    renderQuickLaunch();
    const labels = within(screen.getByRole('toolbar')).getAllByRole('button').map((b) => b.textContent);
    expect(labels).toEqual([
      'replayRETRY FAILED DISPATCHES',
      'downloadEXPORT AUDIENCE LOGS CSV',
      'delete_sweepCLEAR BOUNCED',
    ]);
    for (const b of within(screen.getByRole('toolbar')).getAllByRole('button')) {
      expect(b.className).toContain('quick-launch-btn');
      expect(b.className).toContain('border-[#ae001a]');
    }
    expect(screen.getByTestId('audience-quick-launch-scope')).toHaveTextContent(
      'Acting on all 4 rows · 3 failed · 2 bounced',
    );
  });

  it('RETRY FAILED DISPATCHES re-queues every failed row as PENDING and refreshes', async () => {
    const bodies: Record<number, unknown> = {};
    const fetchMock = fakeBackend(
      Object.fromEntries(
        [1, 2, 3].map((id) => [
          `PUT /marketing-campaign-audience/${id}`,
          (init: RequestInit | undefined) => {
            bodies[id] = JSON.parse(String(init?.body));
            return okRow(id, 'pending');
          },
        ]),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const props = renderQuickLaunch();

    await userEvent.click(button('RETRY FAILED DISPATCHES'));

    await waitFor(() => expect(props.onCompleted).toHaveBeenCalledTimes(1));
    expect(bodies).toEqual({
      1: { status: 'pending', errorMessage: null },
      2: { status: 'pending', errorMessage: null },
      3: { status: 'pending', errorMessage: null },
    });
    expect(calledRoutes(fetchMock)).not.toContain('PUT /marketing-campaign-audience/4');
    expect(props.onNotify).toHaveBeenCalledWith('3 failed dispatches re-queued as PENDING.', 'success');
  });

  it('reports partially failed retries as an error', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'PUT /marketing-campaign-audience/1': () => okRow(1, 'pending'),
        'PUT /marketing-campaign-audience/2': () => jsonResponse({ message: 'Entry not found' }, 404),
      }),
    );
    const props = renderQuickLaunch({ rows: [bouncedA, bouncedB] });

    await userEvent.click(button('RETRY FAILED DISPATCHES'));

    await waitFor(() =>
      expect(props.onNotify).toHaveBeenCalledWith(
        '1 of 2 failed dispatches re-queued as PENDING; 1 failed: Entry not found',
        'error',
      ),
    );
    expect(props.onCompleted).toHaveBeenCalled();
  });

  it('EXPORT AUDIENCE LOGS CSV downloads the rows in scope', async () => {
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this);
    });
    const props = renderQuickLaunch({ rows: [bouncedA, delivered], filtered: true });

    await userEvent.click(button('EXPORT AUDIENCE LOGS CSV'));

    expect(clicks).toHaveLength(1);
    expect(clicks[0].download).toMatch(/^campaign-audience-logs-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = await (createObjectURL.mock.calls[0][0] as Blob).text();
    expect(csv.trim().split('\r\n')).toHaveLength(3);
    expect(csv).toContain('Mailbox does not exist');
    expect(props.onNotify).toHaveBeenCalledWith(
      expect.stringMatching(/^Exported 2 audience rows to campaign-audience-logs-.*\.csv\.$/),
      'success',
    );
    expect(props.onCompleted).not.toHaveBeenCalled();
  });

  it('CLEAR BOUNCED asks for confirmation and can be cancelled without deleting anything', async () => {
    const fetchMock = fakeBackend({});
    vi.stubGlobal('fetch', fetchMock);
    renderQuickLaunch();

    await userEvent.click(button('CLEAR BOUNCED'));
    const dialog = screen.getByRole('dialog', { name: 'Clear bounced' });
    expect(dialog).toHaveTextContent('Remove 2 bounced rows from the campaign audience?');
    const listed = within(within(dialog).getByRole('list', { name: 'Bounced rows to clear' })).getAllByRole('listitem');
    expect(listed.map((li) => li.textContent)).toEqual([
      'Customer #42Campaign #7Mailbox does not exist',
      'Customer #43Campaign #7Invalid email address',
    ]);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('CLEAR BOUNCED deletes only the bounced rows after confirming, then refreshes', async () => {
    const fetchMock = fakeBackend({
      'DELETE /marketing-campaign-audience/1': () => okRow(1, 'deleted'),
      'DELETE /marketing-campaign-audience/2': () => okRow(2, 'deleted'),
    });
    vi.stubGlobal('fetch', fetchMock);
    const props = renderQuickLaunch();

    await userEvent.click(button('CLEAR BOUNCED'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'CONFIRM CLEAR' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calledRoutes(fetchMock)).toEqual([
      'DELETE /marketing-campaign-audience/1',
      'DELETE /marketing-campaign-audience/2',
    ]);
    expect(props.onNotify).toHaveBeenCalledWith('2 bounced rows cleared.', 'success');
    expect(props.onCompleted).toHaveBeenCalledTimes(1);
  });

  it('disables the actions that have nothing to act on, and all of them while loading', () => {
    renderQuickLaunch({ rows: [delivered], totalRows: 4, filtered: true });
    expect(button('RETRY FAILED DISPATCHES')).toBeDisabled();
    expect(button('CLEAR BOUNCED')).toBeDisabled();
    expect(button('EXPORT AUDIENCE LOGS CSV')).toBeEnabled();
    expect(screen.getByTestId('audience-quick-launch-scope')).toHaveTextContent(
      'Acting on 1 of 4 rows (filtered) · 0 failed · 0 bounced',
    );

    cleanup();
    renderQuickLaunch({ disabled: true });
    for (const name of ['RETRY FAILED DISPATCHES', 'EXPORT AUDIENCE LOGS CSV', 'CLEAR BOUNCED']) {
      expect(button(name)).toBeDisabled();
    }
  });
});

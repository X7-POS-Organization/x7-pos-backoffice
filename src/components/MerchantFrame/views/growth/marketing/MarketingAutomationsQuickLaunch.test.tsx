import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingAutomationsQuickLaunch } from './MarketingAutomationsQuickLaunch';
import {
  backendAutomation,
  birthdayCoupon,
  ensureWebStorage,
  listResponse,
  oneResponse,
  thankYouSms,
  welcomeEmail,
} from './marketing-automations-test-utils';

type Routes = Parameters<typeof fakeBackend>[0];

function backend(routes: Routes = {}) {
  return fakeBackend({
    '/marketing-automations': listResponse([welcomeEmail, birthdayCoupon, thankYouSms]),
    ...routes,
  });
}

function renderQuickLaunch() {
  const onAutomationsChanged = vi.fn();
  const onNotify = vi.fn();
  render(<MarketingAutomationsQuickLaunch onAutomationsChanged={onAutomationsChanged} onNotify={onNotify} />);
  return { onAutomationsChanged, onNotify };
}

/** Captura la descarga: Blob creado, nombre del fichero y clic en el enlace. */
function captureDownload() {
  const download: { blob: Blob | null; filename: string | null } = { blob: null, filename: null };
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn((blob: Blob) => {
      download.blob = blob;
      return 'blob:marketing-automations';
    }),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    download.filename = this.download;
  });
  return download;
}

beforeEach(ensureWebStorage);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MarketingAutomationsQuickLaunch — Historia 9: barra anclada sobre la NavHub', () => {
  it('expone los atajos [ PAUSE ALL AUTOMATIONS ], [ RUN TRIGGER TEST ], [ EXPORT AUTOMATION CONFIG CSV ]', () => {
    vi.stubGlobal('fetch', backend());
    renderQuickLaunch();
    const toolbar = screen.getByRole('toolbar', { name: 'Marketing Automations quick launch' });
    expect(within(toolbar).getByRole('heading', { level: 3, name: 'Quick Launch' })).toBeInTheDocument();
    expect(within(toolbar).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'pause_circlePAUSE ALL AUTOMATIONS',
      'scienceRUN TRIGGER TEST',
      'downloadEXPORT AUTOMATION CONFIG CSV',
    ]);
    expect(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'RUN TRIGGER TEST' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' })).toBeInTheDocument();
  });

  it('queda anclada justo encima de la barra inferior (sticky bottom-10 md:bottom-6, z-30)', () => {
    vi.stubGlobal('fetch', backend());
    renderQuickLaunch();
    const toolbar = screen.getByTestId('marketing-automations-quick-launch');
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.className).toContain('bottom-10 md:bottom-6');
    expect(toolbar.className).toContain('z-30');
    for (const button of within(toolbar).getAllByRole('button')) {
      expect(button.className).toContain('quick-launch-btn');
      expect(button.className).toContain('border-[#ae001a]');
    }
  });

  it('no pide nada al back-end hasta que se usa una acción', () => {
    const fetchMock = backend();
    vi.stubGlobal('fetch', fetchMock);
    renderQuickLaunch();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('MarketingAutomationsQuickLaunch — Historia 9: PAUSE ALL AUTOMATIONS', () => {
  it('abre la confirmación, pausa todas las activas con PUT { active: false } y muestra el resultado', async () => {
    const bodies: Record<string, unknown> = {};
    const pause = (raw: typeof welcomeEmail) => (init: RequestInit | undefined) => {
      bodies[String(raw.id)] = JSON.parse(String(init?.body));
      return jsonResponse(oneResponse({ ...raw, active: false }));
    };
    const fetchMock = backend({
      'PUT /marketing-automations/1': pause(welcomeEmail),
      'PUT /marketing-automations/3': pause(thankYouSms),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAutomationsChanged } = renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));
    const modal = await screen.findByRole('dialog', { name: 'Pause all automations' });
    expect(await within(modal).findByTestId('pause-all-summary')).toHaveTextContent(
      '2 active automations will be paused (active = false).',
    );
    const list = within(modal).getByRole('list', { name: 'Automations to pause' });
    expect(within(list).getByText('Welcome Email')).toBeInTheDocument();
    expect(within(list).getByText('Thank-you SMS')).toBeInTheDocument();
    expect(within(list).queryByText('Birthday Coupon')).not.toBeInTheDocument();
    // Nada cambia hasta confirmar.
    expect(calledRoutes(fetchMock).filter((route) => route.startsWith('PUT'))).toEqual([]);

    await userEvent.click(within(modal).getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));

    expect(await within(modal).findByTestId('pause-all-result')).toHaveTextContent('Paused 2 of 2 automations.');
    expect(calledRoutes(fetchMock).filter((route) => route.startsWith('PUT'))).toEqual([
      'PUT /marketing-automations/1',
      'PUT /marketing-automations/3',
    ]);
    expect(bodies).toEqual({ 1: { active: false }, 3: { active: false } });
    expect(onAutomationsChanged).toHaveBeenCalledTimes(1);
    expect(onAutomationsChanged.mock.calls[0][0].map((a: { id: number; active: boolean }) => [a.id, a.active])).toEqual([
      [1, false],
      [3, false],
    ]);

    await userEvent.click(within(modal).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('informa de las que no se pudieron pausar', async () => {
    vi.stubGlobal(
      'fetch',
      backend({
        'PUT /marketing-automations/1': oneResponse({ ...welcomeEmail, active: false }),
        'PUT /marketing-automations/3': () => jsonResponse({ message: 'Marketing automation not found' }, 404),
      }),
    );
    renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));
    const modal = await screen.findByRole('dialog', { name: 'Pause all automations' });
    await within(modal).findByTestId('pause-all-summary');
    await userEvent.click(within(modal).getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));

    expect(await within(modal).findByTestId('pause-all-result')).toHaveTextContent(
      'Paused 1 of 2 automations. 1 could not be paused.',
    );
    expect(within(modal).getByTestId('pause-all-failures')).toHaveTextContent(
      'Thank-you SMS: Marketing automation not found',
    );
  });

  it('sin automatizaciones activas no hay nada que pausar', async () => {
    const fetchMock = backend({ '/marketing-automations': listResponse([birthdayCoupon]) });
    vi.stubGlobal('fetch', fetchMock);
    renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));
    const modal = await screen.findByRole('dialog', { name: 'Pause all automations' });
    expect(await within(modal).findByTestId('pause-all-summary')).toHaveTextContent('All automations are already paused.');
    expect(within(modal).getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' })).toBeDisabled();
  });

  it('error al cargar con Retry', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      backend({
        '/marketing-automations': () =>
          fail ? jsonResponse({ message: 'Forbidden resource' }, 403) : jsonResponse(listResponse([welcomeEmail])),
      }),
    );
    renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));
    const modal = await screen.findByRole('dialog', { name: 'Pause all automations' });
    expect(await within(modal).findByRole('alert')).toHaveTextContent('Forbidden resource');
    fail = false;
    await userEvent.click(within(modal).getByRole('button', { name: 'Retry' }));
    expect(await within(modal).findByTestId('pause-all-summary')).toHaveTextContent('1 active automation will be paused');
  });
});

describe('MarketingAutomationsQuickLaunch — Historia 9: RUN TRIGGER TEST', () => {
  it('modal de prueba en seco: elige un trigger y lista las automatizaciones que se dispararían', async () => {
    const extraPaid = backendAutomation({
      id: '5',
      name: 'Loyalty Segment',
      trigger: 'on_order_paid',
      action: 'move_segment',
      actionPayload: '{"segment_id":12}',
      active: true,
    });
    const fetchMock = backend({
      '/marketing-automations': listResponse([welcomeEmail, birthdayCoupon, thankYouSms, extraPaid]),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'RUN TRIGGER TEST' }));
    const modal = await screen.findByRole('dialog', { name: 'Run trigger test' });
    expect(within(modal).getByText(/Dry run: no email, SMS, coupon or segment change is executed/)).toBeInTheDocument();

    const select = await within(modal).findByLabelText('Trigger');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'On Order Paid',
      'On New Customer',
      'Inactivity',
      'Birthday',
    ]);
    await userEvent.selectOptions(select, 'on_order_paid');
    await userEvent.click(within(modal).getByRole('button', { name: 'Run Test' }));

    expect(within(modal).getByTestId('trigger-test-summary')).toHaveTextContent('2 automations would fire on On Order Paid.');
    const sms = within(modal).getByTestId('trigger-test-fires-3');
    expect(sms).toHaveTextContent('Thank-you SMS');
    expect(sms).toHaveTextContent('Send SMS');
    expect(sms).toHaveTextContent('No payload configured.');
    const segment = within(modal).getByTestId('trigger-test-fires-5');
    expect(segment).toHaveTextContent('Move Segment');
    expect(segment.querySelector('pre')?.textContent).toBe('{\n  "segment_id": 12\n}');

    // Un trigger con una automatización pausada: no se dispara y se indica aparte.
    await userEvent.selectOptions(select, 'birthday');
    expect(within(modal).queryByTestId('trigger-test-result')).not.toBeInTheDocument();
    await userEvent.click(within(modal).getByRole('button', { name: 'Run Test' }));
    expect(within(modal).getByTestId('trigger-test-summary')).toHaveTextContent(
      'No active automation would fire on Birthday.',
    );
    expect(within(modal).getByTestId('trigger-test-paused')).toHaveTextContent('Birthday Coupon');

    // Prueba en seco: solo lecturas.
    expect(calledRoutes(fetchMock).every((route) => route === 'GET /marketing-automations')).toBe(true);
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams.get('limit')).toBe('100');

    await userEvent.click(within(modal).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('MarketingAutomationsQuickLaunch — Historia 9: EXPORT AUTOMATION CONFIG CSV', () => {
  it('descarga directamente el CSV con la configuración de todas las automatizaciones', async () => {
    vi.stubGlobal('fetch', backend());
    const download = captureDownload();
    const { onNotify } = renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' }));

    await waitFor(() => expect(download.blob).not.toBeNull());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download.filename).toMatch(/^marketing-automations-config-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(download.blob?.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await download.blob!.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect((await download.blob!.text()).split('\r\n')).toEqual([
      'id,merchant_id,name,trigger,action,action_payload,active,status,created_at,updated_at',
      '1,7,Welcome Email,on_new_customer,send_email,"{""template_id"":1,""subject"":""Welcome!""}",true,active,2026-11-01T10:00:00.000Z,2026-11-02T12:30:00.000Z',
      '2,7,Birthday Coupon,birthday,assign_coupon,"{""coupon_id"":5}",false,active,2026-10-15T09:00:00.000Z,2026-10-15T09:00:00.000Z',
      '3,7,Thank-you SMS,on_order_paid,send_sms,,true,active,2026-09-20T18:45:00.000Z,2026-09-21T08:00:00.000Z',
    ]);
    expect(onNotify).toHaveBeenCalledWith(expect.stringMatching(/^Exported 3 automations to marketing-automations-config-/));
  });

  it('avisa del error si no se puede cargar la configuración', async () => {
    vi.stubGlobal(
      'fetch',
      backend({ '/marketing-automations': () => jsonResponse({ message: 'Forbidden resource' }, 403) }),
    );
    const download = captureDownload();
    const { onNotify } = renderQuickLaunch();

    await userEvent.click(screen.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' }));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith('Forbidden resource', 'error'));
    expect(download.blob).toBeNull();
    expect(screen.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' })).not.toBeDisabled();
  });
});

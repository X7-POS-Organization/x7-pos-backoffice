import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingAutomationsView } from './MarketingAutomationsView';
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

/** URLs del listado (GET /marketing-automations). */
function listUrls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET').toUpperCase() === 'GET')
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((url) => url.pathname === '/api/marketing-automations');
}

beforeEach(ensureWebStorage);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MarketingAutomationsView — título del workspace', () => {
  it('mantiene el h1 MARKETING AUTOMATIONS (en mayúsculas como las demás pantallas) y no monta NavHub propia', async () => {
    vi.stubGlobal('fetch', backend());
    render(<MarketingAutomationsView />);
    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING AUTOMATIONS' })).toBeInTheDocument();
    await screen.findByTestId('automation-row-1');
    expect(screen.queryByTestId('marketing-nav-hub')).not.toBeInTheDocument();
  });

  it('comparte la cabecera de las pantallas de marketing: ruta y regreso al hub', async () => {
    vi.stubGlobal('fetch', backend());
    const onNavigate = vi.fn();
    render(<MarketingAutomationsView onNavigate={onNavigate} />);
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Automations');
    fireEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onNavigate).toHaveBeenCalledWith('marketing-system-hub');
    await screen.findByTestId('automation-row-1');
  });
});

describe('MarketingAutomationsView — Historia 10: grid con datos reales del back-end', () => {
  it('pide GET /marketing-automations paginado (más recientes primero) y pinta las filas', async () => {
    const fetchMock = backend();
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);

    const row = await screen.findByTestId('automation-row-1');
    expect(within(row).getByText('Welcome Email')).toBeInTheDocument();
    expect(screen.getByTestId('automation-3-trigger')).toHaveTextContent('On Order Paid');
    expect(screen.getByTestId('automation-3-action')).toHaveTextContent('Send SMS');
    expect(screen.getByTestId('automation-1-status')).toHaveTextContent('ACTIVE');
    expect(Object.fromEntries(listUrls(fetchMock)[0].searchParams)).toEqual({
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });
  });

  it('filtra por nombre (debounce), trigger y acción', async () => {
    const fetchMock = backend();
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);
    await screen.findByTestId('automation-row-1');

    await userEvent.selectOptions(screen.getByLabelText('Filter by trigger'), 'birthday');
    await userEvent.selectOptions(screen.getByLabelText('Filter by action'), 'assign_coupon');
    await userEvent.type(screen.getByLabelText('Search automations'), 'Birth');

    await waitFor(() => {
      const last = listUrls(fetchMock).at(-1);
      expect(last?.searchParams.get('trigger')).toBe('birthday');
      expect(last?.searchParams.get('action')).toBe('assign_coupon');
      expect(last?.searchParams.get('name')).toBe('Birth');
      expect(last?.searchParams.get('page')).toBe('1');
    });
  });

  it('estado de error con Retry y estado vacío', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      backend({
        '/marketing-automations': () =>
          fail ? jsonResponse({ message: 'Forbidden resource' }, 403) : jsonResponse(listResponse([])),
      }),
    );
    render(<MarketingAutomationsView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden resource');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('marketing-automations-empty-state')).toBeInTheDocument();
  });
});

describe('MarketingAutomationsView — + CREATE AUTOMATION (POST)', () => {
  it('abre el panel de alta, hace POST y recarga el grid en la primera página sin filtros', async () => {
    const created = backendAutomation({
      id: '4',
      name: 'Win-back Email',
      trigger: 'inactivity',
      action: 'send_email',
      actionPayload: null,
      createdAt: '2026-12-07T10:00:00.000Z',
    });
    let rows = [welcomeEmail, birthdayCoupon, thankYouSms];
    const fetchMock = backend({
      '/marketing-automations': () => jsonResponse(listResponse(rows)),
      'POST /marketing-automations': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          name: 'Win-back Email',
          trigger: 'inactivity',
          action: 'send_email',
          active: true,
        });
        rows = [created, ...rows];
        return jsonResponse(oneResponse(created, 'Marketing automation created successfully'), 201);
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);
    await screen.findByTestId('automation-row-1');

    // Con un filtro puesto: tras el alta se limpia para que la nueva fila quede a la vista.
    await userEvent.selectOptions(screen.getByLabelText('Filter by trigger'), 'birthday');
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE AUTOMATION' }));
    const drawer = await screen.findByRole('dialog', { name: 'New Automation' });
    await userEvent.type(within(drawer).getByLabelText('Name *'), 'Win-back Email');
    await userEvent.selectOptions(within(drawer).getByLabelText('Trigger *'), 'inactivity');
    await userEvent.selectOptions(within(drawer).getByLabelText('Action *'), 'send_email');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Create Automation' }));

    expect(await screen.findByTestId('automation-row-4')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'New Automation' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Win-back Email created.');
    expect(screen.getByLabelText('Filter by trigger')).toHaveValue('');
    expect(calledRoutes(fetchMock)).toContain('POST /marketing-automations');
    const last = listUrls(fetchMock).at(-1)!;
    expect(last.searchParams.get('page')).toBe('1');
    expect(last.searchParams.get('trigger')).toBeNull();
  });

  it('el aviso de tabla vacía ofrece crear la primera automatización', async () => {
    vi.stubGlobal('fetch', backend({ '/marketing-automations': listResponse([]) }));
    render(<MarketingAutomationsView />);
    const empty = await screen.findByTestId('marketing-automations-empty-state');
    await userEvent.click(within(empty).getByRole('button', { name: 'Create the first automation' }));
    expect(await screen.findByRole('dialog', { name: 'New Automation' })).toBeInTheDocument();
  });
});

describe('MarketingAutomationsView — Historia 10: interruptor active (PUT)', () => {
  it('el switch hace PUT { active } y refleja el valor que devuelve el back-end', async () => {
    const fetchMock = backend({
      'PUT /marketing-automations/1': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({ active: false });
        return jsonResponse(oneResponse(backendAutomation({ active: false })));
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);

    const toggle = await screen.findByRole('switch', { name: 'Active: Welcome Email' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect(calledRoutes(fetchMock)).toContain('PUT /marketing-automations/1');
    expect(await screen.findByRole('status')).toHaveTextContent('Welcome Email paused.');
    // No abre el drawer.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('si el PUT falla el switch conserva su valor y se avisa del error', async () => {
    vi.stubGlobal(
      'fetch',
      backend({
        'PUT /marketing-automations/2': () => jsonResponse({ message: 'Marketing automation not found' }, 404),
      }),
    );
    render(<MarketingAutomationsView />);

    const toggle = await screen.findByRole('switch', { name: 'Active: Birthday Coupon' });
    await userEvent.click(toggle);

    expect(await screen.findByRole('status')).toHaveTextContent('Marketing automation not found');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).not.toBeDisabled();
  });
});

describe('MarketingAutomationsView — Historia 10: fila → drawer de detalle / editor', () => {
  it('seleccionar una fila abre el drawer con todos los campos', async () => {
    vi.stubGlobal('fetch', backend());
    render(<MarketingAutomationsView />);

    await userEvent.click(within(await screen.findByTestId('automation-row-1')).getByText('#1'));
    const dialog = await screen.findByRole('dialog', { name: 'Welcome Email' });
    expect(within(dialog).getByTestId('automation-detail-merchant')).toHaveTextContent('#7');
    expect(within(dialog).getByTestId('automation-detail-payload')).toHaveTextContent('"subject": "Welcome!"');
    expect(within(dialog).getByTestId('automation-detail-updated')).toHaveTextContent('Nov 02, 2026');
    expect(screen.getByTestId('automation-row-1')).toHaveAttribute('data-selected', 'true');
  });

  it('el editor guarda con PUT y el detalle y la fila muestran los datos nuevos', async () => {
    const fetchMock = backend({
      'PUT /marketing-automations/1': (init: RequestInit | undefined) => {
        expect(JSON.parse(String(init?.body))).toEqual({ name: 'Welcome Series', action: 'send_sms' });
        return jsonResponse(
          oneResponse(
            backendAutomation({ name: 'Welcome Series', action: 'send_sms', updatedAt: '2026-12-05T09:00:00.000Z' }),
          ),
        );
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);

    await userEvent.click(await screen.findByRole('button', { name: 'Welcome Email' }));
    await userEvent.click(await screen.findByRole('button', { name: /edit automation/i }));
    const editor = await screen.findByRole('dialog', { name: 'Edit Welcome Email' });
    await userEvent.clear(within(editor).getByLabelText('Name *'));
    await userEvent.type(within(editor).getByLabelText('Name *'), 'Welcome Series');
    await userEvent.selectOptions(within(editor).getByLabelText('Action *'), 'send_sms');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save Changes' }));

    const details = await screen.findByRole('dialog', { name: 'Welcome Series' });
    expect(within(details).getByTestId('automation-detail-action')).toHaveTextContent('Send SMS');
    expect(within(details).getByTestId('automation-detail-updated')).toHaveTextContent('Dec 05, 2026');
    expect(screen.getByTestId('automation-1-action')).toHaveTextContent('Send SMS');
    expect(screen.getByRole('status')).toHaveTextContent('Welcome Series updated.');
  });

  it('Delete confirma y hace DELETE: el status pasa a DELETED en el detalle y en la fila', async () => {
    const fetchMock = backend({
      'DELETE /marketing-automations/3': oneResponse(
        backendAutomation({ ...thankYouSms, status: 'deleted' }),
        'Marketing automation deleted successfully',
      ),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);

    await userEvent.click(await screen.findByRole('button', { name: 'Thank-you SMS' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete automation' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'DELETE AUTOMATION' }));

    await waitFor(() => expect(screen.getByTestId('automation-detail-status')).toHaveTextContent('DELETED'));
    expect(screen.getByTestId('automation-3-status')).toHaveTextContent('DELETED');
    expect(screen.getByRole('switch', { name: 'Active: Thank-you SMS' })).toBeDisabled();
    expect(calledRoutes(fetchMock)).toContain('DELETE /marketing-automations/3');
  });
});

describe('MarketingAutomationsView — Historia 9: Quick Launch', () => {
  it('renderiza la barra después del grid, anclada encima de la barra inferior', async () => {
    vi.stubGlobal('fetch', backend());
    render(<MarketingAutomationsView />);
    await screen.findByTestId('automation-row-1');

    const grid = screen.getByTestId('marketing-automations-grid');
    const toolbar = screen.getByRole('toolbar', { name: 'Marketing Automations quick launch' });
    expect(grid.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.className).toContain('bottom-10 md:bottom-6');
  });

  it('PAUSE ALL AUTOMATIONS pausa las activas y el grid se recarga con active = false', async () => {
    const rows = [welcomeEmail, birthdayCoupon, thankYouSms].map((row) => ({ ...row }));
    const pause = (id: string) => () => {
      const row = rows.find((r) => r.id === id)!;
      row.active = false;
      return jsonResponse(oneResponse(row));
    };
    const fetchMock = backend({
      '/marketing-automations': () => jsonResponse(listResponse(rows)),
      'PUT /marketing-automations/1': pause('1'),
      'PUT /marketing-automations/3': pause('3'),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);
    expect(await screen.findByRole('switch', { name: 'Active: Welcome Email' })).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));
    const modal = await screen.findByRole('dialog', { name: 'Pause all automations' });
    await within(modal).findByTestId('pause-all-summary');
    const listCallsBefore = listUrls(fetchMock).length;
    await userEvent.click(within(modal).getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }));

    expect(await within(modal).findByTestId('pause-all-result')).toHaveTextContent('Paused 2 of 2 automations.');
    await waitFor(() => expect(listUrls(fetchMock).length).toBeGreaterThan(listCallsBefore));
    for (const name of ['Welcome Email', 'Birthday Coupon', 'Thank-you SMS']) {
      expect(screen.getByRole('switch', { name: `Active: ${name}` })).toHaveAttribute('aria-checked', 'false');
    }
  });

  it('RUN TRIGGER TEST abre el modal de prueba en seco sin modificar nada', async () => {
    const fetchMock = backend();
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationsView />);
    await screen.findByTestId('automation-row-1');

    await userEvent.click(screen.getByRole('button', { name: 'RUN TRIGGER TEST' }));
    const modal = await screen.findByRole('dialog', { name: 'Run trigger test' });
    await userEvent.selectOptions(await within(modal).findByLabelText('Trigger'), 'on_new_customer');
    await userEvent.click(within(modal).getByRole('button', { name: 'Run Test' }));

    expect(within(modal).getByTestId('trigger-test-summary')).toHaveTextContent('1 automation would fire on On New Customer.');
    expect(within(modal).getByTestId('trigger-test-fires-1')).toHaveTextContent('"subject": "Welcome!"');
    expect(calledRoutes(fetchMock).every((route) => route.startsWith('GET '))).toBe(true);
  });

  it('EXPORT AUTOMATION CONFIG CSV descarga el fichero y lo confirma con un toast', async () => {
    vi.stubGlobal('fetch', backend());
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:config');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<MarketingAutomationsView />);
    await screen.findByTestId('automation-row-1');

    await userEvent.click(screen.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      /Exported 3 automations to marketing-automations-config-\d{4}-\d{2}-\d{2}\.csv\./,
    );
    expect(click).toHaveBeenCalledTimes(1);
    const csv = await createObjectURL.mock.calls[0][0].text();
    expect(csv.split('\r\n')).toHaveLength(4);
  });
});

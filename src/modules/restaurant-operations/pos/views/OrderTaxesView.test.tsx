import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { ORDER_DELETED_EVENT } from '@/modules/restaurant-operations/pos/lib/order-taxes-format';
import { OrderTaxesView } from '@/modules/restaurant-operations/pos/views/OrderTaxesView';

vi.mock('@/platform/auth/lib/auth-storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/auth/lib/auth-storage')>();
  return {
    ...actual,
    getAccessToken: () => 'mock-token',
    clearAuthSession: vi.fn(),
    getEffectiveUserRole: () => 'merchant_admin',
    getStoredUser: () => ({ id: 1, role: 'merchant_admin', merchant: { id: 2 } }),
  };
});

const ORDERS = [
  { id: 1, orderNumber: '0001', subtotal: '28.00', taxTotal: '2.66', total: '30.66', status: 'active' },
  { id: 2, orderNumber: '0002', subtotal: '40.00', taxTotal: '3.30', total: '43.30', status: 'active' },
];

const TAX_RULES = [
  { id: 10, name: 'State Sales Tax', taxType: 'percentage', rate: '0.0825', isActive: true },
  { id: 11, name: 'Hospitality Surcharge', taxType: 'fixed', rate: '2.50', isActive: true },
];

const INITIAL_TAXES = [
  { id: 1, orderId: 1, name: 'Sales Tax', rate: '0.0800', rateType: 'percentage', amount: '2.24' },
  { id: 2, orderId: 1, name: 'City Tax', rate: '0.0150', rateType: 'percentage', amount: '0.42' },
  { id: 3, orderId: 2, name: 'Local Dining Fee', rate: '2.5000', rateType: 'fixed', amount: '2.50' },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/order-taxes': {
      data: INITIAL_TAXES,
      paginationMeta: { page: 1, limit: 20, total: INITIAL_TAXES.length, totalPages: 1 },
    },
    '/orders': { data: ORDERS },
    '/merchant-tax-rule': { data: TAX_RULES },
    ...overrides,
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

const bodyOf = (mock: ReturnType<typeof fakeBackend>, route: string) => {
  const call = mock.mock.calls.find(([input, init]) => {
    const path = String(input).replace(/^\/api/, '').split('?')[0];
    return `${(init?.method ?? 'GET').toUpperCase()} ${path}` === route;
  });
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
};

describe('OrderTaxesView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders ORDER TAXES & FISCAL RULES header, tax grid rows, KPIs, quick launch, and bottom NavHub', async () => {
    const onNavigate = vi.fn();
    setupBackend();
    render(<OrderTaxesView onNavigate={onNavigate} showNavHub />);

    expect(screen.getByTestId('order-taxes-header-title')).toHaveTextContent(
      'ORDER TAXES & FISCAL RULES',
    );
    expect(screen.getByTestId('order-taxes-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Order Taxes & Fiscal Rules/i,
    );

    const row1 = await screen.findByTestId('order-tax-row-1');
    expect(within(row1).getByText('Sales Tax')).toBeInTheDocument();
    expect(within(row1).getByText('Order #0001')).toBeInTheDocument();
    expect(within(row1).getByText('CASCADE')).toBeInTheDocument();
    expect(within(row1).getByTestId('order-tax-rate-1')).toHaveTextContent('8.00%');
    expect(within(row1).getByTestId('order-tax-amount-1')).toHaveTextContent('$2.24');

    const row3 = screen.getByTestId('order-tax-row-3');
    expect(within(row3).getByText('Local Dining Fee')).toBeInTheDocument();
    expect(within(row3).getByTestId('order-tax-rate-3')).toHaveTextContent('$2.50 Fixed');
    expect(within(row3).getByTestId('order-tax-amount-3')).toHaveTextContent('$2.50');

    // KPI summary (2.24 + 0.42 + 2.50 = 5.16)
    expect(screen.getByTestId('kpi-tax-entries')).toHaveTextContent('3');
    expect(screen.getByTestId('kpi-taxed-orders')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-total-tax-collected')).toHaveTextContent('$5.16');
    expect(screen.getByTestId('kpi-average-tax-rate')).toHaveTextContent('4.75%');

    // Quick Launch & Bottom NavHub
    const quickLaunch = screen.getByTestId('pos-quick-launch');
    expect(within(quickLaunch).getByText('TAXES')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Taxes$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('applies a new tax entry using a Merchant Tax Rule preset with precise decimal calculation', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'POST /order-taxes': () =>
        jsonResponse(
          {
            statusCode: 201,
            data: {
              id: 4,
              orderId: 2,
              name: 'State Sales Tax',
              rate: '0.0825',
              rateType: 'percentage',
              amount: '3.30',
            },
          },
          201,
        ),
    });

    render(<OrderTaxesView />);
    await screen.findByTestId('order-tax-row-1');

    await user.click(screen.getByTestId('apply-tax-btn'));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText(/^parent order/i), '2');
    await user.selectOptions(within(dialog).getByLabelText(/merchant tax rule preset/i), '10');

    // Order #0002 subtotal = $40.00; State Sales Tax = 0.0825 (8.25%) -> $3.30
    expect(within(dialog).getByTestId('order-tax-preview-rate')).toHaveTextContent('8.25%');
    expect(within(dialog).getByTestId('order-tax-preview-amount')).toHaveTextContent('$3.30');

    await user.click(within(dialog).getByRole('button', { name: 'Apply Tax' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const postBody = bodyOf(mock, 'POST /order-taxes');
    expect(postBody).toEqual({
      orderId: 2,
      name: 'State Sales Tax',
      rate: 0.0825,
      amount: 3.3,
    });
    expect(postBody).not.toHaveProperty('rateType');
  });

  it('edits and removes an applied tax entry', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /order-taxes/2': () =>
        jsonResponse({
          data: { id: 2, orderId: 1, name: 'Municipal Tax', rate: '0.0200', rateType: 'percentage', amount: '0.56' },
        }),
      'DELETE /order-taxes/3': () => new Response(null, { status: 204 }),
    });

    render(<OrderTaxesView />);
    await screen.findByTestId('order-tax-row-2');

    await user.click(screen.getByRole('button', { name: 'Edit tax 2' }));
    const editDialog = await screen.findByRole('dialog');
    const nameInput = within(editDialog).getByLabelText(/^tax name/i);
    const rateInput = within(editDialog).getByLabelText(/^tax rate/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Municipal Tax');
    await user.clear(rateInput);
    await user.type(rateInput, '0.02');

    // Auto-recomputes: 28.00 * 0.02 = $0.56
    expect(within(editDialog).getByTestId('order-tax-preview-amount')).toHaveTextContent('$0.56');
    await user.click(within(editDialog).getByRole('button', { name: 'Save Tax Entry' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(mock, 'PUT /order-taxes/2')).toMatchObject({
      name: 'Municipal Tax',
      rate: 0.02,
      amount: 0.56,
    });

    // Delete tax entry #3
    await user.click(screen.getByRole('button', { name: 'Delete tax 3' }));
    const deleteDialog = await screen.findByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Remove Tax' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      mock.mock.calls.some(
        ([url, init]) => String(url).includes('/order-taxes/3') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('cascades deletion when a parent Order is deleted and navigates to Tax Rules Matrix', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    setupBackend();
    render(<OrderTaxesView onNavigate={onNavigate} />);

    expect(await screen.findByTestId('order-tax-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('order-tax-row-2')).toBeInTheDocument();
    expect(screen.getByTestId('order-tax-row-3')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent(ORDER_DELETED_EVENT, { detail: { orderId: 1 } }));
    });

    await waitFor(() => expect(screen.queryByTestId('order-tax-row-1')).not.toBeInTheDocument());
    expect(screen.queryByTestId('order-tax-row-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-tax-row-3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /tax rules matrix/i }));
    expect(onNavigate).toHaveBeenCalledWith('merchant-tax-rules');
  });

  it('renders empty state and error retry state cleanly', async () => {
    setupBackend({
      '/order-taxes': { data: [], paginationMeta: { page: 1, limit: 20, total: 0, totalPages: 1 } },
    });
    const { unmount } = render(<OrderTaxesView />);
    expect(await screen.findByTestId('order-taxes-empty-state')).toBeInTheDocument();
    unmount();

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'API Error' }, 500)));
    render(<OrderTaxesView />);
    expect(await screen.findByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});

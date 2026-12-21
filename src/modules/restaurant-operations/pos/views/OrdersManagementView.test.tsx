import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { OrdersManagementView } from '@/modules/restaurant-operations/pos/views/OrdersManagementView';

vi.mock('@/platform/auth/lib/auth-storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/auth/lib/auth-storage')>();
  return {
    ...actual,
    getAccessToken: () => 'mock-token',
    clearAuthSession: vi.fn(),
    getEffectiveUserRole: () => 'merchant_admin',
    getStoredUser: () => ({
      id: 1,
      role: 'merchant_admin',
      merchant: { id: 2, name: 'Harbor Bistro Downtown' },
    }),
  };
});

const TABLES = [
  { id: 10, number: 'T-04', capacity: 4, status: 'occupied', location: 'Main Dining' },
  { id: 11, number: 'T-09', capacity: 2, status: 'available', location: 'Patio' },
];

const COLLABORATORS = [
  { id: 5, name: 'Elena Server', role: 'waiter', status: 'active' },
  { id: 6, name: 'Marco Cashier', role: 'cashier', status: 'active' },
];

const CUSTOMERS = [
  { id: 8, name: 'Acme Catering SpA', email: 'billing@acme.test', phone: '+1 415 555 0140' },
  { id: 9, name: 'Grace Hopper', email: 'grace@navy.test', phone: '+1 415 555 0199' },
];

const CASH_SHIFTS = [
  { id: 3, status: 'Open', cashDrawerId: 1, openedAt: '2026-12-15T08:00:00Z' },
];

const INITIAL_ORDERS = [
  {
    id: 1,
    orderNumber: '0001',
    type: 'dine_in',
    businessStatus: 'in_progress',
    status: 'active',
    subtotal: '40.00',
    taxTotal: '3.20',
    discountTotal: '6.00',
    tipTotal: '4.50',
    total: '41.70',
    paidTotal: '10.00',
    balanceDue: '31.70',
    isPaid: false,
    merchantId: 2,
    tableId: 10,
    collaboratorId: 5,
    customerId: 8,
    cashShiftId: 3,
    createdAt: '2026-12-15T12:10:00Z',
  },
  {
    id: 2,
    orderNumber: '0002',
    type: 'take_out',
    businessStatus: 'paid',
    status: 'active',
    subtotal: '17.50',
    taxTotal: '1.40',
    discountTotal: '0.00',
    tipTotal: '0.00',
    total: '18.90',
    paidTotal: '18.90',
    balanceDue: '0.00',
    isPaid: true,
    merchantId: 2,
    tableId: null,
    collaboratorId: 6,
    customerId: 9,
    cashShiftId: 3,
    createdAt: '2026-12-15T11:30:00Z',
  },
  {
    id: 3,
    orderNumber: '0003',
    type: 'delivery',
    businessStatus: 'pending',
    status: 'active',
    subtotal: '25.00',
    taxTotal: '2.00',
    discountTotal: '0.00',
    tipTotal: '3.00',
    total: '30.00',
    paidTotal: '0.00',
    balanceDue: '30.00',
    isPaid: false,
    deliveryAddress: '100 Market Street, Suite 4',
    merchantId: 2,
    tableId: null,
    collaboratorId: 6,
    customerId: null,
    cashShiftId: 3,
    createdAt: '2026-12-15T12:25:00Z',
  },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/orders': {
      data: INITIAL_ORDERS,
      paginationMeta: { page: 1, limit: 20, total: INITIAL_ORDERS.length, totalPages: 1 },
    },
    '/tables': { data: TABLES },
    '/collaborators': { data: COLLABORATORS },
    '/customers': { data: CUSTOMERS },
    '/cash-shifts': { data: CASH_SHIFTS },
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

describe('OrdersManagementView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders the secondary header, breadcrumbs, KPIs, data grid, quick launch bar, and bottom NavHub', async () => {
    const onNavigate = vi.fn();
    setupBackend();
    render(<OrdersManagementView onNavigate={onNavigate} showNavHub />);

    // Secondary Header & Breadcrumbs
    expect(screen.getByTestId('orders-header-title')).toHaveTextContent('ORDERS MANAGEMENT');
    expect(screen.getByTestId('orders-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Orders Management/i,
    );

    // Relational integrity & 2-decimal precision in data grid rows
    const row1 = await screen.findByTestId('order-row-1');
    expect(within(row1).getByText('#0001')).toBeInTheDocument();
    expect(within(row1).getByText('Acme Catering SpA')).toBeInTheDocument();
    expect(within(row1).getByText('Table T-04')).toBeInTheDocument();
    expect(within(row1).getByText(/Elena Server/)).toBeInTheDocument();
    expect(within(row1).getByText('Dine In')).toBeInTheDocument();
    expect(within(row1).getByText('In Progress')).toBeInTheDocument();
    expect(within(row1).getByText('$41.70')).toBeInTheDocument();
    expect(within(row1).getByText('$31.70')).toBeInTheDocument();

    const row2 = screen.getByTestId('order-row-2');
    expect(within(row2).getByText('Take Out')).toBeInTheDocument();
    expect(within(row2).getByText('Paid')).toBeInTheDocument();
    expect(within(row2).getByText('$18.90')).toBeInTheDocument();
    expect(within(row2).getByText('$0.00')).toBeInTheDocument();

    const row3 = screen.getByTestId('order-row-3');
    expect(within(row3).getByText('Delivery')).toBeInTheDocument();
    expect(within(row3).getByText('Walk-in Guest')).toBeInTheDocument();

    // Financial KPI summary (41.70 + 18.90 + 30.00 = 90.60; balance = 61.70; paid = 28.90)
    expect(screen.getByTestId('kpi-active-orders')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-gross-total')).toHaveTextContent('$90.60');
    expect(screen.getByTestId('kpi-balance-due')).toHaveTextContent('$61.70');
    expect(screen.getByTestId('kpi-paid-total')).toHaveTextContent('$28.90');

    // Quick Launch Bar & Bottom NavHub
    const quickLaunch = screen.getByTestId('pos-quick-launch');
    expect(within(quickLaunch).getByText('ORDERS')).toBeInTheDocument();
    expect(within(quickLaunch).getByRole('button', { name: /PAYMENTS/i })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Orders$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('filters orders by order number search, business status dropdown, and type dropdown', async () => {
    const user = userEvent.setup();
    setupBackend();
    render(<OrdersManagementView />);

    await screen.findByTestId('order-row-1');

    // Search by order number
    await user.type(screen.getByTestId('orders-search-input'), '0002');
    expect(screen.queryByTestId('order-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-row-2')).toBeInTheDocument();
    expect(screen.queryByTestId('order-row-3')).not.toBeInTheDocument();

    // Clear filters restores all rows
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getByTestId('order-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('order-row-3')).toBeInTheDocument();

    // Filter by business status
    await user.selectOptions(screen.getByTestId('orders-status-filter'), 'pending');
    expect(screen.queryByTestId('order-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-row-3')).toBeInTheDocument();

    // Filter by order type
    await user.selectOptions(screen.getByTestId('orders-status-filter'), '');
    await user.selectOptions(screen.getByTestId('orders-type-filter'), 'dine_in');
    expect(screen.getByTestId('order-row-1')).toBeInTheDocument();
    expect(screen.queryByTestId('order-row-2')).not.toBeInTheDocument();
  });

  it('creates a new order binding Merchant, Table, Collaborator, Customer, CashShift and 2-decimal financials', async () => {
    const user = userEvent.setup();
    const createdOrder = {
      id: 4,
      orderNumber: '0004',
      type: 'dine_in',
      businessStatus: 'in_progress',
      subtotal: '50.00',
      taxTotal: '4.00',
      discountTotal: '5.00',
      tipTotal: '6.00',
      total: '55.00',
      paidTotal: '20.00',
      balanceDue: '35.00',
      merchantId: 2,
      tableId: 11,
      collaboratorId: 5,
      customerId: 9,
      cashShiftId: 3,
      createdAt: '2026-12-15T13:00:00Z',
    };
    const mock = setupBackend({
      'POST /orders': () => jsonResponse({ statusCode: 201, data: createdOrder }, 201),
    });

    render(<OrdersManagementView />);
    await screen.findByTestId('order-row-1');

    await user.click(screen.getByTestId('new-order-btn'));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText(/business status/i), 'in_progress');
    await user.selectOptions(within(dialog).getByLabelText(/collaborator/i), '5');
    await user.selectOptions(within(dialog).getByLabelText(/customer/i), '9');
    await user.selectOptions(within(dialog).getByLabelText(/table/i), '11');

    const subtotal = within(dialog).getByLabelText(/^subtotal$/i);
    const tax = within(dialog).getByLabelText(/^tax total$/i);
    const discount = within(dialog).getByLabelText(/^discount total$/i);
    const tip = within(dialog).getByLabelText(/^tip total$/i);
    const paid = within(dialog).getByLabelText(/^paid total$/i);

    await user.clear(subtotal);
    await user.type(subtotal, '50');
    await user.clear(tax);
    await user.type(tax, '4');
    await user.clear(discount);
    await user.type(discount, '5');
    await user.clear(tip);
    await user.type(tip, '6');
    await user.clear(paid);
    await user.type(paid, '20');

    // Live 2-decimal precision preview: 50 + 4 + 6 - 5 = 55.00, balance = 35.00
    expect(within(dialog).getByTestId('order-form-computed-total')).toHaveTextContent('$55.00');
    expect(within(dialog).getByTestId('order-form-computed-balance')).toHaveTextContent('$35.00');

    await user.click(within(dialog).getByRole('button', { name: 'Create Order' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const postBody = bodyOf(mock, 'POST /orders');
    expect(postBody).toEqual({
      merchantId: 2,
      tableId: 11,
      collaboratorId: 5,
      customerId: 9,
      type: 'dine_in',
      businessStatus: 'in_progress',
      discountTotal: 5,
      tipTotal: 6,
    });
    // Server-managed properties must not be sent to POST /orders (forbidNonWhitelisted)
    expect(postBody).not.toHaveProperty('cashShiftId');
    expect(postBody).not.toHaveProperty('orderNumber');
    expect(postBody).not.toHaveProperty('subtotal');
    expect(postBody).not.toHaveProperty('taxTotal');
    expect(postBody).not.toHaveProperty('total');
    expect(postBody).not.toHaveProperty('paidTotal');
    expect(postBody).not.toHaveProperty('balanceDue');
    expect(await screen.findByRole('status')).toHaveTextContent(/Order #0004 created successfully/i);
  });

  it('edits an existing order and submits updated financial aggregates', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /orders/1': () =>
        jsonResponse({
          data: { ...INITIAL_ORDERS[0], businessStatus: 'completed', tipTotal: '8.00', total: '45.20', balanceDue: '35.20' },
        }),
    });

    render(<OrdersManagementView />);
    await screen.findByTestId('order-row-1');

    await user.click(screen.getByRole('button', { name: 'Edit order #0001' }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText(/business status/i), 'completed');
    const tip = within(dialog).getByLabelText(/^tip total$/i);
    await user.clear(tip);
    await user.type(tip, '8');

    expect(within(dialog).getByTestId('order-form-computed-total')).toHaveTextContent('$45.20');
    await user.click(within(dialog).getByRole('button', { name: 'Save Order Changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(mock, 'PUT /orders/1')).toMatchObject({
      businessStatus: 'completed',
      tipTotal: 8,
    });
  });

  it('opens the detail drawer showing all relations, financials, and executes real-time lifecycle status transition', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /orders/1': () =>
        jsonResponse({
          data: {
            ...INITIAL_ORDERS[0],
            businessStatus: 'paid',
            paidTotal: '41.70',
            balanceDue: '0.00',
            isPaid: true,
          },
        }),
    });

    render(<OrdersManagementView />);
    await screen.findByTestId('order-row-1');

    await user.click(screen.getByRole('button', { name: 'View order #0001' }));
    const drawer = await screen.findByRole('dialog');

    expect(within(drawer).getByText('Harbor Bistro Downtown')).toBeInTheDocument();
    expect(within(drawer).getByText('Acme Catering SpA')).toBeInTheDocument();
    expect(within(drawer).getByText('Table T-04')).toBeInTheDocument();
    expect(within(drawer).getByText('Elena Server')).toBeInTheDocument();
    expect(within(drawer).getByText(/Cash Shift #CS-3/i)).toBeInTheDocument();
    expect(within(drawer).getByTestId('detail-financial-breakdown')).toHaveTextContent('$41.70');
    expect(within(drawer).getByTestId('detail-financial-breakdown')).toHaveTextContent('$31.70');

    await user.click(within(drawer).getByRole('button', { name: 'Mark Paid' }));
    await waitFor(() =>
      expect(within(drawer).getByTestId('detail-order-status')).toHaveTextContent('Paid'),
    );
    expect(bodyOf(mock, 'PUT /orders/1')).toMatchObject({
      businessStatus: 'paid',
    });
  });

  it('deletes an order after confirmation', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'DELETE /orders/2': () => new Response(null, { status: 204 }),
    });

    render(<OrdersManagementView />);
    await screen.findByTestId('order-row-2');

    await user.click(screen.getByRole('button', { name: 'Delete order #0002' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete Order' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      mock.mock.calls.some(
        ([url, init]) => String(url).includes('/orders/2') && init?.method === 'DELETE',
      ),
    ).toBe(true);
    expect(await screen.findByRole('status')).toHaveTextContent(/Order #0002 deleted successfully/i);
  });

  it('navigates via Quick Launch shortcuts and Collect Payment action', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    setupBackend();

    render(<OrdersManagementView onNavigate={onNavigate} />);
    await screen.findByTestId('order-row-1');

    await user.click(screen.getByRole('button', { name: 'Collect payment for order #0001' }));
    expect(onNavigate).toHaveBeenCalledWith('order-payments');

    const quickLaunch = screen.getByTestId('pos-quick-launch');
    await user.click(within(quickLaunch).getByRole('button', { name: /ORDER ITEMS/i }));
    expect(onNavigate).toHaveBeenCalledWith('order-items');
  });

  it('renders empty state and error retry state cleanly', async () => {
    setupBackend({
      '/orders': { data: [], paginationMeta: { page: 1, limit: 20, total: 0, totalPages: 1 } },
    });
    const { unmount } = render(<OrdersManagementView />);
    expect(await screen.findByTestId('orders-empty-state')).toBeInTheDocument();
    unmount();

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'Server unavailable' }, 500)));
    render(<OrdersManagementView />);
    expect(await screen.findByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});

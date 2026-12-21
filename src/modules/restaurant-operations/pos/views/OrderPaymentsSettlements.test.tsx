import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { OrderPaymentsView } from '@/modules/restaurant-operations/pos/views/OrderPaymentsView';

vi.mock('@/platform/auth/lib/auth-storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/auth/lib/auth-storage')>();
  return {
    ...actual,
    getAccessToken: () => 'mock-token',
    clearAuthSession: vi.fn(),
    getEffectiveUserRole: () => 'merchant_admin',
    getStoredUser: () => ({ id: 1, role: 'merchant_admin', merchant: { id: 1 } }),
  };
});

const ORDERS = [
  {
    id: 42,
    orderNumber: '0042',
    businessStatus: 'in_progress',
    type: 'dine_in',
    subtotal: 20,
    taxTotal: 5,
    discountTotal: 0,
    tipTotal: 0,
    total: 25,
    paidTotal: 0,
    balanceDue: 25,
    isPaid: false,
    createdAt: '2026-12-17T12:00:00Z',
  },
  {
    id: 43,
    orderNumber: '0043',
    businessStatus: 'paid',
    type: 'take_out',
    subtotal: 30,
    taxTotal: 2.4,
    discountTotal: 0,
    tipTotal: 4,
    total: 36.4,
    paidTotal: 36.4,
    balanceDue: 0,
    isPaid: true,
    createdAt: '2026-12-17T11:30:00Z',
  },
];

const INITIAL_ORDER_PAYMENTS = [
  {
    id: 101,
    orderId: 43,
    amount: '32.40',
    method: 'card',
    provider: 'clover',
    reference: 'CLV-9910',
    tipAmount: '4.00',
    isRefund: false,
    status: 'completed',
    createdAt: '2026-12-17T11:35:00Z',
  },
  {
    id: 102,
    orderId: 43,
    amount: '5.00',
    method: 'cash',
    provider: null,
    reference: 'DRAWER-1',
    tipAmount: '0.00',
    isRefund: true,
    status: 'refunded',
    createdAt: '2026-12-17T11:40:00Z',
  },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/v1/payment-processing/checkout-options': {
      data: { configs: [], terminals: [], defaultCurrency: 'USD' },
    },
    '/v1/payment-processing': {
      data: [],
      paginationMeta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
    '/orders': { data: ORDERS },
    '/order-payments': {
      data: INITIAL_ORDER_PAYMENTS,
      paginationMeta: { page: 1, limit: 50, total: INITIAL_ORDER_PAYMENTS.length, totalPages: 1 },
    },
    'PUT /orders/42': () => jsonResponse({ data: ORDERS[0] }),
    'PUT /orders/43': () => jsonResponse({ data: ORDERS[1] }),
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

describe('OrderPaymentsView — ORDER PAYMENTS & SETTLEMENTS workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders ORDER PAYMENTS & SETTLEMENTS header, KPI strip, multi-method ledger, Quick Launch with Cash Drawers, and bottom NavHub', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    setupBackend();

    render(<OrderPaymentsView onNavigate={onNavigate} showNavHub />);

    expect(screen.getByTestId('order-payments-header-title')).toHaveTextContent(
      'ORDER PAYMENTS & SETTLEMENTS',
    );
    expect(screen.getByTestId('order-payments-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Order Payments & Settlements/i,
    );

    const row101 = await screen.findByTestId('order-payment-row-101');
    expect(within(row101).getByText('Clover')).toBeInTheDocument();
    expect(within(row101).getByText('CLV-9910')).toBeInTheDocument();
    expect(within(row101).getByTestId('order-payment-amount-101')).toHaveTextContent('$32.40');
    expect(within(row101).getByTestId('order-payment-tip-101')).toHaveTextContent('+$4.00');

    const row102 = screen.getByTestId('order-payment-row-102');
    expect(within(row102).getByText('REFUND')).toBeInTheDocument();
    expect(within(row102).getByTestId('order-payment-amount-102')).toHaveTextContent('−$5.00');

    expect(screen.getByTestId('kpi-payments-collected')).toHaveTextContent('$32.40');
    expect(screen.getByTestId('kpi-payments-tips')).toHaveTextContent('$4.00');
    expect(screen.getByTestId('kpi-payments-refunds')).toHaveTextContent('$5.00');
    expect(screen.getByTestId('kpi-payments-balance-due')).toHaveTextContent('$25.00');

    // Quick Launch includes Cash Drawers shortcut
    const quickLaunch = screen.getByTestId('pos-quick-launch');
    await user.click(within(quickLaunch).getByRole('button', { name: /CASH DRAWERS/i }));
    expect(onNavigate).toHaveBeenCalledWith('cash-drawers');

    // Bottom NavHub highlights Payments
    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Payments$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('records a QR payment with tip and updates order paid_total, balance_due, tip_total, and is_paid', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'POST /order-payments': () =>
        jsonResponse(
          {
            statusCode: 201,
            data: {
              id: 103,
              orderId: 42,
              amount: '25.00',
              method: 'qr',
              provider: 'stripe',
              reference: 'QR-0042-OK',
              tipAmount: '3.75',
              isRefund: false,
              status: 'completed',
              createdAt: '2026-12-17T12:10:00Z',
            },
          },
          201,
        ),
    });

    render(<OrderPaymentsView />);
    await screen.findByTestId('payable-order-42');

    await user.click(screen.getByTestId('record-order-payment-btn'));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /qr payment/i }));
    await user.selectOptions(within(dialog).getByLabelText(/payment provider/i), 'stripe');
    await user.type(within(dialog).getByLabelText(/provider reference/i), 'QR-0042-OK');
    await user.click(within(dialog).getByRole('button', { name: '15%' }));

    // 15% of $25.00 = $3.75 tip; paid_total = $28.75, balance_due = $0.00, Paid (Settled)
    expect(within(dialog).getByTestId('op-preview-tip-total')).toHaveTextContent('$3.75');
    expect(within(dialog).getByTestId('op-preview-paid-total')).toHaveTextContent('$28.75');
    expect(within(dialog).getByTestId('op-preview-balance-due')).toHaveTextContent('$0.00');
    expect(within(dialog).getByTestId('op-preview-is-paid')).toHaveTextContent('Paid (Settled)');

    await user.click(within(dialog).getByRole('button', { name: 'Record Payment' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const postBody = bodyOf(mock, 'POST /order-payments');
    expect(postBody).toEqual({
      orderId: 42,
      amount: 25,
      method: 'qr',
      provider: 'stripe',
      reference: 'QR-0042-OK',
      tipAmount: 3.75,
      isRefund: false,
    });
    expect(postBody).not.toHaveProperty('status');
    expect(bodyOf(mock, 'PUT /orders/42')).toEqual({
      paidTotal: 28.75,
      balanceDue: 0,
      tipTotal: 3.75,
      total: 28.75,
      isPaid: true,
      businessStatus: 'paid',
    });
    // Order #0042 is now settled and removed from Orders Awaiting Payment
    expect(screen.queryByTestId('payable-order-42')).not.toBeInTheDocument();
    expect(await screen.findByTestId('order-payment-row-103')).toBeInTheDocument();
  });

  it('issues a refund from the order_payments ledger and updates the parent order balance', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'POST /order-payments': () =>
        jsonResponse(
          {
            statusCode: 201,
            data: {
              id: 104,
              orderId: 43,
              amount: '10.00',
              method: 'card',
              provider: 'clover',
              reference: 'REFUND-CLV-9910',
              tipAmount: '0.00',
              isRefund: true,
              status: 'refunded',
              createdAt: '2026-12-17T12:15:00Z',
            },
          },
          201,
        ),
    });

    render(<OrderPaymentsView />);
    await screen.findByTestId('order-payment-row-101');

    await user.click(screen.getByRole('button', { name: 'Refund order payment 101' }));
    const dialog = await screen.findByRole('dialog');
    const amountInput = within(dialog).getByLabelText(/refund amount/i);
    await user.clear(amountInput);
    await user.type(amountInput, '10');

    // Paid total $36.40 - $10.00 refund = $26.40 paid, $10.00 balance due
    expect(within(dialog).getByTestId('op-preview-balance-due')).toHaveTextContent('$10.00');
    await user.click(within(dialog).getByRole('button', { name: 'Record Refund' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(bodyOf(mock, 'POST /order-payments')).toMatchObject({
      orderId: 43,
      amount: 10,
      isRefund: true,
    });
    expect(bodyOf(mock, 'PUT /orders/43')).toMatchObject({
      paidTotal: 26.4,
      balanceDue: 10,
      isPaid: false,
    });
  });

  it('filters the order_payments ledger by method and kind', async () => {
    const user = userEvent.setup();
    setupBackend();
    render(<OrderPaymentsView />);

    await screen.findByTestId('order-payment-row-101');

    await user.selectOptions(screen.getByTestId('order-payments-method-filter'), 'cash');
    expect(screen.queryByTestId('order-payment-row-101')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-payment-row-102')).toBeInTheDocument();

    await user.selectOptions(screen.getByTestId('order-payments-method-filter'), '');
    await user.selectOptions(screen.getByTestId('order-payments-kind-filter'), 'payment');
    expect(screen.getByTestId('order-payment-row-101')).toBeInTheDocument();
    expect(screen.queryByTestId('order-payment-row-102')).not.toBeInTheDocument();
  });
});

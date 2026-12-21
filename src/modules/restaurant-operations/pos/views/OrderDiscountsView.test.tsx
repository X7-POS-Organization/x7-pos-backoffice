import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { resetStoredOrderDiscounts } from '@/modules/restaurant-operations/pos/api/order-discounts';
import { OrderDiscountsView } from '@/modules/restaurant-operations/pos/views/OrderDiscountsView';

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
  {
    id: 1,
    orderNumber: '0001',
    subtotal: '40.00',
    taxTotal: '3.20',
    discountTotal: '6.00',
    tipTotal: '0.00',
    total: '37.20',
    paidTotal: '0.00',
    balanceDue: '37.20',
    status: 'active',
  },
  {
    id: 2,
    orderNumber: '0002',
    subtotal: '100.00',
    taxTotal: '8.00',
    discountTotal: '0.00',
    tipTotal: '5.00',
    total: '113.00',
    paidTotal: '50.00',
    balanceDue: '63.00',
    status: 'active',
  },
];

const COUPONS = [
  { id: 10, code: 'VIP20', name: 'VIP 20% Off', discountType: 'percentage', value: '20', isActive: true },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/orders': { data: ORDERS },
    '/marketing-coupons': { data: COUPONS },
    'PUT /orders/1': () => jsonResponse({ data: ORDERS[0] }),
    'PUT /orders/2': () => jsonResponse({ data: ORDERS[1] }),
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

describe('OrderDiscountsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStoredOrderDiscounts();
  });

  afterEach(() => {
    cleanup();
    resetStoredOrderDiscounts();
    vi.unstubAllGlobals();
  });

  it('renders ORDER DISCOUNTS & PROMOTIONS derived directly from /orders without 404 calls', async () => {
    const onNavigate = vi.fn();
    const mock = setupBackend();
    render(<OrderDiscountsView onNavigate={onNavigate} showNavHub />);

    expect(screen.getByTestId('order-discounts-header-title')).toHaveTextContent(
      'ORDER DISCOUNTS & PROMOTIONS',
    );
    expect(screen.getByTestId('order-discounts-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Order Discounts & Promotions/i,
    );

    // Order #0001 already has discount_total = 6.00 -> rendered directly from /orders
    const row1 = await screen.findByTestId('order-discount-row-1');
    expect(within(row1).getByText('Order #0001 Discount')).toBeInTheDocument();
    expect(within(row1).getByText('Order #0001')).toBeInTheDocument();
    expect(within(row1).getByTestId('order-discount-amount-1')).toHaveTextContent('−$6.00');
    expect(within(row1).getByTestId('order-discount-net-total-1')).toHaveTextContent('$37.20');

    expect(screen.getByTestId('kpi-active-discounts')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-total-savings')).toHaveTextContent('−$6.00');

    // Never hits nonexistent /order-discounts or /order-discount endpoints
    const urls = mock.mock.calls.map(([input]) => String(input));
    expect(urls.some((u) => u.includes('/order-discount'))).toBe(false);

    const quickLaunch = screen.getByTestId('pos-quick-launch');
    expect(within(quickLaunch).getByText('DISCOUNTS')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Discounts$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('prevents applying a discount that exceeds the order subtotal', async () => {
    const user = userEvent.setup();
    setupBackend();
    render(<OrderDiscountsView />);
    await screen.findByTestId('order-discount-row-1');

    await user.click(screen.getByTestId('apply-discount-btn'));
    const dialog = await screen.findByRole('dialog');

    // Order #0001 has subtotal $40.00 and existing discount $6.00 -> max remaining is $34.00
    await user.selectOptions(within(dialog).getByLabelText(/^parent order/i), '1');
    await user.selectOptions(within(dialog).getByLabelText(/^discount type/i), 'fixed');
    const valInput = within(dialog).getByLabelText(/fixed deduction/i);
    await user.clear(valInput);
    await user.type(valInput, '45');

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/cannot exceed the order subtotal/i);
    expect(within(dialog).getByRole('button', { name: 'Apply Discount' })).toBeDisabled();
  });

  it('applies a promo code discount and immediately recalculates and syncs order discount_total and total', async () => {
    const user = userEvent.setup();
    const mock = setupBackend();

    render(<OrderDiscountsView />);
    await screen.findByTestId('order-discount-row-1');

    await user.click(screen.getByTestId('apply-discount-btn'));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText(/^parent order/i), '2');
    await user.selectOptions(within(dialog).getByLabelText(/^discount type/i), 'promo_code');
    await user.selectOptions(within(dialog).getByLabelText(/catalog coupon preset/i), '10');

    // Order #0002: subtotal $100 + tax $8 + tip $5 - $20 discount = $93.00 (balance due $43.00)
    expect(within(dialog).getByTestId('discount-preview-amount')).toHaveTextContent('−$20.00');
    expect(within(dialog).getByTestId('discount-preview-net-total')).toHaveTextContent('$93.00');

    await user.click(within(dialog).getByRole('button', { name: 'Apply Discount' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Verifies instant order entity sync (discountTotal: 20, total: 93, balanceDue: 43)
    expect(bodyOf(mock, 'PUT /orders/2')).toEqual({
      discountTotal: 20,
      total: 93,
      balanceDue: 43,
    });
    const newRow = await screen.findByTestId('order-discount-row-1001');
    expect(within(newRow).getByText('VIP20')).toBeInTheDocument();
    expect(within(newRow).getByTestId('order-discount-net-total-1001')).toHaveTextContent('$93.00');
  });

  it('removes a discount and immediately restores order discount_total and final total', async () => {
    const user = userEvent.setup();
    const mock = setupBackend();

    render(<OrderDiscountsView />);
    await screen.findByTestId('order-discount-row-1');

    await user.click(screen.getByRole('button', { name: 'Delete discount 1' }));
    const dialog = await screen.findByRole('dialog');
    // Removing $6.00 from Order #0001 restores total from $37.20 to $43.20
    expect(within(dialog).getByText('$43.20')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Remove Discount' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(bodyOf(mock, 'PUT /orders/1')).toEqual({
      discountTotal: 0,
      total: 43.2,
      balanceDue: 43.2,
    });
    expect(screen.queryByTestId('order-discount-row-1')).not.toBeInTheDocument();
  });

  it('navigates to promotional tools and renders empty/error states', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    setupBackend({
      '/orders': {
        data: [{ ...ORDERS[1], discountTotal: '0.00' }],
      },
    });
    const { unmount } = render(<OrderDiscountsView onNavigate={onNavigate} />);
    expect(await screen.findByTestId('order-discounts-empty-state')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /loyalty coupons/i }));
    expect(onNavigate).toHaveBeenCalledWith('loyalty-coupons');
    unmount();

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'API Error' }, 500)));
    render(<OrderDiscountsView />);
    expect(await screen.findByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { OrderItemsView } from '@/modules/restaurant-operations/pos/views/OrderItemsView';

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
    type: 'dine_in',
    businessStatus: 'in_progress',
    table: { id: 10, number: 'T-04' },
  },
  {
    id: 2,
    orderNumber: '0002',
    type: 'take_out',
    businessStatus: 'pending',
  },
];

const PRODUCTS = [
  { id: 10, name: 'Classic Burger', sku: 'BRG-001', basePrice: '12.00', isActive: true },
  { id: 11, name: 'Fresh Lemonade', sku: 'DRK-003', basePrice: '4.00', isActive: true },
];

const VARIANTS = [
  { id: 100, name: 'Double Patty', sku: 'BRG-DBL', price: '16.50', isActive: true, product: { id: 10, name: 'Classic Burger' } },
  { id: 101, name: 'Large Pitcher', sku: 'DRK-LG', price: '11.00', isActive: true, product: { id: 11, name: 'Fresh Lemonade' } },
];

const INITIAL_ITEMS = [
  {
    id: 1,
    orderId: 1,
    productId: 10,
    variantId: 100,
    quantity: 2,
    price: '16.50',
    discount: '3.00',
    tax: '2.40',
    totalPrice: '30.00',
    kitchenStatus: 'preparing',
    status: 'active',
    notes: 'No pickles',
    createdAt: '2026-12-15T12:15:00Z',
  },
  {
    id: 2,
    orderId: 2,
    productId: 11,
    variantId: null,
    quantity: 3,
    price: '4.00',
    discount: '0.00',
    tax: '0.96',
    totalPrice: '12.00',
    kitchenStatus: 'ready',
    status: 'active',
    createdAt: '2026-12-15T12:20:00Z',
  },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/order-item': {
      data: INITIAL_ITEMS,
      paginationMeta: { page: 1, limit: 20, total: INITIAL_ITEMS.length, totalPages: 1 },
    },
    '/orders': { data: ORDERS },
    '/products': { data: PRODUCTS },
    '/variants': { data: VARIANTS },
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

describe('OrderItemsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders ORDER LINE ITEMS header, line item grid columns, quick launch, and bottom NavHub without 404 /order-items calls', async () => {
    const onNavigate = vi.fn();
    const mock = setupBackend();
    render(<OrderItemsView onNavigate={onNavigate} showNavHub />);

    expect(screen.getByTestId('order-items-header-title')).toHaveTextContent('ORDER LINE ITEMS');
    expect(screen.getByTestId('order-items-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Order Line Items/i,
    );

    const row1 = await screen.findByTestId('order-item-row-1');
    expect(within(row1).getByText('Classic Burger')).toBeInTheDocument();
    expect(within(row1).getByText('Double Patty')).toBeInTheDocument();
    expect(within(row1).getByText('Order #0001')).toBeInTheDocument();
    expect(within(row1).getByTestId('line-qty-price-1')).toHaveTextContent('2 × $16.50');
    expect(within(row1).getByText('$2.40')).toBeInTheDocument();
    expect(within(row1).getByTestId('line-total-1')).toHaveTextContent('$30.00');
    expect(within(row1).getByText('Note: No pickles')).toBeInTheDocument();

    const row2 = screen.getByTestId('order-item-row-2');
    expect(within(row2).getByText('Fresh Lemonade')).toBeInTheDocument();
    expect(within(row2).getByTestId('line-qty-price-2')).toHaveTextContent('3 × $4.00');
    expect(within(row2).getByTestId('line-total-2')).toHaveTextContent('$12.00');

    // Summary KPIs
    expect(screen.getByTestId('kpi-total-lines')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-kitchen-queue')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-line-discounts')).toHaveTextContent('$3.00');
    expect(screen.getByTestId('kpi-net-line-total')).toHaveTextContent('$42.00');

    // Quick Launch & Bottom NavHub
    const quickLaunch = screen.getByTestId('pos-quick-launch');
    expect(within(quickLaunch).getByText('ORDER ITEMS')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Items$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // Must hit /order-item directly with zero /order-items 404 probes
    const urls = mock.mock.calls.map(([input]) => String(input));
    expect(urls.some((u) => u.includes('/order-item?'))).toBe(true);
    expect(urls.some((u) => u.includes('/order-items'))).toBe(false);
  });

  it('filters line items by search query, parent order, and kitchen_status', async () => {
    const user = userEvent.setup();
    setupBackend();
    render(<OrderItemsView />);

    await screen.findByTestId('order-item-row-1');

    await user.type(screen.getByTestId('order-items-search-input'), 'Lemonade');
    expect(screen.queryByTestId('order-item-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-item-row-2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getByTestId('order-item-row-1')).toBeInTheDocument();

    await user.selectOptions(screen.getByTestId('order-items-kitchen-filter'), 'ready');
    expect(screen.queryByTestId('order-item-row-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-item-row-2')).toBeInTheDocument();
  });

  it('adds a line item with product/variant price auto-fill and live total_price calculation', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'POST /order-item': () =>
        jsonResponse(
          {
            statusCode: 201,
            data: {
              id: 3,
              orderId: 1,
              productId: 10,
              variantId: 100,
              quantity: 3,
              price: '16.50',
              discount: '4.50',
              tax: '3.60',
              totalPrice: '45.00',
              kitchenStatus: 'pending',
              status: 'active',
            },
          },
          201,
        ),
    });

    render(<OrderItemsView />);
    await screen.findByTestId('order-item-row-1');

    await user.click(screen.getByTestId('add-order-item-btn'));
    const dialog = await screen.findByRole('dialog');

    // Select product (auto-fills $12.00), then select variant (auto-fills $16.50)
    await user.selectOptions(within(dialog).getByLabelText(/^product/i), '10');
    expect(within(dialog).getByLabelText(/^unit price/i)).toHaveValue(12);
    await user.selectOptions(within(dialog).getByLabelText(/^variant/i), '100');
    expect(within(dialog).getByLabelText(/^unit price/i)).toHaveValue(16.5);

    const qty = within(dialog).getByLabelText(/^quantity/i);
    const discount = within(dialog).getByLabelText(/^line discount/i);
    const tax = within(dialog).getByLabelText(/^tax amount/i);
    await user.clear(qty);
    await user.type(qty, '3');
    await user.clear(discount);
    await user.type(discount, '4.5');
    await user.clear(tax);
    await user.type(tax, '3.6');

    // (3 * 16.50) - 4.50 = 49.50 - 4.50 = 45.00
    expect(within(dialog).getByTestId('order-item-computed-subtotal')).toHaveTextContent('$49.50');
    expect(within(dialog).getByTestId('order-item-computed-total')).toHaveTextContent('$45.00');

    await user.click(within(dialog).getByRole('button', { name: 'Add Line Item' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const postBody = bodyOf(mock, 'POST /order-item');
    expect(postBody).toEqual({
      orderId: 1,
      productId: 10,
      variantId: 100,
      quantity: 3,
      price: 16.5,
      discount: 4.5,
      kitchenStatus: 'pending',
    });
    expect(postBody).not.toHaveProperty('totalPrice');
    expect(postBody).not.toHaveProperty('tax');
  });

  it('steps line item quantity inline and recalculates total_price', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /order-item/1': () =>
        jsonResponse({
          data: { ...INITIAL_ITEMS[0], quantity: 3, totalPrice: '46.50' },
        }),
    });

    render(<OrderItemsView />);
    await screen.findByTestId('order-item-row-1');

    await user.click(
      screen.getByRole('button', { name: 'Increase quantity for Classic Burger line 1' }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('line-qty-price-1')).toHaveTextContent('3 × $16.50'),
    );
    expect(screen.getByTestId('line-total-1')).toHaveTextContent('$46.50');
    expect(bodyOf(mock, 'PUT /order-item/1')).toMatchObject({
      quantity: 3,
      price: 16.5,
      discount: 3,
    });
  });

  it('synchronizes kitchen_status inline for Kitchen Expeditors', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /order-item/1': () =>
        jsonResponse({
          data: { ...INITIAL_ITEMS[0], kitchenStatus: 'ready' },
        }),
    });

    render(<OrderItemsView />);
    await screen.findByTestId('order-item-row-1');

    await user.selectOptions(
      screen.getByLabelText('Kitchen status for Classic Burger line 1'),
      'ready',
    );

    await waitFor(() =>
      expect(screen.getByTestId('kitchen-status-badge-1')).toHaveTextContent('Ready'),
    );
    expect(bodyOf(mock, 'PUT /order-item/1')).toEqual({ kitchenStatus: 'ready' });
  });

  it('edits and deletes a line item with confirmation', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /order-item/2': () =>
        jsonResponse({
          data: { ...INITIAL_ITEMS[1], discount: '2.00', totalPrice: '10.00' },
        }),
      'DELETE /order-item/2': () => new Response(null, { status: 204 }),
    });

    render(<OrderItemsView />);
    await screen.findByTestId('order-item-row-2');

    // Edit line item #2
    await user.click(screen.getByRole('button', { name: 'Edit line item 2' }));
    const editDialog = await screen.findByRole('dialog');
    const discountInput = within(editDialog).getByLabelText(/^line discount/i);
    await user.clear(discountInput);
    await user.type(discountInput, '2');
    expect(within(editDialog).getByTestId('order-item-computed-total')).toHaveTextContent('$10.00');
    await user.click(within(editDialog).getByRole('button', { name: 'Save Line Item' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(mock, 'PUT /order-item/2')).toMatchObject({
      discount: 2,
    });

    // Delete line item #2
    await user.click(screen.getByRole('button', { name: 'Delete line item 2' }));
    const deleteDialog = await screen.findByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete Line Item' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      mock.mock.calls.some(
        ([url, init]) => String(url).includes('/order-item/2') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('renders empty state and error retry recovery', async () => {
    setupBackend({
      '/order-item': { data: [], paginationMeta: { page: 1, limit: 20, total: 0, totalPages: 1 } },
    });
    const { unmount } = render(<OrderItemsView />);
    expect(await screen.findByTestId('order-items-empty-state')).toBeInTheDocument();
    unmount();

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'Server unavailable' }, 500)));
    render(<OrderItemsView />);
    expect(await screen.findByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});

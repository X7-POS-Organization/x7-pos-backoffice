import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { ORDER_ITEM_DELETED_EVENT } from '@/modules/restaurant-operations/pos/lib/order-item-modifiers-format';
import { OrderItemModifiersView } from '@/modules/restaurant-operations/pos/views/OrderItemModifiersView';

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

const ORDER_ITEMS = [
  {
    id: 101,
    orderId: 1,
    productId: 10,
    quantity: 2,
    price: '15.00',
    discount: '2.00',
    totalPrice: '28.00',
    status: 'active',
    order: { id: 1, orderNumber: '0001' },
    product: { id: 10, name: 'Classic Burger' },
    variant: { id: 5, name: 'Double Patty' },
  },
  {
    id: 102,
    orderId: 1,
    productId: 11,
    quantity: 1,
    price: '4.00',
    discount: '0.00',
    totalPrice: '4.00',
    status: 'active',
    order: { id: 1, orderNumber: '0001' },
    product: { id: 11, name: 'Fresh Lemonade' },
  },
];

const MODIFIERS = [
  { id: 20, name: 'Extra Bacon', priceDelta: '2.50', isActive: true, product: { id: 10, name: 'Classic Burger' } },
  { id: 21, name: 'Avocado Slice', priceDelta: '1.75', isActive: true, product: { id: 10, name: 'Classic Burger' } },
  { id: 22, name: 'Mint Infusion', priceDelta: '0.75', isActive: true, product: null },
];

const INITIAL_ATTACHMENTS = [
  {
    id: 1,
    orderItemId: 101,
    modifierId: 20,
    price: '2.50',
  },
  {
    id: 2,
    orderItemId: 102,
    modifierId: 22,
    price: '0.75',
  },
];

function setupBackend(overrides: Record<string, unknown> = {}) {
  const mock = fakeBackend({
    '/order-item-modifiers': {
      data: INITIAL_ATTACHMENTS,
      paginationMeta: { page: 1, limit: 20, total: INITIAL_ATTACHMENTS.length, totalPages: 1 },
    },
    '/order-items': { data: ORDER_ITEMS },
    '/modifiers': { data: MODIFIERS },
    '/products': { data: [] },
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

describe('OrderItemModifiersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders ORDER ITEM MODIFIERS header, surcharge rows, overall item totals, quick launch, and bottom NavHub', async () => {
    const onNavigate = vi.fn();
    setupBackend();
    render(<OrderItemModifiersView onNavigate={onNavigate} showNavHub />);

    expect(screen.getByTestId('order-item-modifiers-header-title')).toHaveTextContent(
      'ORDER ITEM MODIFIERS',
    );
    expect(screen.getByTestId('order-item-modifiers-breadcrumbs')).toHaveTextContent(
      /Restaurant Operations.*Point of Sale.*Order Item Modifiers/i,
    );

    const row1 = await screen.findByTestId('oim-row-1');
    expect(within(row1).getByText('Extra Bacon')).toBeInTheDocument();
    expect(within(row1).getByText('Item #101')).toBeInTheDocument();
    expect(within(row1).getByText('CASCADE')).toBeInTheDocument();
    expect(within(row1).getByTestId('oim-surcharge-1')).toHaveTextContent('+$2.50');
    // Base $28.00 + ($2.50 * 2) = $33.00
    expect(within(row1).getByTestId('oim-overall-total-1')).toHaveTextContent('$33.00');

    const row2 = screen.getByTestId('oim-row-2');
    expect(within(row2).getByText('Mint Infusion')).toBeInTheDocument();
    expect(within(row2).getByTestId('oim-surcharge-2')).toHaveTextContent('+$0.75');
    // Base $4.00 + $0.75 = $4.75
    expect(within(row2).getByTestId('oim-overall-total-2')).toHaveTextContent('$4.75');

    // KPI strip
    expect(screen.getByTestId('kpi-attached-modifiers')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-customized-items')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-total-surcharges')).toHaveTextContent('+$5.75');

    // Quick Launch & Bottom NavHub
    const quickLaunch = screen.getByTestId('pos-quick-launch');
    expect(within(quickLaunch).getByText('MODIFIERS')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /Point of Sale module navigation/i });
    expect(within(nav).getByRole('button', { name: /^Modifiers$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('attaches a modifier with catalog price auto-fill, custom surcharge override, and live item total preview', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'POST /order-item-modifiers': () =>
        jsonResponse(
          { statusCode: 201, data: { id: 3, orderItemId: 101, modifierId: 21, price: '2.00' } },
          201,
        ),
    });

    render(<OrderItemModifiersView />);
    await screen.findByTestId('oim-row-1');

    await user.click(screen.getByTestId('attach-modifier-btn'));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText(/parent order item/i), '101');
    await user.selectOptions(within(dialog).getByLabelText(/modifier option/i), '21');

    // Auto-filled from Avocado Slice priceDelta ($1.75)
    const priceInput = within(dialog).getByLabelText(/price surcharge/i);
    expect(priceInput).toHaveValue(1.75);

    // Customize extra price to $2.00
    await user.clear(priceInput);
    await user.type(priceInput, '2');

    // Item #101 already has Extra Bacon ($2.50) + new Avocado ($2.00) = $4.50/unit * 2 = $9.00
    // Overall total = $28.00 + $9.00 = $37.00
    expect(within(dialog).getByTestId('oim-preview-surcharge')).toHaveTextContent('+$9.00');
    expect(within(dialog).getByTestId('oim-preview-overall-total')).toHaveTextContent('$37.00');

    await user.click(within(dialog).getByRole('button', { name: 'Attach Modifier' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(bodyOf(mock, 'POST /order-item-modifiers')).toEqual({
      orderItemId: 101,
      modifierId: 21,
      price: 2,
    });
  });

  it('edits surcharge pricing and removes a modifier attachment after confirmation', async () => {
    const user = userEvent.setup();
    const mock = setupBackend({
      'PUT /order-item-modifiers/1': () =>
        jsonResponse({ data: { id: 1, orderItemId: 101, modifierId: 20, price: '3.00' } }),
      'DELETE /order-item-modifiers/2': () => new Response(null, { status: 204 }),
    });

    render(<OrderItemModifiersView />);
    await screen.findByTestId('oim-row-1');

    // Edit attachment #1
    await user.click(screen.getByRole('button', { name: 'Edit modifier 1' }));
    const editDialog = await screen.findByRole('dialog');
    const priceInput = within(editDialog).getByLabelText(/price surcharge/i);
    await user.clear(priceInput);
    await user.type(priceInput, '3');
    await user.click(within(editDialog).getByRole('button', { name: 'Save Modifier Changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(mock, 'PUT /order-item-modifiers/1')).toMatchObject({ price: 3 });

    // Delete attachment #2
    await user.click(screen.getByRole('button', { name: 'Delete modifier 2' }));
    const deleteDialog = await screen.findByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Remove Modifier' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      mock.mock.calls.some(
        ([url, init]) =>
          String(url).includes('/order-item-modifiers/2') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('cascades removal of associated modifiers when parent OrderItem is deleted', async () => {
    setupBackend();
    render(<OrderItemModifiersView />);

    expect(await screen.findByTestId('oim-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('oim-row-2')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(ORDER_ITEM_DELETED_EVENT, { detail: { orderItemId: 101 } }),
      );
    });

    await waitFor(() => expect(screen.queryByTestId('oim-row-1')).not.toBeInTheDocument());
    expect(screen.getByTestId('oim-row-2')).toBeInTheDocument();
  });

  it('navigates to Modifier Catalog and handles empty/error states', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    setupBackend({
      '/order-item-modifiers': {
        data: [],
        paginationMeta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      },
    });
    const { unmount } = render(<OrderItemModifiersView onNavigate={onNavigate} />);
    expect(await screen.findByTestId('oim-empty-state')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /modifier catalog/i }));
    expect(onNavigate).toHaveBeenCalledWith('modifiers');
    unmount();

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'API Down' }, 500)));
    render(<OrderItemModifiersView />);
    expect(await screen.findByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});

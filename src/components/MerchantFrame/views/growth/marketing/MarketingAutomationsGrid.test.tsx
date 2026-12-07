import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingAutomationsGrid, type MarketingAutomationsGridProps } from './MarketingAutomationsGrid';
import {
  backendAutomation,
  birthdayCoupon,
  thankYouSms,
  toAutomation,
  welcomeEmail,
} from './marketing-automations-test-utils';

const welcome = toAutomation(welcomeEmail);
const birthday = toAutomation(birthdayCoupon);
const sms = toAutomation(thankYouSms);
const deleted = toAutomation(backendAutomation({ id: '4', name: 'Old Rule', status: 'deleted', active: false }));

function renderGrid(props: Partial<MarketingAutomationsGridProps> = {}) {
  const handlers = {
    onSelect: vi.fn(),
    onToggleActive: vi.fn(),
    onPageChange: vi.fn(),
    onRetry: vi.fn(),
    onClearFilters: vi.fn(),
  };
  render(
    <MarketingAutomationsGrid
      automations={[welcome, birthday, sms]}
      loading={false}
      page={1}
      pageSize={10}
      total={3}
      totalPages={1}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

afterEach(cleanup);

describe('MarketingAutomationsGrid — Historia 10: columnas y data binding', () => {
  it('muestra las columnas ID, Name, Trigger, Action, Active, Status y Created At', () => {
    renderGrid();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['ID', 'Name', 'Trigger', 'Action', 'Active', 'Status', 'Created At']);

    const row = screen.getByTestId('automation-row-1');
    expect(within(row).getByText('#1')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Welcome Email' })).toBeInTheDocument();
    expect(within(row).getByText('Nov 01, 2026', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('3 automations')).toBeInTheDocument();
  });

  it('trigger y acción se muestran como tags de enum formateados', () => {
    renderGrid();
    expect(screen.getByTestId('automation-1-trigger')).toHaveTextContent('On New Customer');
    expect(screen.getByTestId('automation-1-action')).toHaveTextContent('Send Email');
    expect(screen.getByTestId('automation-2-trigger')).toHaveTextContent('Birthday');
    expect(screen.getByTestId('automation-2-action')).toHaveTextContent('Assign Coupon');
    expect(screen.getByTestId('automation-3-trigger')).toHaveTextContent('On Order Paid');
    expect(screen.getByTestId('automation-3-action')).toHaveTextContent('Send SMS');
    // Sin el valor crudo snake_case a la vista.
    expect(screen.queryByText('on_order_paid')).not.toBeInTheDocument();
    expect(screen.getByTestId('automation-3-trigger')).toHaveAttribute('data-value', 'on_order_paid');
  });

  it('status como badge de color (ACTIVE / DELETED)', () => {
    renderGrid({ automations: [welcome, deleted], total: 2 });
    const active = screen.getByTestId('automation-1-status');
    expect(active).toHaveTextContent('ACTIVE');
    expect(active.className).toContain('bg-emerald-100');
    const removed = screen.getByTestId('automation-4-status');
    expect(removed).toHaveTextContent('DELETED');
    expect(removed.className).toContain('bg-red-100');
  });
});

describe('MarketingAutomationsGrid — Historia 10: interruptor active', () => {
  it('refleja `active` en un switch booleano y pide el cambio sin abrir el drawer', async () => {
    const handlers = renderGrid();
    const on = screen.getByRole('switch', { name: 'Active: Welcome Email' });
    const off = screen.getByRole('switch', { name: 'Active: Birthday Coupon' });
    expect(on).toHaveAttribute('aria-checked', 'true');
    expect(off).toHaveAttribute('aria-checked', 'false');

    await userEvent.click(on);
    expect(handlers.onToggleActive).toHaveBeenCalledWith(welcome, false);
    await userEvent.click(off);
    expect(handlers.onToggleActive).toHaveBeenCalledWith(birthday, true);
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('bloquea el switch mientras hay un PUT en curso y en automatizaciones borradas', () => {
    renderGrid({ automations: [welcome, deleted], pendingIds: new Set([1]) });
    const pending = screen.getByRole('switch', { name: 'Active: Welcome Email' });
    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('switch', { name: 'Active: Old Rule' })).toBeDisabled();
  });
});

describe('MarketingAutomationsGrid — Historia 10: selección de fila', () => {
  it('seleccionar la fila (o su nombre) abre el detalle de esa automatización una sola vez', async () => {
    const handlers = renderGrid();
    await userEvent.click(within(screen.getByTestId('automation-row-2')).getByText('#2'));
    expect(handlers.onSelect).toHaveBeenCalledTimes(1);
    expect(handlers.onSelect).toHaveBeenLastCalledWith(birthday);

    await userEvent.click(screen.getByRole('button', { name: 'Thank-you SMS' }));
    expect(handlers.onSelect).toHaveBeenCalledTimes(2);
    expect(handlers.onSelect).toHaveBeenLastCalledWith(sms);
  });

  it('resalta la fila seleccionada con el acento corporativo', () => {
    renderGrid({ selectedId: 3 });
    const row = screen.getByTestId('automation-row-3');
    expect(row).toHaveAttribute('data-selected', 'true');
    expect(row.className).toContain('border-l-[#ae001a]');
    expect(screen.getByTestId('automation-row-1')).not.toHaveAttribute('data-selected');
  });
});

describe('MarketingAutomationsGrid — Historia 10: estados de carga, vacío y error', () => {
  it('muestra filas skeleton mientras carga', () => {
    renderGrid({ automations: [], loading: true, total: 0 });
    expect(screen.getAllByTestId('marketing-automations-skeleton-row')).toHaveLength(3);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('estado vacío sin filtros y con filtros (con "Clear filters")', async () => {
    renderGrid({ automations: [], total: 0 });
    expect(screen.getByTestId('marketing-automations-empty-state')).toHaveTextContent(
      'No marketing automations have been configured for this merchant yet.',
    );
    cleanup();

    const handlers = renderGrid({ automations: [], total: 0, hasActiveFilters: true });
    expect(screen.getByTestId('marketing-automations-empty-state')).toHaveTextContent(
      'No marketing automations match the current search or filters.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(handlers.onClearFilters).toHaveBeenCalled();
  });

  it('estado de error con "Retry"', async () => {
    const handlers = renderGrid({ automations: [], total: 0, error: 'Forbidden resource' });
    expect(screen.getByRole('alert')).toHaveTextContent('Forbidden resource');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(handlers.onRetry).toHaveBeenCalled();
  });

  it('la tabla se desplaza en horizontal dentro de su propio contenedor (375px)', () => {
    renderGrid();
    expect(screen.getByTestId('marketing-automations-grid-scroll').className).toContain('overflow-x-auto');
    expect(screen.getByTestId('marketing-automations-grid').className).toContain('min-w-0');
  });

  it('paginación del servidor', async () => {
    const handlers = renderGrid({ total: 25, totalPages: 3, page: 1 });
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(handlers.onPageChange).toHaveBeenCalledWith(2);
  });
});

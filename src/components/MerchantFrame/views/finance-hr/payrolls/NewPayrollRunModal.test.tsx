import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewPayrollRunModal } from './NewPayrollRunModal';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  apiRequest: vi.fn(),
  unwrapList: vi.fn((json: unknown) => {
    if (Array.isArray(json)) return json;
    const obj = json as { data?: unknown[]; items?: unknown[] };
    return obj?.data ?? obj?.items ?? [];
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('NewPayrollRunModal', () => {
  it('renders when open, persists a new payroll run via POST /payroll-runs with lowercase status, and calls onSave', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    const apiMock = vi.mocked(httpModule.apiRequest);
    apiMock
      .mockResolvedValueOnce({ data: [{ id: 1, name: 'Acme Corp' }] }) // GET /companies
      .mockResolvedValueOnce({ data: [{ id: 2, name: 'Main Branch', company_id: 1 }] }) // GET /merchants
      .mockResolvedValueOnce({
        data: {
          id: 42,
          company_id: 1,
          merchant_id: 2,
          period_start: '2026-12-01',
          period_end: '2026-12-15',
          status: 'draft',
          created_at: '2026-12-02T10:00:00Z',
        },
      }); // POST /payroll-runs

    render(
      <NewPayrollRunModal
        isOpen={true}
        onClose={onClose}
        onSave={onSave}
        defaultCompanyId={1}
        defaultMerchantId={2}
      />,
    );

    expect(screen.getByTestId('new-payroll-run-modal')).toBeInTheDocument();

    const startInput = screen.getByTestId('new-run-period-start-input');
    const endInput = screen.getByTestId('new-run-period-end-input');

    await user.clear(startInput);
    await user.type(startInput, '2026-12-01');
    await user.clear(endInput);
    await user.type(endInput, '2026-12-15');

    await user.click(screen.getByTestId('submit-new-payroll-run-btn'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(apiMock).toHaveBeenCalledWith(
      '/payroll-runs',
      {
        method: 'POST',
        body: JSON.stringify({
          company_id: 1,
          merchant_id: 2,
          period_start: '2026-12-01',
          period_end: '2026-12-15',
          status: 'draft',
        }),
      },
      'Failed to create payroll run on server.',
    );

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 42,
        company_id: 1,
        merchant_id: 2,
        period_start: '2026-12-01',
        period_end: '2026-12-15',
        status: 'DRAFT',
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('validates that period_end cannot precede period_start', async () => {
    const user = userEvent.setup();
    const apiMock = vi.mocked(httpModule.apiRequest);
    apiMock.mockResolvedValue({ data: [] });

    render(
      <NewPayrollRunModal
        isOpen={true}
        onClose={vi.fn()}
        defaultCompanyId={1}
        defaultMerchantId={1}
      />,
    );

    const startInput = screen.getByTestId('new-run-period-start-input');
    const endInput = screen.getByTestId('new-run-period-end-input');

    await user.clear(startInput);
    await user.type(startInput, '2026-12-20');
    await user.clear(endInput);
    await user.type(endInput, '2026-12-10');

    await user.click(screen.getByTestId('submit-new-payroll-run-btn'));

    expect(screen.getByTestId('new-payroll-run-error')).toHaveTextContent(
      /Period End date must be on or after Period Start date/i,
    );
  });

  it('displays server error message if POST /payroll-runs fails and keeps modal open', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const apiMock = vi.mocked(httpModule.apiRequest);
    apiMock
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [] })
      .mockRejectedValueOnce(new Error('Overlapping payroll period already exists.'));

    render(
      <NewPayrollRunModal
        isOpen={true}
        onClose={onClose}
        defaultCompanyId={1}
        defaultMerchantId={1}
      />,
    );

    await user.click(screen.getByTestId('submit-new-payroll-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('new-payroll-run-error')).toHaveTextContent(
        'Overlapping payroll period already exists.',
      );
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

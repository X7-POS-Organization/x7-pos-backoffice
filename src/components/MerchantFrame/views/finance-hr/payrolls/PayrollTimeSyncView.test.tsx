import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTimeSyncView } from './PayrollTimeSyncView';
import type { PayrollEntry, PayrollTimeLogEntry } from './types';
import * as httpModule from '@/shared/api/http';

vi.mock('@/shared/api/http', () => ({
  API_BASE: '/api',
  apiRequest: vi.fn(),
  authHeaders: vi.fn(() => ({ Accept: 'application/json', 'Content-Type': 'application/json' })),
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

const MOCK_TIME_LOGS: PayrollTimeLogEntry[] = [
  {
    id: 101,
    collaborator_id: 11,
    collaborator_name: 'Sofia Ramirez',
    clock_in: '2026-12-01T09:00:00.000Z',
    clock_out: '2026-12-01T17:30:00.000Z',
    break_minutes: 30,
    regular_hours: 8,
    overtime_hours: 0,
    approved: false,
    sync_status: 'PENDING',
  },
];

const MOCK_ENTRIES: PayrollEntry[] = [
  {
    id: 55,
    payroll_run_id: 2,
    collaborator_id: 11,
    collaborator_name: 'Sofia Ramirez',
    base_pay: 200,
    overtime_pay: 0,
    gross_total: 200,
    tax_total: 20,
    net_total: 180,
  },
];

describe('PayrollTimeSyncView', () => {
  it('renders the complete time sync workspace (Header, Grid, QuickLaunch, and NavHub)', () => {
    render(<PayrollTimeSyncView initialTimeLogs={MOCK_TIME_LOGS} />);

    expect(screen.getByTestId('payroll-time-sync-view')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-time-sync-header')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-time-sync-grid')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-time-sync-quick-launch')).toBeInTheDocument();
    expect(screen.getByTestId('payroll-nav-hub')).toBeInTheDocument();

    // Verifies NavHub highlights TIME ENTRIES SYNC
    const timeSyncTab = screen.getByTestId('nav-tab-payroll-time-sync');
    expect(timeSyncTab).toHaveAttribute('aria-selected', 'true');
    expect(timeSyncTab).toHaveAttribute('aria-current', 'page');
  });

  it('hydrates from /collaborator-time-entries?limit=100 fallback and enriches collaborator + approved status', async () => {
    const mockApi = vi.mocked(httpModule.apiRequest);
    mockApi.mockImplementation(async (path: string) => {
      if (path.startsWith('/collaborator-time-entries?payroll_run_id=')) {
        throw new Error('property payroll_run_id should not exist');
      }
      if (path === '/collaborator-time-entries?limit=100') {
        return {
          data: [
            {
              id: 201,
              collaborator_id: 7,
              clock_in: '2026-12-01T11:00:00.000Z',
              clock_out: '2026-12-01T19:30:00.000Z',
              break_minutes: 30,
              regular_hours: 6,
              overtime_hours: 2,
              approved: true,
            },
          ],
        };
      }
      if (path.startsWith('/collaborators')) {
        return { data: [{ id: 7, name: 'Rafael Cordero', role: 'waiter' }] };
      }
      if (path.startsWith('/payroll-runs')) {
        return { data: [{ id: 4, status: 'draft' }] };
      }
      return { data: [] };
    });

    render(<PayrollTimeSyncView payrollRunId={1} />);

    expect(await screen.findByText('Rafael Cordero')).toBeInTheDocument();
    expect(screen.getByTestId('sync-status-badge-201')).toHaveTextContent('SYNCED');
    expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('8');
  });

  it('persists manual hours override via PUT /collaborator-time-entries/:id with strict DTO fallback', async () => {
    const user = userEvent.setup();
    const mockApi = vi.mocked(httpModule.apiRequest);

    mockApi
      .mockRejectedValueOnce(new Error('property regular_hours should not exist'))
      .mockResolvedValueOnce({
        data: {
          id: 101,
          clock_in: '2026-12-01T09:00:00.000Z',
          clock_out: '2026-12-01T19:30:00.000Z',
          break_minutes: 30,
          regular_hours: 8,
          overtime_hours: 2,
          is_edited: true,
          adjustment_reason: 'Supervisor Authorization',
        },
      });

    render(<PayrollTimeSyncView initialTimeLogs={MOCK_TIME_LOGS} initialEntries={MOCK_ENTRIES} />);

    await user.click(screen.getByTestId('override-hours-btn-101'));
    const otInput = screen.getByTestId('override-overtime-hours-input');
    await user.clear(otInput);
    await user.type(otInput, '2');
    await user.click(screen.getByTestId('save-override-btn'));

    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledTimes(2);
    });

    // Second call uses strict UpdateTimeEntryDto fields (no regular_hours/overtime_hours)
    const secondCallBody = JSON.parse(String(mockApi.mock.calls[1][1]?.body));
    expect(mockApi.mock.calls[1][0]).toBe('/collaborator-time-entries/101');
    expect(mockApi.mock.calls[1][1]?.method).toBe('PUT');
    expect(secondCallBody).toMatchObject({
      clock_in: '2026-12-01T09:00:00.000Z',
      break_minutes: 30,
      adjustment_reason: 'Supervisor Authorization',
    });
    expect(secondCallBody).not.toHaveProperty('regular_hours');
    expect(secondCallBody).not.toHaveProperty('overtime_hours');

    expect(await screen.findByTestId('time-sync-view-status-notice')).toHaveTextContent(
      /Hours override saved to server/i,
    );
  });

  it('persists CONVERT HOURS TO PAY via official POST /v1/payroll/time-sync/convert after verifying time logs', async () => {
    const user = userEvent.setup();
    const mockApi = vi.mocked(httpModule.apiRequest);
    mockApi.mockImplementation(async (path: string) => {
      if (path === '/v1/payroll/time-sync/convert') {
        return {
          statusCode: 201,
          data: {
            payroll_run_id: 2,
            merchant_id: 9,
            processed_time_entry_ids: [101],
            payroll_entries: [
              {
                id: 55,
                payroll_run_id: 2,
                collaborator_id: 11,
                base_pay: 200,
                overtime_pay: 0,
                double_overtime_pay: 0,
                tips_amount: 0,
                bonuses: 0,
                deductions: 0,
                gross_total: 200,
                tax_total: 20,
                net_total: 180,
              },
            ],
            summary: {
              time_entries_processed: 1,
              payroll_entries_created: 0,
              payroll_entries_updated: 1,
              total_regular_hours: 8,
              total_overtime_hours: 0,
              total_double_overtime_hours: 0,
              total_base_pay: 200,
              total_overtime_pay: 0,
              total_double_overtime_pay: 0,
            },
          },
        };
      }
      return { data: { id: 101, approved: true } };
    });

    render(
      <PayrollTimeSyncView
        payrollRunId={2}
        merchantId={9}
        initialTimeLogs={MOCK_TIME_LOGS}
        initialEntries={MOCK_ENTRIES}
      />,
    );

    await user.click(screen.getByTestId('quick-action-convert-hours'));

    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledWith(
        '/collaborator-time-entries/101',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ approved: true }),
        }),
        expect.any(String),
      );
      expect(mockApi).toHaveBeenCalledWith(
        '/v1/payroll/time-sync/convert',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            payroll_run_id: 2,
            merchant_id: 9,
            time_entry_ids: [101],
          }),
        }),
        expect.any(String),
      );
    });

    expect(screen.getByTestId('sync-status-badge-101')).toHaveTextContent('SYNCED');
    expect(screen.getByTestId('time-sync-view-status-notice')).toHaveTextContent(
      /Converted 1 time entry \(0 created, 1 updated\)/i,
    );
  });

  it('persists CLEAR UNPAID LOGS via DELETE /collaborator-time-entries/:id', async () => {
    const user = userEvent.setup();
    const mockApi = vi.mocked(httpModule.apiRequest);
    mockApi.mockResolvedValue({});

    render(<PayrollTimeSyncView initialTimeLogs={MOCK_TIME_LOGS} initialEntries={MOCK_ENTRIES} />);

    await user.click(screen.getByTestId('quick-action-clear-unpaid'));

    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledWith(
        '/collaborator-time-entries/101',
        expect.objectContaining({ method: 'DELETE' }),
        expect.any(String),
      );
    });

    expect(screen.queryByTestId('time-log-row-101')).not.toBeInTheDocument();
  });
});

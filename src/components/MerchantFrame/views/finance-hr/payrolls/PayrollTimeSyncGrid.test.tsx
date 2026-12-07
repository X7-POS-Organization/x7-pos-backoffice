import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTimeSyncGrid } from './PayrollTimeSyncGrid';
import type { PayrollTimeLogEntry } from './types';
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

const MOCK_TIME_LOGS: PayrollTimeLogEntry[] = [
  {
    id: 'TL-101',
    collaborator_id: 11,
    collaborator_name: 'Sofia Ramirez',
    collaborator_role: 'Sous Chef',
    pay_period: 'Nov 01 – Nov 15, 2026',
    payroll_run_id: 5,
    clock_in: '2026-11-01T08:00:00Z',
    clock_out: '2026-11-01T17:00:00Z',
    break_minutes: 60,
    regular_hours: 80,
    overtime_hours: 12,
    total_hours: 92,
    sync_status: 'SYNCED',
    payroll_entry_id: 'PE-901',
  },
  {
    id: 'TL-102',
    collaborator_id: 12,
    collaborator_name: 'Mateo Morales',
    collaborator_role: 'Lead Barista',
    pay_period: 'Nov 01 – Nov 15, 2026',
    payroll_run_id: 5,
    clock_in: '2026-11-01T07:30:00Z',
    clock_out: '2026-11-01T16:00:00Z',
    break_minutes: 30,
    regular_hours: 75.5,
    overtime_hours: 0,
    total_hours: 75.5,
    sync_status: 'PENDING',
    payroll_entry_id: null,
  },
  {
    id: 'TL-103',
    collaborator_id: 13,
    collaborator_name: 'Camila Torres',
    collaborator_role: 'Floor Supervisor',
    pay_period: 'Nov 01 – Nov 15, 2026',
    payroll_run_id: 5,
    clock_in: '2026-11-01T09:00:00Z',
    clock_out: '2026-11-01T19:30:00Z',
    break_minutes: 45,
    regular_hours: 80,
    overtime_hours: 18.5,
    total_hours: 98.5,
    sync_status: 'SYNCED',
    payroll_entry_id: 'PE-903',
  },
];

describe('PayrollTimeSyncGrid Component', () => {
  // ── Acceptance Criteria ───────────────────────────────────────────────────
  describe('Acceptance Criteria: Render Time Logs with Clear Status Indicators (Synced vs. Pending)', () => {
    it('renders time logs with clear status indicators: Synced vs. Pending', () => {
      render(<PayrollTimeSyncGrid timeLogs={MOCK_TIME_LOGS} />);

      expect(screen.getByTestId('payroll-time-sync-grid')).toBeInTheDocument();
      expect(screen.getByTestId('payroll-time-sync-tbody')).toBeInTheDocument();

      // Row TL-101 is SYNCED
      const syncedBadge101 = screen.getByTestId('sync-status-badge-TL-101');
      expect(syncedBadge101).toBeInTheDocument();
      expect(syncedBadge101).toHaveTextContent('SYNCED');
      expect(syncedBadge101).toHaveAttribute('data-status', 'SYNCED');
      expect(within(syncedBadge101).getByText('check_circle')).toBeInTheDocument();

      // Row TL-102 is PENDING
      const pendingBadge102 = screen.getByTestId('sync-status-badge-TL-102');
      expect(pendingBadge102).toBeInTheDocument();
      expect(pendingBadge102).toHaveTextContent('PENDING');
      expect(pendingBadge102).toHaveAttribute('data-status', 'PENDING');
      expect(within(pendingBadge102).getByText('pending')).toBeInTheDocument();

      // Row TL-103 is SYNCED
      const syncedBadge103 = screen.getByTestId('sync-status-badge-TL-103');
      expect(syncedBadge103).toHaveTextContent('SYNCED');
    });

    it('filters time logs by status using the SYNCED and PENDING tabs', async () => {
      const user = userEvent.setup();
      render(<PayrollTimeSyncGrid timeLogs={MOCK_TIME_LOGS} />);

      // Initially all 3 rows are visible
      expect(screen.getByTestId('time-log-row-TL-101')).toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-102')).toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-103')).toBeInTheDocument();

      // Click SYNCED tab
      await user.click(screen.getByTestId('filter-status-synced'));

      // Only TL-101 and TL-103 should remain visible
      expect(screen.getByTestId('time-log-row-TL-101')).toBeInTheDocument();
      expect(screen.queryByTestId('time-log-row-TL-102')).not.toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-103')).toBeInTheDocument();

      // Click PENDING tab
      await user.click(screen.getByTestId('filter-status-pending'));

      // Only TL-102 should be visible
      expect(screen.queryByTestId('time-log-row-TL-101')).not.toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-102')).toBeInTheDocument();
      expect(screen.queryByTestId('time-log-row-TL-103')).not.toBeInTheDocument();

      // Click ALL tab to restore
      await user.click(screen.getByTestId('filter-status-all'));
      expect(screen.getByTestId('time-log-row-TL-101')).toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-102')).toBeInTheDocument();
      expect(screen.getByTestId('time-log-row-TL-103')).toBeInTheDocument();
    });
  });

  // ── Business Logic: Data Display ──────────────────────────────────────────
  describe('Business Logic: Data Columns and Collaborator Mapping', () => {
    it('displays collaborator identification, calculation period, hours worked, and overtime breakdown', () => {
      render(<PayrollTimeSyncGrid timeLogs={MOCK_TIME_LOGS} />);

      // Collaborator identification
      expect(screen.getByText('Sofia Ramirez')).toBeInTheDocument();
      expect(screen.getByText(/Sous Chef/i)).toBeInTheDocument();
      expect(screen.getByText(/Log #TL-101/i)).toBeInTheDocument();

      // Calculation period
      expect(screen.getByTestId('period-TL-101')).toHaveTextContent('Nov 01 – Nov 15, 2026');

      // Regular and Overtime Hours
      expect(screen.getByTestId('regular-hours-TL-101')).toHaveTextContent('80 hrs');
      expect(screen.getByTestId('overtime-hours-TL-101')).toHaveTextContent('12 hrs');
      expect(screen.getByTestId('total-hours-TL-101')).toHaveTextContent('92 hrs');
    });

    it('supports alias props for dataset (timeEntries, entries, dataset)', () => {
      const { rerender } = render(<PayrollTimeSyncGrid timeEntries={MOCK_TIME_LOGS} />);
      expect(screen.getByText('Sofia Ramirez')).toBeInTheDocument();

      rerender(<PayrollTimeSyncGrid entries={MOCK_TIME_LOGS} />);
      expect(screen.getByText('Mateo Morales')).toBeInTheDocument();

      rerender(<PayrollTimeSyncGrid dataset={MOCK_TIME_LOGS} />);
      expect(screen.getByText('Camila Torres')).toBeInTheDocument();
    });

    it('filters records dynamically when searching', async () => {
      const user = userEvent.setup();
      render(<PayrollTimeSyncGrid timeLogs={MOCK_TIME_LOGS} />);

      const searchInput = screen.getByTestId('time-sync-search-input');
      await user.type(searchInput, 'Mateo');

      expect(screen.getByText('Mateo Morales')).toBeInTheDocument();
      expect(screen.queryByText('Sofia Ramirez')).not.toBeInTheDocument();
      expect(screen.queryByText('Camila Torres')).not.toBeInTheDocument();
    });
  });

  // ── Business Logic: Manual Override with Audit Logging ────────────────────
  describe('Business Logic: Manual Override of Hours with Audit Logging', () => {
    it('opens manual override modal, updates hours, and records audit log entry', async () => {
      const user = userEvent.setup();
      const handleOverride = vi.fn();
      const handleTimeLogsChange = vi.fn();

      render(
        <PayrollTimeSyncGrid
          timeLogs={MOCK_TIME_LOGS}
          onOverrideHours={handleOverride}
          onTimeLogsChange={handleTimeLogsChange}
        />,
      );

      // Click OVERRIDE on Mateo Morales (TL-102)
      const overrideBtn = screen.getByTestId('override-hours-btn-TL-102');
      await user.click(overrideBtn);

      // Verify Modal opens
      expect(screen.getByTestId('time-sync-override-modal')).toBeInTheDocument();
      expect(screen.getByTestId('override-modal-title')).toHaveTextContent(
        'MANUAL HOURS OVERRIDE & AUDIT',
      );

      // Form inputs
      const regInput = screen.getByTestId('override-regular-hours-input');
      const otInput = screen.getByTestId('override-overtime-hours-input');
      const reasonSelect = screen.getByTestId('override-reason-select');
      const notesInput = screen.getByTestId('override-audit-notes-input');

      // Change regular hours from 75.5 to 80, overtime from 0 to 5
      await user.clear(regInput);
      await user.type(regInput, '80');

      await user.clear(otInput);
      await user.type(otInput, '5');

      await user.selectOptions(reasonSelect, 'Missed Punch Correction');
      await user.type(notesInput, 'Clock-out missed due to pos terminal outage.');

      // Submit override
      const saveBtn = screen.getByTestId('save-override-btn');
      await user.click(saveBtn);

      // Verify modal closes
      await waitFor(() => {
        expect(screen.queryByTestId('time-sync-override-modal')).not.toBeInTheDocument();
      });

      // Verify onOverrideHours callback was invoked with updated entry and audit log
      expect(handleOverride).toHaveBeenCalledTimes(1);
      expect(handleOverride).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'TL-102',
          regular_hours: 80,
          overtime_hours: 5,
          total_hours: 85,
          is_overridden: true,
          adjustment_reason: 'Missed Punch Correction',
        }),
        expect.objectContaining({
          time_entry_id: 'TL-102',
          previous_regular_hours: 75.5,
          new_regular_hours: 80,
          previous_overtime_hours: 0,
          new_overtime_hours: 5,
          reason: 'Missed Punch Correction',
          notes: 'Clock-out missed due to pos terminal outage.',
        }),
      );

      // Verify onTimeLogsChange was fired with updated list
      expect(handleTimeLogsChange).toHaveBeenCalledTimes(1);

      // Verify row displays OVERRIDDEN badge in the grid
      expect(screen.getByTestId('overridden-badge-TL-102')).toBeInTheDocument();
      expect(screen.getByTestId('regular-hours-TL-102')).toHaveTextContent('80 hrs');
      expect(screen.getByTestId('overtime-hours-TL-102')).toHaveTextContent('5 hrs');
      expect(screen.getByTestId('total-hours-TL-102')).toHaveTextContent('85 hrs');

      // Verify feedback banner
      expect(screen.getByTestId('time-sync-feedback-banner')).toBeInTheDocument();

      // Verify audit history can be inspected
      const auditHistoryBtn = screen.getByTestId('view-audit-btn-TL-102');
      await user.click(auditHistoryBtn);

      expect(screen.getByTestId('audit-trail-modal')).toBeInTheDocument();
      expect(screen.getByTestId('audit-trail-history')).toHaveTextContent('Missed Punch Correction');
      expect(screen.getByTestId('audit-trail-history')).toHaveTextContent(
        'Regular: 75.5h → 80h | Overtime: 0h → 5h',
      );
    });
  });

  // ── Data Hydration & Empty/Loading States ──────────────────────────────────
  describe('Data Hydration & Empty/Loading States', () => {
    it('fetches time logs from API when payrollRunId is provided without dataset', async () => {
      const mockApi = vi.mocked(httpModule.apiRequest);
      mockApi.mockResolvedValueOnce({
        data: MOCK_TIME_LOGS,
      });

      render(<PayrollTimeSyncGrid payrollRunId={10} />);

      await waitFor(() => {
        expect(mockApi).toHaveBeenCalledWith(
          expect.stringContaining('/collaborator-time-entries?payroll_run_id=10'),
          expect.any(Object),
          expect.any(String),
        );
      });

      expect(await screen.findByText('Sofia Ramirez')).toBeInTheDocument();
    });

    it('renders empty state when no time logs match', () => {
      render(<PayrollTimeSyncGrid timeLogs={[]} />);
      expect(screen.getByText('No time logs found')).toBeInTheDocument();
    });

    it('renders skeleton rows when isLoading is true', () => {
      render(<PayrollTimeSyncGrid isLoading={true} />);
      expect(screen.getByTestId('payroll-time-sync-tbody')).toBeInTheDocument();
      const skeletonRows = screen
        .getByTestId('payroll-time-sync-tbody')
        .querySelectorAll('.animate-pulse');
      expect(skeletonRows.length).toBeGreaterThan(0);
    });
  });
});

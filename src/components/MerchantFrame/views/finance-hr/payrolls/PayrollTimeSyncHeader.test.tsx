import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollTimeSyncHeader } from './PayrollTimeSyncHeader';
import { calculateTimeSyncMetrics, formatHours } from './payroll-entries-helpers';
import type { PayrollTimeLogEntry } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_TIME_ENTRIES: PayrollTimeLogEntry[] = [
  {
    id: 'TL-101',
    collaborator_id: 1,
    collaborator_name: 'Maria Gomez',
    regular_hours: 80,
    overtime_hours: 15,
    double_overtime_hours: 5,
  },
  {
    id: 'TL-102',
    collaborator_id: 2,
    collaborator_name: 'Carlos Ruiz',
    regular_hours: 75.5,
    overtime_hours: 10,
    double_overtime_hours: 0,
  },
  {
    id: 'TL-103',
    collaborator_id: 3,
    collaborator_name: 'Ana Lopez',
    regular_hours: 40,
    overtime_hours: 0,
    double_overtime_hours: 0,
  },
];

describe('PayrollTimeSyncHeader Component', () => {
  // ── Acceptance Criteria 1: Title Display ──────────────────────────────────
  describe('Acceptance Criteria 1: Title & Breadcrumbs Rendering', () => {
    it('displays title HR TIME ENTRIES SYNC CONTROL', () => {
      render(<PayrollTimeSyncHeader timeEntries={SAMPLE_TIME_ENTRIES} />);

      const titleHeading = screen.getByRole('heading', {
        name: /HR TIME ENTRIES SYNC CONTROL/i,
      });
      expect(titleHeading).toBeInTheDocument();
      expect(screen.getByTestId('payroll-time-sync-header-title')).toHaveTextContent(
        'HR TIME ENTRIES SYNC CONTROL',
      );
      expect(screen.getByTestId('payroll-time-sync-header')).toBeInTheDocument();
    });

    it('renders breadcrumbs navigation: Finance & HR / Payroll / Time Entries Sync', () => {
      const handleNavigate = vi.fn();
      render(
        <PayrollTimeSyncHeader
          timeEntries={SAMPLE_TIME_ENTRIES}
          onNavigate={handleNavigate}
        />,
      );

      const nav = screen.getByRole('navigation', { name: /Breadcrumb/i });
      expect(nav).toBeInTheDocument();

      const financeBtn = within(nav).getByRole('button', { name: /Finance & HR/i });
      const payrollBtn = within(nav).getByRole('button', { name: /Payroll/i });
      const currentSpan = within(nav).getByText(/Time Entries Sync/i);

      expect(financeBtn).toBeInTheDocument();
      expect(payrollBtn).toBeInTheDocument();
      expect(currentSpan).toBeInTheDocument();

      fireEvent.click(financeBtn);
      expect(handleNavigate).toHaveBeenCalledWith('finance-hr');

      fireEvent.click(payrollBtn);
      expect(handleNavigate).toHaveBeenCalledWith('payrolls');
    });

    it('allows custom title override when provided', () => {
      render(
        <PayrollTimeSyncHeader
          title="CUSTOM ATTENDANCE SYNC HUB"
          timeEntries={SAMPLE_TIME_ENTRIES}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /CUSTOM ATTENDANCE SYNC HUB/i }),
      ).toBeInTheDocument();
    });
  });

  // ── Technical Details: Icons ──────────────────────────────────────────────
  describe('Technical Details: Required Icons (schedule, sync, timer)', () => {
    it('contains all required icons: schedule, sync, and timer', () => {
      render(<PayrollTimeSyncHeader timeEntries={SAMPLE_TIME_ENTRIES} />);

      // Icon: schedule (Header icon badge, Total Hours Logged card, Regular Hours card)
      const scheduleIcons = screen.getAllByText('schedule');
      expect(scheduleIcons.length).toBeGreaterThanOrEqual(1);
      scheduleIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      // Icon: sync (Action button, status indicators)
      const syncIcons = screen.getAllByText('sync');
      expect(syncIcons.length).toBeGreaterThanOrEqual(1);
      syncIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });

      // Icon: timer (Overtime Hours card)
      const timerIcons = screen.getAllByText('timer');
      expect(timerIcons.length).toBeGreaterThanOrEqual(1);
      timerIcons.forEach((icon) => {
        expect(icon).toHaveClass('material-symbols-outlined');
      });
    });
  });

  // ── Business Logic: Displays KPIs ─────────────────────────────────────────
  describe('Business Logic: KPI Displays (Total Hours, Regular Hours, Overtime Hours)', () => {
    it('calculates and displays correct initial metrics from timeEntries', () => {
      render(<PayrollTimeSyncHeader timeEntries={SAMPLE_TIME_ENTRIES} />);

      // Regular: 80 + 75.5 + 40 = 195.5 hrs
      // Overtime: (15 + 5) + 10 + 0 = 30 hrs
      // Total: 195.5 + 30 = 225.5 hrs

      const totalCard = screen.getByTestId('kpi-total-hours');
      const regCard = screen.getByTestId('kpi-regular-hours');
      const otCard = screen.getByTestId('kpi-overtime-hours');

      expect(totalCard).toHaveTextContent(/Total Hours Logged/i);
      expect(regCard).toHaveTextContent(/Regular Hours/i);
      expect(otCard).toHaveTextContent(/Overtime Hours/i);

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');
      expect(screen.getByTestId('metric-value-regular-hours')).toHaveTextContent('195.5');
      expect(screen.getByTestId('metric-value-overtime-hours')).toHaveTextContent('30');
    });

    it('supports alias dataset props: timeLogs, entries, dataset', () => {
      const { rerender } = render(<PayrollTimeSyncHeader timeLogs={SAMPLE_TIME_ENTRIES} />);
      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');

      rerender(<PayrollTimeSyncHeader entries={SAMPLE_TIME_ENTRIES} />);
      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');

      rerender(<PayrollTimeSyncHeader dataset={SAMPLE_TIME_ENTRIES} />);
      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');
    });

    it('allows explicit metrics override via metrics prop', () => {
      render(
        <PayrollTimeSyncHeader
          metrics={{
            totalHoursLogged: 500,
            regularHours: 420,
            overtimeHours: 80,
          }}
        />,
      );

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('500');
      expect(screen.getByTestId('metric-value-regular-hours')).toHaveTextContent('420');
      expect(screen.getByTestId('metric-value-overtime-hours')).toHaveTextContent('80');
    });
  });

  // ── Acceptance Criteria 2: Live Metric Counters Update Dynamically upon Synchronization ─
  describe('Acceptance Criteria 2: Live Metric Counters Dynamic Synchronization', () => {
    it('renders the [ FETCH & SYNC TIME LOGS ] action button', () => {
      render(<PayrollTimeSyncHeader timeEntries={SAMPLE_TIME_ENTRIES} />);

      const syncBtn = screen.getByTestId('fetch-sync-time-logs-btn');
      expect(syncBtn).toBeInTheDocument();
      expect(syncBtn).toHaveTextContent(/FETCH & SYNC TIME LOGS/i);
      expect(within(syncBtn).getByText('sync')).toHaveClass('material-symbols-outlined');
    });

    it('updates metric counters dynamically when onFetchAndSync returns updated dataset', async () => {
      const user = userEvent.setup();
      const onSyncComplete = vi.fn();

      const updatedEntries: PayrollTimeLogEntry[] = [
        ...SAMPLE_TIME_ENTRIES,
        {
          id: 'TL-104',
          regular_hours: 40,
          overtime_hours: 10,
        },
      ];

      const handleFetchAndSync = vi.fn().mockResolvedValue(updatedEntries);

      render(
        <PayrollTimeSyncHeader
          timeEntries={SAMPLE_TIME_ENTRIES}
          onFetchAndSync={handleFetchAndSync}
          onSyncComplete={onSyncComplete}
        />,
      );

      // Initial Total: 225.5 hrs
      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');

      // Click FETCH & SYNC TIME LOGS
      const syncBtn = screen.getByTestId('fetch-sync-time-logs-btn');
      await user.click(syncBtn);

      expect(handleFetchAndSync).toHaveBeenCalledTimes(1);

      // Dynamically updated Total: 225.5 + 40 + 10 = 275.5 hrs
      await waitFor(() => {
        expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('275.5');
        expect(screen.getByTestId('metric-value-regular-hours')).toHaveTextContent('235.5');
        expect(screen.getByTestId('metric-value-overtime-hours')).toHaveTextContent('40');
      });

      expect(onSyncComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          totalHoursLogged: 275.5,
          regularHours: 235.5,
          overtimeHours: 40,
        }),
        expect.any(Array),
      );

      // Verify sync feedback and last synced indicator appear
      expect(screen.getByTestId('sync-feedback-banner')).toBeInTheDocument();
      expect(screen.getByTestId('last-synced-indicator')).toHaveTextContent(/Last synced:/i);
    });

    it('updates metric counters dynamically when onSync returns new metrics object', async () => {
      const user = userEvent.setup();
      const onSyncComplete = vi.fn();

      const newMetrics = {
        totalHoursLogged: 320,
        regularHours: 280,
        overtimeHours: 40,
      };

      const handleSync = vi.fn().mockResolvedValue(newMetrics);

      render(
        <PayrollTimeSyncHeader
          timeEntries={SAMPLE_TIME_ENTRIES}
          onSync={handleSync}
          onSyncComplete={onSyncComplete}
        />,
      );

      const syncBtn = screen.getByTestId('fetch-sync-time-logs-btn');
      await user.click(syncBtn);

      await waitFor(() => {
        expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('320');
        expect(screen.getByTestId('metric-value-regular-hours')).toHaveTextContent('280');
        expect(screen.getByTestId('metric-value-overtime-hours')).toHaveTextContent('40');
      });

      expect(onSyncComplete).toHaveBeenCalledWith(newMetrics, undefined);
    });

    it('updates metric counters dynamically upon props change / re-render', () => {
      const { rerender } = render(
        <PayrollTimeSyncHeader timeEntries={SAMPLE_TIME_ENTRIES} />,
      );

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('225.5');

      // Parent component synchronizes and supplies new entries
      const nextEntries: PayrollTimeLogEntry[] = [
        { id: 1, regular_hours: 100, overtime_hours: 20 },
      ];

      rerender(<PayrollTimeSyncHeader timeEntries={nextEntries} />);

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('120');
      expect(screen.getByTestId('metric-value-regular-hours')).toHaveTextContent('100');
      expect(screen.getByTestId('metric-value-overtime-hours')).toHaveTextContent('20');
    });

    it('executes standalone fallback sync and updates metric counters when clicked without handlers', async () => {
      const user = userEvent.setup();

      // Render with 0 initial hours
      render(<PayrollTimeSyncHeader timeEntries={[]} />);

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('0');

      const syncBtn = screen.getByTestId('fetch-sync-time-logs-btn');
      await user.click(syncBtn);

      // Verify counters dynamically updated upon sync
      await waitFor(() => {
        expect(
          Number(screen.getByTestId('metric-value-total-hours').getAttribute('data-raw-value')),
        ).toBeGreaterThan(0);
      });
    });

    it('shows loading indicator when isLoading or isSyncing is true', () => {
      const { rerender } = render(
        <PayrollTimeSyncHeader
          timeEntries={SAMPLE_TIME_ENTRIES}
          isLoading={true}
        />,
      );

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('Loading…');

      rerender(
        <PayrollTimeSyncHeader
          timeEntries={SAMPLE_TIME_ENTRIES}
          isSyncing={true}
        />,
      );

      expect(screen.getByTestId('metric-value-total-hours')).toHaveTextContent('Loading…');
      expect(screen.getByTestId('fetch-sync-time-logs-btn')).toBeDisabled();
    });
  });

  // ── Helper Unit Tests ─────────────────────────────────────────────────────
  describe('Helper Functions: calculateTimeSyncMetrics & formatHours', () => {
    it('correctly aggregates regular, overtime, double overtime, and explicit totals', () => {
      const metrics = calculateTimeSyncMetrics([
        { regular_hours: 40, overtime_hours: 10, double_overtime_hours: 5 },
        { regular_hours: '30.5', overtime_hours: '4.5' },
        { total_hours: 50, regular_hours: 40, overtime_hours: 10 },
      ]);

      expect(metrics.regularHours).toBe(110.5);
      expect(metrics.overtimeHours).toBe(29.5);
      expect(metrics.doubleOvertimeHours).toBe(5);
      expect(metrics.totalHoursLogged).toBe(140);
      expect(metrics.syncedEntriesCount).toBe(3);
    });

    it('formats hours with suffix or decimals appropriately', () => {
      expect(formatHours(160)).toBe('160 hrs');
      expect(formatHours(160.5)).toBe('160.5 hrs');
      expect(formatHours(160, '')).toBe('160');
      expect(formatHours(null)).toBe('0 hrs');
    });
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PayrollTimeSyncQuickLaunch } from './PayrollTimeSyncQuickLaunch';
import type { PayrollEntry, PayrollTimeLogEntry } from './types';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const MOCK_ENTRIES: PayrollEntry[] = [
  {
    id: 'PE-101',
    collaborator_id: 11,
    collaborator_name: 'Lucas Silva',
    base_pay: 0,
    overtime_pay: 0,
    gross_total: 0,
    net_total: 0,
  },
  {
    id: 'PE-102',
    collaborator_id: 12,
    collaborator_name: 'Valeria Castro',
    base_pay: 0,
    overtime_pay: 0,
    gross_total: 0,
    net_total: 0,
  },
];

const MOCK_TIME_LOGS: PayrollTimeLogEntry[] = [
  {
    id: 'TL-101',
    collaborator_id: 11,
    collaborator_name: 'Lucas Silva',
    regular_hours: 80,
    overtime_hours: 10,
    double_overtime_hours: 0,
    sync_status: 'PENDING',
    payroll_entry_id: 'PE-101',
  },
  {
    id: 'TL-102',
    collaborator_id: 12,
    collaborator_name: 'Valeria Castro',
    regular_hours: 60,
    overtime_hours: 8,
    double_overtime_hours: 2,
    sync_status: 'PENDING',
    payroll_entry_id: 'PE-102',
  },
  {
    id: 'TL-103',
    collaborator_id: 13,
    collaborator_name: 'Unpaid Stale Log',
    regular_hours: 0,
    overtime_hours: 0,
    sync_status: 'PENDING',
  },
];

describe('PayrollTimeSyncQuickLaunch Component', () => {
  // ── Acceptance Criteria ───────────────────────────────────────────────────
  describe('Acceptance Criteria: Conversion updates corresponding PayrollEntry base and overtime amounts', () => {
    it('executes conversion and updates corresponding PayrollEntry base and overtime amounts', async () => {
      const user = userEvent.setup();
      const handleConvert = vi.fn();
      const handleEntriesChange = vi.fn();
      const handleTimeLogsChange = vi.fn();

      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={MOCK_TIME_LOGS}
          payrollEntries={MOCK_ENTRIES}
          defaultHourlyRate={20} // Rate = $20/hr
          overtimeMultiplier={1.5} // OT Rate = $30/hr
          doubleOvertimeMultiplier={2.0} // DOT Rate = $40/hr
          onConvertHoursToPay={handleConvert}
          onEntriesChange={handleEntriesChange}
          onTimeLogsChange={handleTimeLogsChange}
        />,
      );

      const convertBtn = screen.getByTestId('quick-action-convert-hours');
      expect(convertBtn).toBeInTheDocument();
      expect(convertBtn).toHaveTextContent('CONVERT HOURS TO PAY');

      await user.click(convertBtn);

      // Verify callback was invoked
      await waitFor(() => {
        expect(handleConvert).toHaveBeenCalledTimes(1);
      });

      // Verify corresponding PayrollEntry calculations:
      // Lucas Silva: 80 regular hrs * $20 = $1600 base_pay
      // 10 overtime hrs * ($20 * 1.5 = $30) = $300 overtime_pay
      // Gross: 1600 + 300 = $1900
      const [updatedEntries, updatedLogs] = handleConvert.mock.calls[0];

      const lucasEntry = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-101');
      expect(lucasEntry).toBeDefined();
      expect(lucasEntry.base_pay).toBe(1600);
      expect(lucasEntry.overtime_pay).toBe(300);
      expect(lucasEntry.regular_hours).toBe(80);
      expect(lucasEntry.overtime_hours).toBe(10);
      expect(lucasEntry.gross_total).toBe(1900);

      // Valeria Castro: 60 reg * 20 = $1200 base_pay
      // 8 OT * 30 ($240) + 2 DOT * 40 ($80) = $320 overtime_pay
      const valeriaEntry = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-102');
      expect(valeriaEntry).toBeDefined();
      expect(valeriaEntry.base_pay).toBe(1200);
      expect(valeriaEntry.overtime_pay).toBe(320);
      expect(valeriaEntry.gross_total).toBe(1520);

      // Verify onEntriesChange was also called with the updated entries
      expect(handleEntriesChange).toHaveBeenCalledWith(updatedEntries);

      // Verify time logs were marked as SYNCED
      expect(handleTimeLogsChange).toHaveBeenCalledTimes(1);
      const syncedLog101 = updatedLogs.find((l: PayrollTimeLogEntry) => l.id === 'TL-101');
      expect(syncedLog101.sync_status).toBe('SYNCED');

      // Verify feedback message
      expect(screen.getByTestId('quick-launch-feedback-msg')).toHaveTextContent(
        /Converted \d+ time logs into base and overtime compensation/i,
      );
    });

    it('processes only selected rows when a selection is active', async () => {
      const user = userEvent.setup();
      const handleConvert = vi.fn();

      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={MOCK_TIME_LOGS}
          payrollEntries={MOCK_ENTRIES}
          selectedRowIds={['TL-101']} // Only Lucas Silva selected
          defaultHourlyRate={25}
          onConvertHoursToPay={handleConvert}
        />,
      );

      // Badge shows 1 Selected
      expect(screen.getByTestId('quick-launch-scope-badge')).toHaveTextContent('1 Selected');

      const convertBtn = screen.getByTestId('quick-action-convert-hours');
      await user.click(convertBtn);

      await waitFor(() => {
        expect(handleConvert).toHaveBeenCalledTimes(1);
      });

      const [updatedEntries] = handleConvert.mock.calls[0];
      const lucasEntry = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-101');
      const valeriaEntry = updatedEntries.find((e: PayrollEntry) => e.id === 'PE-102');

      // Lucas updated: 80 * 25 = 2000
      expect(lucasEntry.base_pay).toBe(2000);
      // Valeria remained unchanged (not selected)
      expect(valeriaEntry.base_pay).toBe(0);
    });
  });

  // ── Business Logic: 3 Actions ─────────────────────────────────────────────
  describe('Business Logic: Actions [ CONVERT HOURS TO PAY ], [ EXPORT TIME AUDIT ], [ CLEAR UNPAID LOGS ]', () => {
    it('renders all 3 required action buttons with their respective icons', () => {
      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={MOCK_TIME_LOGS}
          payrollEntries={MOCK_ENTRIES}
        />,
      );

      // 1. [ CONVERT HOURS TO PAY ] with payments
      const convertBtn = screen.getByTestId('quick-action-convert-hours');
      expect(convertBtn).toBeInTheDocument();
      expect(convertBtn).toHaveTextContent('CONVERT HOURS TO PAY');
      expect(convertBtn.textContent).toContain('payments');

      // 2. [ EXPORT TIME AUDIT ] with download
      const exportBtn = screen.getByTestId('quick-action-export-audit');
      expect(exportBtn).toBeInTheDocument();
      expect(exportBtn).toHaveTextContent('EXPORT TIME AUDIT');
      expect(exportBtn.textContent).toContain('download');

      // 3. [ CLEAR UNPAID LOGS ] with delete_sweep
      const clearBtn = screen.getByTestId('quick-action-clear-unpaid');
      expect(clearBtn).toBeInTheDocument();
      expect(clearBtn).toHaveTextContent('CLEAR UNPAID LOGS');
      expect(clearBtn.textContent).toContain('delete_sweep');
    });

    it('exports time audit CSV when [ EXPORT TIME AUDIT ] is clicked', async () => {
      const user = userEvent.setup();
      const handleExport = vi.fn();

      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={MOCK_TIME_LOGS}
          onExportTimeAudit={handleExport}
        />,
      );

      const exportBtn = screen.getByTestId('quick-action-export-audit');
      await user.click(exportBtn);

      await waitFor(() => {
        expect(handleExport).toHaveBeenCalledTimes(1);
      });

      const csvContent: string = handleExport.mock.calls[0][0];
      expect(csvContent).toContain('Log ID,Collaborator ID,Collaborator Name');
      expect(csvContent).toContain('Lucas Silva');
      expect(csvContent).toContain('Valeria Castro');

      expect(screen.getByTestId('quick-launch-feedback-msg')).toHaveTextContent(
        /Exported \d+ time audit logs/i,
      );
    });

    it('clears unpaid logs when [ CLEAR UNPAID LOGS ] is clicked', async () => {
      const user = userEvent.setup();
      const handleClear = vi.fn();
      const handleTimeLogsChange = vi.fn();

      // Suppose TL-101 is SYNCED, TL-102 and TL-103 are PENDING
      const mixedLogs: PayrollTimeLogEntry[] = [
        { ...MOCK_TIME_LOGS[0], sync_status: 'SYNCED' },
        { ...MOCK_TIME_LOGS[1], sync_status: 'PENDING' },
        { ...MOCK_TIME_LOGS[2], sync_status: 'PENDING' },
      ];

      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={mixedLogs}
          onClearUnpaidLogs={handleClear}
          onTimeLogsChange={handleTimeLogsChange}
        />,
      );

      const clearBtn = screen.getByTestId('quick-action-clear-unpaid');
      await user.click(clearBtn);

      await waitFor(() => {
        expect(handleClear).toHaveBeenCalledTimes(1);
      });

      const [remainingLogs, clearedLogs] = handleClear.mock.calls[0];
      // Only the SYNCED log should remain
      expect(remainingLogs.length).toBe(1);
      expect(remainingLogs[0].id).toBe('TL-101');

      // The 2 PENDING logs should be cleared
      expect(clearedLogs.length).toBe(2);
      expect(clearedLogs.map((l: PayrollTimeLogEntry) => l.id)).toEqual(['TL-102', 'TL-103']);

      expect(handleTimeLogsChange).toHaveBeenCalledWith(remainingLogs);
      expect(screen.getByTestId('quick-launch-feedback-msg')).toHaveTextContent(
        /Cleared 2 unpaid logs/i,
      );
    });
  });

  // ── Layout & States ───────────────────────────────────────────────────────
  describe('Layout & States', () => {
    it('renders with sticky bottom position when isPersistent is true', () => {
      render(<PayrollTimeSyncQuickLaunch isPersistent={true} />);

      const bar = screen.getByTestId('payroll-time-sync-quick-launch');
      expect(bar).toBeInTheDocument();
      expect(bar.className).toContain('sticky');
      expect(bar.className).toContain('bottom-12');
    });

    it('disables actions when isLoading is true or timeLogs is empty', () => {
      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={[]}
          isLoading={true}
        />,
      );

      expect(screen.getByTestId('quick-action-convert-hours')).toBeDisabled();
      expect(screen.getByTestId('quick-action-export-audit')).toBeDisabled();
      expect(screen.getByTestId('quick-action-clear-unpaid')).toBeDisabled();
    });

    it('sums multiple closed logs for the same collaborator and skips open logs without clock_out', async () => {
      const user = userEvent.setup();
      const handleConvert = vi.fn();

      const mixedLogs: PayrollTimeLogEntry[] = [
        {
          id: 2,
          collaborator_id: 1,
          collaborator_name: 'Rafael',
          clock_in: '2026-12-06T21:34:00Z',
          clock_out: null,
          regular_hours: 0,
          overtime_hours: 0,
          sync_status: 'PENDING',
        },
        {
          id: 1,
          collaborator_id: 1,
          collaborator_name: 'Rafael',
          clock_in: '2026-12-06T21:32:00Z',
          clock_out: '2026-12-07T10:32:00Z',
          regular_hours: 8,
          overtime_hours: 5,
          sync_status: 'PENDING',
        },
      ];

      const existingEntries: PayrollEntry[] = [
        {
          id: 10,
          collaborator_id: 1,
          collaborator_name: 'Rafael',
          base_pay: 0,
          overtime_pay: 0,
          gross_total: 0,
          tax_total: 0,
          net_total: 0,
        },
      ];

      render(
        <PayrollTimeSyncQuickLaunch
          timeLogs={mixedLogs}
          payrollEntries={existingEntries}
          defaultHourlyRate={25}
          overtimeMultiplier={1.5}
          onConvertHoursToPay={handleConvert}
        />,
      );

      await user.click(screen.getByTestId('quick-action-convert-hours'));

      expect(handleConvert).toHaveBeenCalledTimes(1);
      const [updatedEntries, updatedLogs] = handleConvert.mock.calls[0];

      // Closed log (8 reg * $25 = $200, 5 OT * $25 * 1.5 = $187.50 => $387.50)
      expect(updatedEntries[0].base_pay).toBe(200);
      expect(updatedEntries[0].overtime_pay).toBe(187.5);
      expect(updatedEntries[0].gross_total).toBe(387.5);

      // Open log #2 stays PENDING while closed log #1 becomes SYNCED
      expect(updatedLogs.find((l: PayrollTimeLogEntry) => l.id === 2)?.sync_status).toBe('PENDING');
      expect(updatedLogs.find((l: PayrollTimeLogEntry) => l.id === 1)?.sync_status).toBe('SYNCED');
    });
  });
});

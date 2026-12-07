import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  audienceCsvFilename,
  buildAudienceCsv,
  downloadAudienceCsv,
  isBouncedAudience,
  isFailedAudience,
} from './marketing-campaign-audience-quick-actions';
import { audienceRow } from './marketing-campaign-audience-fixtures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Historia 15 — failed and bounced rows', () => {
  it('retries every FAILED row', () => {
    expect(isFailedAudience(audienceRow({ status: 'failed' }))).toBe(true);
    expect(isFailedAudience(audienceRow({ status: 'sent' }))).toBe(false);
  });

  it('defines "bounced" as a FAILED dispatch that never reached the customer (no delivered_at)', () => {
    expect(isBouncedAudience(audienceRow({ status: 'failed' }))).toBe(true);
    expect(isBouncedAudience(audienceRow({ status: 'failed', sent_at: '2026-12-01T10:00:00.000Z' }))).toBe(true);
    expect(
      isBouncedAudience(audienceRow({ status: 'failed', delivered_at: '2026-12-01T10:01:00.000Z' })),
    ).toBe(false);
    expect(isBouncedAudience(audienceRow({ status: 'pending' }))).toBe(false);
  });
});

describe('Historia 15 — EXPORT AUDIENCE LOGS CSV', () => {
  const rows = [
    audienceRow({
      id: 1,
      status: 'clicked',
      sent_at: '2026-12-01T10:00:00.000Z',
      delivered_at: '2026-12-01T10:01:00.000Z',
      opened_at: '2026-12-01T10:05:00.000Z',
      clicked_at: '2026-12-01T10:10:00.000Z',
    }),
    audienceRow({
      id: 2,
      customer_id: 43,
      customer_name: 'Gómez, "Lucho"',
      status: 'failed',
      error_message: '=HYPERLINK("http://x")\nline 2',
    }),
  ];

  it('writes a header plus one line per row with the log columns', () => {
    const lines = buildAudienceCsv(rows).split('\r\n');
    expect(lines[0]).toBe(
      'ID,Campaign ID,Campaign,Customer ID,Customer,Status,Sent At,Delivered At,Opened At,Clicked At,Error Message',
    );
    expect(lines[1]).toBe(
      '1,7,Summer Sale,42,Ana Pérez,CLICKED,2026-12-01T10:00:00.000Z,2026-12-01T10:01:00.000Z,2026-12-01T10:05:00.000Z,2026-12-01T10:10:00.000Z,',
    );
  });

  it('escapes commas, quotes and line breaks, and neutralizes spreadsheet formulas', () => {
    const csv = buildAudienceCsv(rows);
    expect(csv).toContain('"Gómez, ""Lucho"""');
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")\nline 2"`);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('names the file after the export date', () => {
    expect(audienceCsvFilename(new Date(2026, 11, 6))).toBe('campaign-audience-logs-2026-12-06.csv');
  });

  it('downloads the CSV (UTF-8 with BOM) through a temporary link', async () => {
    const createObjectURL = vi.fn((blob: Blob) => (blob ? 'blob:audience' : ''));
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });

    const filename = downloadAudienceCsv(rows, 'audience.csv');

    expect(filename).toBe('audience.csv');
    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe('audience.csv');
    expect(clicked[0].href).toBe('blob:audience');
    expect(clicked[0].isConnected).toBe(false);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(await blob.text()).toContain('Error Message');
  });
});

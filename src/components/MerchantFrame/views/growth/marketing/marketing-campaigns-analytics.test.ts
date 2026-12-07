import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCampaignAnalyticsCsv,
  campaignAnalyticsFileName,
  csvCell,
  downloadCsvFile,
} from './marketing-campaigns-analytics';
import type { MarketingCampaign } from './marketing-campaigns-types';

const campaign = (id: number, overrides: Partial<MarketingCampaign> = {}): MarketingCampaign => ({
  id,
  merchant_id: 7,
  name: `Campaign ${id}`,
  channel: 'email',
  content: 'Copy',
  status: 'draft',
  scheduled_at: null,
  created_at: '2026-11-20T12:00:00.000Z',
  updated_at: '2026-11-21T12:00:00.000Z',
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('marketing-campaigns-analytics — EXPORT CAMPAIGN ANALYTICS (Historia 2)', () => {
  it('escapes CSV cells (RFC 4180) and neutralizes spreadsheet formulas', () => {
    expect(csvCell('Plain')).toBe('Plain');
    expect(csvCell('Sale, 20% off')).toBe('"Sale, 20% off"');
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1 free drink')).toBe("'+1 free drink");
    expect(csvCell(42)).toBe('42');
    expect(csvCell(null)).toBe('');
  });

  it('builds the summary, the status and channel breakdowns and one row per campaign', () => {
    const campaigns = [
      campaign(1, { status: 'draft', channel: 'email' }),
      campaign(2, { status: 'scheduled', channel: 'email', scheduled_at: '2026-12-24T12:00:00.000Z' }),
      campaign(3, { status: 'sent', channel: 'sms', name: 'Flash, sale', content: 'Today only!\nCome in.' }),
      campaign(4, { status: 'cancelled', channel: 'push' }),
      campaign(5, { status: 'deleted', channel: 'popup' }),
    ];
    const csv = buildCampaignAnalyticsCsv(campaigns, new Date('2026-12-06T09:30:00.000Z'));
    const lines = csv.split('\r\n');

    expect(lines.slice(0, 5)).toEqual([
      'Marketing Campaign Analytics',
      'Generated At,2026-12-06T09:30:00.000Z',
      'Merchant ID,7',
      'Total Campaigns,4',
      'Active Campaigns,3',
    ]);
    expect(lines).toContain('Status,Campaigns,Share');
    expect(lines).toContain('DRAFT,1,25.0%');
    expect(lines).toContain('SCHEDULED,1,25.0%');
    expect(lines).toContain('SENT,1,25.0%');
    expect(lines).toContain('CANCELLED,1,25.0%');
    expect(lines).toContain('Channel,Campaigns,Share,DRAFT,SCHEDULED,SENT,CANCELLED');
    expect(lines).toContain('EMAIL,2,50.0%,1,1,0,0');
    expect(lines).toContain('SMS,1,25.0%,0,0,1,0');
    expect(lines).toContain('PUSH,1,25.0%,0,0,0,1');
    expect(lines).toContain('INAPP,0,0.0%,0,0,0,0');
    expect(lines).toContain('POPUP,0,0.0%,0,0,0,0');
    expect(lines).toContain(
      'ID,Merchant ID,Name,Channel,Status,Scheduled At,Created At,Updated At,Content Length,Content',
    );
    expect(lines).toContain(
      '2,7,Campaign 2,EMAIL,SCHEDULED,2026-12-24T12:00:00.000Z,2026-11-20T12:00:00.000Z,2026-11-21T12:00:00.000Z,4,Copy',
    );
    expect(csv).toContain(
      '3,7,"Flash, sale",SMS,SENT,,2026-11-20T12:00:00.000Z,2026-11-21T12:00:00.000Z,20,"Today only!\nCome in."',
    );
    // La campaña eliminada no se exporta.
    expect(csv).not.toMatch(/^5,7,/m);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('exports an empty merchant without dividing by zero', () => {
    const csv = buildCampaignAnalyticsCsv([], new Date('2026-12-06T09:30:00.000Z'));
    expect(csv).toContain('Total Campaigns,0');
    expect(csv).toContain('DRAFT,0,0.0%');
  });

  it('names the file after the local date', () => {
    expect(campaignAnalyticsFileName(new Date(2026, 11, 6, 9, 30))).toBe('marketing-campaign-analytics-2026-12-06.csv');
  });

  it('downloads the CSV as a UTF-8 (with BOM) text/csv blob', async () => {
    const blobs: Blob[] = [];
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:mock';
    });
    URL.revokeObjectURL = vi.fn();
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    try {
      downloadCsvFile('a,b\r\n', 'report.csv');
      expect(downloads).toEqual(['report.csv']);
      expect(blobs[0].type).toBe('text/csv;charset=utf-8');
      const bytes = new Uint8Array(await blobs[0].arrayBuffer());
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(document.querySelector('a[download]')).toBeNull();
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    }
  });
});

import { describe, expect, it } from 'vitest';
import { deliveryPhases, formatAudienceTimestamp } from './marketing-campaign-audience-format';
import { audienceRow } from './marketing-campaign-audience-fixtures';

const states = (row: Parameters<typeof deliveryPhases>[0]) =>
  Object.fromEntries(deliveryPhases(row).map((info) => [info.phase.key, info.state]));

describe('Historia 14 — delivery phase indicators', () => {
  it('a PENDING row (e.g. re-queued by RETRY FAILED DISPATCHES) shows no reached phase despite a stale sent_at', () => {
    const phases = deliveryPhases(audienceRow({ status: 'pending', sent_at: '2026-12-01T10:00:00.000Z' }));
    expect(phases.map((p) => p.state)).toEqual(['pending', 'pending', 'pending', 'pending']);
    expect(phases.every((p) => p.at === null)).toBe(true);
  });

  it('marks every phase with its timestamp for a clicked message', () => {
    const phases = deliveryPhases(
      audienceRow({
        status: 'clicked',
        sent_at: '2026-12-01T10:00:00.000Z',
        delivered_at: '2026-12-01T10:01:00.000Z',
        opened_at: '2026-12-01T10:05:00.000Z',
        clicked_at: '2026-12-01T10:10:00.000Z',
      }),
    );
    expect(phases.map((p) => [p.phase.key, p.state, p.at])).toEqual([
      ['sent', 'reached', '2026-12-01T10:00:00.000Z'],
      ['delivered', 'reached', '2026-12-01T10:01:00.000Z'],
      ['opened', 'reached', '2026-12-01T10:05:00.000Z'],
      ['clicked', 'reached', '2026-12-01T10:10:00.000Z'],
    ]);
  });

  it('leaves the next phases pending while the message moves through the funnel', () => {
    expect(states(audienceRow({ status: 'pending' }))).toEqual({
      sent: 'pending',
      delivered: 'pending',
      opened: 'pending',
      clicked: 'pending',
    });
    expect(states(audienceRow({ status: 'sent', sent_at: '2026-12-01T10:00:00.000Z' }))).toEqual({
      sent: 'reached',
      delivered: 'pending',
      opened: 'pending',
      clicked: 'pending',
    });
  });

  it('counts a phase as reached when the status already passed it, even without a timestamp', () => {
    const phases = deliveryPhases(audienceRow({ status: 'opened' }));
    expect(phases.map((p) => p.state)).toEqual(['reached', 'reached', 'reached', 'pending']);
    expect(phases[0].at).toBeNull();
  });

  it('marks the phase where a FAILED dispatch stopped', () => {
    expect(states(audienceRow({ status: 'failed', sent_at: '2026-12-01T10:00:00.000Z' }))).toEqual({
      sent: 'reached',
      delivered: 'failed',
      opened: 'pending',
      clicked: 'pending',
    });
    expect(states(audienceRow({ status: 'failed' }))).toEqual({
      sent: 'failed',
      delivered: 'pending',
      opened: 'pending',
      clicked: 'pending',
    });
  });

  it('formats timestamps and shows a dash when missing', () => {
    expect(formatAudienceTimestamp(null)).toBe('—');
    expect(formatAudienceTimestamp('not a date')).toBe('not a date');
    expect(formatAudienceTimestamp('2026-12-01T10:00:00.000Z')).toMatch(/Dec 0?1, 2026/);
  });
});

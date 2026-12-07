import { describe, expect, it } from 'vitest';
import { contentExcerpt, statusChangeBlockReason } from './marketing-campaigns-format';

describe('marketing-campaigns-format — extracto y estados del grid (Historia 4)', () => {
  it('keeps short content as is (on one line) and flags nothing', () => {
    expect(contentExcerpt('Flash sale today')).toEqual({ text: 'Flash sale today', truncated: false });
    expect(contentExcerpt('Line one\n\nLine two')).toEqual({ text: 'Line one Line two', truncated: false });
  });

  it('truncates long content at a word boundary with an ellipsis', () => {
    const long = 'Celebrate the season with 25% off every main course this weekend only, see you soon';
    const excerpt = contentExcerpt(long, 60);
    expect(excerpt.truncated).toBe(true);
    expect(excerpt.text).toBe('Celebrate the season with 25% off every main course this…');
    expect(excerpt.text.length).toBeLessThanOrEqual(61);
  });

  it('cuts inside a very long word when there is no nearby space', () => {
    const excerpt = contentExcerpt('x'.repeat(80), 60);
    expect(excerpt).toEqual({ text: `${'x'.repeat(60)}…`, truncated: true });
  });

  it('allows the status transitions of the campaign lifecycle', () => {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    const future = '2026-12-24T12:00:00.000Z';
    const past = '2026-11-24T12:00:00.000Z';

    expect(statusChangeBlockReason({ status: 'draft', scheduled_at: future }, 'scheduled', now)).toBeNull();
    expect(statusChangeBlockReason({ status: 'draft', scheduled_at: null }, 'scheduled', now)).toBe(
      'Scheduling needs a send date.',
    );
    expect(statusChangeBlockReason({ status: 'draft', scheduled_at: past }, 'scheduled', now)).toBe(
      'The send date has already passed.',
    );
    expect(statusChangeBlockReason({ status: 'draft', scheduled_at: null }, 'sent', now)).toBeNull();
    expect(statusChangeBlockReason({ status: 'scheduled', scheduled_at: future }, 'draft', now)).toBeNull();
    expect(statusChangeBlockReason({ status: 'scheduled', scheduled_at: future }, 'cancelled', now)).toBeNull();
    expect(statusChangeBlockReason({ status: 'sent', scheduled_at: past }, 'draft', now)).toBe(
      'Sent campaigns are final.',
    );
    expect(statusChangeBlockReason({ status: 'cancelled', scheduled_at: null }, 'draft', now)).toBeNull();
    expect(statusChangeBlockReason({ status: 'cancelled', scheduled_at: future }, 'scheduled', now)).toBe(
      'Cancelled campaigns can only be reopened as draft.',
    );
    expect(statusChangeBlockReason({ status: 'draft', scheduled_at: null }, 'draft', now)).toBe('Current status.');
  });
});

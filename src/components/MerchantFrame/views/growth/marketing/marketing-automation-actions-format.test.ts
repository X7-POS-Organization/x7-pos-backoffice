import { describe, expect, it } from 'vitest';
import {
  actionTypeLabel,
  formatDelaySeconds,
  formatPayload,
  formatRawSeconds,
  sortAutomationActions,
  summarizePayload,
} from './marketing-automation-actions-format';
import { ACTIONS } from './marketing-automation-actions-fixtures';

describe('marketing-automation-actions-format (Historia 6)', () => {
  describe('Regla: formats delay_seconds into human-readable time intervals', () => {
    it.each([
      [3600, '1 hour'],
      [90, '1 min 30 s'],
      [0, 'Immediate'],
      [null, 'Immediate'],
      [undefined, 'Immediate'],
      [-5, 'Immediate'],
      [45, '45 s'],
      [60, '1 min'],
      [5400, '1 hour 30 min'],
      [7200, '2 hours'],
      [86400, '1 day'],
      [172800, '2 days'],
      [90061, '1 day 1 hour 1 min 1 s'],
    ])('%s seconds → "%s"', (seconds, expected) => {
      expect(formatDelaySeconds(seconds)).toBe(expected);
    });

    it('keeps the raw seconds readable', () => {
      expect(formatRawSeconds(3600)).toBe('3,600 s');
      expect(formatRawSeconds(0)).toBe('0 s');
      expect(formatRawSeconds(null)).toBe('not set');
    });
  });

  it('orders by sequence ascending, then automation id, then id', () => {
    const shuffled = [...ACTIONS].reverse();

    expect(sortAutomationActions(shuffled).map((action) => [action.sequence, action.automation_id, action.id])).toEqual([
      [1, 4, 11],
      [1, 7, 21],
      [1, 9, 31],
      [2, 4, 12],
      [2, 7, 22],
      [2, 9, 32],
      [3, 4, 13],
    ]);
  });

  it('labels every action type and humanizes unknown ones', () => {
    expect(actionTypeLabel('remove_from_segment')).toBe('Remove from segment');
    expect(actionTypeLabel('send_sms')).toBe('Send SMS');
    expect(actionTypeLabel('custom_step')).toBe('Custom step');
  });

  it('pretty-prints and summarizes the JSON payload (raw text if it is not JSON)', () => {
    expect(formatPayload('{"template_id":1,"subject":"Welcome!"}')).toBe('{\n  "template_id": 1,\n  "subject": "Welcome!"\n}');
    expect(formatPayload('not json')).toBe('not json');
    expect(formatPayload(null)).toBeNull();
    expect(summarizePayload('{"template_id":1,"subject":"Welcome!"}')).toBe('template_id: 1 · subject: Welcome!');
    expect(summarizePayload('{"a":"' + 'x'.repeat(80) + '"}')).toHaveLength(48);
  });
});

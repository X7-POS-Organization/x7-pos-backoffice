import { describe, expect, it } from 'vitest';
import { computeAutomationActionMetrics, formatSequenceDepth } from './marketing-automation-actions-metrics';
import { ACTIONS } from './marketing-automation-actions-fixtures';
import type { MarketingAutomationAction } from './marketing-automation-actions-types';

const action = (overrides: Partial<MarketingAutomationAction>): MarketingAutomationAction => ({
  id: 1,
  automation_id: 1,
  automation_name: null,
  sequence: 1,
  action_type: 'send_email',
  target_id: null,
  payload: null,
  delay_seconds: null,
  status: 'active',
  created_at: null,
  ...overrides,
});

describe('computeAutomationActionMetrics (Historia 8)', () => {
  it('counts every action and each action_type, listing the 10 enum types in order (zeros included)', () => {
    const metrics = computeAutomationActionMetrics(ACTIONS);

    expect(metrics.totalActions).toBe(7);
    expect(metrics.byType.map((entry) => entry.type)).toEqual([
      'send_email',
      'send_sms',
      'send_push',
      'assign_coupon',
      'remove_coupon',
      'add_to_segment',
      'remove_from_segment',
      'add_loyalty_points',
      'notify_manager',
      'webhook',
    ]);
    expect(Object.fromEntries(metrics.byType.map((entry) => [entry.type, entry.count]))).toEqual({
      send_email: 2,
      send_sms: 1,
      send_push: 1,
      assign_coupon: 1,
      remove_coupon: 0,
      add_to_segment: 1,
      remove_from_segment: 0,
      add_loyalty_points: 0,
      notify_manager: 0,
      webhook: 1,
    });
    expect(metrics.typesInUse).toBe(6);
    expect(metrics.topType).toEqual({ type: 'send_email', count: 2 });
  });

  it('averages the highest sequence of each automation: (3 + 2 + 2) / 3', () => {
    const metrics = computeAutomationActionMetrics(ACTIONS);

    expect(metrics.automationCount).toBe(3);
    expect(metrics.averageSequenceDepth).toBeCloseTo(7 / 3, 10);
    expect(formatSequenceDepth(metrics.averageSequenceDepth)).toBe('2.3');
    expect(metrics.deepest).toEqual({ automationId: 4, automationName: 'Welcome Journey', depth: 3 });
  });

  it('uses the highest sequence (not the number of rows) when steps have gaps or repeat', () => {
    const metrics = computeAutomationActionMetrics([
      action({ id: 1, automation_id: 1, sequence: 1 }),
      action({ id: 2, automation_id: 1, sequence: 5 }),
      action({ id: 3, automation_id: 2, sequence: 1 }),
      action({ id: 4, automation_id: 2, sequence: 1 }),
    ]);

    expect(metrics.averageSequenceDepth).toBe(3);
    expect(metrics.deepest?.depth).toBe(5);
  });

  it('ignores logically deleted actions', () => {
    const metrics = computeAutomationActionMetrics([
      ...ACTIONS,
      action({ id: 99, automation_id: 4, sequence: 8, action_type: 'notify_manager', status: 'deleted' }),
    ]);

    expect(metrics.totalActions).toBe(7);
    expect(metrics.byType.find((entry) => entry.type === 'notify_manager')?.count).toBe(0);
    expect(metrics.deepest?.depth).toBe(3);
  });

  it('splits delayed (delay_seconds > 0) and immediate (0 or null) actions', () => {
    const metrics = computeAutomationActionMetrics(ACTIONS);

    expect(metrics.delayedActions).toBe(4);
    expect(metrics.immediateActions).toBe(3);
  });

  it('breaks ties on the deepest workflow by the lowest automation id', () => {
    const metrics = computeAutomationActionMetrics([
      action({ id: 1, automation_id: 8, sequence: 2 }),
      action({ id: 2, automation_id: 3, sequence: 2 }),
    ]);

    expect(metrics.deepest?.automationId).toBe(3);
  });

  it('returns zeros without actions', () => {
    const metrics = computeAutomationActionMetrics([]);

    expect(metrics).toMatchObject({
      totalActions: 0,
      automationCount: 0,
      averageSequenceDepth: 0,
      deepest: null,
      typesInUse: 0,
      topType: null,
    });
    expect(formatSequenceDepth(0)).toBe('0.0');
  });
});

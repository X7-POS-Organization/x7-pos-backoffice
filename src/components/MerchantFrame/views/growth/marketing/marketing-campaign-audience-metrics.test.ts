import { describe, expect, it } from 'vitest';
import {
  computeAudienceMetrics,
  filterAudienceRows,
  formatRate,
  hasAudienceFilters,
  percentage,
} from './marketing-campaign-audience-metrics';
import { audienceRow, rowsWithStatus } from './marketing-campaign-audience-fixtures';

/** 20 filas: 4 pending, 3 sent, 5 delivered, 3 opened, 2 clicked, 3 failed. */
const mixed = [
  ...rowsWithStatus('pending', 4, 100),
  ...rowsWithStatus('sent', 3, 200),
  ...rowsWithStatus('delivered', 5, 300),
  ...rowsWithStatus('opened', 3, 400),
  ...rowsWithStatus('clicked', 2, 500),
  ...rowsWithStatus('failed', 3, 600),
];

describe('Historia 13 — engagement metrics', () => {
  it('counts the audience and every tracking state', () => {
    const metrics = computeAudienceMetrics(mixed);
    expect(metrics.total).toBe(20);
    expect(metrics.counts).toEqual({ pending: 4, sent: 3, delivered: 5, opened: 3, clicked: 2, failed: 3 });
  });

  it('computes delivery success, open rate and CTR with the documented formulas', () => {
    const metrics = computeAudienceMetrics(mixed);
    // attempted = todo lo que salió de PENDING (incluidos los fallos) = 3 + 5 + 3 + 2 + 3
    expect(metrics.attempted).toBe(16);
    // delivered = entregado o más allá = 5 + 3 + 2
    expect(metrics.delivered).toBe(10);
    // opened = abierto o clicado = 3 + 2
    expect(metrics.opened).toBe(5);
    expect(metrics.clicked).toBe(2);
    expect(metrics.deliverySuccessRate).toBeCloseTo(62.5); // 10 / 16
    expect(metrics.openRate).toBeCloseTo(50); // 5 / 10
    expect(metrics.clickThroughRate).toBeCloseTo(20); // 2 / 10
  });

  it('returns null rates instead of dividing by zero (empty audience)', () => {
    const metrics = computeAudienceMetrics([]);
    expect(metrics.total).toBe(0);
    expect(metrics.deliverySuccessRate).toBeNull();
    expect(metrics.openRate).toBeNull();
    expect(metrics.clickThroughRate).toBeNull();
  });

  it('has no delivery rate while everything is still pending', () => {
    const metrics = computeAudienceMetrics(rowsWithStatus('pending', 5, 1));
    expect(metrics.total).toBe(5);
    expect(metrics.attempted).toBe(0);
    expect(metrics.deliverySuccessRate).toBeNull();
  });

  it('reports 0% delivery when every dispatch failed, and no open rate / CTR (nothing delivered)', () => {
    const metrics = computeAudienceMetrics(rowsWithStatus('failed', 4, 1));
    expect(metrics.deliverySuccessRate).toBe(0);
    expect(metrics.openRate).toBeNull();
    expect(metrics.clickThroughRate).toBeNull();
  });

  it('treats a click as an open and a delivery (100% everywhere)', () => {
    const metrics = computeAudienceMetrics(rowsWithStatus('clicked', 3, 1));
    expect(metrics.deliverySuccessRate).toBe(100);
    expect(metrics.openRate).toBe(100);
    expect(metrics.clickThroughRate).toBe(100);
  });

  it('ignores logically deleted rows', () => {
    const metrics = computeAudienceMetrics([...rowsWithStatus('deleted', 2, 1), ...rowsWithStatus('sent', 1, 10)]);
    expect(metrics.total).toBe(1);
    expect(metrics.attempted).toBe(1);
  });

  it('formats rates with at most one decimal and a dash when there is no base', () => {
    expect(formatRate(62.5)).toBe('62.5%');
    expect(formatRate(200 / 3)).toBe('66.7%');
    expect(formatRate(100)).toBe('100%');
    expect(formatRate(0)).toBe('0%');
    expect(formatRate(null)).toBe('—');
    expect(percentage(1, 0)).toBeNull();
  });
});

describe('Historia 13 — search filtering by customer ID or status', () => {
  const rows = [
    audienceRow({ id: 1, customer_id: 42, status: 'failed' }),
    audienceRow({ id: 2, customer_id: 142, status: 'delivered' }),
    audienceRow({ id: 3, customer_id: 42, status: 'opened' }),
    audienceRow({ id: 4, customer_id: 7, status: 'sent' }),
  ];
  const ids = (list: { id: number }[]) => list.map((row) => row.id);

  it('matches the exact customer ID (also with a leading #)', () => {
    expect(ids(filterAudienceRows(rows, { search: '42', status: '' }))).toEqual([1, 3]);
    expect(ids(filterAudienceRows(rows, { search: ' #142 ', status: '' }))).toEqual([2]);
    expect(filterAudienceRows(rows, { search: '4', status: '' })).toEqual([]);
  });

  it('matches statuses by prefix, case-insensitively', () => {
    expect(ids(filterAudienceRows(rows, { search: 'FAIL', status: '' }))).toEqual([1]);
    expect(ids(filterAudienceRows(rows, { search: 'deliv', status: '' }))).toEqual([2]);
  });

  it('combines the search with the tracking state chosen in the header', () => {
    expect(ids(filterAudienceRows(rows, { search: '42', status: 'opened' }))).toEqual([3]);
    expect(ids(filterAudienceRows(rows, { search: '', status: 'sent' }))).toEqual([4]);
    expect(filterAudienceRows(rows, { search: '', status: '' })).toHaveLength(4);
  });

  it('knows when a filter is active', () => {
    expect(hasAudienceFilters({ search: '  ', status: '' })).toBe(false);
    expect(hasAudienceFilters({ search: '42', status: '' })).toBe(true);
    expect(hasAudienceFilters({ search: '', status: 'failed' })).toBe(true);
  });
});

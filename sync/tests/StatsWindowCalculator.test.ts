import { describe, expect, it } from 'vitest';
import { StatsWindowCalculator } from '../src/services/StatsWindowCalculator.js';

describe('StatsWindowCalculator', () => {
  it('covers the current Jalali month and the next two months', () => {
    const window = StatsWindowCalculator.forMonths(new Date('2026-12-10T00:00:00Z'), 3);

    // Tehran date is 2026-12-10 (Azar 19, 1405).
    expect(window.jalali).toEqual({ jy: 1405, jm: 9 });
    // Azar 1, 1405 .. Bahman 30, 1405
    expect(window.start).toBe('2026-11-22');
    expect(window.end).toBe('2027-02-19');
  });

  it('rolls over to the next Jalali month at Tehran midnight, not UTC', () => {
    const beforeMidnight = StatsWindowCalculator.forMonths(new Date('2026-12-21T20:00:00Z'), 3);
    const afterMidnight = StatsWindowCalculator.forMonths(new Date('2026-12-21T21:00:00Z'), 3);

    // 20:00Z is 23:30 in Tehran (still Azar 30); 21:00Z is 00:30 next day.
    expect(beforeMidnight.jalali).toEqual({ jy: 1405, jm: 9 });
    expect(afterMidnight.jalali).toEqual({ jy: 1405, jm: 10 });
    expect(afterMidnight.start).toBe('2026-12-22');
    expect(afterMidnight.end).toBe('2027-03-20');
  });

  it('supports a single month window', () => {
    const window = StatsWindowCalculator.forMonths(new Date('2026-12-10T00:00:00Z'), 1);

    expect(window.start).toBe('2026-11-22');
    expect(window.end).toBe('2026-12-21');
  });

  it('adds months across a year boundary', () => {
    expect(StatsWindowCalculator.addMonths(1405, 12, 1)).toEqual({ jy: 1406, jm: 1 });
    expect(StatsWindowCalculator.addMonths(1405, 11, 3)).toEqual({ jy: 1406, jm: 2 });
  });
});

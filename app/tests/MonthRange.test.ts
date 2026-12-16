import { describe, expect, it } from 'vitest';
import {
  jalaliMonthKey,
  jalaliMonthsBetween,
  parseJalaliMonthKey,
  shiftJalaliMonth,
  toJalaliMonth
} from '../src/services/MonthRange.js';

describe('MonthRange', () => {
  it('formats and parses month keys', () => {
    expect(jalaliMonthKey(1405, 10)).toBe('1405-10');
    expect(jalaliMonthKey(1405, 1)).toBe('1405-01');
    expect(parseJalaliMonthKey('1405-10')).toEqual({ year: 1405, month: 10 });
    expect(parseJalaliMonthKey('1405-9')).toEqual({ year: 1405, month: 9 });
  });

  it('rejects malformed or out-of-range months', () => {
    expect(parseJalaliMonthKey('')).toBeNull();
    expect(parseJalaliMonthKey('1405')).toBeNull();
    expect(parseJalaliMonthKey('1405-13')).toBeNull();
    expect(parseJalaliMonthKey('1405-00')).toBeNull();
    expect(parseJalaliMonthKey('abcd-ef')).toBeNull();
  });

  it('shifts months across year boundaries', () => {
    expect(shiftJalaliMonth(1405, 12, 1)).toEqual({ year: 1406, month: 1 });
    expect(shiftJalaliMonth(1405, 1, -1)).toEqual({ year: 1404, month: 12 });
    expect(shiftJalaliMonth(1405, 6, 0)).toEqual({ year: 1405, month: 6 });
  });

  it('maps an ISO date to its Jalali month', () => {
    expect(toJalaliMonth('2025-12-14')).toEqual({ year: 1404, month: 9, key: '1404-09' });
    expect(toJalaliMonth('not-a-date')).toBeNull();
  });

  it('lists every month of the data window', () => {
    const months = jalaliMonthsBetween('2025-12-14', '2028-12-14');
    expect(months).toHaveLength(37);
    expect(months[0]).toEqual({ year: 1404, month: 9, key: '1404-09' });
    expect(months[months.length - 1]).toEqual({ year: 1407, month: 9, key: '1407-09' });

    // Consecutive keys without gaps.
    for (let index = 1; index < months.length; index++) {
      const previous = months[index - 1];
      expect(months[index]).toMatchObject(shiftJalaliMonth(previous.year, previous.month, 1));
    }
  });

  it('returns an empty list for unusable input', () => {
    expect(jalaliMonthsBetween('bad', '2028-12-14')).toEqual([]);
    expect(jalaliMonthsBetween('2025-12-14', '')).toEqual([]);
  });
});

import { toJalaali } from 'jalaali-js';

/**
 * Jalali month helpers for the crawlable monthly archive.
 *
 * The archive covers every month the data window touches, so both the
 * prerender script and the archive view agree on the same URL set.
 */

export interface JalaliMonth {
  year: number;
  month: number;
  /** URL segment, e.g. `1405-10`. */
  key: string;
}

export function jalaliMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function parseJalaliMonthKey(key: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(key.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;

  return { year, month };
}

/** Parses an ISO date (`YYYY-MM-DD`) as a local calendar day, like JalaliDateService. */
export function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toJalaliMonth(iso: string): JalaliMonth | null {
  const date = parseIsoDate(iso);
  if (!date) return null;
  const { jy, jm } = toJalaali(date);
  return { year: jy, month: jm, key: jalaliMonthKey(jy, jm) };
}

export function shiftJalaliMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zeroBased / 12), month: (zeroBased % 12 + 12) % 12 + 1 };
}

/**
 * Every Jalali month from `startIso` to `endIso`, inclusive. Invalid input
 * returns an empty list instead of a partial range.
 */
export function jalaliMonthsBetween(startIso: string, endIso: string): JalaliMonth[] {
  const start = toJalaliMonth(startIso);
  const end = toJalaliMonth(endIso);
  if (!start || !end) return [];

  const months: JalaliMonth[] = [];
  let current = { year: start.year, month: start.month };

  // Hard stop: 400 months covers the data window many times over and makes an
  // accidental reversed range harmless.
  for (let guard = 0; guard < 400; guard++) {
    months.push({ ...current, key: jalaliMonthKey(current.year, current.month) });
    if (current.year === end.year && current.month === end.month) break;
    current = shiftJalaliMonth(current.year, current.month, 1);
  }

  return months;
}

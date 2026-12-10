import { jalaaliMonthLength, toGregorian, toJalaali } from 'jalaali-js';

export interface StatsWindow {
  /** Inclusive Gregorian start (YYYY-MM-DD). */
  start: string;
  /** Inclusive Gregorian end (YYYY-MM-DD). */
  end: string;
  /** Jalali year/month the window starts with, for logging. */
  jalali: { jy: number; jm: number };
}

/**
 * Builds the Gregorian date range that covers the current Jalali month and the
 * following `months - 1` Jalali months.
 *
 * The calendar in the app is Jalali, so "current month + 2" must be computed on
 * the Jalali calendar and in Tehran's time zone. Using the CI runner's UTC date
 * would shift the window at the end of a month.
 */
export class StatsWindowCalculator {
  public static forMonths(now: Date, months = 3, timeZone = 'Asia/Tehran'): StatsWindow {
    if (months < 1) throw new Error('months must be at least 1');

    const local = this.getLocalDateParts(now, timeZone);
    const { jy, jm } = toJalaali(local.year, local.month, local.day);

    const last = this.addMonths(jy, jm, months - 1);
    const end = toGregorian(last.jy, last.jm, jalaaliMonthLength(last.jy, last.jm));
    const start = toGregorian(jy, jm, 1);

    return {
      start: this.format(start),
      end: this.format(end),
      jalali: { jy, jm }
    };
  }

  /** Returns the Jalali month key plus the Gregorian months it overlaps. */
  public static addMonths(jy: number, jm: number, delta: number): { jy: number; jm: number } {
    const total = jy * 12 + (jm - 1) + delta;
    return { jy: Math.floor(total / 12), jm: (total % 12) + 1 };
  }

  private static getLocalDateParts(now: Date, timeZone: string): { year: number; month: number; day: number } {
    // Read the parts explicitly instead of parsing a locale-formatted string:
    // some ICU builds do not render `en-CA` as YYYY-MM-DD.
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now);

    const value = (type: 'year' | 'month' | 'day'): number => {
      const part = parts.find((p) => p.type === type);
      return part ? parseInt(part.value, 10) : NaN;
    };

    const year = value('year');
    const month = value('month');
    const day = value('day');
    if (![year, month, day].every(Number.isFinite)) {
      throw new Error(`Could not resolve the local date for time zone ${timeZone}`);
    }

    return { year, month, day };
  }

  private static format(date: { gy: number; gm: number; gd: number }): string {
    return `${date.gy}-${String(date.gm).padStart(2, '0')}-${String(date.gd).padStart(2, '0')}`;
  }
}

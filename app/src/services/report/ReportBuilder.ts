import { Dimension } from './dimensions.js';
import { Bucket, WatchedTitle } from './types.js';

export type Filters = Record<string, string>;

export class ReportBuilder {
  public static filter(titles: WatchedTitle[], dimensions: Dimension[], filters: Filters): WatchedTitle[] {
    const active = dimensions.filter((d) => d.key in filters);
    return titles.filter((t) => active.every((d) => d.values(t).includes(filters[d.key])));
  }

  public static count(titles: WatchedTitle[], dimension: Dimension, limit = 10): Bucket[] {
    const counts = new Map<string, number>();
    for (const title of titles) {
      for (const value of dimension.values(title)) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  public static average(values: (number | null | undefined)[]): number | null {
    const valid = values.filter((v): v is number => typeof v === 'number' && v > 0);
    return valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null;
  }

  public static movieMinutes(titles: WatchedTitle[]): number {
    return titles.reduce((sum, t) => sum + (t.type === 'movie' ? t.detail?.runtime ?? 0 : 0), 0);
  }
}

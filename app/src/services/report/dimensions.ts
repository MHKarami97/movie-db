import { TitleDetail } from '../../types/index.js';
import { WatchedTitle } from './types.js';

export interface Dimension {
  key: string;
  label: string;
  chart: 'bar' | 'donut';
  values: (title: WatchedTitle) => string[];
}

const fromDetail =
  (pick: (d: TitleDetail) => (string | undefined | null)[]) =>
  (t: WatchedTitle): string[] =>
    t.detail ? [...new Set(pick(t.detail).filter((v): v is string => Boolean(v)))] : [];

const releaseLabels: Record<string, string> = {
  premiere: 'نمایش اول',
  theatrical: 'سینما',
  theatricalLimited: 'سینمای محدود',
  digital: 'آنلاین',
  physical: 'دیسک',
  tv: 'تلویزیون'
};

function durationRange(minutes: number): string {
  if (minutes < 90) return 'کمتر از ۹۰ دقیقه';
  if (minutes < 120) return '۹۰ تا ۱۱۹ دقیقه';
  if (minutes < 150) return '۱۲۰ تا ۱۴۹ دقیقه';
  return '۱۵۰ دقیقه و بیشتر';
}

/** Adding a new chart only needs a new entry here. */
export const DIMENSIONS: Dimension[] = [
  { key: 'type', label: 'نوع', chart: 'donut', values: (t) => [t.type === 'movie' ? 'فیلم' : 'سریال'] },
  { key: 'myRating', label: 'امتیاز من', chart: 'donut', values: (t) => [t.rating ? `${t.rating} ستاره` : 'بدون امتیاز'] },
  { key: 'genre', label: 'ژانر', chart: 'bar', values: fromDetail((d) => d.genres.map((g) => g.name)) },
  {
    key: 'duration',
    label: 'مدت فیلم',
    chart: 'donut',
    values: (t) => (t.type === 'movie' && t.detail?.runtime ? [durationRange(t.detail.runtime)] : [])
  },
  {
    key: 'decade',
    label: 'دهه انتشار',
    chart: 'bar',
    values: fromDetail((d) => {
      const year = Number((d.theatricalDate ?? d.digitalDate ?? '').slice(0, 4));
      return year ? [`${Math.floor(year / 10) * 10}`] : [];
    })
  },
  { key: 'country', label: 'کشور', chart: 'bar', values: fromDetail((d) => d.countries.map((c) => c.name)) },
  { key: 'language', label: 'زبان', chart: 'donut', values: fromDetail((d) => d.languages.map((l) => l.name)) },
  { key: 'director', label: 'کارگردان', chart: 'bar', values: fromDetail((d) => (d.extra?.directors.length ? d.extra.directors : d.omdb?.director?.split(', ')) ?? []) },
  { key: 'writer', label: 'نویسنده', chart: 'bar', values: fromDetail((d) => (d.extra?.writers.length ? d.extra.writers : d.omdb?.writers) ?? []) },
  { key: 'cast', label: 'بازیگر', chart: 'bar', values: fromDetail((d) => d.cast.slice(0, 10).map((c) => c.name)) },
  { key: 'company', label: 'شرکت سازنده', chart: 'bar', values: fromDetail((d) => d.companies.map((c) => c.name)) },
  { key: 'keyword', label: 'کلیدواژه', chart: 'bar', values: fromDetail((d) => d.keywords) },
  {
    key: 'provider',
    label: 'سرویس پخش',
    chart: 'bar',
    values: fromDetail((d) =>
      Object.values(d.watchProviders).flatMap((p) =>
        [...p.flatrate, ...p.rent, ...p.buy, ...p.free, ...p.ads].map((x) => x.name)
      )
    )
  },
  {
    key: 'release',
    label: 'نوع انتشار',
    chart: 'bar',
    values: fromDetail((d) =>
      Object.values(d.releaseDates).flatMap((r) => Object.keys(r).map((k) => releaseLabels[k]))
    )
  },
  { key: 'rated', label: 'رده سنی', chart: 'donut', values: fromDetail((d) => [d.extra?.certification ?? d.omdb?.rated]) },
  { key: 'network', label: 'شبکه پخش', chart: 'bar', values: fromDetail((d) => d.extra?.networks ?? []) },
  { key: 'collection', label: 'مجموعه فیلم', chart: 'bar', values: fromDetail((d) => [d.extra?.collection]) },
  { key: 'status', label: 'وضعیت', chart: 'donut', values: fromDetail((d) => [d.status]) },
  { key: 'list', label: 'لیست‌های من', chart: 'bar', values: (t) => (t.favorite ? ['علاقه‌مندی‌ها', ...t.lists] : t.lists) }
];

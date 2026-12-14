import { TitleDetail } from '../types/index.js';
import { PersianUtils } from './PersianUtils.js';

export interface Fact {
  label: string;
  value: string;
}

/** TMDB is preferred; OMDb fills the gaps. Both stay stored. */
export class TitleFacts {
  public static overview(t: TitleDetail): string {
    return t.overview || t.omdb?.plot || '';
  }

  public static cast(t: TitleDetail): string[] {
    return t.cast.length ? [] : t.omdb?.actors ?? [];
  }

  public static build(t: TitleDetail): Fact[] {
    const x = t.extra;
    const o = t.omdb;
    const join = (list?: string[]) => (list?.length ? list.join('، ') : undefined);
    const money = (v?: number) => (v ? `$${v.toLocaleString('en-US')}` : undefined);
    const fa = (v?: number | string) => (v ? PersianUtils.toPersianDigits(v) : undefined);
    const runtime = t.runtime || o?.runtimeMinutes;
    const gaps = Object.entries(t.regionGaps)
      .filter(([, g]) => g.gapDays !== null)
      .map(([region, g]) => `${region}: ${fa(String(g.gapDays))} روز`);

    const rows: [string, string | undefined][] = [
      ['ژانر', join(t.genres.map((g) => g.name)) ?? join(o?.genres)],
      ['مدت', runtime ? `${fa(runtime)} دقیقه` : undefined],
      ['تاریخ انتشار', t.theatricalDate ?? t.digitalDate ?? o?.released],
      ['سال', o?.year],
      ['رده سنی', x?.certification ?? o?.rated],
      ['کارگردان', join(x?.directors) ?? o?.director],
      ['نویسندگان', join(x?.writers) ?? join(o?.writers)],
      ['سازندگان', join(x?.creators)],
      ['کشور', join(t.countries.map((c) => c.name)) ?? o?.country],
      ['زبان', join(t.languages.map((l) => l.name)) ?? o?.language],
      ['استودیو', join(t.companies.map((c) => c.name)) ?? o?.production],
      ['شبکه پخش', join(x?.networks)],
      ['مجموعه', x?.collection],
      ['بودجه', money(x?.budget)],
      ['فروش', money(x?.revenue) ?? o?.boxOffice],
      ['تعداد فصل', fa(x?.seasonsCount ?? o?.totalSeasons)],
      ['تعداد قسمت', fa(x?.episodesCount)],
      ['آخرین پخش', x?.lastAirDate],
      ['انتشار دیسک (OMDb)', o?.dvd],
      ['فاصله اکران تا آنلاین', join(gaps)]
    ];

    return rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
  }

  public static links(t: TitleDetail): Fact[] {
    const ids = t.externalIds;
    const rows: [string, string | undefined, string][] = [
      ['وب‌سایت رسمی', t.extra?.homepage || t.omdb?.website, ''],
      ['IMDb', ids.imdbId, 'https://www.imdb.com/title/'],
      ['Wikidata', ids.wikidataId, 'https://www.wikidata.org/wiki/'],
      ['Instagram', ids.instagramId, 'https://www.instagram.com/'],
      ['X', ids.twitterId, 'https://x.com/'],
      ['Facebook', ids.facebookId, 'https://www.facebook.com/']
    ];
    return rows.flatMap(([label, id, prefix]) =>
      id && /^https?:\/\//.test(prefix + id) ? [{ label, value: prefix + id }] : []
    );
  }
}

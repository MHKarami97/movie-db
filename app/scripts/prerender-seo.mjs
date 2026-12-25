#!/usr/bin/env node
/**
 * Static SEO output for the GitHub Pages deployment.
 *
 * The app is a client-side SPA, so every deep URL used to answer with the
 * 404.html fallback. This step runs after `vite build` and after the data branch
 * has been copied into `dist/data`, then writes one real HTML file per public
 * URL (title, description, canonical, Open Graph, JSON-LD and a text fallback
 * that Vue replaces on mount) plus sitemap.xml.
 *
 * It reads only files that already exist in the build output: no network, no
 * TMDB calls. Missing data degrades to the static pages instead of failing.
 *
 * Environment:
 *   DIST_DIR      build output (default: <app>/dist)
 *   DATA_DIR      data branch copy (default: <DIST_DIR>/data)
 *   SITE_URL      absolute site origin (default: CNAME in dist)
 *   BASE_PATH     deployment base path (default: VITE_BASE or '/')
 *   WORKER_URL    image proxy origin (default: VITE_WORKER_URL)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toJalaali } from 'jalaali-js';
import { schemaDateTime } from './schema-datetime.mjs';

const APP_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = path.resolve(process.env.DIST_DIR || path.join(APP_DIR, 'dist'));
const DATA = path.resolve(process.env.DATA_DIR || path.join(DIST, 'data'));
const BASE = normalizeBase(process.env.BASE_PATH ?? process.env.VITE_BASE ?? '/');
const WORKER = (process.env.WORKER_URL || process.env.VITE_WORKER_URL || '').replace(/\/+$/, '');

const SITE_NAME = 'تقویم سینما و سریال';
const MONTH_NAMES = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const VIDEO_TYPE_LABELS = {
  Trailer: 'تریلر',
  Teaser: 'تیزر',
  Clip: 'کلیپ',
  Featurette: 'پشت صحنه',
  'Behind the Scenes': 'پشت صحنه',
  Bloopers: 'نماهای خراب‌شده',
  'Opening Credits': 'تیتراژ ابتدایی',
  Recap: 'خلاصه'
};
const STATUS_LABELS = {
  Released: 'منتشرشده',
  'Returning Series': 'در حال پخش',
  'In Production': 'در حال تولید',
  'Post Production': 'پس از تولید',
  Planned: 'برنامه‌ریزی‌شده',
  Rumored: 'شایعه',
  Canceled: 'لغوشده',
  Cancelled: 'لغوشده',
  Ended: 'پایان‌یافته'
};

const FALLBACK_STYLE =
  'max-width:56rem;margin:0 auto;padding:1.5rem 1rem 3rem;font-family:Vazirmatn,VazirMatn,system-ui,-apple-system,"Segoe UI",sans-serif;color:#e2e8f0;line-height:2';
const LINK_STYLE = 'color:#fbbf24;text-decoration:none';
const MUTED_STYLE = 'color:#94a3b8';

/* ---------------------------------------------------------------- utilities */

function normalizeBase(value) {
  const trimmed = String(value || '/').trim();
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function readCname() {
  for (const candidate of [path.join(DIST, 'CNAME'), path.join(APP_DIR, 'public', 'CNAME')]) {
    try {
      const value = fs.readFileSync(candidate, 'utf8').trim();
      if (value) return value;
    } catch {
      /* try the next candidate */
    }
  }
  return '';
}

const SITE = (process.env.SITE_URL || (readCname() ? `https://${readCname()}` : '')).replace(/\/+$/, '');
const DEFAULT_IMAGE = siteUrl('/icons/icon-512.png');

function siteUrl(pagePath) {
  const clean = `/${String(pagePath).replace(/^\/+/, '')}`;
  return `${SITE}${BASE.replace(/\/$/, '')}${clean === '/' ? '/' : clean}`;
}

function href(pagePath) {
  return `${BASE}${String(pagePath).replace(/^\/+/, '')}`;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fa(value) {
  return String(value ?? '').replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

function trimText(text, max = 155) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function parseIsoDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function jalaliOf(iso) {
  const date = parseIsoDate(iso);
  if (!date) return null;
  const { jy, jm, jd } = toJalaali(date);
  return { jy, jm, jd, key: monthKey(jy, jm) };
}

function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function shiftMonth(year, month, delta) {
  const zeroBased = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zeroBased / 12), month: ((zeroBased % 12) + 12) % 12 + 1 };
}

function formatJalaliDate(iso) {
  const jalali = jalaliOf(iso);
  if (!jalali) return '';
  return `${fa(jalali.jd)} ${MONTH_NAMES[jalali.jm - 1]} ${fa(jalali.jy)}`;
}

function monthLabel(key) {
  const [year, month] = key.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${fa(year)}`;
}

function imageUrl(size, posterPath) {
  if (!posterPath) return DEFAULT_IMAGE;
  if (WORKER) return `${WORKER}/img/${size}${posterPath}`;
  return `https://image.tmdb.org/t/p/${size}${posterPath}`;
}

function youtubeThumb(videoKey) {
  if (WORKER) return `${WORKER}/ytimg/${videoKey}/hqdefault.jpg`;
  return `https://i.ytimg.com/vi/${videoKey}/hqdefault.jpg`;
}

function anchor(pagePath, label, extra = '') {
  return `<a href="${esc(href(pagePath))}" style="${LINK_STYLE}"${extra}>${esc(label)}</a>`;
}

function breadcrumbHtml(trail) {
  const parts = trail.map((item, index) =>
    item.path && index < trail.length - 1
      ? anchor(item.path, item.label)
      : `<span style="${MUTED_STYLE}">${esc(item.label)}</span>`
  );
  return `<nav aria-label="مسیر صفحه" style="font-size:.8rem;margin-bottom:1rem">${parts.join(' <span style="color:#475569">›</span> ')}</nav>`;
}

function listHtml(items) {
  if (!items.length) return '';
  const rows = items.map((item) => `<li style="margin-bottom:.35rem">${item}</li>`).join('');
  return `<ul style="list-style:none;padding:0;margin:0 0 1.5rem">${rows}</ul>`;
}

function attributionHtml() {
  return `<p style="font-size:.75rem;${MUTED_STYLE};border-top:1px solid #1e293b;padding-top:1rem;margin-top:2rem">داده‌ها از پایگاه TMDB گردآوری شده‌اند. این محصول از API تی‌ام‌دی‌بی استفاده می‌کند اما توسط TMDB تأیید یا گواهی نشده است.</p>`;
}

/* --------------------------------------------------------------------- data */

const template = fs
  .readFileSync(path.join(DIST, 'index.html'), 'utf8')
  // Re-running the step must start from the pristine shell: strip whatever the
  // previous run injected instead of stacking a second copy of the meta tags.
  .replace(/[ \t]*<!--seo:head:start-->[\s\S]*?<!--seo:head:end-->\s*/g, '')
  .replace(/[ \t]*<!--seo:body:start-->[\s\S]*?<!--seo:body:end-->\s*/g, '')
  // The shell carries default head tags for dev and for the no-JS case; every
  // page below writes its own, so they are removed once here to avoid duplicates.
  .replace(/[ \t]*<title>[\s\S]*?<\/title>\s*/i, '')
  .replace(/[ \t]*<meta\s+name="description"[^>]*>\s*/gi, '')
  .replace(/[ \t]*<meta\s+name="robots"[^>]*>\s*/gi, '')
  .replace(/[ \t]*<meta\s+property="og:[^"]*"[^>]*>\s*/gi, '')
  .replace(/[ \t]*<meta\s+name="twitter:[^"]*"[^>]*>\s*/gi, '')
  .replace(/[ \t]*<link\s+rel="canonical"[^>]*>\s*/gi, '');

if (!template.includes('<div id="app"></div>')) {
  console.error(
    `Cannot prerender: ${path.join(DIST, 'index.html')} has no empty <div id="app"></div> mount point.`
  );
  process.exit(1);
}
const meta = readJson(path.join(DATA, 'meta.json'));
const knownIds = readJson(path.join(DATA, 'ids.json'));

const calendarItems = [];
const calendarDir = path.join(DATA, 'calendar');
if (fs.existsSync(calendarDir)) {
  for (const file of fs.readdirSync(calendarDir).sort()) {
    if (!/^\d{4}-\d{2}\.json$/.test(file)) continue;
    const items = readJson(path.join(calendarDir, file));
    if (Array.isArray(items)) calendarItems.push(...items);
  }
}

/** key `${type}-${id}` → earliest release date, used for breadcrumbs and copy. */
const firstRelease = new Map();
/** Jalali month key → Map of title key → item (earliest date inside that month). */
const itemsByMonth = new Map();

for (const item of calendarItems) {
  const jalali = jalaliOf(item.date);
  if (!jalali || item.id === undefined || !item.type) continue;
  const key = `${item.type}-${item.id}`;

  itemsByMonth.set(jalali.key, itemsByMonth.get(jalali.key) ?? new Map());
  const monthItems = itemsByMonth.get(jalali.key);
  const existing = monthItems.get(key);
  if (!existing || item.date < existing.date) monthItems.set(key, item);

  const known = firstRelease.get(key);
  if (!known || item.date < known.date) firstRelease.set(key, { date: item.date, month: jalali.key });
}

const monthKeys = [...itemsByMonth.keys()].sort();
if (meta?.window?.start && meta?.window?.end) {
  const start = jalaliOf(meta.window.start);
  const end = jalaliOf(meta.window.end);
  if (start && end) {
    let cursor = { year: start.jy, month: start.jm };
    for (let guard = 0; guard < 200; guard++) {
      const key = monthKey(cursor.year, cursor.month);
      if (!monthKeys.includes(key)) monthKeys.push(key);
      if (cursor.year === end.jy && cursor.month === end.jm) break;
      cursor = shiftMonth(cursor.year, cursor.month, 1);
    }
    monthKeys.sort();
  }
}

const now = new Date();
const todayJalali = toJalaali(now);
const currentMonthKey = monthKey(todayJalali.jy, todayJalali.jm);
if (!monthKeys.includes(currentMonthKey)) monthKeys.push(currentMonthKey);
monthKeys.sort();

const titles = Array.isArray(knownIds) ? knownIds : [];

function titleDetailPath(item) {
  return path.join(DATA, 'titles', item.type, String(Math.floor(item.id / 1000)), `${item.id}.json`);
}

function nameOf(detail) {
  return detail?.translations?.faTitle || detail?.title || detail?.originalTitle || '';
}

function typeLabel(type) {
  return type === 'tv' ? 'سریال تلویزیونی' : 'فیلم سینمایی';
}

function shortTypeLabel(type) {
  return type === 'tv' ? 'سریال' : 'فیلم';
}

function yearOf(detail) {
  const omdbYear = detail?.omdb?.year;
  if (omdbYear) return String(omdbYear);
  const date = detail?.theatricalDate || detail?.digitalDate;
  return date ? String(date).slice(0, 4) : '';
}

function overviewOf(detail) {
  return detail?.translations?.faOverview || detail?.overview || detail?.omdb?.plot || '';
}

function directorsOf(detail) {
  const list = detail?.extra?.directors || [];
  if (list.length) return list;
  const omdbDirector = detail?.omdb?.director;
  return omdbDirector ? String(omdbDirector).split(/,| and /).map((name) => name.trim()).filter(Boolean) : [];
}

function castNamesOf(detail) {
  const names = (detail?.cast || []).map((member) => member.name).filter(Boolean);
  if (names.length) return names;
  const omdbActors = detail?.omdb?.actors;
  return omdbActors ? String(omdbActors).split(/,| and /).map((name) => name.trim()).filter(Boolean) : [];
}

/* ------------------------------------------------------------------- pages */

const pages = [];

function addPage(page) {
  pages.push({ robots: 'index', sitemap: true, ogType: 'website', ...page });
}

function staticBody(title, paragraphs, links = []) {
  return `<div style="${FALLBACK_STYLE}">
    <h1 style="font-size:1.5rem;margin:0 0 .75rem">${esc(title)}</h1>
    ${paragraphs.map((text) => `<p style="margin:0 0 1rem">${esc(text)}</p>`).join('')}
    ${links.length ? `<p style="margin:0 0 1.5rem">${links.map((link) => anchor(link.path, link.label)).join(' · ')}</p>` : ''}
    ${attributionHtml()}
  </div>`;
}

/* home */
{
  const monthItems = [...(itemsByMonth.get(currentMonthKey)?.values() ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const topItems = monthItems.slice(0, 40);
  const previous = shiftMonth(todayJalali.jy, todayJalali.jm, -1);
  const next = shiftMonth(todayJalali.jy, todayJalali.jm, 1);

  const body = `<div style="${FALLBACK_STYLE}">
    <h1 style="font-size:1.6rem;margin:0 0 .5rem">تقویم اکران فیلم و سریال</h1>
    <p style="margin:0 0 1rem;${MUTED_STYLE}">
      تاریخ اکران سینمایی، انتشار آنلاین و پخش قسمت‌های جدید فیلم‌ها و سریال‌های روز دنیا به تقویم جلالی.
    </p>
    <p style="margin:0 0 1.5rem">
      ${anchor(`/calendar/${currentMonthKey}/`, `تقویم ${monthLabel(currentMonthKey)}`)} ·
      ${anchor('/calendar/', 'آرشیو همه ماه‌ها')} ·
      ${anchor('/search/', 'جستجو و فیلتر')} ·
      ${anchor('/analysis/', 'تحلیل‌های ویدیویی')}
    </p>
    <h2 style="font-size:1.1rem;margin:0 0 .5rem">تازه‌های ${esc(monthLabel(currentMonthKey))}</h2>
    ${listHtml(
      topItems.map(
        (item) =>
          `<span style="${MUTED_STYLE};font-size:.8rem">${esc(formatJalaliDate(item.date))}</span> ${anchor(
            `/title/${item.type}/${item.id}/`,
            item.title
          )} <span style="${MUTED_STYLE};font-size:.8rem">(${esc(shortTypeLabel(item.type))})</span>`
      )
    )}
    <p style="margin:0 0 1.5rem">
      ${anchor(`/calendar/${monthKey(previous.year, previous.month)}/`, `ماه قبل: ${monthLabel(monthKey(previous.year, previous.month))}`)} ·
      ${anchor(`/calendar/${monthKey(next.year, next.month)}/`, `ماه بعد: ${monthLabel(monthKey(next.year, next.month))}`)}
    </p>
    ${attributionHtml()}
  </div>`;

  addPage({
    path: '/',
    title: 'تقویم اکران فیلم و سریال | تاریخ انتشار آنلاین و سینمایی',
    description:
      'تقویم جلالی اکران فیلم‌ها و سریال‌های روز دنیا؛ تاریخ اکران سینمایی، انتشار آنلاین و پخش قسمت‌های جدید همراه با امتیاز IMDb و تریلر.',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: siteUrl('/'),
          inLanguage: 'fa-IR',
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: `${siteUrl('/search/')}?q={search_term_string}` },
            'query-input': 'required name=search_term_string'
          }
        },
        {
          '@type': 'Organization',
          name: SITE_NAME,
          url: siteUrl('/'),
          logo: DEFAULT_IMAGE
        }
      ]
    }
  });
}

/* monthly archive hub */
{
  const groups = new Map();
  for (const key of monthKeys) {
    const year = Number(key.split('-')[0]);
    groups.set(year, [...(groups.get(year) ?? []), key]);
  }

  const body = `<div style="${FALLBACK_STYLE}">
    <h1 style="font-size:1.5rem;margin:0 0 .5rem">آرشیو تقویم اکران</h1>
    <p style="margin:0 0 1.5rem;${MUTED_STYLE}">فیلم‌ها و سریال‌های هر ماه به تفکیک سال و ماه جلالی.</p>
    ${[...groups.entries()]
      .sort(([a], [b]) => b - a)
      .map(
        ([year, keys]) => `<h2 style="font-size:1rem;margin:0 0 .5rem">${esc(fa(year))}</h2>
      <ul style="list-style:none;padding:0;margin:0 0 1.5rem;display:flex;flex-wrap:wrap;gap:.5rem">
        ${keys
          .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
          .map((key) => `<li>${anchor(`/calendar/${key}/`, MONTH_NAMES[Number(key.split('-')[1]) - 1])}</li>`)
          .join('')}
      </ul>`
      )
      .join('')}
    ${attributionHtml()}
  </div>`;

  addPage({
    path: '/calendar/',
    title: `آرشیو اکران فیلم و سریال به تفکیک ماه | ${SITE_NAME}`,
    description:
      'همه ماه‌های تقویم اکران در یک صفحه؛ برای هر ماه فهرست فیلم‌ها و سریال‌های منتشرشده و تاریخ دقیق انتشار.',
    body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'آرشیو تقویم اکران',
      url: siteUrl('/calendar/'),
      inLanguage: 'fa-IR'
    }
  });
}

/* month pages */
for (const key of monthKeys) {
  const [jy, jm] = key.split('-').map(Number);
  const monthItems = [...(itemsByMonth.get(key)?.values() ?? [])].sort(
    (a, b) => a.date.localeCompare(b.date) || String(a.title).localeCompare(String(b.title), 'fa')
  );
  const label = monthLabel(key);
  const previous = shiftMonth(jy, jm, -1);
  const next = shiftMonth(jy, jm, 1);

  const list = monthItems.map(
    (item) =>
      `<span style="${MUTED_STYLE};font-size:.8rem">${esc(formatJalaliDate(item.date))}</span> ${anchor(
        `/title/${item.type}/${item.id}/`,
        item.title
      )} <span style="${MUTED_STYLE};font-size:.8rem">(${esc(shortTypeLabel(item.type))})</span>`
  );

  const description =
    monthItems.length === 0
      ? `تقویم اکران ${label}؛ در این ماه هنوز فیلم یا سریال تازه‌ای ثبت نشده است. ماه‌های دیگر را در آرشیو ببینید.`
      : `فهرست ${fa(monthItems.length)} فیلم و سریال که در ${label} اکران یا منتشر می‌شوند، با تاریخ دقیق انتشار، ژانر و امتیاز IMDb.`;

  const body = `<div style="${FALLBACK_STYLE}">
    ${breadcrumbHtml([
      { path: '/', label: 'خانه' },
      { path: '/calendar/', label: 'آرشیو ماه‌ها' },
      { label }
    ])}
    <h1 style="font-size:1.5rem;margin:0 0 .5rem">فیلم‌ها و سریال‌های ${esc(label)}</h1>
    <p style="margin:0 0 1.25rem;${MUTED_STYLE}">
      ${
        monthItems.length
          ? `در ${esc(label)} در مجموع ${esc(fa(monthItems.length))} فیلم و سریال اکران یا منتشر می‌شوند.`
          : 'برای این ماه هنوز عنوانی ثبت نشده است.'
      }
    </p>
    ${listHtml(list)}
    <p style="margin:0 0 1.5rem">
      ${anchor(`/calendar/${monthKey(previous.year, previous.month)}/`, `ماه قبل: ${monthLabel(monthKey(previous.year, previous.month))}`)} ·
      ${anchor(`/calendar/${monthKey(next.year, next.month)}/`, `ماه بعد: ${monthLabel(monthKey(next.year, next.month))}`)}
    </p>
    ${attributionHtml()}
  </div>`;

  addPage({
    path: `/calendar/${key}/`,
    title: `فیلم‌ها و سریال‌های ${label} | تقویم اکران`,
    description,
    body,
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: `فیلم‌ها و سریال‌های ${label}`,
          url: siteUrl(`/calendar/${key}/`),
          inLanguage: 'fa-IR',
          isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: siteUrl('/') }
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'آرشیو ماه‌ها', item: siteUrl('/calendar/') },
            { '@type': 'ListItem', position: 3, name: label, item: siteUrl(`/calendar/${key}/`) }
          ]
        },
        {
          '@type': 'ItemList',
          numberOfItems: monthItems.length,
          itemListElement: monthItems.slice(0, 100).map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.title,
            url: siteUrl(`/title/${item.type}/${item.id}/`)
          }))
        }
      ]
    }
  });
}

/* title detail pages */
let detailCount = 0;
let skippedDetails = 0;

for (const item of titles) {
  const detail = readJson(titleDetailPath(item));
  if (!detail) {
    skippedDetails++;
    continue;
  }
  detailCount++;

  const name = nameOf(detail);
  const original = detail.title || detail.originalTitle || '';
  const year = yearOf(detail);
  const overview = overviewOf(detail);
  const genres = (detail.genres || []).map((genre) => genre.name).filter(Boolean);
  const countries = (detail.countries || []).map((country) => country.name).filter(Boolean);
  const languages = (detail.languages || []).map((language) => language.name).filter(Boolean);
  const directors = directorsOf(detail);
  const cast = castNamesOf(detail);
  const release = firstRelease.get(`${detail.type}-${detail.id}`);
  const releaseMonth = release?.month || currentMonthKey;

  const facts = [
    ['نوع', typeLabel(detail.type)],
    ['ژانر', genres.join('، ')],
    ['سال', year],
    ['مدت', detail.runtime ? `${fa(detail.runtime)} دقیقه` : ''],
    ['کارگردان', directors.join('، ')],
    ['کشور', countries.join('، ')],
    ['زبان', languages.join('، ')],
    ['وضعیت', STATUS_LABELS[detail.status] || detail.status],
    ['امتیاز IMDb', detail.omdb?.imdbRating ? `${fa(detail.omdb.imdbRating)} از ۱۰` : ''],
    ['امتیاز TMDB', detail.rating ? `${fa(detail.rating)} از ۱۰` : ''],
    ['تعداد فصل', detail.extra?.seasonsCount ? fa(detail.extra.seasonsCount) : ''],
    ['تعداد قسمت', detail.extra?.episodesCount ? fa(detail.extra.episodesCount) : '']
  ].filter(([, value]) => value);

  const releaseLines = [
    detail.theatricalDate ? `اکران سینمایی: ${formatJalaliDate(detail.theatricalDate)}` : '',
    detail.digitalDate ? `انتشار آنلاین: ${formatJalaliDate(detail.digitalDate)}` : '',
    detail.nextEpisodeToAir?.airDate ? `قسمت بعدی: ${formatJalaliDate(detail.nextEpisodeToAir.airDate)}` : ''
  ].filter(Boolean);

  const related = [];
  for (const recommendation of detail.extra?.recommendations || []) {
    if (related.length >= 8) break;
    if (!recommendation?.id || !recommendation?.type) continue;
    related.push(anchor(`/title/${recommendation.type}/${recommendation.id}/`, recommendation.title || ''));
  }
  if (!related.length) {
    for (const sibling of [...(itemsByMonth.get(releaseMonth)?.values() ?? [])]) {
      if (related.length >= 8) break;
      if (sibling.type === detail.type && sibling.id === detail.id) continue;
      related.push(anchor(`/title/${sibling.type}/${sibling.id}/`, sibling.title || ''));
    }
  }

  const trailerKey = detail.primaryTrailer?.key || (detail.videos || []).find((video) => video.key)?.key || '';
  const trailerVideo = trailerKey
    ? (detail.videos || []).find((video) => video.key === trailerKey) || detail.primaryTrailer || {}
    : null;
  const trailerUploadDate = schemaDateTime(trailerVideo?.publishedAt) || schemaDateTime(detail.fetchedAt);
  const description = overview
    ? trimText(overview)
    : `${name}، ${typeLabel(detail.type)}${genres.length ? ` ${genres.slice(0, 3).join('، ')}` : ''}؛ تاریخ اکران سینمایی، انتشار آنلاین، بازیگران و امتیاز IMDb.`;

  const body = `<div style="${FALLBACK_STYLE}">
    ${breadcrumbHtml([
      { path: '/', label: 'خانه' },
      { path: `/calendar/${releaseMonth}/`, label: monthLabel(releaseMonth) },
      { label: name }
    ])}
    <h1 style="font-size:1.6rem;margin:0 0 .5rem">${esc(name)}</h1>
    ${original && original !== name ? `<p dir="ltr" style="margin:0 0 1rem;${MUTED_STYLE};font-size:.85rem">${esc(original)}${year ? ` (${esc(year)})` : ''}</p>` : ''}
    ${overview ? `<p style="margin:0 0 1.25rem">${esc(trimText(overview, 700))}</p>` : ''}
    <dl style="margin:0 0 1.25rem;display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;font-size:.9rem">
      ${facts
        .map(
          ([label, value]) =>
            `<dt style="${MUTED_STYLE};margin:0">${esc(label)}</dt><dd style="margin:0">${esc(value)}</dd>`
        )
        .join('')}
    </dl>
    ${releaseLines.length ? `<p style="margin:0 0 1.25rem">${releaseLines.map((line) => esc(line)).join(' · ')}</p>` : ''}
    ${cast.length ? `<h2 style="font-size:1rem;margin:0 0 .5rem">بازیگران</h2><p style="margin:0 0 1.25rem">${esc(cast.slice(0, 10).join('، '))}</p>` : ''}
    ${related.length ? `<h2 style="font-size:1rem;margin:0 0 .5rem">عناوین مرتبط</h2>${listHtml(related)}` : ''}
    <p style="margin:0 0 1rem">
      ${anchor(`/calendar/${releaseMonth}/`, `همه فیلم‌ها و سریال‌های ${monthLabel(releaseMonth)}`)}
      ${trailerKey ? ` · ${anchor(`/trailer/${detail.type}/${detail.id}/${trailerKey}/`, `تماشای تریلر ${name}`)}` : ''}
    </p>
    ${attributionHtml()}
  </div>`;

  addPage({
    path: `/title/${detail.type}/${detail.id}/`,
    title: `${name}${year ? ` (${year})` : ''} | تاریخ اکران و انتشار آنلاین`,
    description,
    body,
    ogType: detail.type === 'tv' ? 'video.tv_show' : 'video.movie',
    ogImage: imageUrl('w500', detail.posterPath),
    image: imageUrl('w500', detail.posterPath),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': detail.type === 'tv' ? 'TVSeries' : 'Movie',
          name,
          alternateName: original && original !== name ? original : undefined,
          description: description,
          url: siteUrl(`/title/${detail.type}/${detail.id}/`),
          image: imageUrl('w500', detail.posterPath),
          datePublished: detail.theatricalDate || detail.digitalDate || undefined,
          genre: genres.length ? genres : undefined,
          countryOfOrigin: countries.length ? countries.map((country) => ({ '@type': 'Country', name: country })) : undefined,
          director: directors.length ? directors.map((director) => ({ '@type': 'Person', name: director })) : undefined,
          actor: cast.slice(0, 10).length ? cast.slice(0, 10).map((actor) => ({ '@type': 'Person', name: actor })) : undefined,
          duration: detail.runtime ? `PT${detail.runtime}M` : undefined,
          numberOfSeasons: detail.extra?.seasonsCount || undefined,
          numberOfEpisodes: detail.extra?.episodesCount || undefined,
          aggregateRating:
            detail.rating && detail.voteCount
              ? {
                  '@type': 'AggregateRating',
                  ratingValue: detail.rating,
                  ratingCount: detail.voteCount,
                  bestRating: 10,
                  worstRating: 0
                }
              : undefined,
          sameAs: detail.externalIds?.imdbId ? `https://www.imdb.com/title/${detail.externalIds.imdbId}/` : undefined,
          trailer: trailerVideo && trailerUploadDate
            ? {
                '@type': 'VideoObject',
                name: `تریلر ${name}`,
                description,
                embedUrl: `https://www.youtube.com/embed/${trailerKey}`,
                thumbnailUrl: youtubeThumb(trailerKey),
                uploadDate: trailerUploadDate
              }
            : undefined
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl('/') },
            { '@type': 'ListItem', position: 2, name: monthLabel(releaseMonth), item: siteUrl(`/calendar/${releaseMonth}/`) },
            { '@type': 'ListItem', position: 3, name, item: siteUrl(`/title/${detail.type}/${detail.id}/`) }
          ]
        }
      ]
    }
  });

  /* one trailer page per title: the URL the app links to from the detail page */
  if (trailerKey) {
    const video = trailerVideo;
    const videoName = video.name || `تریلر ${name}`;
    const videoType = VIDEO_TYPE_LABELS[video.type] || 'ویدیو';
    const descriptionText = overview
      ? trimText(overview)
      : `تماشای ${videoType} ${name} و اطلاعات اکران، بازیگران و امتیازها.`;

    const trailerBody = `<div style="${FALLBACK_STYLE}">
      ${breadcrumbHtml([
        { path: '/', label: 'خانه' },
        { path: `/title/${detail.type}/${detail.id}/`, label: name },
        { label: videoType }
      ])}
      <h1 style="font-size:1.5rem;margin:0 0 .5rem">${esc(videoType)} ${esc(name)}</h1>
      <p style="margin:0 0 1rem;${MUTED_STYLE}">${esc(videoType)}: ${esc(videoName)}</p>
      ${overview ? `<p style="margin:0 0 1rem">${esc(trimText(overview, 400))}</p>` : ''}
      <p style="margin:0 0 1.25rem">
        <a href="https://www.youtube.com/watch?v=${encodeURIComponent(trailerKey)}" style="${LINK_STYLE}" rel="noopener noreferrer nofollow">تماشای ویدیو در یوتیوب</a>
      </p>
      <p style="margin:0 0 1rem">${anchor(`/title/${detail.type}/${detail.id}/`, `اطلاعات کامل ${name}`)}</p>
      ${attributionHtml()}
    </div>`;

    addPage({
      path: `/trailer/${detail.type}/${detail.id}/${trailerKey}/`,
      title: `${videoType} ${name} | ${SITE_NAME}`,
      description: descriptionText,
      body: trailerBody,
      ogType: 'video.other',
      ogImage: youtubeThumb(trailerKey),
      jsonLd: trailerUploadDate
        ? {
            '@context': 'https://schema.org',
            '@type': 'VideoObject',
            name: videoName,
            description: descriptionText,
            thumbnailUrl: youtubeThumb(trailerKey),
            embedUrl: `https://www.youtube.com/embed/${trailerKey}`,
            uploadDate: trailerUploadDate,
            inLanguage: video.language || 'fa-IR',
            isPartOf: { '@type': 'Movie', name, url: siteUrl(`/title/${detail.type}/${detail.id}/`) }
          }
        : undefined
    });
  }
}

/* analysis index and videos */
const analysisIndex = readJson(path.join(DATA, 'analysis', 'channels.json'));
const channels = Array.isArray(analysisIndex?.channels) ? analysisIndex.channels : [];

if (channels.length) {
  const channelBlocks = [];

  for (const channel of channels) {
    if (!channel?.slug) continue;
    const file = readJson(path.join(DATA, 'analysis', `${channel.slug}.json`));
    const videos = Array.isArray(file?.videos) ? file.videos : [];
    const channelTitle = channel.title || channel.slug;
    const channelFetchedAt = schemaDateTime(file?.generatedAt) || schemaDateTime(meta?.generatedAt);

    channelBlocks.push(`<h2 style="font-size:1rem;margin:0 0 .5rem">${esc(channelTitle)}</h2>
      ${listHtml(
        videos.map(
          (video) =>
            `${anchor(`/analysis/${channel.slug}/${video.id}/`, video.title || 'ویدیو')} ${
              video.views ? `<span style="${MUTED_STYLE};font-size:.8rem">(${esc(fa(Intl.NumberFormat('en-US').format(video.views)))} بازدید)</span>` : ''
            }`
        )
      )}`);

    for (const video of videos) {
      if (!video?.id) continue;
      const videoTitle = video.title || 'تحلیل ویدیویی';
      const description = video.description
        ? trimText(video.description)
        : `تحلیل ویدیویی «${videoTitle}» همراه با خلاصه و لینک تماشای ویدیو.`;
      const uploadDate = schemaDateTime(video.publishedAt) || channelFetchedAt;

      const body = `<div style="${FALLBACK_STYLE}">
        ${breadcrumbHtml([
          { path: '/', label: 'خانه' },
          { path: '/analysis/', label: 'تحلیل‌ها' },
          { label: videoTitle }
        ])}
        <h1 style="font-size:1.5rem;margin:0 0 .75rem">${esc(videoTitle)}</h1>
        ${video.description ? `<p style="margin:0 0 1rem">${esc(trimText(video.description, 600))}</p>` : ''}
        <p style="margin:0 0 1.25rem">
          <a href="${esc(video.link || `https://www.youtube.com/watch?v=${video.id}`)}" style="${LINK_STYLE}" rel="noopener noreferrer nofollow">تماشای ویدیو در یوتیوب</a>
        </p>
        <p style="margin:0 0 1rem">${anchor('/analysis/', 'همه تحلیل‌های ویدیویی')} · ${anchor('/', 'تقویم اکران')}</p>
        ${attributionHtml()}
      </div>`;

      addPage({
        path: `/analysis/${channel.slug}/${video.id}/`,
        title: `${videoTitle} | تحلیل ویدیویی`,
        description,
        body,
        ogType: 'video.other',
        ogImage: youtubeThumb(video.id),
        jsonLd: uploadDate
          ? {
              '@context': 'https://schema.org',
              '@type': 'VideoObject',
              name: videoTitle,
              description,
              thumbnailUrl: youtubeThumb(video.id),
              embedUrl: `https://www.youtube.com/embed/${video.id}`,
              uploadDate,
              publisher: { '@type': 'Organization', name: channelTitle }
            }
          : undefined
      });
    }
  }

  addPage({
    path: '/analysis/',
    title: `تحلیل ویدیویی فیلم‌ها و سریال‌ها | ${SITE_NAME}`,
    description: 'تحلیل ویدیویی فیلم‌ها و سریال‌های تازه، خلاصه ویدیوها و فهرست تازه‌ترین تحلیل‌های سینمای جهان.',
    body: `<div style="${FALLBACK_STYLE}">
      <h1 style="font-size:1.5rem;margin:0 0 .75rem">تحلیل ویدیویی فیلم‌ها و سریال‌ها</h1>
      <p style="margin:0 0 1.5rem;${MUTED_STYLE}">تازه‌ترین تحلیل‌ها و اخبار سینمای جهان به فارسی.</p>
      ${channelBlocks.join('')}
      <p style="margin:0 0 1rem">${anchor('/', 'تقویم اکران')} · ${anchor('/calendar/', 'آرشیو ماه‌ها')}</p>
      ${attributionHtml()}
    </div>`
  });
} else {
  addPage({
    path: '/analysis/',
    title: `تحلیل ویدیویی فیلم‌ها و سریال‌ها | ${SITE_NAME}`,
    description: 'تحلیل ویدیویی فیلم‌ها و سریال‌های تازه و فهرست تازه‌ترین تحلیل‌های سینمای جهان.',
    body: staticBody('تحلیل ویدیویی فیلم‌ها و سریال‌ها', ['به‌زودی تحلیل‌های ویدیویی در این بخش منتشر می‌شود.'], [
      { path: '/', label: 'تقویم اکران' }
    ])
  });
}

/* search */
addPage({
  path: '/search/',
  title: `جستجوی فیلم و سریال | ${SITE_NAME}`,
  description: 'جستجوی آفلاین میان فیلم‌ها و سریال‌های تقویم اکران، همراه با فیلتر ژانر، سال، امتیاز و سرویس پخش.',
  body: staticBody(
    'جستجوی فیلم و سریال',
    [
      'جستجو میان همه فیلم‌ها و سریال‌های تقویم اکران، با امکان فیلتر بر اساس ژانر، سال انتشار، امتیاز IMDb و سرویس پخش.',
      'برای دیدن فهرست ماهانه، از آرشیو تقویم استفاده کنید.'
    ],
    [
      { path: '/', label: 'تقویم اکران' },
      { path: '/calendar/', label: 'آرشیو ماه‌ها' },
      { path: '/analysis/', label: 'تحلیل‌های ویدیویی' }
    ]
  )
});

/* actors hub + person pages */
const ROLE_LABELS = {
  acting: 'بازیگر',
  directing: 'کارگردان',
  writing: 'نویسنده',
  production: 'تهیه‌کننده',
  sound: 'آهنگساز',
  camera: 'فیلم‌بردار',
  editing: 'تدوینگر'
};

function roleLabelsOf(roles) {
  if (!Array.isArray(roles)) return '';
  return roles
    .map((role) => ROLE_LABELS[role])
    .filter(Boolean)
    .join('، ');
}

addPage({
  path: '/actors/',
  title: `بازیگران و عوامل فیلم و سریال | ${SITE_NAME}`,
  description: 'فهرست بازیگران، کارگردانان و عوامل فیلم‌ها و سریال‌های تقویم اکران؛ جستجو و فیلتر بر اساس نام، نقش، نوع اثر، ژانر و میانگین امتیاز.',
  body: staticBody(
    'بازیگران و عوامل',
    [
      'فهرست بازیگران، کارگردانان و عوامل فیلم‌ها و سریال‌های تقویم اکران.',
      'می‌توانید بر اساس نام، نقش، نوع اثر، ژانر و میانگین امتیاز جستجو و فیلتر کنید و صفحه هر شخص را باز کنید.'
    ],
    [
      { path: '/search/', label: 'جستجوی فیلم و سریال' },
      { path: '/', label: 'تقویم اکران' }
    ]
  )
});

// Prerender the most popular people so their pages can be indexed. The offline
// index holds tens of thousands of people; a capped top set keeps the published
// site small while still exposing the most searched names to search engines.
const PERSON_PAGE_LIMIT = 10000;
const peopleIndex = readJson(path.join(DATA, 'people', 'index.json'));
const peopleIndexEntries = Array.isArray(peopleIndex?.people) ? peopleIndex.people : [];
const topPeople = [...peopleIndexEntries]
  .filter((person) => person && person.name)
  .sort(
    (a, b) =>
      (b.popularity || 0) - (a.popularity || 0) ||
      (b.creditCount || 0) - (a.creditCount || 0)
  )
  .slice(0, PERSON_PAGE_LIMIT);

for (const person of topPeople) {
  const personPath = `/person/${person.id}/`;
  const rolesText = roleLabelsOf(person.roles);
  const profileImage = person.profilePath ? imageUrl('w500', person.profilePath) : undefined;

  const facts = [];
  if (person.movieCount) facts.push(['تعداد فیلم', fa(person.movieCount)]);
  if (person.tvCount) facts.push(['تعداد سریال', fa(person.tvCount)]);
  if (person.rating) facts.push(['میانگین امتیاز', fa(person.rating.toFixed(1))]);
  if (person.yearFrom && person.yearTo) {
    facts.push(['بازه فعالیت', `${fa(person.yearFrom)} تا ${fa(person.yearTo)}`]);
  }

  const description = `${person.name}${rolesText ? `، ${rolesText}` : ''}؛ بیوگرافی و فیلم‌شناسی، فهرست فیلم‌ها و سریال‌ها و اطلاعات ${person.name} در ${SITE_NAME}.`;

  const factsHtml = facts.length
    ? `<dl style="margin:0 0 1.25rem;display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;font-size:.9rem">${facts
        .map(
          ([label, value]) =>
            `<dt style="margin:0;${MUTED_STYLE}">${esc(label)}</dt><dd style="margin:0">${esc(value)}</dd>`
        )
        .join('')}</dl>`
    : '';

  const body = `<div style="${FALLBACK_STYLE}">
      ${breadcrumbHtml([
        { path: '/', label: 'خانه' },
        { path: '/actors/', label: 'بازیگران و عوامل' },
        { label: person.name }
      ])}
      <h1 style="font-size:1.6rem;margin:0 0 .5rem">${esc(person.name)}</h1>
      ${rolesText ? `<p style="margin:0 0 1rem;${MUTED_STYLE}">${esc(rolesText)}</p>` : ''}
      ${factsHtml}
      <p style="margin:0 0 1.25rem">${anchor('/actors/', 'فهرست بازیگران و عوامل')} · ${anchor(
        '/search/',
        'جستجوی فیلم و سریال'
      )}</p>
      ${attributionHtml()}
    </div>`;

  addPage({
    path: personPath,
    title: `${person.name}${rolesText ? ` (${rolesText})` : ''} | بازیگران و عوامل`,
    description,
    body,
    ogType: 'profile',
    ogImage: profileImage,
    image: profileImage,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Person',
          name: person.name,
          url: siteUrl(personPath),
          description,
          ...(profileImage ? { image: profileImage } : {})
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl('/') },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'بازیگران و عوامل',
              item: siteUrl('/actors/')
            },
            { '@type': 'ListItem', position: 3, name: person.name, item: siteUrl(personPath) }
          ]
        }
      ]
    }
  });
}

/* private screens: real files so they are not served as 404, never indexed */
for (const page of [
  { path: '/lists/', title: `لیست‌های من | ${SITE_NAME}`, heading: 'لیست‌های من' },
  { path: '/poll/', title: `نظرسنجی | ${SITE_NAME}`, heading: 'نظرسنجی' },
  { path: '/report/', title: `گزارش تماشا | ${SITE_NAME}`, heading: 'گزارش تماشا' },
  { path: '/settings/', title: `تنظیمات | ${SITE_NAME}`, heading: 'تنظیمات' }
]) {
  pages.push({
    path: page.path,
    title: page.title,
    description: `${page.heading} در ${SITE_NAME}.`,
    robots: 'noindex',
    sitemap: false,
    body: staticBody(page.heading, ['این بخش به داده‌های ذخیره‌شده روی همین دستگاه وابسته است.'], [
      { path: '/', label: 'تقویم اکران' }
    ])
  });
}

/* --------------------------------------------------------------- rendering */

function renderPage(page) {
  let html = template
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+name="description"[^>]*>\s*/i, '');

  const canonical = page.canonical ?? siteUrl(page.path);
  const image = page.ogImage || DEFAULT_IMAGE;
  const robots = page.robots === 'noindex' ? 'noindex, follow' : 'index, follow';

  const head = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta property="og:type" content="${esc(page.ogType)}" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:locale" content="fa_IR" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    page.jsonLd
      ? `<script type="application/ld+json" id="page-jsonld" data-path="${esc(page.path)}">${JSON.stringify(page.jsonLd).replace(/</g, '\\u003c')}</script>`
      : ''
  ]
    .filter(Boolean)
    .join('\n    ');

  html = html.replace('</head>', `    <!--seo:head:start-->\n    ${head}\n    <!--seo:head:end-->\n  </head>`);
  html = html.replace(
    '<div id="app"></div>',
    `<div id="app"><!--seo:body:start-->${page.body}<!--seo:body:end--></div>`
  );
  return html;
}

function outputPath(pagePath) {
  const clean = pagePath.replace(/^\/+|\/+$/g, '');
  return clean ? path.join(DIST, clean, 'index.html') : path.join(DIST, 'index.html');
}

let written = 0;
for (const page of pages) {
  const file = outputPath(page.path);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderPage(page));
  written++;
}

/* ---------------------------------------------------------------- sitemap */

const sitemapUrls = pages
  .filter((page) => page.sitemap)
  .map((page) => {
    const loc = page.canonical ?? siteUrl(page.path);
    const image =
      page.image && page.image !== DEFAULT_IMAGE
        ? `<image:image><image:loc>${esc(page.image)}</image:loc></image:image>`
        : '';
    return `  <url><loc>${esc(loc)}</loc>${image}</url>`;
  })
  .join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${sitemapUrls}
</urlset>
`;

fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

/* robots.txt: the static file keeps the policy, the sitemap line needs the origin */
const robotsFile = path.join(DIST, 'robots.txt');
let robots = fs.existsSync(robotsFile) ? fs.readFileSync(robotsFile, 'utf8') : 'User-agent: *\nAllow: /\n';
robots = robots.replace(/^Sitemap:.*$/gim, '').trimEnd();
robots += `\n\nSitemap: ${siteUrl('/sitemap.xml')}\n`;
fs.writeFileSync(robotsFile, robots);

/* ----------------------------------------------------------------- report */

const sitemapCount = pages.filter((page) => page.sitemap).length;
console.log(
  [
    `SEO output: ${written} pages written to ${path.relative(process.cwd(), DIST) || '.'}`,
    `  titles: ${detailCount} (missing detail files skipped: ${skippedDetails})`,
    `  months: ${monthKeys.length} (${monthKeys[0] ?? '-'} .. ${monthKeys[monthKeys.length - 1] ?? '-'})`,
    `  sitemap urls: ${sitemapCount}`,
    `  site: ${SITE || '(no CNAME, canonical uses relative host)'}${BASE}`
  ].join('\n')
);

if (!SITE) {
  console.warn('Warning: SITE_URL/CNAME is missing, canonical URLs point at the deployment origin only.');
}

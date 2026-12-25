import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router';
import CalendarView from '../views/CalendarView.vue';
import { applyPageMeta, pruneStaleJsonLd } from '../services/SeoMeta.js';

declare module 'vue-router' {
  interface RouteMeta {
    title?: string;
    description?: string;
    robots?: 'index' | 'noindex';
  }
}

const SITE_NAME = 'تقویم سینما و سریال';

const HOME_TITLE = 'تقویم اکران فیلم و سریال | تاریخ انتشار آنلاین و سینمایی';
const HOME_DESCRIPTION =
  'تقویم جلالی اکران فیلم‌ها و سریال‌های روز دنیا؛ تاریخ اکران سینمایی، انتشار آنلاین و پخش قسمت‌های جدید همراه با امتیاز IMDb و تریلر.';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'calendar',
    component: CalendarView,
    meta: { title: HOME_TITLE, description: HOME_DESCRIPTION }
  },
  {
    path: '/calendar',
    name: 'calendar-archive',
    component: () => import('../views/MonthArchiveView.vue'),
    meta: {
      title: `آرشیو اکران فیلم و سریال به تفکیک ماه | ${SITE_NAME}`,
      description: 'همه ماه‌های تقویم اکران در یک صفحه؛ برای هر ماه فهرست فیلم‌ها و سریال‌های منتشرشده و تاریخ دقیق انتشار.'
    }
  },
  {
    path: '/calendar/:month(\\d{4}-\\d{1,2})',
    name: 'calendar-month',
    component: CalendarView,
    meta: { title: `تقویم اکران ماهانه | ${SITE_NAME}` }
  },
  {
    path: '/title/:type/:id',
    name: 'title-detail',
    component: () => import('../views/TitleDetailView.vue'),
    meta: { title: `مشخصات فیلم و سریال | ${SITE_NAME}` }
  },
  {
    path: '/trailer/:type/:id/:key',
    name: 'title-trailer',
    component: () => import('../views/TrailerDetailView.vue'),
    meta: { title: `تریلر | ${SITE_NAME}` }
  },
  {
    path: '/search',
    name: 'search',
    component: () => import('../views/SearchView.vue'),
    meta: {
      title: `جستجوی فیلم و سریال | ${SITE_NAME}`,
      description: 'جستجوی آفلاین میان فیلم‌ها و سریال‌های تقویم اکران، همراه با فیلتر ژانر، سال، امتیاز و سرویس پخش.'
    }
  },
  {
    path: '/actors',
    name: 'actors',
    component: () => import('../views/ActorsView.vue'),
    meta: {
      title: `بازیگران و عوامل | ${SITE_NAME}`,
      description: 'فهرست بازیگران و عوامل فیلم‌ها و سریال‌ها با جستجو و فیلتر بر اساس نقش، نوع اثر، ژانر و امتیاز.'
    }
  },
  {
    path: '/person/:id(\\d+)',
    name: 'person-detail',
    component: () => import('../views/PersonDetailView.vue'),
    meta: {
      title: `پروفایل بازیگر و عوامل | ${SITE_NAME}`,
      description: 'اطلاعات بازیگر یا عضو عوامل و فهرست فیلم‌ها و سریال‌های او با جستجو و فیلتر.'
    }
  },
  {
    path: '/lists',
    name: 'lists',
    component: () => import('../views/ListsView.vue'),
    meta: { title: `لیست‌های من | ${SITE_NAME}`, robots: 'noindex' }
  },
  {
    path: '/poll',
    name: 'poll',
    component: () => import('../views/PollView.vue'),
    meta: { title: `نظرسنجی | ${SITE_NAME}`, robots: 'noindex' }
  },
  {
    path: '/report',
    name: 'report',
    component: () => import('../views/ReportView.vue'),
    meta: { title: `گزارش تماشا | ${SITE_NAME}`, robots: 'noindex' }
  },
  {
    path: '/analysis/:slug/:videoId',
    name: 'analysis-detail',
    component: () => import('../views/AnalysisDetailView.vue'),
    meta: { title: `تحلیل ویدیویی | ${SITE_NAME}` }
  },
  {
    path: '/analysis',
    name: 'analysis',
    component: () => import('../views/AnalysisView.vue'),
    meta: {
      title: `تحلیل ویدیویی فیلم‌ها و سریال‌ها | ${SITE_NAME}`,
      description: 'تحلیل ویدیویی فیلم‌ها و سریال‌های تازه، خلاصه ویدیوها و فهرست تازه‌ترین تحلیل‌های سینمای جهان.'
    }
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: { title: `تنظیمات | ${SITE_NAME}`, robots: 'noindex' }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../views/NotFoundView.vue'),
    meta: { title: `صفحه پیدا نشد | ${SITE_NAME}`, robots: 'noindex' }
  }
];

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL || '/'),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0, behavior: 'smooth' };
  }
});

/**
 * Canonical form of a route. GitHub Pages serves every page from a directory
 * (`/title/movie/603/`), so the trailing slash is part of the real URL.
 */
function canonicalPathOf(path: string, robots: string | undefined): string | null {
  if (robots === 'noindex') return null;
  if (path === '/') return '/';
  return `${path.replace(/\/+$/, '')}/`;
}

router.afterEach((to) => {
  const meta = to.meta;
  if (!meta.title) return;

  pruneStaleJsonLd(to.path);

  applyPageMeta({
    title: meta.title,
    description: meta.description,
    robots: meta.robots === 'noindex' ? 'noindex' : 'index',
    canonicalPath: canonicalPathOf(to.path, meta.robots)
  });
});

// Resolve redirect from 404.html SPA fallback on GitHub Pages
const query = new URLSearchParams(window.location.search);
const redirectPath = query.get('p');
if (redirectPath) {
  const cleanRedirect = redirectPath.startsWith('/') ? redirectPath : `/${redirectPath}`;
  window.history.replaceState(null, '', import.meta.env.BASE_URL + cleanRedirect.slice(1));
  router.replace(cleanRedirect);
}

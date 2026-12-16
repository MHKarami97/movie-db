import { watchEffect } from 'vue';

/**
 * Runtime page metadata.
 *
 * The HTML files written by `scripts/prerender-seo.mjs` are what crawlers and
 * link previews read. This module keeps the same tags truthful after a
 * client-side navigation, so the tab title, the canonical and the Open Graph
 * tags never keep describing the page the user already left.
 */

export type SeoRobots = 'index' | 'noindex';

export interface PageMeta {
  title: string;
  description?: string;
  /** Absolute path of the canonical URL, e.g. `/title/movie/603/`. `null` removes it. */
  canonicalPath?: string | null;
  robots?: SeoRobots;
  /** Omit to keep the JSON-LD block produced by the prerender step untouched. */
  jsonLd?: Record<string, unknown> | null;
}

const JSON_LD_ID = 'page-jsonld';

function ensureMetaTag(name: string): HTMLMetaElement {
  const selector = `meta[name="${name}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) return existing;
  const tag = document.createElement('meta');
  tag.setAttribute('name', name);
  document.head.appendChild(tag);
  return tag;
}

function ensurePropertyTag(property: string): HTMLMetaElement {
  const selector = `meta[property="${property}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) return existing;
  const tag = document.createElement('meta');
  tag.setAttribute('property', property);
  document.head.appendChild(tag);
  return tag;
}

function findCanonical(): HTMLLinkElement | null {
  return document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
}

/** Absolute URL of a site path, honouring the configured deployment base. */
export function absoluteUrl(pathname: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${window.location.origin}${base}${path}`;
}

/** Collapses whitespace and cuts at a word boundary so descriptions stay readable. */
export function truncateDescription(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function applyJsonLd(jsonLd: Record<string, unknown> | null): void {
  const existing = document.getElementById(JSON_LD_ID);
  if (!jsonLd) {
    existing?.remove();
    return;
  }
  const script = (existing as HTMLScriptElement | null) ?? document.createElement('script');
  script.id = JSON_LD_ID;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(jsonLd);
  script.removeAttribute('data-path');
  if (!existing) document.head.appendChild(script);
}

/**
 * Drops the JSON-LD block written by the prerender step once the user is on a
 * different path, so a client-side navigation never keeps describing the
 * previous page (for example the Movie schema of the title just left).
 */
export function pruneStaleJsonLd(path: string): void {
  const script = document.getElementById(JSON_LD_ID);
  if (!script) return;
  const owner = script.getAttribute('data-path');
  if (!owner) return;
  const normalize = (value: string): string => `/${value.replace(/^\/+|\/+$/g, '')}`;
  if (normalize(owner) !== normalize(path)) script.remove();
}

export function applyPageMeta(meta: PageMeta): void {
  document.title = meta.title;

  if (meta.description) {
    ensureMetaTag('description').setAttribute('content', meta.description);
    ensurePropertyTag('og:description').setAttribute('content', meta.description);
    ensureMetaTag('twitter:description').setAttribute('content', meta.description);
  }

  const robots = meta.robots ?? 'index';
  ensureMetaTag('robots').setAttribute('content', robots === 'noindex' ? 'noindex, follow' : 'index, follow');
  ensurePropertyTag('og:title').setAttribute('content', meta.title);
  ensureMetaTag('twitter:title').setAttribute('content', meta.title);

  if (meta.canonicalPath !== undefined) {
    const canonical = findCanonical();
    if (meta.canonicalPath === null) {
      canonical?.remove();
    } else {
      const href = absoluteUrl(meta.canonicalPath);
      if (canonical) canonical.setAttribute('href', href);
      else {
        const link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        link.setAttribute('href', href);
        document.head.appendChild(link);
      }
      ensurePropertyTag('og:url').setAttribute('content', href);
    }
  }

  if (meta.jsonLd !== undefined) applyJsonLd(meta.jsonLd);
}

/** Applies metadata whenever the resolved value changes; skips while it is null. */
export function usePageMeta(resolve: () => PageMeta | null): void {
  watchEffect(() => {
    const meta = resolve();
    if (meta) applyPageMeta(meta);
  });
}

import { isCustomPage, pageSlugs } from '#lib/content/model.js';
import { listEntries } from '#lib/content/site.server.js';
import { siteOrigin } from '#lib/site-url.js';

export const prerender = true;

export function GET() {
  const paths = [
    ...pageSlugs.map((slug) => slug === 'home' ? '/' : `/${slug}/`),
    ...listEntries('pages').filter(({ slug }) => isCustomPage(slug)).map(({ slug }) => `/${slug}/`),
    ...['articles', 'projects'].flatMap((collection) =>
      listEntries(collection).map(({ slug }) => `/${collection}/${slug}/`))
  ];
  const urls = paths.sort().map((path) => {
    const location = new URL(path, siteOrigin).href.replace(/[&<>"']/g, (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);
    return `  <url><loc>${location}</loc></url>`;
  });

  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    ''
  ].join('\n'), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

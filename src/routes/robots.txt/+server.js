import { siteOrigin } from '#lib/site-url.js';

export const prerender = true;

export function GET() {
  return new Response([
    'User-agent: Googlebot',
    'User-agent: Bingbot',
    'Allow: /',
    '',
    'User-agent: *',
    'Disallow: /',
    '',
    `Sitemap: ${siteOrigin}/sitemap.xml`,
    ''
  ].join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

import { webUrl } from './model.js';

export function twitterPost(href) {
  const url = webUrl(href);
  if (!url) return null;
  const { hostname, pathname } = new URL(url);
  if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(hostname)) return null;
  const match = /^\/(?:[a-z0-9_]+\/status|i\/web\/status)\/([0-9]{1,20})\/?$/i.exec(pathname);
  if (!match) return null;
  return { id: match[1], url: `https://x.com${pathname.replace(/\/$/, '')}` };
}

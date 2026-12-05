import { getMarkRange } from '@tiptap/core';
import { webUrl } from '../src/lib/content/model.js';

const publishedSite = 'https://isaiahpettingill.github.io';

export function editorLinkHref(value) {
  const href = value.trim();
  if (!href || /[\s\\\u0000-\u001f\u007f]/.test(href) || href.startsWith('//')) return '';
  if (/^mailto:/i.test(href)) return href.slice(7) ? href : '';
  if (/^[^/?#]*:/.test(href)) return webUrl(href);
  return href;
}

export function linkVisitUrl(value, path) {
  const href = editorLinkHref(value);
  return href ? new URL(href, publishedSite + path).href : '';
}

export function linkAt(doc, type, from, to = from, href) {
  const start = doc.resolve(from);
  const mark = [start.nodeAfter, start.nodeBefore].flatMap((node) => node?.marks || [])
    .find((mark) => mark.type === type && (href === undefined || mark.attrs.href === href));
  if (!mark) return null;
  const range = getMarkRange(start, type, mark.attrs);
  if (!range || to > range.to) return null;
  return { ...range, attrs: mark.attrs, title: doc.textBetween(range.from, range.to) };
}

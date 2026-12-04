import { error } from '@sveltejs/kit';
import { isCustomPage } from '#lib/content/model.js';
import { getEntry, listEntries } from '#lib/content/site.server.js';

export const entries = () => listEntries('pages')
  .filter(({ slug }) => isCustomPage(slug))
  .map(({ slug }) => ({ path: slug }));

export function load({ params }) {
  const slug = params.path.replace(/\/$/, '');
  const entry = isCustomPage(slug) && getEntry('pages', slug);
  if (!entry) error(404, 'Page not found');
  return { entry };
}

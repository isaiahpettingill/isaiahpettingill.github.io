import { error } from '@sveltejs/kit';
import { getEntry, listEntries } from '#lib/content/site.server.js';

export const entries = () => listEntries('articles').map(({ slug }) => ({ slug }));

export function load({ params }) {
  const entry = getEntry('articles', params.slug);
  if (!entry) error(404, 'Content not found');
  return { entry };
}

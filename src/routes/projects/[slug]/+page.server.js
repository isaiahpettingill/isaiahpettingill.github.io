import { error } from '@sveltejs/kit';
import { getEntry, listEntries } from '#lib/content/site.server.js';

export const entries = () => listEntries('projects').map(({ slug }) => ({ slug }));

export function load({ params }) {
  const entry = getEntry('projects', params.slug);
  if (!entry) error(404, 'Content not found');
  return { entry };
}

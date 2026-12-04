import { getEntry, getCollection } from '#lib/content/site.server.js';

export const load = () => ({ entry: getEntry('pages', 'projects'), ...getCollection('projects') });

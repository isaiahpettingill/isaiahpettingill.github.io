import { getEntry } from '#lib/content/site.server.js';

export const load = () => ({ entry: getEntry('pages', 'contact') });

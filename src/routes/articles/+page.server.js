import { getEntry, getCollection } from '#lib/content/site.server.js';

export const load = async () => ({ entry: await getEntry('pages', 'articles'), ...getCollection('articles') });

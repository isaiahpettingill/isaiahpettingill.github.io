import { getEntry } from '#lib/content/site.server.js';

export const load = async () => ({ entry: await getEntry('pages', 'about') });
